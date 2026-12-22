import data from '../data/homeClimate.json';
import { fmt, planHtml } from './homePlanDrawing';
import { wallSegments } from './walkthrough';
import { bearings } from './homePlanner';
import type { Brief, Plan } from './homePlanner';

// NASA POWER point climatology 2001–2025 MERRA-2, city centre grid cells.
// https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=T2M,RH2M,PRECTOTCORR&community=AG&longitude=73.02&latitude=26.24&format=JSON
export type City = keyof typeof data;
export const cities = Object.keys(data) as City[];
export function climate(city: City, b: Brief, hi: boolean) {
  const { T2M, RH2M, PRECTOTCORR } = data[city];
  const months = hi
    ? 'जनवरी फ़रवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर'.split(' ')
    : 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const peak = Math.max(...T2M),
    wet = Math.max(...PRECTOTCORR);
  const west = ['right', 'front right', 'front', 'front left', 'left', 'rear left', 'rear', 'rear right'];
  const westHi = ['दाईं', 'सामने दाईं', 'सामने', 'सामने बाईं', 'बाईं', 'पीछे बाईं', 'पीछे', 'पीछे दाईं'];
  // West is right when the road faces north (viewer looking south).
  const idx = (8 - bearings.indexOf(b.road)) % 8;
  const h = Math.max(...RH2M);
  return hi
    ? [
        `सबसे गर्म महीना ${months[T2M.indexOf(peak)]} · औसत ${fmt(peak)} °C`,
        `सर्वाधिक वर्षा ${months[PRECTOTCORR.indexOf(wet)]} · औसत ${fmt(wet)} मिमी/दिन`,
        `सबसे नम महीना ${months[RH2M.indexOf(h)]} · सापेक्ष नमी ${fmt(h)}%`,
        `सड़क से देखते समय पश्चिम ${westHi[idx]} है। दोपहर की धूप के लिए इस ओर छाया की जाँच करें।`,
        h >= 70
          ? 'नमी के मौसम में हवा का आर-पार प्रवाह और जल निकासी पर चर्चा करें।'
          : 'गर्मी में छत की छाया और हवा के प्रवाह पर चर्चा करें।',
      ]
    : [
        `Warmest month · ${months[T2M.indexOf(peak)]} · mean ${fmt(peak)} °C`,
        `Wettest month · ${months[PRECTOTCORR.indexOf(wet)]} · mean ${fmt(wet)} mm/day`,
        `Most humid · ${months[RH2M.indexOf(h)]} · mean RH ${fmt(h)}%`,
        `From the street, west is towards the ${west[idx]}. Check afternoon shading there.`,
        h >= 70
          ? 'Review cross ventilation and drainage for humid months.'
          : 'Discuss roof shading and air movement during hot months.',
      ];
}
export function estimate(plan: Plan, rate: string, allowance: string) {
  const area = plan.ground.area + (plan.upper?.area ?? 0);
  if (
    !/^\d+(\.\d{1,2})?$/.test(rate) ||
    +rate <= 0 ||
    +rate > 1000000 ||
    !/^\d{1,3}$/.test(allowance) ||
    +allowance > 100
  )
    return null;
  const base = area * Number(rate);
  return { base: Math.round(base), total: Math.round(base * (1 + Number(allowance) / 100)), area };
}
export function handoff(
  b: Brief,
  p: Plan,
  hi: boolean,
  city: City | null,
  rate: string,
  extra: string,
  furnished: boolean,
) {
  const price = estimate(p, rate, extra);
  const l = (en: string, hindi: string) => (hi ? hindi : en);
  const lines = [
    l(
      'Survey, bearings, access, boundaries and local approvals',
      'सर्वेक्षण, दिशाएँ, प्रवेश, सीमाएँ और स्थानीय स्वीकृतियाँ',
    ),
    l(
      'Permitted area, setbacks, heights, daylight and ventilation',
      'अनुमत क्षेत्र, खुली जगह, ऊँचाई, रोशनी और हवा',
    ),
    l(
      'Soil, foundation, loads, seismic design and future storeys',
      'मिट्टी, नींव, भार, भूकंपरोधी डिज़ाइन और भविष्य की मंज़िलें',
    ),
    l(
      'Stair headroom, landings, accessible routes and fire exits',
      'सीढ़ी की ऊँचाई, लैंडिंग, सुलभ रास्ते और आपात निकास',
    ),
    l('Water supply, wastewater, power, drainage and service routes', 'जल आपूर्ति, सीवेज, बिजली और जल निकासी'),
    l(
      'Signed structural drawings, quantities and cost quotation',
      'हस्ताक्षरित स्ट्रक्चरल ड्रॉइंग, मात्रा और लागत प्रस्ताव',
    ),
  ];
  const title = l('For architect review · Pending', 'आर्किटेक्ट समीक्षा के लिए · लंबित');
  const html = `<section><header>SHREE YANTRA · ${title}</header>
 <h1>${l('Design brief', 'डिज़ाइन विवरण')}</h1>
 <p>${b.width} × ${b.depth} ft · ${b.road} · ${p.upper ? 'G + 1' : 'G'} · ${b.use === 'rental' ? l('Separate tenant access', 'किरायेदार का अलग प्रवेश') : l('Family', 'परिवार')}</p>
 <p>${l('Space left open, front / rear / left / right', 'खुली जगह, सामने / पीछे / बाएँ / दाएँ')} · ${[b.front, b.rear, b.left, b.right].join(' / ')} ft</p>
 <p>${fmt(p.ground.area)} ft² ${p.upper ? '+ ' + fmt(p.upper.area) + ' ft²' : ''} · ${l('Indicative covered zones', 'अनुमानित ढका क्षेत्र')}</p>
 ${price ? `<p>₹${Number(rate)}/ft² × ${fmt(price.area)} ft² ≈ ₹${price.base} · + ${Number(extra)}% ≈ ₹${price.total}</p>` : ''}
 <p>${l('Excludes land, approvals, parking, open stairs and unpriced items. Obtain a site quote.', 'जमीन, स्वीकृति, पार्किंग, खुली सीढ़ी और अतिरिक्त मदें शामिल नहीं हैं। साइट का कोटेशन लें।')}</p>
 ${city ? `<h3>${city} · NASA POWER 2001–2025</h3>${climate(city, b, hi).join('<br>')}` : ''}
 <h3>${l('Checks outstanding', 'जाँच बाकी है')}</h3>
 ${lines.map((s) => '<p>□ &nbsp;' + s + '</p>').join('')}
 <p>${l('Site and revision', 'साइट और संशोधन')} __________________________________________</p>
 <p>${l('Reviewer, registration and date', 'समीक्षक, पंजीकरण और दिनांक')} __________________________________</p>
 <footer>${l('UNVERIFIED CONCEPT. Do not build from these sheets. Separate professional drawings and approvals required.', 'असत्यापित प्रारूप। इससे निर्माण न करें। अलग पेशेवर ड्रॉइंग और स्वीकृति आवश्यक है।')}</footer></section>`;
  return planHtml(b, p, hi, furnished).replace('</body>', html + '</body>');
}

// R12 interchange. One model unit = one foot. Storeys laid out side by side.
export function cad(b: Brief, p: Plan) {
  const lines: (number | string)[] = [0, 'SECTION', 2, 'ENTITIES'];
  function label(x: number, y: number, s: string) {
    lines.push(0, 'TEXT', 8, 'NOTES', 10, x, 20, y, 40, 0.52, 1, s);
  }
  for (const [j, f] of [p.ground, p.upper].entries()) {
    if (!f) continue;
    const off = j * (b.width + 15);
    label(off, b.depth + 2, (j ? 'UPPER' : 'GROUND') + ' / CONCEPT ONLY / FEET / NOT FOR CONSTRUCTION');
    for (const [x, y, X, Y] of wallSegments(f))
      lines.push(0, 'LINE', 8, 'WALLS_' + j, 10, off + x, 20, b.depth - y, 11, off + X, 21, b.depth - Y);
    for (const r of f.rooms)
      if (r.kind !== 'hall')
        label(off + r.x + 1, b.depth - r.y - r.h / 2, r.kind + ' ' + fmt(r.w) + 'x' + fmt(r.h));
    if (!j) label(off + 1, -2, 'ROAD ' + b.road);
  }
  return [...lines, 0, 'ENDSEC', 0, 'EOF', ''].join('\r\n');
}
