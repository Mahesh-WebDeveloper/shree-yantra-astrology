// From mobile: node --test scripts/home-planner.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const { ROOM_TYPES } = require('../../backend/src/data/vastuRules');
function load(name, deps = {}) {
  const src = fs.readFileSync(require.resolve('../src/lib/' + name + '.ts'), 'utf8');
  const js = ts.transpile(src, { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS });
  const api = {};
  new Function('require', 'exports', js)((id) => deps[id], api);
  return api;
}
const planner = load('homePlanner');
const { generatePlans, sector, rules, bearings, rating } = planner;
const art = load('homePlanDrawing', {
  './homePlanner': planner,
  './homePlanSymbols': load('homePlanSymbols'),
});
const { drawing, planHtml } = art;
const walk = load('walkthrough', { './homePlanDrawing': art });
const review = load('planReview', {
  '../data/homeClimate.json': { default: require('../src/data/homeClimate.json') },
  './homePlanner': planner,
  './walkthrough': walk,
  './homePlanDrawing': art,
});
const commands = load('planCommands', { './homePlanner': planner });
const base = {
  width: 30,
  depth: 45,
  front: 2,
  rear: 1,
  left: 1,
  right: 1,
  road: 'E',
  beds: 2,
  baths: 2,
  study: false,
  puja: true,
  parking: true,
  stairs: 'covered',
  use: 'rental',
  upstairsBeds: 2,
};
const eps = 1e-7;

test('edits preserve access, fixed areas, room counts, scores and original layout', () => {
  const b = { ...base, depth: 55 };
  for (const plan of generatePlans(b).plans)
    for (const floor of [plan.ground, plan.upper]) {
      const before = JSON.stringify(floor);
      const fixed = (f) => f.rooms.filter((r) => !planner.movable(r));
      const choices = commands.suggestions(b, floor);
      assert.ok(choices.some((c) => c.label.startsWith('Swap')));
      assert.ok(choices.some((c) => c.label.endsWith('ft')));
      for (const { floor: edited } of choices) {
        checkFloor(b, edited, floor === plan.upper);
        assert.ok(Math.abs(edited.area - floor.area) < eps);
        assert.deepEqual(fixed(edited), fixed(floor));
      }
      assert.equal(before, JSON.stringify(floor));
      assert.equal(planner.editLevel(b, floor, { from: 0, delta: Infinity }), null);
      assert.equal(planner.editLevel(b, floor, { from: floor.rooms.length - 1, to: 1 }), null);
    }
});
test('Hindi and English edit commands resolve the same rooms and reject ambiguity', () => {
  const f = generatePlans(base).plans[0].ground;
  const k = f.rooms.findIndex((r) => r.kind === 'kitchen');
  const cmd = (t) => commands.interpret(t, f, -1);
  assert.deepEqual(cmd('रसोई १ फीट बढ़ाओ'), { from: k, delta: 1 });
  assert.deepEqual(cmd('make kitchen smaller'), { from: k, delta: -1 });
  assert.deepEqual(cmd('swap kitchen and living'), cmd('बैठक और रसोई बदलें'));
  assert.equal(cmd('enlarge toilet'), null);
  assert.equal(cmd('increase'), null);
  assert.equal(commands.interpret('do not increase kitchen', f, k), null);
  assert.equal(commands.interpret('make parking bigger', f, k), null);
  assert.equal(commands.interpret('रसोई 2 मीटर बढ़ाओ', f, k), null);
});
test('review archive distinguishes supplied PDFs from missing and unverified documents', () => {
  const fflate = require('fflate');
  const { packet } = load('planPacket', { fflate });
  const pdf = fflate.strToU8('%PDF-1.6\n');
  const zip = fflate.unzipSync(packet(pdf, 'CAD', { architect: pdf }));
  assert.deepEqual(zip['Supplied/architect.pdf'], pdf);
  assert.deepEqual(zip['Concept/Plan.pdf'], pdf);
  assert.equal(fflate.strFromU8(zip['Concept/Sketch-feet.dxf']), 'CAD');
  const notes = fflate.strFromU8(zip['READ-ME.txt']);
  assert.match(notes, /Architect review - attached, unverified/);
  assert.match(notes, /Structural drawings - missing/);
  assert.throws(() => packet(pdf, 'CAD', { architect: fflate.strToU8('test') }));
  assert.throws(() => packet(pdf, 'CAD', { services: new Uint8Array(13 * 1024 * 1024) }));
});
test('3D views compile and share finite wall segments and open doors with the CAD sketch', () => {
  const plan = generatePlans(base).plans[0];
  for (const hi of [true, false]) {
    const html = walk.walkHtml(base, plan, hi, hi);
    new Function(html.split('<script>')[1].split('</script>')[0]);
    assert.doesNotMatch(html, /NaN|undefined/);
  }
  for (const f of [plan.ground, plan.upper]) {
    const walls = walk.wallSegments(f);
    for (const w of walls) assert.ok(w.every(Number.isFinite));
    for (const r of f.rooms) {
      if (r.access === 'front')
        assert.ok(
          !walls.some(
            ([x, y, X, Y]) =>
              y === Y && Math.abs(y - r.y - r.h) < eps && x < r.x + r.w / 2 && X > r.x + r.w / 2,
          ),
        );
      if (['left', 'right'].includes(r.access)) {
        const door = r.x + (r.access === 'right' ? r.w : 0);
        assert.ok(
          !walls.some(([x, y, X, Y]) => x === X && Math.abs(x - door) < eps && y < r.y + 1.4 && Y > r.y + 1.4),
        );
      }
    }
  }
  const dxf = review.cad(base, plan);
  assert.match(dxf, /GROUND.*CONCEPT/);
  assert.match(dxf, /UPPER.*NOT FOR CONSTRUCTION/);
  assert.match(dxf, /EOF\r\n$/);
});
test('quote, local climate and unverified review sheet are consistent', () => {
  const plan = generatePlans(base).plans[0];
  assert.equal(review.estimate(plan, '-5', '10'), null);
  assert.equal(review.estimate(plan, '1200', '101'), null);
  assert.equal(
    review.estimate(plan, '1800', '10').total,
    Math.round((plan.ground.area + plan.upper.area) * 1980),
  );
  for (const city of review.cities) {
    assert.doesNotMatch(review.climate(city, base, true).join(' '), /NaN|undefined|-999/);
    assert.match(review.climate(city, base, false)[3], /rear/);
  }
  const html = review.handoff(base, plan, false, 'Jaipur', '1800', '10', true);
  assert.equal(html.split('<section>').length, 4);
  assert.match(html, /UNVERIFIED CONCEPT/);
  assert.match(html, /NASA POWER/);
});

test('matches traditional rule sets already used in Vastu', () => {
  for (const [name, row] of Object.entries(rules)) {
    const { weight, ideal, ok, avoid } = ROOM_TYPES[name];
    assert.deepEqual(row, [weight, ideal, ok, avoid]);
  }
});
test('rotates bearings for every road direction', () => {
  for (const [i, road] of bearings.entries()) {
    const b = { ...base, width: 40, depth: 40, road };
    const at = (x, y) => sector(b, { x: x - 1, y: y - 1, w: 2, h: 2 });
    assert.equal(at(20, 39), road);
    assert.equal(at(39, 20), bearings[(i + 6) % 8]);
    assert.equal(at(2, 1), bearings[(i + 3) % 8]);
    assert.equal(at(20, 20), 'CENTER');
  }
});
test('validation explains infeasible or inconsistent requirements', () => {
  for (const [patch, issue] of [
    [{ width: NaN }, 'size'],
    [{ depth: Infinity }, 'size'],
    [{ front: -1 }, 'margins'],
    [{ rear: 45 }, 'margins'],
    [{ beds: 1.5 }, 'rooms'],
    [{ stairs: 'inside' }, 'access'],
    [{ stairs: 'future' }, 'stairs'],
    [{ stairs: 'none' }, 'stairs'],
    [{ width: 24 }, 'width'],
    [{ depth: 41 }, 'depth'],
    [{ parking: false, puja: false, beds: 1, baths: 1, upstairsBeds: 3, depth: 29 }, 'upper'],
  ]) {
    const result = generatePlans({ ...base, ...patch });
    assert.equal(result.issue, issue);
    assert.equal(result.plans.length, 0);
  }
  assert.equal(generatePlans({ ...base, depth: 40 }).need, 42);
});
function checkFloor(b, level, upper) {
  const { rooms } = level;
  const hall = rooms.find((r) => r.kind === 'hall');
  assert.equal(hall.access, upper ? 'none' : 'front');
  const count = (kind) => rooms.filter((r) => r.kind === kind).length;
  assert.equal(count('masterBedroom') + count('bedroom'), upper ? b.upstairsBeds : b.beds);
  assert.equal(count('toilet'), upper ? 1 : b.baths);
  assert.equal(count('kitchen'), 1);
  assert.equal(count('livingRoom'), 1);
  assert.equal(count('pujaRoom'), Number(!upper && b.puja));
  assert.equal(count('studyRoom'), Number(!upper && b.study));
  assert.equal(count('parking'), Number(!upper && b.parking));
  assert.equal(count('staircase'), Number(b.stairs !== 'none'));
  assert.equal(level.match, rooms.filter((r) => ['ideal', 'ok'].includes(rating(b, r))).length);
  for (const [i, r] of rooms.entries()) {
    assert.ok(r.w > 0 && r.h > 0 && r.x >= b.left - eps && r.y >= b.rear - eps);
    assert.ok(r.x + r.w <= b.width - b.right + eps && r.y + r.h <= b.depth - b.front + eps);
    for (const q of rooms.slice(0, i)) {
      assert.ok(
        r.x + r.w <= q.x + eps || q.x + q.w <= r.x + eps || r.y + r.h <= q.y + eps || q.y + q.h <= r.y + eps,
      );
    }
    if (r.access === 'front') {
      assert.ok(!upper && Math.abs(r.y + r.h - b.depth + b.front) < eps);
    } else if (r.access === 'none') {
      assert.ok((upper && r.kind === 'hall') || (b.stairs === 'future' && r.kind === 'staircase'));
    } else {
      const dx = r.access === 'left' ? r.x - hall.x - hall.w : r.x + r.w - hall.x;
      assert.ok(Math.abs(dx) < eps && r.y >= hall.y - eps && r.y + r.h <= hall.y + hall.h + eps);
    }
  }
}
test('room bounds, circulation, access and stair alignment across input combinations', () => {
  for (const stairs of ['none', 'inside', 'outside', 'covered', 'future']) {
    for (let j = 0; j < 16; j++) {
      const use =
        stairs === 'none' || stairs === 'future' || j % 3 === 0
          ? 'ground'
          : stairs === 'inside'
            ? 'family'
            : 'rental';
      const b = {
        ...base,
        width: 26 + j * 2.25,
        depth: 70.5,
        beds: 1 + (j % 4),
        upstairsBeds: 1 + (j % 3),
        stairs,
        use,
        road: bearings[j % 8],
        study: j % 2 === 0,
        puja: j % 3 === 0,
        parking: j % 4 !== 1,
      };
      const { plans } = generatePlans(b);
      assert.ok(plans.length >= 1 && plans.length <= 3);
      assert.equal(new Set(plans.map((p) => JSON.stringify(p.ground.rooms))).size, plans.length);
      for (const { ground, upper } of plans) {
        checkFloor(b, ground, false);
        const stair = ground.rooms.find((r) => r.kind === 'staircase');
        if (stairs === 'outside' || stairs === 'covered') assert.equal(stair.access, 'front');
        if (stairs === 'inside') assert.ok(['left', 'right'].includes(stair.access));
        if (stairs === 'future') assert.equal(stair.access, 'none');
        assert.equal(!!upper, use !== 'ground');
        if (upper) {
          checkFloor(b, upper, true);
          const top = upper.rooms.find((r) => r.kind === 'staircase');
          for (const key of ['x', 'y', 'w', 'h']) assert.equal(top[key], stair[key]);
          assert.ok(['left', 'right'].includes(top.access));
        }
      }
    }
  }
});
test('side selection fixes both landings and keeps parking on the other side', () => {
  for (const stairSide of ['left', 'right']) {
    const b = { ...base, stairSide, beds: 5, depth: 66 };
    const { plans } = generatePlans(b);
    assert.ok(plans.length);
    for (const { ground, upper } of plans) {
      checkFloor(b, ground, false);
      const car = ground.rooms.find((r) => r.kind === 'parking');
      for (const floor of [ground, upper]) {
        const stair = floor.rooms.find((r) => r.kind === 'staircase');
        assert.equal(stair.x < car.x, stairSide === 'left');
      }
    }
  }
});
test('gate annotations follow actual access and stay off the first floor', () => {
  for (const stairs of ['none', 'inside', 'outside', 'covered', 'future']) {
    const b = {
      ...base,
      stairs,
      use: stairs === 'none' || stairs === 'future' ? 'ground' : 'family',
      left: 3,
      right: 1,
      front: 0,
      parking: stairs !== 'none',
    };
    const plan = generatePlans(b).plans[0];
    const sheet = drawing(b, plan.ground, false);
    assert.equal(sheet.upper, false);
    assert.equal(plan.ground.rooms[sheet.hallIndex].kind, 'hall');
    assert.equal(sheet.xml.split('MAIN GATE').length, 2);
    assert.equal(sheet.xml.includes('CAR GATE'), b.parking);
    assert.equal(sheet.xml.includes('STAIR ENTRY'), ['outside', 'covered'].includes(stairs));
    const html = planHtml(b, plan, false);
    assert.match(html, /16 ft from the left corner/);
    assert.match(html, /front door coincide/);
    if (plan.upper) {
      const upper = drawing(b, plan.upper, false);
      assert.equal(upper.upper, true);
      assert.match(upper.xml, /VIA STAIRS/);
      assert.doesNotMatch(upper.xml, /MAIN GATE|CAR GATE|STAIR ENTRY/);
    }
  }
});
test('furniture switch preserves touch geometry and is honoured by the PDF', () => {
  const plan = generatePlans(base).plans[0];
  const furnished = drawing(base, plan.ground, true);
  const bare = drawing(base, plan.ground, true, -1, false);
  assert.deepEqual(furnished.coords, bare.coords);
  assert.ok(furnished.xml.length > bare.xml.length);
  assert.ok(planHtml(base, plan, true, false).includes(bare.xml));
  assert.match(bare.xml, /मुख्य गेट/);
  assert.match(bare.xml, /सीढ़ी प्रवेश/);
  assert.match(bare.xml, /कार गेट/);
});
test('bilingual PDF includes both drawings and a warning on every sheet', () => {
  const { plans } = generatePlans(base);
  assert.equal(plans.length, 3);
  for (const hi of [true, false]) {
    const html = planHtml(base, plans[0], hi);
    assert.equal(html.split('<section>').length, 3);
    assert.equal(html.split(hi ? 'निर्माण के लिए नहीं' : 'Not for construction').length, 3);
    assert.doesNotMatch(html, /undefined|NaN|Infinity/);
    for (const floor of [plans[0].ground, plans[0].upper]) {
      const graphic = drawing(base, floor, hi);
      assert.ok(html.includes(graphic.xml));
      assert.equal(graphic.coords.length, floor.rooms.length);
    }
  }
});
