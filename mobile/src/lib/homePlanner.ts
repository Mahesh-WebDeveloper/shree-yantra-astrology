// All coordinates are in feet. The road is at the bottom, so x runs left to
// right looking at the drawing. Dimensions describe zones, not finished walls.
export const bearings = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
export type Bearing = (typeof bearings)[number];
export type Stairs = 'none' | 'inside' | 'outside' | 'covered' | 'future';
export type Brief = {
  width: number;
  depth: number;
  front: number;
  rear: number;
  left: number;
  right: number;
  road: Bearing;
  beds: number;
  baths: number;
  study: boolean;
  puja: boolean;
  parking: boolean;
  use: 'ground' | 'family' | 'rental';
  upstairsBeds: number;
  stairs: Stairs;
  stairSide?: 'left' | 'right' | 'auto';
};

// Directional preferences from backend/src/data/vastuRules.js. Checked for
// parity by the planner tests. The optimizer uses them only to rank layouts.
export const rules = {
  masterBedroom: [11, ['SW'], ['S', 'W'], ['NE', 'CENTER']],
  bedroom: [8, ['W', 'NW', 'SW'], ['S', 'E'], ['NE', 'CENTER']],
  kitchen: [12, ['SE'], ['NW', 'E'], ['NE', 'SW', 'CENTER']],
  livingRoom: [7, ['N', 'E', 'NE'], ['NW', 'W'], ['SW']],
  toilet: [10, ['NW', 'W'], ['S', 'SE'], ['NE', 'CENTER', 'E']],
  pujaRoom: [9, ['NE', 'E', 'N'], ['CENTER'], ['S', 'SW', 'SE']],
  studyRoom: [7, ['NE', 'E', 'N'], ['W'], ['S', 'SW']],
  staircase: [7, ['S', 'SW', 'W'], ['SE', 'NW'], ['NE', 'CENTER']],
} as const;
type Kind = keyof typeof rules;
export type Zone = Kind | 'parking' | 'hall';
export type Room = {
  kind: Zone;
  x: number;
  y: number;
  w: number;
  h: number;
  access: 'front' | 'left' | 'right' | 'none';
};
export type Level = { rooms: Room[]; match: number; count: number; area: number };
export type Plan = { ground: Level; upper?: Level; priority: 'vastu' | 'privacy' | 'living' };
export type Problem = 'size' | 'margins' | 'rooms' | 'stairs' | 'access' | 'width' | 'depth' | 'upper';
export type Result = { plans: Plan[]; issue?: Problem; need?: number };

export function validate(b: Brief): Problem | undefined {
  if (![b.width, b.depth].every((v) => Number.isFinite(v) && v > 0 && v <= 150) || !bearings.includes(b.road))
    return 'size';
  if (
    ![b.left, b.right, b.front, b.rear].every((v) => Number.isFinite(v) && v >= 0) ||
    b.width <= b.left + b.right ||
    b.depth <= b.front + b.rear
  )
    return 'margins';
  if (![b.beds, b.baths, b.upstairsBeds].every((v, i) => Number.isInteger(v) && v >= 1 && v <= [5, 2, 3][i]))
    return 'rooms';
  if (b.use !== 'ground' && (b.stairs === 'none' || b.stairs === 'future')) return 'stairs';
  if (b.use === 'rental' && b.stairs === 'inside') return 'access';
}

// Rotate the local compass so the bottom edge always faces the selected road.
export function sector(b: Brief, r: Room): Bearing | 'CENTER' {
  const x = r.x * 2 + r.w - b.width;
  const y = r.y * 2 + r.h - b.depth;
  if (Math.max(Math.abs(x) / b.width, Math.abs(y) / b.depth) < 1 / 3) return 'CENTER';
  return bearings[(bearings.indexOf(b.road) + 4 + Math.round((Math.atan2(x, -y) * 4) / Math.PI)) % 8];
}

export function rating(b: Brief, r: Room) {
  if (r.kind === 'hall' || r.kind === 'parking') return undefined;
  const dir = sector(b, r);
  const [, ideal, ok, avoid] = rules[r.kind] as readonly [
    number,
    readonly string[],
    readonly string[],
    readonly string[],
  ];
  return ideal.includes(dir) ? 'ideal' : ok.includes(dir) ? 'ok' : avoid.includes(dir) ? 'avoid' : 'neutral';
}

// Schematic template sizes, NOT building code minima. Every room adjoins a
// central passage. Street access and the stair stack are reserved first.
const passage = 4;
const bay = 10;
export const minWidth = bay * 2 + passage;
const stairDepth = 12;
const carDepth = 16;
type Space = Exclude<Zone, 'hall' | 'staircase' | 'parking'>;
const sizes: Record<Space, [number, number]> = {
  masterBedroom: [10, 16],
  bedroom: [10, 15],
  livingRoom: [10, 19],
  kitchen: [8, 13],
  toilet: [6, 8],
  studyRoom: [8, 12],
  pujaRoom: [5, 7],
};
type Wing = { spaces: Space[]; fixed?: 'staircase' | 'parking'; minimum: number };
type Pair = { wings: Wing[]; required: number; imbalance: number };
function partitions(b: Brief, upper: boolean, stairLeft: boolean): Pair[] {
  const spaces: Space[] = ['masterBedroom', 'livingRoom', 'kitchen', 'toilet'];
  for (let i = 1; i < (upper ? b.upstairsBeds : b.beds); i++) spaces.push('bedroom');
  if (!upper && b.baths === 2) spaces.push('toilet');
  if (!upper && b.puja) spaces.push('pujaRoom');
  if (!upper && b.study) spaces.push('studyRoom');
  spaces.sort();
  const pairs: Pair[] = [];
  for (let mask = 1; mask < (1 << spaces.length) - 1; mask++) {
    // Repeated bedrooms/baths are interchangeable.
    if (spaces.some((s, i) => i > 0 && s === spaces[i - 1] && ((mask >> (i - 1)) & 3) === 2)) continue;
    const wings = [0, 1].map((side): Wing => {
      const list = spaces.filter((_, i) => ((mask >> i) & 1) === side);
      const fixed =
        (side === 0) === stairLeft
          ? b.stairs === 'none'
            ? undefined
            : 'staircase'
          : b.parking && !upper
            ? 'parking'
            : undefined;
      const base = fixed === 'staircase' ? stairDepth : fixed === 'parking' ? carDepth : 0;
      return { spaces: list, fixed, minimum: list.reduce((sum, s) => sum + sizes[s][0], base) };
    });
    pairs.push({
      wings,
      required: Math.max(wings[0].minimum, wings[1].minimum),
      imbalance: Math.abs(wings[0].minimum - wings[1].minimum),
    });
  }
  return pairs.sort((a, c) => a.required - c.required || a.imbalance - c.imbalance);
}

type Layout = { rooms: Room[]; value: number };
function arrange(b: Brief, wing: Wing, left: boolean, upper: boolean, priority: Plan['priority']): Layout {
  const w = Math.min(16, (b.width - b.left - b.right - passage) / 2);
  const centre = (b.left + b.width - b.right) / 2;
  const x = left ? centre - passage / 2 - w : centre + passage / 2;
  const start = b.depth - b.front;
  const access = left ? 'right' : 'left';
  const rooms: Room[] = [];
  let end = start;
  if (wing.fixed) {
    const car = wing.fixed === 'parking';
    const h = car ? carDepth : stairDepth;
    end -= h;
    rooms.push({
      kind: wing.fixed,
      x,
      y: end,
      w,
      h,
      access: car
        ? 'front'
        : b.stairs === 'future'
          ? 'none'
          : upper || b.stairs === 'inside'
            ? access
            : 'front',
    });
  }
  // Distribute spare length within target bounds. Surplus beyond those
  // bounds stays open instead of stretching small rooms indefinitely.
  const extra = start - b.rear - wing.minimum;
  const weights = wing.spaces.map((s) => {
    const [min, max] = sizes[s];
    return (max - min) * (priority === 'living' && s === 'livingRoom' ? 3 : 1);
  });
  const sum = weights.reduce((a, c) => a + c, 0);
  const heights = wing.spaces.map((s, i) => Math.min(sizes[s][1], sizes[s][0] + (extra * weights[i]) / sum));

  // Subset DP: for a given set of rooms already placed, the next available
  // coordinate is fixed. Keep the best ordering for each set.
  const n = wing.spaces.length;
  const states: (Layout & { end: number })[] = [{ rooms, value: 0, end }];
  for (let mask = 0; mask < (1 << n) - 1; mask++) {
    const prev = states[mask];
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) continue;
      const kind = wing.spaces[i];
      const h = heights[i];
      const r: Room = { kind, w, x, h, y: prev.end - h, access };
      const fit = rating(b, r);
      const vastu = rules[kind][0] * (fit === 'ideal' ? 1 : fit === 'ok' ? 0.55 : fit === 'avoid' ? -0.7 : 0);
      const back = (start - r.y - h / 2) / (start - b.rear);
      const privacy =
        kind === 'masterBedroom' || kind === 'bedroom' ? back : kind === 'livingRoom' ? 1 - back : 0;
      const living = kind === 'livingRoom' ? h + (1 - back) * 5 : 0;
      const value =
        prev.value +
        vastu +
        privacy * (priority === 'privacy' ? 36 : 3) +
        (priority === 'living' ? living * 6 : 0);
      const next = mask | (1 << i);
      if (!states[next] || states[next].value < value) {
        states[next] = { rooms: [...prev.rooms, r], value, end: r.y };
      }
    }
  }
  return states[(1 << n) - 1];
}

function level(b: Brief, pair: Pair, upper: boolean, priority: Plan['priority']) {
  const a = arrange(b, pair.wings[0], true, upper, priority);
  const c = arrange(b, pair.wings[1], false, upper, priority);
  const rooms = [...a.rooms, ...c.rooms];
  const y = Math.min(...rooms.map((r) => r.y));
  rooms.push({
    kind: 'hall',
    x: rooms[0].x + rooms[0].w,
    y,
    w: passage,
    h: b.depth - b.front - y,
    access: upper ? 'none' : 'front',
  });
  const { data, fixedValue } = measure(b, rooms);
  return { data, value: a.value + c.value + fixedValue };
}

function measure(b: Brief, rooms: Room[]) {
  let match = 0,
    count = 0,
    area = 0,
    fixedValue = 0;
  for (const r of rooms) {
    const fit = rating(b, r);
    if (fit) {
      count++;
      if (fit === 'ideal' || fit === 'ok') match++;
    }
    if (r.kind === 'staircase') fixedValue = fit === 'ideal' ? 7 : fit === 'ok' ? 4 : fit === 'avoid' ? -5 : 0;
    if (r.kind !== 'parking' && !(r.kind === 'staircase' && ['outside', 'future'].includes(b.stairs)))
      area += r.w * r.h;
  }
  return { data: { rooms, match, count, area }, fixedValue };
}

export function movable(r: Room) {
  return r.access !== 'none' && r.kind !== 'staircase' && r.kind !== 'hall' && r.kind !== 'parking';
}
export type Edit = { from: number; to: number } | { from: number; delta: number };
// Room roles may move between slots. A wall shift transfers depth only between
// adjoining rooms in one wing, leaving the common path and vertical stack fixed.
export function editLevel(b: Brief, f: Level, edit: Edit): Level | null {
  const rooms = f.rooms.map((r) => ({ ...r }));
  const r = rooms[edit.from];
  if (!r || !movable(r)) return null;
  const fits = (a: Room) => a.h + 1e-6 >= sizes[a.kind as Space][0];
  if ('to' in edit) {
    const s = rooms[edit.to];
    if (!s || !movable(s) || s.kind === r.kind) return null;
    [r.kind, s.kind] = [s.kind, r.kind];
    // When a small room trades places with a larger one along the same
    // passage, carry their depths with them and repack only that wing.
    if (r.x === s.x) {
      [r.h, s.h] = [s.h, r.h];
      let end = b.depth - b.front;
      for (const slot of rooms.filter((a) => a.x === r.x).sort((a, c) => c.y - a.y)) {
        end -= slot.h;
        slot.y = end;
      }
    }
    if (!fits(r) || !fits(s)) return null;
  } else {
    const d = edit.delta;
    if (!Number.isFinite(d) || Math.abs(d) > 5 || !d) return null;
    const s = rooms.find(
      (a) =>
        a !== r &&
        a.x === r.x &&
        movable(a) &&
        (Math.abs(a.y + a.h - r.y) < 1e-6 || Math.abs(a.y - r.y - r.h) < 1e-6) &&
        a.h - d >= sizes[a.kind as Space][0] - 1e-6,
    );
    if (!s) return null;
    if (s.y < r.y) r.y -= d;
    else s.y += d;
    r.h += d;
    s.h -= d;
    if (!fits(r) || !fits(s)) return null;
  }
  return measure(b, rooms).data;
}

export function generatePlans(b: Brief): Result {
  const issue = validate(b);
  if (issue) return { plans: [], issue };
  if (b.width - b.left - b.right < minWidth) return { plans: [], issue: 'width', need: minWidth };
  const depth = b.depth - b.front - b.rear;
  const sides =
    b.stairs !== 'none' && b.stairSide && b.stairSide !== 'auto'
      ? [b.stairSide === 'left']
      : b.stairs === 'none' && !b.parking
        ? [true]
        : [true, false];
  const stacks = sides.map((left) => ({
    ground: partitions(b, false, left),
    upper: b.use === 'ground' ? undefined : partitions(b, true, left),
  }));
  const need = stacks[0].ground[0].required;
  const upperNeed = stacks[0].upper?.[0].required ?? 0;
  if (depth < Math.max(need, upperNeed))
    return { plans: [], issue: upperNeed > need ? 'upper' : 'depth', need: Math.max(need, upperNeed) };

  const plans: Plan[] = [];
  const seen = new Set<string>();
  for (const priority of ['vastu', 'privacy', 'living'] as const) {
    const candidates: { plan: Plan; value: number }[] = [];
    for (const stack of stacks) {
      const rank = (pairs: Pair[], upper: boolean) =>
        pairs
          .filter((p) => p.required <= depth)
          .slice(0, 18)
          .map((pair) => level(b, pair, upper, priority))
          .sort((a, c) => c.value - a.value);
      const upper = stack.upper && rank(stack.upper, true)[0];
      for (const ground of rank(stack.ground, false)) {
        candidates.push({
          plan: { ground: ground.data, upper: upper?.data, priority },
          value: ground.value + (upper?.value ?? 0),
        });
      }
    }
    for (const { plan } of candidates.sort((a, c) => c.value - a.value)) {
      const key = plan.ground.rooms.map((r) => r.kind + r.x).join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      plans.push(plan);
      break;
    }
  }
  return { plans };
}
