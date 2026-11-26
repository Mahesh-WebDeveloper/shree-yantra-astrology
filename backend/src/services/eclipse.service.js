const Astronomy = require('astronomy-engine');
const lookupTimeZone = require('@photostructure/tz-lookup');

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const RADIUS_KM = { Sun: 695700, Moon: 1737.4 };

function aboveHorizon(body, observer, ms) {
  const time = new Date(ms);
  const equator = Astronomy.Equator(body, time, observer, true, true);
  const center = Astronomy.Horizon(time, observer, equator.ra, equator.dec, 'normal').altitude;
  const radius = Math.asin(RADIUS_KM[body] / (equator.dist * Astronomy.KM_PER_AU)) * 180 / Math.PI;
  return center + radius > 0;
}

function visiblePhases(body, observer, start, peak, end) {
  const crossings = [start, end];
  const duration = (end - start) / DAY;
  for (const direction of [1, -1]) {
    const crossing = Astronomy.SearchRiseSet(body, observer, direction, new Date(start), duration)?.date.getTime();
    if (crossing > start && crossing < end) crossings.push(crossing);
  }
  crossings.sort((a, b) => a - b);

  const windows = [];
  for (let i = 1; i < crossings.length; i++) {
    const a = crossings[i - 1];
    const b = crossings[i];
    if (b > a && aboveHorizon(body, observer, (a + b) / 2)) windows.push([a, b]);
  }
  if (!windows.length) return null;
  const localPeak = windows.reduce((best, [a, b]) => {
    const candidate = Math.max(a, Math.min(b, peak));
    return Math.abs(candidate - peak) < Math.abs(best - peak) ? candidate : best;
  }, windows[0][0]);

  return { start: windows[0][0], maximum: localPeak, end: windows.at(-1)[1], windows };
}

function localSolar(global, observer) {
  const globalPeak = global.peak.date.getTime();
  // The next eclipse visible here may be a different eclipse months or years later.
  const local = Astronomy.SearchLocalSolarEclipse(new Date(globalPeak - DAY), observer);
  const peak = local.peak.time.date.getTime();
  if (Math.abs(peak - globalPeak) > 8 * HOUR) return { phases: null, localKind: null };
  const phases = visiblePhases('Sun', observer, local.partial_begin.time.date.getTime(),
    peak, local.partial_end.time.date.getTime());
  if (!phases) return { phases: null, localKind: null };
  const centralStart = local.total_begin?.time.date.getTime();
  const centralEnd = local.total_end?.time.date.getTime();
  const centralVisible = phases.windows.some(([start, end]) => centralStart < end && centralEnd > start);
  return { phases, localKind: centralVisible ? local.kind : 'partial' };
}

function localLunar(event, observer) {
  const peak = event.peak.date.getTime();
  const penumbral = visiblePhases('Moon', observer, peak - event.sd_penum * MINUTE, peak, peak + event.sd_penum * MINUTE);
  if (!penumbral) return { phases: null, localKind: null };
  const umbral = event.sd_partial > 0 && visiblePhases('Moon', observer,
    peak - event.sd_partial * MINUTE, peak, peak + event.sd_partial * MINUTE);
  if (!umbral) return { phases: penumbral, localKind: 'penumbral' };
  const totalVisible = event.sd_total > 0 && umbral.windows.some(([start, end]) =>
    peak - event.sd_total * MINUTE < end && peak + event.sd_total * MINUTE > start);
  return { phases: umbral, localKind: totalVisible ? 'total' : 'partial' };
}

function localClock(timeZone) {
  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    second: '2-digit', hourCycle: 'h23', timeZoneName: 'short',
  });
  return (ms) => {
    const value = new Date(ms);
    const parts = Object.fromEntries(format.formatToParts(value).map(({ type, value: part }) => [type, part]));
    return {
      utc: value.toISOString(), date: `${parts.year}-${parts.month}-${parts.day}`,
      time: `${parts.hour}:${parts.minute}:${parts.second}`, zone: parts.timeZoneName,
    };
  };
}

let cachedGlobal;
function nextGlobal(now) {
  if (cachedGlobal && now >= cachedGlobal.from && now < cachedGlobal.until) return cachedGlobal;
  let solar = Astronomy.SearchGlobalSolarEclipse(now);
  let lunar = Astronomy.SearchLunarEclipse(now);
  if (solar.peak.date < now) solar = Astronomy.NextGlobalSolarEclipse(solar.peak);
  if (lunar.peak.date < now) lunar = Astronomy.NextLunarEclipse(lunar.peak);
  cachedGlobal = { from: now, until: Math.min(solar.peak.date, lunar.peak.date), solar, lunar };
  return cachedGlobal;
}

function upcomingEclipses({ lat, lng }, now = new Date()) {
  const observer = new Astronomy.Observer(lat, lng, 0);
  const timeZone = lookupTimeZone(lat, lng);
  const clock = localClock(timeZone);
  const { solar, lunar } = nextGlobal(now);

  function event(type, global, local) {
    const { phases, localKind } = local;
    const globalMaximum = clock(global.peak.date.getTime());
    const contacts = phases ? {
      start: clock(phases.start), maximum: clock(phases.maximum), end: clock(phases.end),
    } : null;
    const sutak = contacts && localKind !== 'penumbral' ? {
      start: clock(phases.start - (type === 'solar' ? 12 : 9) * HOUR), end: contacts.end,
    } : null;
    return {
      type, globalKind: global.kind, localKind, visible: !!contacts,
      date: contacts?.start.date || globalMaximum.date, globalMaximum, contacts, sutak,
    };
  }

  return {
    timeZone,
    solar: event('solar', solar, localSolar(solar, observer)),
    lunar: event('lunar', lunar, localLunar(lunar, observer)),
  };
}

module.exports = { upcomingEclipses };
