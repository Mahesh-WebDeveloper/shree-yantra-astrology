import { patrikaReport, type Entry } from './patrikaReport';
// Builds a Vedic-themed Janam Patri (जन्म पत्रिका) HTML for expo-print → PDF.
// Pure string builder — fed by kundli + vedic-reading + name-suggestions + life-timeline data.
import { KundliResponse, VedicReadingResponse, NameSuggestionsResponse, LifeTimelineResponse, RemediesResponse, GocharResponse, VargaResponse, TransitForecastResponse, ApiPlanet } from './api';

export interface JanamPatriData {
  person: { name?: string; gender?: string; dob: string; tob: string; place: string; timezone?:string; lang?: 'en' | 'hi'; chartStyle?: 'north' | 'south' | 'east' };
  kundli?: KundliResponse | null;
  reading?: VedicReadingResponse | null;
  names?: NameSuggestionsResponse | null;
  timeline?: LifeTimelineResponse | null;
  remedies?: RemediesResponse | null;
  gochar?: GocharResponse | null;
  varga?: VargaResponse | null;
  transitForecast?: TransitForecastResponse | null;
}

const esc = (s: any) => String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] as string));


const PLANET_ABBR: Record<string, string> = { Sun: 'Su', Moon: 'Mo', Mars: 'Ma', Mercury: 'Me', Jupiter: 'Ju', Venus: 'Ve', Saturn: 'Sa', Rahu: 'Ra', Ketu: 'Ke' };
const PLANET_ABBR_HI: Record<string, string> = { Sun: 'सू', Moon: 'चं', Mars: 'मं', Mercury: 'बु', Jupiter: 'गु', Venus: 'शु', Saturn: 'श', Rahu: 'रा', Ketu: 'के' };
const SIGN_LIST = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const HPOS: Record<number, [number, number]> = {
  1: [100, 40], 2: [52, 24], 3: [26, 54], 4: [54, 100], 5: [26, 150], 6: [52, 176],
  7: [100, 150], 8: [148, 176], 9: [174, 150], 10: [148, 100], 11: [174, 54], 12: [148, 24],
};

const planetAbbr = (p: string, hi: boolean) => (hi ? PLANET_ABBR_HI[p] : PLANET_ABBR[p]) || p.slice(0, 2);
// SVG chart string for any style (north/south/east) — for the PDF
function svgChart(title: string, planets: ApiPlanet[], ascendant: string | null | undefined, hi = false): string {
  const byHouse: Record<number, string[]> = {};
  (planets || []).forEach((p) => {
    const si = SIGN_LIST.indexOf(p.sign || '');
    const asc = SIGN_LIST.indexOf(ascendant || ''); const h = asc >= 0 && si >= 0 ? (si - asc + 12) % 12 + 1 : 0; if (h) (byHouse[Number(h)] = byHouse[Number(h)] || []).push(planetAbbr(p.planet, hi));
  });
  const lag = ascendant != null ? SIGN_LIST.indexOf(ascendant) : -1;

  const T = (x: number, y: number, t: string, sz = 8, col = '#7a1f1f', w = '700') => `<text x="${x}" y="${y}" font-size="${sz}" fill="${col}" font-weight="${w}" text-anchor="middle" font-family="Georgia,serif">${esc(t)}</text>`;
  const toks = (arr: string[], x: number, y: number) => (arr || []).map((a, i) => T(x + ((i % 2) * 16 - (arr.length > 1 ? 8 : 0)), y + 9 + Math.floor(i / 2) * 8, a, 7.5, '#1f4ea1')).join('');
  let body = '';
    body += `<rect x="10" y="10" width="180" height="180" fill="none" stroke="#7a1f1f" stroke-width="1.4"/>
      <line x1="10" y1="10" x2="190" y2="190" stroke="#c9a64a"/><line x1="190" y1="10" x2="10" y2="190" stroke="#c9a64a"/>
      <line x1="100" y1="10" x2="190" y2="100" stroke="#c9a64a"/><line x1="190" y1="100" x2="100" y2="190" stroke="#c9a64a"/>
      <line x1="100" y1="190" x2="10" y2="100" stroke="#c9a64a"/><line x1="10" y1="100" x2="100" y2="10" stroke="#c9a64a"/>`;
    for (let h = 1; h <= 12; h++) {
      const [x, y] = HPOS[h];
      const rashi = lag >= 0 ? ((lag + h - 1) % 12) + 1 : h; body += T(x, y, String(rashi), 9, '#b07a16'); body += toks(byHouse[h] || [], x, y);
    }
  return `<div class="chartbox"><div class="ctitle">${esc(title)}</div><svg viewBox="0 0 200 200" width="215" height="215">${body}</svg></div>`;
}
export function buildJanamPatriHtml(d: JanamPatriData): string {
  const r = patrikaReport(d);
  const rows = (entries: Entry[]) => '<dl>'+entries.map(x => `<div class="row"><dt>${esc(x.label)}</dt><dd>${esc(x.value)}</dd></div>`).join('')+'</dl>';
  const charts = ['D1','D9'].map(code => r.charts.find(c=>c.code===code)).filter(c=>!!c)
    .map(c=>svgChart(r.hi ? c.nameHi || c.code : c.name,c.planets,c.ascendantSign,r.hi)).join('');
  return `<!doctype html><html lang="${r.hi?'hi':'en'}"><meta charset="utf-8"><style>
  @page{size:A4;margin:17mm 14mm;@top-center{content:"॥ श्री गणेशाय नमः ॥";color:#795a27}@bottom-left{content:"श्री यंत्र ज्योतिष";color:#795a27}@bottom-right{content:counter(page);color:#795a27}}
  *{box-sizing:border-box}body{margin:0;color:#39271c;background:#FCF8EE;font:11pt/1.55 "Noto Sans Devanagari","Nirmala UI",sans-serif}
  body:before{content:"";position:fixed;inset:0;border:4px double #C6972C;pointer-events:none}main{padding:5mm 6mm}header{text-align:center;border-bottom:1px solid #C6972C;padding:5mm 0 3mm;background:#f7ecd4}h1,h2,h3,dt{color:#5C1616}
  h1{margin:2mm}h2,h3{break-after:avoid}h2{border-bottom:1px solid #C6972C;padding-bottom:2mm}
  dl{margin:0}.row{break-inside:avoid;page-break-inside:avoid;border-bottom:1px solid #e7d9bd;padding:1.6mm 0;display:flex;gap:4mm}
  dt{width:36%;font-weight:bold}dd{margin:0;flex:1;white-space:pre-line;overflow-wrap:anywhere}
  .birth{display:grid;grid-template-columns:1fr 1fr;gap:0 5mm}.birth .row{display:block}.birth dt{width:auto;font-size:9pt;color:#795a27}.seal{text-align:center;color:#5C1616;background:#f5e7c7;padding:2mm}.seal b{font-size:20pt}.charts{display:flex;justify-content:space-evenly;break-inside:avoid}.chartbox{text-align:center}.ctitle{font-weight:bold;color:#5C1616}
  </style><body><main><header>॥ श्री गणेशाय नमः ॥<h1>${r.hi?'वैदिक जन्म पत्रिका':'Vedic Birth Report'}</h1><b>${esc(d.person.name)}</b><div style="font-size:9pt">${esc(r.note)}</div></header>
  <div class="birth">${rows(r.meta).replace(/^<dl>|<\/dl>$/g,'')}</div><div class="seal"><b>${esc(r.syllable)}</b>　·　${esc(r.star)}</div><p>${esc(r.summary)}</p>${r.groups.map((g,i)=>`<h2>${esc(g.title)}</h2>${i===2?'<div class="charts">'+charts+'</div>':''}${rows(g.rows)}${i===0?'<h3>'+r.exactTitle+'</h3>'+rows(r.exact)+'<h3>'+r.otherTitle+'</h3>'+rows(r.other):''}`).join('')}
  </main></body></html>`;
}
