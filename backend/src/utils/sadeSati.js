const eph = require('./localEphemeris');

const SIGN_HI = ['मेष', 'वृषभ', 'मिथुन', 'कर्क', 'सिंह', 'कन्या', 'तुला', 'वृश्चिक', 'धनु', 'मकर', 'कुंभ', 'मीन'];
const DAY = 86400000;
const yearCache = new Map();
function longitude(ms) {
  const date = new Date(ms);
  return eph.norm360(eph.bodyTropicalLon('Saturn', date) - eph.lahiriAyanamsa(date));
}
const signAt = ms => Math.floor(longitude(ms) / 30);

// Ingress times depend only on the ephemeris. Share them across all birth charts.
function ingresses(year) {
  if (yearCache.has(year)) return yearCache.get(year);
  const end = Date.UTC(year + 1, 0, 1);
  let t = Date.UTC(year, 0, 1);
  let lon = longitude(t);
  const changes = [];
  while (t < end) {
    // Saturn moves much less than 1 degree in three days. Near a cusp use
    // short steps to capture retrograde reversals, then refine the crossing.
    const nearCusp = Math.min(lon % 30, 30 - lon % 30) < 1;
    const next = Math.min(end, t + (nearCusp ? DAY / 4 : 3 * DAY));
    const nextLon = longitude(next);
    const sign = Math.floor(lon / 30);
    const nextSign = Math.floor(nextLon / 30);
    if (sign !== nextSign) {
      let lo = t, hi = next;
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if (signAt(mid) === sign) lo = mid;
        else hi = mid;
      }
      changes.push({ at: hi, sign: nextSign });
    }
    t = next;
    lon = nextLon;
  }
  if (yearCache.size >= 120) yearCache.delete(yearCache.keys().next().value);
  yearCache.set(year, changes);
  return changes;
}

// Keep separate intervals for departures and retrograde returns in one cycle.
function cycles(changes, matches) {
  const groups = [];
  let previous = null;
  for (let i = 0; i + 1 < changes.length; i++) {
    if (!matches(changes[i].sign)) continue;
    const start = changes[i].at, end = changes[i + 1].at;
    if (previous?.end === start) previous.end = end;
    else {
      if (!previous || start - previous.end > 365 * DAY) groups.push([]);
      previous = { start, end };
      groups.at(-1).push(previous);
    }
  }
  return groups;
}

function windows(groups, now) {
  const ongoing = groups.find(g => g[0].start <= now && now < g.at(-1).end);
  const active = ongoing?.some(s => s.start <= now && now < s.end);
  const upcoming = groups.find(g => g[0].start > now);
  function format(segments) {
    if (!segments) return null;
    const a = new Date(segments[0].start), b = new Date(segments.at(-1).end);
    const month = (d, lang) => d.toLocaleDateString(lang, { month: 'short', year: 'numeric', timeZone: 'UTC' });
    return { start: month(a, 'en-US'), end: month(b, 'en-US'), startHi: month(a, 'hi-IN'), endHi: month(b, 'hi-IN'),
      startYear: a.getUTCFullYear(), endYear: b.getUTCFullYear(), segments };
  }
  return { current: active ? format(ongoing) : null, next: format(ongoing && !active ? ongoing.filter(s => s.start > now) : upcoming) };
}

function sadeSatiTimeline(moonSign, now = new Date()) {
  const moon = eph.SIGNS.indexOf(moonSign);
  if (moon < 0) return null;
  const year = now.getUTCFullYear();
  const sat = signAt(+now);
  const house = sign => (sign - moon + 12) % 12 + 1;
  const ss = sign => [12, 1, 2].includes(house(sign));
  const dh = sign => [4, 8].includes(house(sign));
  const changes = [];
  for (let y = year - 10; y <= year + 39; y++) changes.push(...ingresses(y));
  const sade = windows(cycles(changes, ss), +now);
  const dhaiyaWindows = windows(cycles(changes, dh), +now);
  const phases = { 12: ['Rising phase (1st)', 'आरंभिक चरण'], 1: ['Peak phase (2nd)', 'शिखर चरण'], 2: ['Setting phase (3rd)', 'अंतिम चरण'] };
  const phase = phases[house(sat)];
  return { active: ss(sat), dhaiya: dh(sat), phase: phase ? { en: phase[0], hi: phase[1] } : null,
    natalMoonSign: moonSign, natalMoonSignHi: SIGN_HI[moon], saturnSignNow: eph.SIGNS[sat], saturnSignNowHi: SIGN_HI[sat],
    houseFromMoon: house(sat), ...sade, dhaiyaWindows };
}

module.exports = { sadeSatiTimeline };
