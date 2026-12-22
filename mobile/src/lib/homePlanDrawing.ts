import { bearings, rating, rules, sector } from './homePlanner';
import { furniture } from './homePlanSymbols';
import type { Bearing, Brief, Level, Plan, Room, Stairs, Zone } from './homePlanner';

type Label = [string, string];
export const directions: Record<Bearing | 'CENTER', string> = {
  N: 'उत्तर',
  NE: 'उत्तर-पूर्व',
  E: 'पूर्व',
  SE: 'दक्षिण-पूर्व',
  S: 'दक्षिण',
  SW: 'दक्षिण-पश्चिम',
  W: 'पश्चिम',
  NW: 'उत्तर-पश्चिम',
  CENTER: 'केंद्र',
};
const labels: Record<Zone, Label> = {
  masterBedroom: ['Main bed', 'मुख्य शयन'],
  bedroom: ['Bedroom', 'बेडरूम'],
  livingRoom: ['Living', 'बैठक'],
  kitchen: ['Kitchen', 'रसोई'],
  toilet: ['Bath / WC', 'स्नान / WC'],
  studyRoom: ['Study', 'अध्ययन'],
  pujaRoom: ['Puja', 'पूजा'],
  parking: ['Parking', 'पार्किंग'],
  hall: ['Passage', 'रास्ता'],
  staircase: ['Stairs', 'सीढ़ी'],
};
export const stairsNames: Record<Stairs, Label> = {
  none: ['No stairs', 'सीढ़ी नहीं'],
  inside: ['Inside', 'अंदर से'],
  outside: ['Outside', 'खुली बाहरी'],
  covered: ['Separate covered entry', 'अलग प्रवेश, ढकी सीढ़ी'],
  future: ['Space for later', 'भविष्य के लिए जगह'],
};
export const priorities: Record<Plan['priority'], Label> = {
  vastu: ['Vastu', 'वास्तु'],
  privacy: ['Privacy', 'निजता'],
  living: ['Living room', 'बैठक'],
};
export const safety: Label = [
  'Concept only • Not for construction. Sizes include wall space. Local rules, structure, stairs, light and ventilation need site review by an architect and engineer.',
  'केवल प्रारूप • निर्माण के लिए नहीं। माप में दीवारों की जगह शामिल है। स्थानीय नियम, ढांचा, सीढ़ी, रोशनी और हवा की जाँच साइट पर आर्किटेक्ट और इंजीनियर से कराएँ।',
];
export const fmt = (n: number) => String(Math.round(n * 10) / 10);
export const sizeText = (r: Room) => `${fmt(r.w)} × ${fmt(r.h)}`;
export function roomLabel(b: Brief, r: Room, hi: boolean) {
  if (r.kind === 'staircase') {
    if (b.stairs === 'future') return hi ? 'आरक्षित' : 'Reserved';
    if (b.stairs === 'outside') return hi ? 'खुली सीढ़ी' : 'Open stair';
    if (b.stairs === 'covered') return hi ? 'ढकी सीढ़ी' : 'Stair lobby';
  }
  return labels[r.kind][hi ? 1 : 0];
}

export function describe(b: Brief, r: Room, hi: boolean) {
  const d = sector(b, r);
  const where = hi ? directions[d] : d;
  if (r.kind === 'parking') return hi ? 'सड़क से सीधे प्रवेश' : 'Direct street access';
  if (r.kind === 'hall') return hi ? 'सभी कमरों का साझा रास्ता' : 'Connects the rooms';
  const status = rating(b, r);
  const note =
    status === 'ideal'
      ? hi
        ? 'अनुकूल'
        : 'Preferred'
      : status === 'ok'
        ? hi
          ? 'विकल्प'
          : 'Alternative'
        : status === 'avoid'
          ? hi
            ? 'पुनर्विचार'
            : 'Review'
          : hi
            ? 'सामान्य'
            : 'Neutral';
  const best = rules[r.kind][1].map((k) => (hi ? directions[k] : k)).join(', ');
  return `${where} · ${note}` + (status === 'ideal' ? '' : hi ? ` · बेहतर दिशा ${best}` : ` · Prefer ${best}`);
}

const ink = '#232f32',
  fine = '#576967',
  paper = '#fcfaf3',
  green = '#09605a',
  gate = '#a73e14';

function line(x: number, y: number, x2: number, y2: number, color = ink, sw = 1) {
  return `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${sw}"/>`;
}
function text(x: number, y: number, s: string, fs: number, color = ink, weight = 600) {
  return `<text x="${x}" y="${y}" font-size="${fs}" fill="${color}" text-anchor="middle" font-weight="${weight}">${s}</text>`;
}
function box(x: number, y: number, w: number, h: number, fill: string, sw = 0, stroke = ink) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" stroke="${stroke}" stroke-width="${sw}" fill="${fill}"/>`;
}
function turn(x: number, y: number, angle: number, body: string) {
  return `<g transform="translate(${x} ${y}) rotate(${angle})">${body}</g>`;
}
function dimension(length: number, label: string, main = false) {
  const tick = (x: number) => line(x, -4, x, 4, fine, 0.65) + line(x - 2.5, 2.5, x + 2.5, -2.5, ink, 0.95);
  const fs = Math.min(main ? 13 : 10.5, length / (label.length * 0.65));
  return (
    line(0, 0, length, 0, fine, 0.65) +
    tick(0) +
    tick(length) +
    text(length / 2, -4, label, fs, main ? ink : fine)
  );
}

// Swing arc drawn in local coordinates. +x points into the room, +y along the wall.
function door(
  x: number,
  y: number,
  span: number,
  side: 'front' | 'left' | 'right',
  color: string,
  fill: string,
) {
  const transform = side === 'front' ? 'rotate(-90)' : side === 'right' ? 'scale(-1 1)' : '';
  return `<g transform="translate(${x} ${y}) ${transform}">${line(0, 0, 0, span, fill, 5)}
    ${line(0, 0, span, 0, color, 1.7)}
    <path d="M${span} 0 A${span} ${span} 0 0 1 0 ${span}" fill="none" stroke="${color}" stroke-width="0.95"/>
    ${line(-2, 0, 2, 0, color, 1.45)}${line(-2, span, 2, span, color, 1.45)}</g>`;
}

export function entryDescription(b: Brief, floor: Level, hi: boolean) {
  const hall = floor.rooms.find((r) => r.kind === 'hall')!;
  const upper = hall.access !== 'front';
  if (upper)
    return hi
      ? 'सीढ़ी से साझा रास्ते में आएँ। इस मंज़िल पर सड़क से सीधा प्रवेश नहीं है।'
      : 'Enter the passage from the stairs. There is no direct street entrance on this floor.';
  const d = hi ? directions[b.road] : b.road;
  const separate = b.stairs === 'covered' || b.stairs === 'outside';
  const approach =
    b.front > 0
      ? hi
        ? `गेट से ${fmt(b.front)} फीट सीधे चलकर मुख्य दरवाज़े तक जाएँ।`
        : `The front door is ${fmt(b.front)} ft straight ahead of the gate.`
      : hi
        ? 'गेट और घर का दरवाज़ा एक ही जगह हैं।'
        : 'The gate and front door coincide.';
  const offset = fmt(hall.x + hall.w / 2);
  return (
    (hi
      ? `${d} की सड़क से घर की ओर देखें। गेट का बीच बाएँ कोने से ${offset} फीट पर है। `
      : `Facing the house from the ${d} road, the gate centre is ${offset} ft from the left corner. `) +
    approach +
    (separate ? (hi ? ' सीढ़ी का प्रवेश अलग है।' : ' The stairs have their own entrance.') : '')
  );
}

export function drawing(b: Brief, floor: Level, hi: boolean, selected = -1, furnished = true) {
  const scale = Math.min(322 / b.width, 506 / b.depth);
  const width = b.width * scale,
    depth = b.depth * scale;
  const x0 = (400 - width) / 2,
    y0 = 69,
    bottom = y0 + depth;
  const coords = floor.rooms.map((r) => ({
    x: x0 + r.x * scale,
    y: y0 + r.y * scale,
    w: r.w * scale,
    h: r.h * scale,
  }));
  const hallIndex = floor.rooms.findIndex((r) => r.kind === 'hall');
  const hall = coords[hallIndex];
  const upper = floor.rooms[hallIndex].access !== 'front';
  const height = bottom + (upper ? 56 : 89);
  const frontY = hall.y + hall.h;
  const north = (4 - bearings.indexOf(b.road)) * 45;
  const wall = Math.min(3.6, scale * 0.52);
  const board = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 ${height}">`,
    box(0, 0, 400, height, paper),
    `<circle cx="20" cy="24" r="13" fill="none" stroke="${fine}" stroke-width="0.8"/>`,
    turn(
      20,
      24,
      north,
      `<path d="M0 -15L6 9L0 5L-6 9Z" stroke="${ink}" fill="none"/><path d="M0 -15L0 5L-6 9Z" fill="${ink}"/>`,
    ),
    text(20, 50, 'N', 11),
    turn(x0, 24, 0, dimension(width, fmt(b.width) + ' ft', true)),
    turn(395, bottom, -90, dimension(depth, fmt(b.depth) + ' ft', true)),
    box(x0, y0, width, depth, upper ? '#f1eee6' : '#e6ede2', 1, fine),
  ];
  const walls: string[] = [],
    details: string[] = [],
    entries: string[] = [];
  const bays = [coords[0], hall, coords.find((c) => c.x > hall.x)!];
  for (const c of bays) board.push(turn(c.x, 54, 0, dimension(c.w, fmt(c.w / scale))));
  // Draw dimensions for both wings independently. Each row is bounded by
  // wall centrelines, so the displayed lengths include wall space.
  floor.rooms.forEach((r, i) => {
    const { x, y, w, h } = coords[i];
    const cx = x + w / 2,
      cy = y + h / 2,
      left = x < hall.x,
      main = r.kind === 'hall';
    const reserve = r.kind === 'staircase' && b.stairs === 'future';
    const paving = r.kind === 'parking' || (r.kind === 'staircase' && b.stairs === 'outside');
    const fill =
      selected === i
        ? '#fbe0a9'
        : main
          ? '#f5ebd6'
          : paving
            ? '#ecefe9'
            : r.kind === 'toilet'
              ? '#eff4f1'
              : paper;
    board.push(box(x, y, w, h, fill));
    if (!main) {
      board.push(turn(left ? 29 : 376, y + h, -90, dimension(h, fmt(r.h))));
      if ((r.kind === 'toilet' || r.kind === 'kitchen' || paving) && furnished) {
        const tile = Math.max(9, scale * 1.45);
        for (let a = tile; a < w; a += tile) board.push(line(x + a, y, x + a, y + h, '#d7dfd9', 0.55));
        for (let a = tile; a < h; a += tile) board.push(line(x, y + a, x + w, y + a, '#d7dfd9', 0.55));
      }
    }
    walls.push(box(x, y, w, h, 'none', wall));
    if (main) {
      const len = Math.min(h * 0.43, 88);
      details.push(
        turn(
          cx,
          cy,
          -90,
          text(0, 3, (hi ? 'रास्ता' : 'HALL') + ' · 4 ft', Math.min(w * 0.5, len / 6, 11), fine),
        ),
      );
      if (!upper) {
        details.push(
          line(cx, frontY - 4 * scale, cx, cy + len / 2, gate, 1.6),
          `<path d="M${cx - 3} ${cy + len / 2 + 6}l3 -6 3 6" stroke="${gate}" stroke-width="1.7" fill="none"/>`,
        );
      }
    } else {
      const fs = Math.min(13.3, w * 0.145, h * 0.218);
      const label = roomLabel(b, r, hi);
      const labelBlock = fs * 2.45;
      const hasSymbol = furnished && !reserve && h - labelBlock > 12;
      const labelY = hasSymbol ? y + h - labelBlock / 2 - 3 : cy;
      const inset = r.access === 'front' && r.kind === 'staircase' ? 0.78 : 0.89;
      if (hasSymbol) {
        const space = w * inset - (r.access === 'front' ? 0 : scale * 2.6);
        board.push(
          furniture(
            r.kind,
            r.access === 'front' ? cx - space / 2 : left ? x + 4 : x + w - space - 4,
            y + 4,
            space,
            h - labelBlock - 10,
            !left,
          ),
        );
      }
      if (fs >= 5) {
        details.push(text(cx, labelY - 1, label, fs), text(cx, labelY + fs, sizeText(r), fs * 0.88, fine, 500));
      } else details.push(text(cx, cy + 3, String(i + 1), Math.min(h * 0.6, 12)));
      // Window symbols only on a side with clear space outside the wall.
      const clearance = left ? x - x0 : x0 + width - x - w;
      if (!paving && !reserve && r.kind !== 'staircase' && clearance > 0.01) {
        const windowX = left ? x : x + w,
          span = Math.min(h * 0.42, scale * 4);
        details.push(
          box(windowX - wall / 2, cy - span / 2, wall, span, paper, 0.85),
          line(windowX, cy - span / 2, windowX, cy + span / 2, green, 0.8),
        );
      }
    }
    if (r.access === 'left' || r.access === 'right') {
      const opening = Math.min(2.8 * scale, h * 0.44);
      const doorX = r.access === 'left' ? x : x + w;
      const hingeY = y + Math.min(scale * 0.8, h * 0.12);
      details.push(door(doorX, hingeY, opening, r.access, upper && r.kind === 'staircase' ? gate : ink, fill));
      if (upper && r.kind === 'staircase') {
        const dy = hingeY + opening * 0.65;
        entries.push(
          turn(
            doorX,
            dy,
            left ? 0 : 180,
            `<path d="M-6 0H9M4 -4L9 0L4 4" fill="none" stroke="${gate}" stroke-width="2"/>`,
          ),
        );
      }
    }
    if (r.access === 'front') {
      const span = Math.min(w * 0.84, scale * (r.kind === 'parking' ? 8 : 3.1));
      const color = main ? gate : green;
      if (main) details.push(door(cx - span / 2, frontY, span, 'front', color, fill));
      else details.push(line(cx - span / 2, frontY, cx + span / 2, frontY, fill, 5));
      if (b.front > 0)
        entries.push(
          box(cx - span / 2, frontY + 1, span, Math.max(0, bottom - frontY - 1), main ? '#f5e0c3' : '#f0eee5'),
        );
      const target = main ? 200 : left ? 65 : 335;
      const title = main
        ? hi
          ? 'मुख्य गेट'
          : 'MAIN GATE'
        : r.kind === 'parking'
          ? hi
            ? 'कार गेट'
            : 'CAR GATE'
          : hi
            ? 'सीढ़ी प्रवेश'
            : 'STAIR ENTRY';
      const rw = main ? 122 : 106;
      entries.push(
        line(cx - span / 2, bottom, cx + span / 2, bottom, color, 3.4),
        box(cx - span / 2 - 2, bottom - 2, 4, 5, color),
        box(cx + span / 2 - 2, bottom - 2, 4, 5, color),
        `<path d="M${target} ${bottom + 24} L${cx} ${bottom + 11} V${bottom + 3}m-4 5l4 -5 4 5" stroke="${color}" stroke-width="${main ? 2.4 : 1.6}" fill="none"/>`,
        `<rect x="${target - rw / 2}" y="${bottom + 22}" rx="5" width="${rw}" height="25" fill="${main ? color : '#e4eeeb'}"/>`,
        text(target, bottom + 39, title, main ? 14 : 12, main ? '#ffffff' : color, 700),
      );
    }
  });

  const road = hi ? `सड़क  ·  ${directions[b.road]}` : `ROAD  ·  ${b.road}`;
  const base = height - 24;
  entries.push(line(16, base - 12, 384, base - 12, fine, 0.7), line(16, base + 12, 384, base + 12, fine, 0.7));
  for (let x = 21; x < 118; x += 20)
    entries.push(line(x, base, x + 11, base, fine, 1), line(400 - x, base, 389 - x, base, fine, 1));
  entries.push(
    text(200, base + 4, upper ? (hi ? 'सीढ़ी से प्रवेश' : 'VIA STAIRS') : road, 13, upper ? gate : ink),
  );
  return { xml: board.concat(walls, details, entries, '</svg>').join(''), height, coords, hallIndex, upper };
}

export function planHtml(b: Brief, plan: Plan, hi: boolean, furnished = true) {
  const i = hi ? 1 : 0;
  const sheet = (floor: Level, upper: boolean) => {
    const title = upper ? (hi ? 'पहली मंज़िल' : 'First floor') : hi ? 'भूतल' : 'Ground floor';
    const rows = floor.rooms
      .map(
        (r, j) =>
          `<div><b>${String(j + 1).padStart(2, '0')} &nbsp; ${roomLabel(b, r, hi)}</b> · ${sizeText(r)} ft<br/>${describe(b, r, hi)}</div>`,
      )
      .join('');
    return `<section><header><span>SHREE YANTRA &nbsp; / &nbsp; ${hi ? 'वास्तु गृह योजना' : 'VASTU HOME PLANNER'}</span><span>A–0${upper ? 2 : 1}</span></header>
      <h1>${title} · ${priorities[plan.priority][i]}</h1>
      <p>${fmt(b.width)} × ${fmt(b.depth)} ft &nbsp; / &nbsp; ${fmt(b.width * b.depth)} ft² &nbsp; / &nbsp; ${stairsNames[b.stairs][i]}</p>
      <main><aside>${drawing(b, floor, hi, -1, furnished).xml}
      <p class="access"><b>${upper ? (hi ? 'ऊपर का प्रवेश' : 'UPPER ACCESS') : hi ? 'मुख्य गेट' : 'MAIN GATE'}</b><br/>${entryDescription(b, floor, hi)}</p>
      <p>${hi ? 'पारंपरिक दिशा से मेल' : 'Traditional direction matches'} · ${floor.match} / ${floor.count}</p></aside>
      <article>${rows}</article></main>
      <footer>${safety[i]}<br/>${hi ? 'स्केल पर नहीं। फर्नीचर, दरवाज़े, खिड़कियाँ और सीढ़ियाँ सांकेतिक हैं।' : 'Not to print scale. Furniture, doors, windows and stairs are illustrative.'}</footer></section>`;
  };
  return `<!doctype html><html lang="${hi ? 'hi' : 'en'}"><head><meta charset="utf-8">
    <style>@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font:14px/1.35 sans-serif;color:#243944;margin:0}
    section+section{page-break-before:always}header{display:flex;justify-content:space-between;border-bottom:2px solid #17504d;padding:0 0 7px;letter-spacing:1px;font-weight:bold;color:#17504d}
    .access{color:#933b1c;border-left:3px solid #a73e14;padding-left:9px;font-size:13px}
    h1{margin:8px 0;font-size:25px}main{display:flex;gap:16px}aside{width:56%}svg{width:100%;display:block}
    article{flex:1;font-size:12.5px}article div{padding:6px 0;border-bottom:1px solid #ddd}
    footer{margin-top:8px;padding:10px 0;border-top:1px solid #b67238;color:#76360d;font-size:13px;font-weight:bold}</style></head>
    <body>${sheet(plan.ground, false)}${plan.upper ? sheet(plan.upper, true) : ''}</body></html>`;
}
