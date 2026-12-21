// Local Lahiri is primary. VedAstro supplies backup calculations and optional verification.
const { computeTraditionalPhala } = require('../utils/traditionalPhala');
const env = require('../config/env');
const Settings = require('../models/Settings');
const Kundli = require('../models/Kundli');
const { resolveLocation } = require('./location.service');
const eph = require('../utils/localEphemeris');
const { computePanchak } = require('./panchak.service');
const { observancesForDate, masaFor } = require('./observance.service');
const { decorateObservance } = require('./festival.service');
const { computeVimshottari } = require('../utils/vimshottari');
const { fetchT } = require('../utils/httpFetch');
const singleFlight = require('../utils/singleFlight')();

const PLANETS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
const SIGN_ORDER = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const SIGN_INDEX = SIGN_ORDER.reduce((acc, sign, i) => { acc[sign] = i; return acc; }, {});
const LAHIRI_CHECK_DEGREES = 0.1;
const isLahiri = ayan => String(ayan).trim().toUpperCase() === 'LAHIRI';
const chartUnavailable = () => Object.assign(new Error('Birth chart could not be verified'), { status: 503 });

function agreesWithLocal(sign, longitude, reference) {
  if (!reference || longitude == null || longitude === '') return false;
  const degrees = Number(longitude);
  return sign === reference.sign && Number.isFinite(degrees) && degrees >= 0 && degrees < 360
    && Math.floor(degrees / 30) === SIGN_INDEX[sign]
    && Math.abs(eph.norm360(degrees - reference.nirayanaLongitude + 180) - 180) <= LAHIRI_CHECK_DEGREES;
}

function unreliablePlanets(planets = []) {
  const unreliable = new Set();
  const byLongitude = new Map();
  const longitudeByName = new Map();

  for (const name of PLANETS) {
    const planet = planets.find((entry) => entry?.planet === name);
    const value = planet?.nirayanaLongitude;
    const longitude = value == null || value === '' ? NaN : Number(value);
    if (!planet || planet.error || !Object.hasOwn(SIGN_INDEX, planet.sign)
      || !Number.isFinite(longitude) || longitude < 0 || longitude >= 360
      || Math.floor(longitude / 30) !== SIGN_INDEX[planet.sign]) {
      unreliable.add(name);
      continue;
    }
    longitudeByName.set(name, longitude);
    const names = byLongitude.get(longitude) || [];
    names.push(name);
    byLongitude.set(longitude, names);
  }

  // The provider has returned the exact same longitude for different planets.
  // Planets may share a rashi, so check longitudes rather than counting signs.
  for (const names of byLongitude.values()) {
    if (names.length > 1) names.forEach((name) => unreliable.add(name));
  }

  const rahu = longitudeByName.get('Rahu');
  const ketu = longitudeByName.get('Ketu');
  // Recompute the nodes together if either is unavailable or the axis is invalid.
  if (unreliable.has('Rahu') || unreliable.has('Ketu')
    || Math.abs(Math.abs(rahu - ketu) - 180) > 0.05) {
    unreliable.add('Rahu');
    unreliable.add('Ketu');
  }
  return unreliable;
}

function isUsableKundli(data, ayan) {
  if (!Array.isArray(data?.planets) || !Object.hasOwn(SIGN_INDEX, data.ascendant)
      || unreliablePlanets(data.planets).size) return false;
  return !isLahiri(ayan) || (data.verification === 'cross-checked'
    && data.moonSign === data.planets.find(p => p.planet === 'Moon').sign
    && data.planets.every(p => p.house === houseFromSigns(p.sign, SIGN_INDEX[data.ascendant])));
}

function houseFromSigns(sign, ascSignIdx) {
  const signIdx = SIGN_INDEX[sign];
  return ascSignIdx != null && signIdx != null
    ? `House${((signIdx - ascSignIdx + 12) % 12) + 1}`
    : null;
}

// Preserve the existing API shape for locally computed positions.
// (sign/longitude/nakshatra/retro local; navamsa D9; combust Sun-sep se.)
const COMBUST_ORB = { Moon: 12, Mars: 17, Mercury: 14, Jupiter: 11, Venus: 10, Saturn: 15 };
function buildLocalPlanet(lp, sunLon) {
  let isCombust = false;
  const orb = COMBUST_ORB[lp.planet];
  if (orb && sunLon != null) {
    const sep = Math.abs((((lp.nirayanaLongitude - sunLon) % 360) + 540) % 360 - 180); // 0..180
    isCombust = sep < orb;
  }
  return {
    planet: lp.planet,
    sign: lp.sign,
    degreeInSign: eph.dms(lp.nirayanaLongitude % 30),
    nirayanaLongitude: lp.nirayanaLongitude,
    nakshatra: { Name: lp.nakshatra, Pada: lp.pada },
    navamsaSign: eph.navamsaSign(lp.nirayanaLongitude),
    isRetrograde: lp.isRetrograde,
    isCombust,
    source: 'local',
  };
}

// ── Insight ke liye classical data (sign traits + planet strengths) ──
const SIGN_TRAIT = {
  Aries: 'bold and pioneering', Taurus: 'steady and grounded', Gemini: 'curious and communicative',
  Cancer: 'nurturing and intuitive', Leo: 'confident and warm', Virgo: 'analytical and precise',
  Libra: 'balanced and diplomatic', Scorpio: 'intense and transformative', Sagittarius: 'optimistic and philosophical',
  Capricorn: 'disciplined and ambitious', Aquarius: 'independent and visionary', Pisces: 'compassionate and imaginative',
};
const EXALT = { Sun: 'Aries', Moon: 'Taurus', Mars: 'Capricorn', Mercury: 'Virgo', Jupiter: 'Cancer', Venus: 'Pisces', Saturn: 'Libra' };
const DEBIL = { Sun: 'Libra', Moon: 'Scorpio', Mars: 'Cancer', Mercury: 'Pisces', Jupiter: 'Capricorn', Venus: 'Virgo', Saturn: 'Aries' };
const OWN = {
  Sun: ['Leo'], Moon: ['Cancer'], Mars: ['Aries', 'Scorpio'], Mercury: ['Gemini', 'Virgo'],
  Jupiter: ['Sagittarius', 'Pisces'], Venus: ['Taurus', 'Libra'], Saturn: ['Capricorn', 'Aquarius'],
};

// Derive insights from the accepted chart.
function computeInsights({ ascendant, moonSign, planets, yogas, doshas }) {
  const out = [];
  const byName = {};
  (planets || []).forEach((p) => { byName[p.planet] = p; });

  if (ascendant && SIGN_TRAIT[ascendant]) {
    out.push({ title: 'Lagna (Ascendant)', text: `${ascendant} rising — your outward nature is ${SIGN_TRAIT[ascendant]}.` });
  }
  if (moonSign && SIGN_TRAIT[moonSign]) {
    out.push({ title: 'Moon Sign (Rashi)', text: `Moon in ${moonSign} — your mind and emotions are ${SIGN_TRAIT[moonSign]}.` });
  }

  // strongest planet: exalted ya own sign me
  const strong = [];
  Object.keys(EXALT).forEach((pl) => {
    const sign = byName[pl] && byName[pl].sign;
    if (!sign) return;
    if (sign === EXALT[pl]) strong.push(`${pl} is exalted in ${sign}`);
    else if ((OWN[pl] || []).includes(sign)) strong.push(`${pl} is in its own sign ${sign}`);
  });
  if (strong.length) {
    out.push({ title: 'Key Strength', text: `${strong[0]} — a strong, supportive placement in your chart.` });
  } else {
    // koi debilitated ho to wo bhi useful insight
    const weak = Object.keys(DEBIL).find((pl) => byName[pl] && byName[pl].sign === DEBIL[pl]);
    if (weak) out.push({ title: 'Area to Strengthen', text: `${weak} is debilitated in ${DEBIL[weak]} — focus and remedies help here.` });
  }

  if (Array.isArray(yogas) && yogas.length) {
    const names = yogas.slice(0, 3).map(y => y.name).join(', ');
    out.push({ title: 'Chart Yogas', text: `${yogas.length} classical yoga${yogas.length > 1 ? 's' : ''} present (${names}).` });
  }

  if (Array.isArray(doshas)) {
    const present = doshas.filter((d) => d.present).map((d) => d.name);
    out.push({
      title: 'Dosha Check',
      text: present.length ? `${present.join(' & ')} present — see remedies.` : 'No major dosha (Mangal / Kaal Sarp) in your chart — clear.',
    });
  }
  return out;
}

// Rolling per-process budget for all free calls, including retries.
const freeRequests = [];
async function vedastroHeaders() {
  let tier = 'free';
  if (env.vedastro.apiKey) {
    tier = env.vedastro.tier;
    if (tier !== 'paid') {
      try { tier = (await Settings.getGlobal()).vedastroTier; } catch { tier = 'free'; }
    }
  }
  const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
  if (tier === 'paid') {
    headers['x-api-key'] = env.vedastro.apiKey;
  } else {
    const now = Date.now();
    while (freeRequests.length && freeRequests[0] <= now - 60000) freeRequests.shift();
    if (!vedastroHealthy() || freeRequests.length >= 20) {
      throw Object.assign(new Error('VedAstro free fallback temporarily unavailable'), { status: 503 });
    }
    freeRequests.push(now);
  }
  return { headers, tier };
}

// ── VedAstro circuit breaker ────────────────────────────────────────────────
let _vedastroCoolUntil = 0;
function vedastroHealthy() { return Date.now() >= _vedastroCoolUntil; }
function tripVedastro(ms = 60000) { _vedastroCoolUntil = Date.now() + ms; }
function clearVedastroCooldown() { _vedastroCoolUntil = 0; }

// generic POST caller — koi bhi VedAstro calculator
async function vedastroPost(path, body, timeoutMs = 8000) {
  const { headers } = await vedastroHeaders();
  const res = await fetchT(`${env.vedastro.baseUrl}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  }, timeoutMs).catch(error => { tripVedastro(); throw error; });
  if (!res.ok) {
    if (res.status === 429 || res.status >= 500) tripVedastro();
    const txt = await res.text().catch(() => '');
    const err = new Error(`VedAstro ${res.status}: ${txt.slice(0, 200)}`);
    err.status = res.status === 429 ? 429 : 502;
    throw err;
  }
  return res.json();
}

// ── geocoding (place name → coords), provider selected in location.service ──
// Bound long-lived workers' memory for arbitrary city/date requests.
function cacheResult(cache, key, value, capacity) {
  if (!cache.has(key) && cache.size >= capacity) cache.delete(cache.keys().next().value);
  cache.set(key, value);
}
const GEO_CACHE = new Map();
async function geocode(place) {
  const key = String(place).trim().toLowerCase();
  if (GEO_CACHE.has(key)) return GEO_CACHE.get(key);
  const item = await resolveLocation({ query: place, description: place, country: env.maps.defaultCountry });
  if (item?.lat == null || item?.lng == null) throw Object.assign(new Error(`Place nahi mila: ${place}`), { status: 404 });
  const geo = { lat: Number(item.lat), lng: Number(item.lng), name: item.description || place };
  cacheResult(GEO_CACHE, key, geo, 2048);
  return geo;
}

function parseDmsDegrees(value) {
  const nums = String(value || '').match(/-?\d+(?:\.\d+)?/g);
  if (!nums || !nums.length) return null;
  const deg = Number(nums[0]);
  const min = Number(nums[1] || 0);
  const sec = Number(nums[2] || 0);
  if (!Number.isFinite(deg) || !Number.isFinite(min) || !Number.isFinite(sec)) return null;
  return deg + (min / 60) + (sec / 3600);
}

function parseHouseRasiSign(value) {
  const text = String(value || '');
  const parts = text.split(':');
  const sign = (parts[0] || '').trim();
  const degreeInSign = parseDmsDegrees(parts.slice(1).join(':'));
  const signIdx = SIGN_INDEX[sign];
  return {
    sign: sign || null,
    degreeInSign,
    nirayanaLongitude: Object.hasOwn(SIGN_INDEX, sign) && degreeInSign != null && degreeInSign >= 0 && degreeInSign < 30
      ? (signIdx * 30) + degreeInSign : null,
  };
}

function birthInstant(dob, tob, tz) {
  if (!/^\d{2}-\d{2}-\d{4}$/.test(dob) || !/^\d{1,2}:[0-5]\d$/.test(tob)
      || !/^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(tz)) {
    throw Object.assign(new Error('Valid birth date, time and UTC offset required'), { status: 400 });
  }
  const day = dob.split('-').reverse().join('-');
  const instant = new Date(`${day}T${tob.padStart(5, '0')}:00${tz}`);
  if (!Number.isFinite(+instant) || new Date(+instant + eph.parseTzMin(tz) * 60000).toISOString().slice(0, 10) !== day) {
    throw Object.assign(new Error('Valid birth date and time required'), { status: 400 });
  }
  return instant;
}

async function readVedAstroSigns(method, location, stdTime, ayan) {
  const { headers } = await vedastroHeaders();
  const [time, date, offset] = stdTime.split(' ');
  const path = `/Calculate/${method}/Location/${location.Latitude},${location.Longitude}/Time/${time}/${date}/${encodeURIComponent(offset)}/Ayanamsa/${encodeURIComponent(ayan)}`;
  const response = await fetchT(`${env.vedastro.baseUrl}${path}`, { headers }, 3500)
    .catch(error => { tripVedastro(); throw error; });
  if (!response.ok) {
    if (response.status === 429 || response.status >= 500) tripVedastro();
    return null;
  }
  const result = await response.json();
  return result.Status === 'Pass' && Array.isArray(result.Payload?.[method]) ? result.Payload[method] : null;
}

async function verifyLahiriChart(location, stdTime, ayan, planets, ascendant) {
  const [positions, houses] = await Promise.all([
    readVedAstroSigns('AllPlanetRasiSigns', location, stdTime, ayan).catch(() => null),
    readVedAstroSigns('AllHouseRasiSigns', location, stdTime, ayan).catch(() => null),
  ]);
  if (!positions || !houses) return 'provider-unavailable';
  const matches = planets.every(planet => matchesPlanetRow(positions, planet));
  const lagna = parseHouseRasiSign(houses.find(row => row?.House === 'House1')?.AllHouseRasiSigns);
  return matches && agreesWithLocal(lagna.sign, lagna.nirayanaLongitude, ascendant) ? 'cross-checked' : 'provider-mismatch';
}

function matchesPlanetRow(rows, planet) {
  const matches = rows?.filter(row => row?.Planet === planet.planet);
  if (matches?.length !== 1) return false;
  const { sign, nirayanaLongitude } = parseHouseRasiSign(matches[0].AllPlanetRasiSigns);
  return agreesWithLocal(sign, nirayanaLongitude, planet);
}

const recentLocalCharts = new Map();

// input: { lat?, lng?, dob:'DD-MM-YYYY', tob:'HH:MM', tz:'+05:30', place?:string }
// coords nahi diye par place diya hai → geocode kar lete hain.
function localYogas(planets, moonSign, ascendant) {
  const { predictions } = computeTraditionalPhala({
    moonSign, ascendant,
    planets: planets.map(p => ({ ...p, house: Number(p.house.replace('House', '')) })),
  });
  return predictions.filter(p => p.key.startsWith('pmp_') ||
    ['budhaditya', 'gajakesari', 'kemadruma'].includes(p.key))
    .map(p => ({ name: p.title.en, description: p.text.en, nameHi: p.title.hi,
      descriptionHi: p.text.hi, strength: p.strength, source: 'local' }));
}

async function getKundli(input, { localOnMiss = false } = {}) {
  let { lat, lng, dob, tob, tz, place } = input;
  if ((lat == null || lng == null) && place) {
    const geo = await geocode(place);
    lat = geo.lat;
    lng = geo.lng;
  }
  if (lat == null || lng == null) {
    throw Object.assign(new Error('lat/lng ya place chahiye'), { status: 400 });
  }
  if (String(lat).trim() === '' || String(lng).trim() === ''
      || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))
      || Math.abs(lat) >= 90 || Math.abs(lng) > 180) {
    throw Object.assign(new Error('Valid birth coordinates required'), { status: 400 });
  }
  lat = Number(lat);
  lng = Number(lng);
  const birthDate = birthInstant(dob, tob, tz);
  const ayan = env.vedastro.ayanamsa;
  const cacheKey = `v13|${lat},${lng}|${dob}|${tob}|${tz}|${ayan}`;
  return singleFlight(`${cacheKey}|${localOnMiss}`, () => loadKundli({
    cacheKey, input, location: { Name: place || 'Birth Place', Latitude: lat, Longitude: lng },
    stdTime: `${tob.padStart(5, '0')} ${dob.replace(/-/g, '/')} ${tz}`, birthDate, ayan, localOnMiss,
  }));
}

async function providerPlanets(location, stdTime, ayan) {
  const planets = await Promise.all(PLANETS.map(async planet => {
    const result = await vedastroPost('/Calculate/AllPlanetData', {
      PlanetName: { Name: planet }, Time: { StdTime: stdTime, Location: location }, Ayanamsa: ayan,
    });
    const d = result?.Payload?.AllPlanetData;
    if (!d || result.Status !== 'Pass') throw chartUnavailable();
    return {
      planet, sign: d.PlanetRasiD1Sign?.Name,
      degreeInSign: d.PlanetRasiD1Sign?.DegreesIn?.DegreeMinuteSecond,
      nirayanaLongitude: d.PlanetNirayanaLongitude?.TotalDegrees,
      nakshatra: d.PlanetConstellation,
      navamsaSign: d.PlanetNavamshaD9Sign?.Name,
      isRetrograde: String(d.IsPlanetRetrograde).toLowerCase() === 'true',
      isCombust: String(d.IsPlanetCombust).toLowerCase() === 'true',
      source: 'vedastro',
    };
  })).catch(() => { throw chartUnavailable(); });
  if (unreliablePlanets(planets).size) throw chartUnavailable();
  return planets.map(p => ({ ...p, nirayanaLongitude: Number(p.nirayanaLongitude) }));
}

async function loadKundli({ cacheKey, input, location, stdTime, birthDate, ayan, localOnMiss }) {
  const lahiri = isLahiri(ayan);
  const cached = await Kundli.findOne({ cacheKey });
  if (isUsableKundli(cached?.data, ayan)) return { cached: true, ...cached.toObject() };
  const recent = recentLocalCharts.get(cacheKey);
  if (recent && recent.until > Date.now()) return recent.chart;

  // The local ephemeris implements Lahiri. Other ayanamsas use provider data.
  let reference, localAsc;
  if (lahiri) {
    try {
      reference = PLANETS.map(name => eph.localPlanet(name, birthDate));
      localAsc = eph.localAscendant(birthDate, location.Latitude, location.Longitude);
    } catch { reference = null; }
    if (!reference || unreliablePlanets(reference).size || !Number.isFinite(localAsc?.longitude)
        || eph.SIGNS[Math.floor(localAsc.longitude / 30)] !== localAsc.sign) {
      if (localOnMiss || !vedastroHealthy()) throw chartUnavailable();
      reference = null;
    }
  }
  const sunLongitude = reference?.find(planet => planet.planet === 'Sun')?.nirayanaLongitude;
  let planets = reference ? reference.map(planet => buildLocalPlanet(planet, sunLongitude))
    : await providerPlanets(location, stdTime, ayan);

  // The Lahiri chart and local Vimshottari use the same longitude at birth.
  // VedAstro independently verifies the chart, without shifting a cusp or dasha date.
  let lagna;
  let verification = 'provider-only';
  if (reference) {
    lagna = { ...localAsc, nirayanaLongitude: localAsc.longitude };
    verification = 'local';
    if (!localOnMiss && env.vedastro.verify && vedastroHealthy()) {
      verification = await verifyLahiriChart(location, stdTime, ayan, planets, lagna);
    }
  } else {
    const json = await vedastroPost('/Calculate/AllHouseRasiSigns', {
      Time: { StdTime: stdTime, Location: location }, Ayanamsa: ayan,
    });
    const row = json?.Payload?.AllHouseRasiSigns?.find(item => item.House === 'House1');
    lagna = parseHouseRasiSign(row?.AllHouseRasiSigns);
  }
  const { sign: ascendant, degreeInSign: ascendantDegreeInSign, nirayanaLongitude: ascendantLongitude } = lagna;
  const ascSignIdx = SIGN_INDEX[ascendant];
  if (!Object.hasOwn(SIGN_INDEX, ascendant) || ascendantLongitude == null || unreliablePlanets(planets).size) {
    throw chartUnavailable();
  }
  // Use the same ascendant to determine sign-based houses for all planets.
  planets = planets.map((p) => ({
    ...p,
    house: houseFromSigns(p.sign, ascSignIdx),
  }));

  const moon = planets.find((p) => p.planet === 'Moon');
  const moonSign = moon ? moon.sign : null;

  // Other ayanamsas retain their existing provider interpretations.
  let predictions = [];
  if (!lahiri) {
    try {
      const hp = await vedastroPost('/Calculate/HoroscopePredictions', {
        birthTime: { StdTime: stdTime, Location: location },
        Ayanamsa: ayan,
      }, 3500);
      if (hp?.Status === 'Pass' && Array.isArray(hp.Payload)) predictions = hp.Payload;
    } catch (e) { /* optional */ }
  }

  const yogas = lahiri ? localYogas(planets, moonSign, ascendant) : predictions
    .filter((it) => Array.isArray(it.Tags) && it.Tags.includes('Yoga'))
    .map((it) => ({ name: it.Name, description: (it.Description || '').trim() }));

  // ── Doshas ──
  const byName = {};
  planets.forEach((p) => { byName[p.planet] = p; });
  const hNum = (h) => { const m = (h || '').match(/\d+/); return m ? Number(m[0]) : null; };
  const lonOf = (n) => (byName[n] && byName[n].nirayanaLongitude != null ? Number(byName[n].nirayanaLongitude) : null);
  const marsH = hNum(byName.Mars && byName.Mars.house);

  // Apply the app's house rule to the accepted chart, including local fallback.
  const mangal = [2, 4, 7, 8, 12].includes(marsH);

  // Kaal Sarp — VedAstro ka ready calculator nahi, PAR VedAstro ke sidereal longitudes (nirayanaLongitude)
  // par standard Rahu–Ketu arc rule lagate hain. Data = VedAstro, rule = classical geometry.
  let kaalSarp = false;
  const rahuLon = lonOf('Rahu');
  const sevenLons = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'].map(lonOf);
  if (rahuLon != null && sevenLons.every((v) => v != null)) {
    const ds = sevenLons.map((v) => (((v - rahuLon) % 360) + 360) % 360);
    kaalSarp = ds.every((d) => d > 0 && d < 180) || ds.every((d) => d > 180 && d < 360);
  }

  const doshas = [
    { name: 'Mangal Dosha', present: mangal, detail: mangal ? (marsH ? `Mars in House ${marsH}` : 'Mars in 2/4/7/8/12') : 'Mars not in dosha houses', tag: mangal ? 'Present' : 'Clear', source: 'Planetary positions' },
    { name: 'Kaal Sarp Dosha', present: kaalSarp, detail: kaalSarp ? 'All planets between Rahu–Ketu axis' : 'Not formed in your chart', tag: kaalSarp ? 'Present' : 'Clear', source: 'Planetary positions' },
  ];

  const insights = computeInsights({ ascendant, moonSign, planets, yogas, doshas });
  const data = { ayanamsa: ayan, verification, location, time: stdTime, ascendant, ascendantDegreeInSign, ascendantLongitude, moonSign, doshas, yogas, insights, planets };

  if (lahiri && !reference) {
    // A replacement chart must never be promoted to a verified local chart.
    return { cached: false, saved: false, source: 'vedastro', input, data };
  }
  if (lahiri && verification !== 'cross-checked') {
    const chart = { cached: false, saved: false, source: verification === 'local' ? 'local' : 'local-fallback', input, data };
    // Briefly reuse a complete local chart after an attempted check. Allow a
    // later request to verify it again without repeatedly hitting a bad payload.
    if (!localOnMiss || !env.vedastro.verify) cacheResult(recentLocalCharts, cacheKey, { chart, until: Date.now() + 120000 }, 512);
    return chart;
  }
  // Pehli baar wali kundli par parallel callers (daily-prediction ka kundli+dasha+gochar
  // Promise.all) dono create tak pahunch jaate hai → E11000. Race haarne wala cached doc
  // utha le — data wahi hai, sirf pehle wala jeet gaya.
  try {
    if (cached) {
      const repaired = await Kundli.findOneAndUpdate(
        { _id: cached._id, updatedAt: cached.updatedAt },
        { $set: { data } },
        { new: true }
      );
      return repaired
        ? { cached: false, saved: true, ...repaired.toObject() }
        : { cached: false, data };
    }
    const saved = await Kundli.create({ cacheKey, input, data });
    return { cached: false, saved: true, ...saved.toObject() };
  } catch (e) {
    if (e && e.code === 11000) {
      const winner = await Kundli.findOne({ cacheKey });
      if (isUsableKundli(winner?.data, ayan)) return { cached: true, ...winner.toObject() };
      return { cached: false, data };
    }
    throw e;
  }
}

// ── Vimshottari Dasha (current + upcoming Mahadashas) ──
const pad2 = (n) => (n < 10 ? '0' : '') + n;
async function getDasha(input, kundli) {
  const { dob, tob, tz } = input;
  if (!dob || !tob) throw Object.assign(new Error('dob (DD-MM-YYYY) aur tob (HH:MM) chahiye'), { status: 400 });
  const ayan = env.vedastro.ayanamsa;

  // Reuse the birth Moon convention from Kundli without requiring another
  // provider request for Lahiri.
  let moonLongitude;
  if (!kundli && isLahiri(ayan)) {
    const birth = birthInstant(dob, tob, tz || '+05:30');
    try { moonLongitude = eph.localPlanet('Moon', birth)?.nirayanaLongitude; } catch { /* try backup */ }
  }
  if (!Number.isFinite(moonLongitude)) {
    const chart = kundli ?? await getKundli({ ...input, tz: tz || '+05:30' });
    moonLongitude = chart.data.planets.find(planet => planet.planet === 'Moon')?.nirayanaLongitude;
  }
  return { ayanamsa: ayan, source: 'local-vimshottari', ...localDasha({ dob, tob, tz: tz || '+05:30' }, moonLongitude) };
}

// Classical Vimshottari Mahadasha from the birth Moon's sidereal longitude.
function localDasha({ dob, tob, tz }, moonLongitude) {
  const birthDate = birthInstant(dob, tob, tz);
  const moonLon = moonLongitude == null ? NaN : Number(moonLongitude);
  if (!Number.isFinite(moonLon)) throw chartUnavailable();
  const NAK_ARC = 360 / 27;
  const nakIdx = Math.floor(moonLon / NAK_ARC) % 27;
  const fraction = (moonLon % NAK_ARC) / NAK_ARC;
  const now = new Date();
  const vim = computeVimshottari(nakIdx + 1, fraction, birthDate, now, { includeWindows: true });
  const fmt = ms => {
    const local = new Date(ms + eph.parseTzMin(tz) * 60000).toISOString();
    return `${local.slice(11, 16)} ${local.slice(0, 10).split('-').reverse().join('/')} ${tz}`;
  };
  const dasha = vim.periods
    .filter(p => Date.parse(p.end) > +now)
    .map((p) => ({
      lord: p.lord,
      start: fmt(Math.max(+birthDate, Date.parse(p.start))),
      end: fmt(Date.parse(p.end)),
      durationText: `${Math.round(p.years * 100) / 100} years`,
    }));
  return { dasha };
}

// Local Lahiri yogas or provider interpretations for other ayanamsas.
async function getYoga(input) {
  if (isLahiri(env.vedastro.ayanamsa)) {
    const { data } = await getKundli(input);
    return { ayanamsa: data.ayanamsa, yogas: data.yogas };
  }
  let { lat, lng, dob, tob, tz, place } = input;
  if ((lat == null || lng == null) && place) {
    const geo = await geocode(place);
    lat = geo.lat;
    lng = geo.lng;
  }
  if (lat == null || lng == null) throw Object.assign(new Error('lat/lng ya place chahiye'), { status: 400 });
  const ayan = env.vedastro.ayanamsa;
  const location = { Name: place || 'Birth Place', Latitude: Number(lat), Longitude: Number(lng) };
  const birthStd = `${tob} ${dob.replace(/-/g, '/')} ${tz}`;

  const json = await vedastroPost('/Calculate/HoroscopePredictions', {
    birthTime: { StdTime: birthStd, Location: location },
    Ayanamsa: ayan,
  });
  const list = Array.isArray(json && json.Payload) ? json.Payload : [];
  const yogas = list
    .filter((it) => Array.isArray(it.Tags) && it.Tags.includes('Yoga'))
    .map((it) => ({ name: it.Name, description: (it.Description || '').trim() }));
  return { ayanamsa: ayan, yogas };
}

// Sunrise to sunrise, split into eight day and eight night periods.
// Fixed cyclic order (lords: Sun,Venus,Mercury,Moon,Saturn,Jupiter,Mars):
const CHOG_CYCLE = [
  { name: 'Udveg', lord: 'Sun', quality: 'Bad' },
  { name: 'Char', lord: 'Venus', quality: 'Neutral' },
  { name: 'Labh', lord: 'Mercury', quality: 'Good' },
  { name: 'Amrit', lord: 'Moon', quality: 'Good' },
  { name: 'Kaal', lord: 'Saturn', quality: 'Bad' },
  { name: 'Shubh', lord: 'Jupiter', quality: 'Good' },
  { name: 'Rog', lord: 'Mars', quality: 'Bad' },
];
// din ka pehla choghadiya weekday ke hisaab se (0=Sun..6=Sat) → CHOG_CYCLE index
const DAY_FIRST_IDX = [0, 3, 6, 2, 5, 1, 4];

const stdToMin = (std) => {
  const t = String(std).split(' ')[0];
  const [h, m, s] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0) + (s || 0) / 60;
};
const minToHM = (min) => {
  min = ((Math.round(min) % 1440) + 1440) % 1440;
  let h = Math.floor(min / 60); const m = min % 60; const ap = h < 12 ? 'AM' : 'PM';
  h = h % 12; if (h === 0) h = 12;
  return `${h}:${m < 10 ? '0' : ''}${m} ${ap}`;
};
const minToParts = (min) => {
  const rounded = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return { hm12: minToHM(rounded), hm24: `${pad2(h)}:${pad2(m)}`, minutesFromMidnight: rounded };
};
const stdToParts = (std) => {
  if (!std) return null;
  const raw = String(std).split(' ')[0];
  const [hh, mm, ss] = raw.split(':').map(Number);
  const h = hh || 0;
  const m = mm || 0;
  const s = ss || 0;
  return {
    raw,
    hm12: minToHM(h * 60 + m + s / 60),
    hm24: `${pad2(h)}:${pad2(m)}${raw.split(':').length > 2 ? `:${pad2(s)}` : ''}`,
    hour: h,
    minute: m,
    second: s,
    minutesFromMidnight: h * 60 + m + s / 60,
  };
};
const durationInfo = (minutes) => {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return { minutes: total, hours: h, remainingMinutes: m, text: `${h}h ${m}m`, hi: `${h} घं ${m} मि` };
};
const payloadStdTime = (json, key) => json && json.Payload && json.Payload[key] && json.Payload[key].StdTime;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function vedastroPostRetry(path, body, isValid, label, attempts = 3) {
  let lastError = null;
  for (let i = 0; i < attempts; i += 1) {
    try {
      const json = await vedastroPost(path, body);
      if (!isValid || isValid(json)) return json;
      lastError = new Error(`${label || path} returned incomplete data`);
    } catch (err) {
      if (!vedastroHealthy() || err.status === 503) throw err;
      lastError = err;
    }
    if (i < attempts - 1) await wait(250 * (i + 1));
  }
  throw lastError || new Error(`${label || path} unavailable`);
}

const NIGHT_CYCLE = [5, 3, 1, 6, 4, 2, 0].map(i => CHOG_CYCLE[i]);
const NIGHT_FIRST_IDX = [0, 2, 4, 6, 1, 3, 5];
const dmy = d => [pad2(d.getDate()), pad2(d.getMonth() + 1), d.getFullYear()].join('/');
const nextDay = (date, offset) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);

async function solarContext({ lat, lng, place, tz = '+05:30' }) {
  if ((lat == null || lng == null) && place) ({ lat, lng } = await geocode(place));
  if (lat == null || lng == null || !String(lat).trim() || !String(lng).trim()
      || !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) {
    throw Object.assign(new Error('Valid coordinates required'), { status: 400 });
  }
  const tzMin = eph.parseTzMin(tz);
  const clock = localNowParts(tzMin);
  return { lat: Number(lat), lng: Number(lng), place: place || 'Place', tz, tzMin,
    today: new Date(clock.year, clock.month - 1, clock.day), minutes: clock.minutes };
}

function parseCivilDate(value) {
  const parts = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(value);
  if (parts) {
    const [, d, m, y] = parts.map(Number);
    const date = new Date(y, m - 1, d);
    if (date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d) return date;
  }
  throw Object.assign(new Error('Expected a valid DD/MM/YYYY date'), { status: 400 });
}

async function solarDay({ lat, lng, tz, tzMin }, date) {
  try {
    const sr = eph.riseSetMinutes('Sun', date, lat, lng, tzMin, 1);
    const ss = eph.riseSetMinutes('Sun', date, lat, lng, tzMin, -1);
    if (Number.isFinite(sr) && Number.isFinite(ss) && sr >= 0 && sr < ss && ss < 1440) {
      return { sr, ss, source: 'local-ephemeris' };
    }
  } catch { /* Try the secondary service for unavailable local events. */ }
  const unavailable = () => Object.assign(new Error('Sunrise/sunset unavailable for this date and location'), { status: 503 });
  const day = dmy(date);
  const Time = { StdTime: '12:00 ' + day + ' ' + tz, Location: { Name: 'Place', Latitude: lat, Longitude: lng } };
  const get = async method => {
    const result = await vedastroPost('/Calculate/' + method, { Time, Ayanamsa: env.vedastro.ayanamsa });
    const stamp = payloadStdTime(result, method);
    const [time, returnedDay, offset] = String(stamp).split(' ');
    if (result.Status !== 'Pass' || returnedDay !== day || offset !== tz ||
        !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time)) throw unavailable();
    return stdToMin(stamp);
  };
  const [sr, ss] = await Promise.all([get('SunriseTime'), get('SunsetTime')]).catch(() => { throw unavailable(); });
  if (sr >= ss) throw unavailable();
  return { sr, ss, source: 'vedastro' };
}

async function getChoghadiya(input) {
  const ctx = await solarContext(input);
  let now = ctx.today;
  let nowAbs = ctx.minutes;
  let today = await solarDay(ctx, now);
  let tomorrow;
  if (nowAbs < today.sr) {
    tomorrow = today;
    now = nextDay(now, -1);
    today = await solarDay(ctx, now);
    nowAbs += 1440;
  } else {
    tomorrow = await solarDay(ctx, nextDay(now, 1));
  }
  const { sr, ss } = today;
  const dayLen = ss - sr;
  const nightLen = tomorrow.sr + 1440 - ss;
  const wd = now.getDay();
  const dayFirst = DAY_FIRST_IDX[wd];
  const nightFirst = NIGHT_FIRST_IDX[wd];

  const mk = (cyc, startIdx, baseMin, segLen, label) => {
    const out = [];
    for (let i = 0; i < 8; i++) {
      const c = cyc[(startIdx + i) % 7];
      const start = baseMin + i * segLen;
      const end = baseMin + (i + 1) * segLen;
      out.push({ name: c.name, lord: c.lord, quality: c.quality, period: label, start: minToHM(start), end: minToHM(end), isCurrent: nowAbs >= start && nowAbs < end });
    }
    return out;
  };

  const periods = [
    ...mk(CHOG_CYCLE, dayFirst, sr, dayLen / 8, 'Day'),
    ...mk(NIGHT_CYCLE, nightFirst, ss, nightLen / 8, 'Night'),
  ];
  const current = periods.find((p) => p.isCurrent) || null;
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  return {
    date: dmy(now),
    weekday: WEEKDAYS[wd],
    sunrise: minToHM(sr),
    sunset: minToHM(ss),
    location: ctx.place,
    current,
    periods,
  };
}

// ── Sunrise/Sunset for a place + date (frontend Choghadiya engine ko real times feed karne ke liye) ──
async function getSunTimes(input) {
  const ctx = await solarContext(input);
  const date = input.date ? parseCivilDate(input.date) : ctx.today;
  const { sr, ss, source } = await solarDay(ctx, date);
  const hm = minutes => ({ h: Math.floor(Math.round(minutes) / 60) % 24, m: Math.round(minutes) % 60 });
  return { date: dmy(date), place: ctx.place, sunrise: hm(sr), sunset: hm(ss), source };
}

// ════════════════════════════════════════════════════════════════════
//  DAILY PANCHANG  (VedAstro positions + classical computation)
// ════════════════════════════════════════════════════════════════════
// Tithi / Nakshatra / Yoga / Karana = Moon & Sun ke sidereal longitudes se
// (longitudes VedAstro/Swiss-Ephemeris se aate hain → accurate; rule classical).
// Rahu Kaal / Yamaganda / Gulika = sunrise→sunset ko 8 hisson me baant kar
// weekday ke hisaab se (har panchang isi tarah karta hai).
const TITHI = ['Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami', 'Navami', 'Dashami', 'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi', 'Purnima'];
const NAKSHATRA = ['Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra', 'Punarvasu', 'Pushya', 'Ashlesha', 'Magha', 'Purva Phalguni', 'Uttara Phalguni', 'Hasta', 'Chitra', 'Swati', 'Vishakha', 'Anuradha', 'Jyeshtha', 'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana', 'Dhanishta', 'Shatabhisha', 'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati'];
const YOGA = ['Vishkambha', 'Priti', 'Ayushman', 'Saubhagya', 'Shobhana', 'Atiganda', 'Sukarma', 'Dhriti', 'Shula', 'Ganda', 'Vriddhi', 'Dhruva', 'Vyaghata', 'Harshana', 'Vajra', 'Siddhi', 'Vyatipata', 'Variyana', 'Parigha', 'Shiva', 'Siddha', 'Sadhya', 'Shubha', 'Shukla', 'Brahma', 'Indra', 'Vaidhriti'];
const KARANA_MOV = ['Bava', 'Balava', 'Kaulava', 'Taitila', 'Gara', 'Vanija', 'Vishti'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_HI = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];

// ── Devanagari name tables (for bilingual + verifiable display) ──
const TITHI_HI = ['प्रतिपदा', 'द्वितीया', 'तृतीया', 'चतुर्थी', 'पंचमी', 'षष्ठी', 'सप्तमी', 'अष्टमी', 'नवमी', 'दशमी', 'एकादशी', 'द्वादशी', 'त्रयोदशी', 'चतुर्दशी', 'पूर्णिमा'];
const NAK_HI = ['अश्विनी', 'भरणी', 'कृत्तिका', 'रोहिणी', 'मृगशिरा', 'आर्द्रा', 'पुनर्वसु', 'पुष्य', 'आश्लेषा', 'मघा', 'पूर्वा फाल्गुनी', 'उत्तरा फाल्गुनी', 'हस्त', 'चित्रा', 'स्वाति', 'विशाखा', 'अनुराधा', 'ज्येष्ठा', 'मूल', 'पूर्वाषाढ़ा', 'उत्तराषाढ़ा', 'श्रवण', 'धनिष्ठा', 'शतभिषा', 'पूर्वा भाद्रपदा', 'उत्तरा भाद्रपदा', 'रेवती'];
const YOGA_HI = ['विष्कम्भ', 'प्रीति', 'आयुष्मान', 'सौभाग्य', 'शोभन', 'अतिगण्ड', 'सुकर्मा', 'धृति', 'शूल', 'गण्ड', 'वृद्धि', 'ध्रुव', 'व्याघात', 'हर्षण', 'वज्र', 'सिद्धि', 'व्यतीपात', 'वरीयान', 'परिघ', 'शिव', 'सिद्ध', 'साध्य', 'शुभ', 'शुक्ल', 'ब्रह्म', 'इन्द्र', 'वैधृति'];
const KARANA_HI = { Bava: 'बव', Balava: 'बालव', Kaulava: 'कौलव', Taitila: 'तैतिल', Gara: 'गर', Vanija: 'वणिज', Vishti: 'विष्टि (भद्रा)', Kimstughna: 'किंस्तुघ्न', Shakuni: 'शकुनि', Chatushpada: 'चतुष्पाद', Naga: 'नाग' };
const SAMVATSARA = ['Prabhava', 'Vibhava', 'Shukla', 'Pramoda', 'Prajapati', 'Angirasa', 'Shrimukha', 'Bhava', 'Yuva', 'Dhata', 'Ishvara', 'Bahudhanya', 'Pramathi', 'Vikrama', 'Vrisha', 'Chitrabhanu', 'Svabhanu', 'Tarana', 'Parthiva', 'Vyaya', 'Sarvajit', 'Sarvadhari', 'Virodhi', 'Vikriti', 'Khara', 'Nandana', 'Vijaya', 'Jaya', 'Manmatha', 'Durmukhi', 'Hevilambi', 'Vilambi', 'Vikari', 'Sharvari', 'Plava', 'Shubhakrit', 'Shobhakrit', 'Krodhi', 'Vishvavasu', 'Parabhava', 'Plavanga', 'Kilaka', 'Saumya', 'Sadharana', 'Virodhikrit', 'Paridhavi', 'Pramadi', 'Ananda', 'Rakshasa', 'Nala', 'Pingala', 'Kalayukti', 'Siddharthi', 'Raudra', 'Durmati', 'Dundubhi', 'Rudhirodgari', 'Raktakshi', 'Krodhana', 'Akshaya'];

const norm360 = (x) => ((x % 360) + 360) % 360;
const civilKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const localNowParts = (tzMin, now = new Date()) => {
  const shifted = new Date(now.getTime() + tzMin * 60000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes() + shifted.getUTCSeconds() / 60,
    key: `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`,
  };
};
// "minutes from local midnight of dateObj" → VedAstro StdTime string (handles next-day rollover)
function stdAtMinutes(dateObj, minutes, tz) {
  const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate(), 0, 0, 0, 0);
  d.setMinutes(Math.round(minutes));
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())} ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${tz}`;
}
// Panchang for a (date, location, ayanamsa) is immutable → cache forever (per process)
const PANCHANG_CACHE = new Map();

// Karana name from half-tithi index 0..59 (VedAstro definition: every 6° of elongation)
function karanaName(kIdx) {
  if (kIdx === 0) return 'Kimstughna';
  if (kIdx >= 57) return ['Shakuni', 'Chatushpada', 'Naga'][kIdx - 57];
  return KARANA_MOV[(kIdx - 1) % 7];
}

function computePanchangElements(sunLon, moonLon) {
  if (sunLon == null || moonLon == null) return null;
  const nak = 360 / 27; // 13°20'
  const diff = norm360(moonLon - sunLon);
  const sumLon = norm360(sunLon + moonLon);

  const tithiNum = Math.floor(diff / 12) + 1; // 1..30
  const paksha = tithiNum <= 15 ? 'Shukla' : 'Krishna';
  const pakshaHi = tithiNum <= 15 ? 'शुक्ल पक्ष' : 'कृष्ण पक्ष';
  let tithiName = TITHI[(tithiNum - 1) % 15];
  let tithiHi = TITHI_HI[(tithiNum - 1) % 15];
  if (tithiNum === 30) { tithiName = 'Amavasya'; tithiHi = 'अमावस्या'; }

  const nakIdx = Math.floor(moonLon / nak) % 27;
  const pada = Math.floor((moonLon % nak) / (nak / 4)) + 1;
  const yogaIdx = Math.floor(sumLon / nak) % 27;
  const kIdx = Math.floor(diff / 6); // 0..59
  const kName = karanaName(kIdx);

  return {
    tithi: { num: tithiNum, name: tithiName, hi: tithiHi, paksha, pakshaHi },
    nakshatra: { num: nakIdx + 1, name: NAKSHATRA[nakIdx], hi: NAK_HI[nakIdx], pada },
    yoga: { num: yogaIdx + 1, name: YOGA[yogaIdx], hi: YOGA_HI[yogaIdx] },
    karana: { name: kName, hi: KARANA_HI[kName] || kName, isBhadra: kName === 'Vishti' },
    // raw angles for end-time crossing search
    _raw: { diff, sumLon, moonLon: norm360(moonLon) },
  };
}

// Bhadra (Vishti karana) is a same-day caution flag, not a dated observance, so it is
// the one entry the deterministic festival engine does not own.
function bhadraObservance(elements) {
  if (!elements || !elements.karana || !elements.karana.isBhadra) return null;
  return {
    key: 'bhadra',
    name: { en: 'Bhadra / Vishti Karana', hi: 'भद्रा / विष्टि करण' },
    type: 'caution',
    importance: 'minor',
    guidance: {
      en: 'Avoid marriage, housewarming, travel starts and major auspicious work.',
      hi: 'विवाह, गृह-प्रवेश, यात्रा आरम्भ और बड़े शुभ कार्य से बचें।',
    },
  };
}

// single planet ka nirayana longitude + sign
async function planetLonSign(name, stdTime, location, ayan) {
  const body = {
    PlanetName: { Name: name },
    Time: { StdTime: stdTime, Location: location },
    Ayanamsa: ayan,
  };
  const json = await vedastroPostRetry('/Calculate/AllPlanetData', body, (res) => {
    const d = (res && res.Payload && res.Payload.AllPlanetData) || {};
    return Number.isFinite(Number(d.PlanetNirayanaLongitude && d.PlanetNirayanaLongitude.TotalDegrees));
  }, `AllPlanetData:${name}`);
  const d = (json && json.Payload && json.Payload.AllPlanetData) || {};
  return {
    lon: d.PlanetNirayanaLongitude && d.PlanetNirayanaLongitude.TotalDegrees != null ? Number(d.PlanetNirayanaLongitude.TotalDegrees) : null,
    sign: d.PlanetRasiD1Sign && d.PlanetRasiD1Sign.Name,
    nakshatra: d.PlanetConstellation && d.PlanetConstellation.Name,
  };
}

// Rahu/Yamaganda/Gulika kis part me (1..8), weekday index 0=Sun..6=Sat
const RAHU_PART = [8, 2, 7, 5, 6, 4, 3];
const YAMA_PART = [5, 4, 3, 2, 1, 7, 6];
const GULI_PART = [7, 6, 5, 4, 3, 2, 1];

// sidereal longitude → { sign, nakshatra } (Lahiri)
function signNakFromLon(lon) {
  const L = norm360(lon);
  return { sign: SIGN_ORDER[Math.floor(L / 30) % 12], nakshatra: NAKSHATRA[Math.floor(L / (360 / 27)) % 27] };
}

// Compute the panchang "five-limb" end-times from a (synchronous) longitude sampler.
function endTimesFromSampler(srMin, rawEl, lonsAt) {
  const a = lonsAt(srMin), b = lonsAt(srMin + 60);
  const fwd = (x, y) => { let d = y - x; if (d < -180) d += 360; return d; };
  const vSun = fwd(a.sun, b.sun) / 60, vMoon = fwd(a.moon, b.moon) / 60; // deg/min
  const crossing = (theta0, step, rate, angleAt) => {
    if (!(rate > 0)) return null;
    const B = (Math.floor(theta0 / step) + 1) * step;
    let est = srMin + (B - theta0) / rate;
    for (let i = 0; i < 4; i++) {
      let ang = angleAt(est);
      if (ang < theta0 - 0.001) ang += 360;
      let r = B - ang;
      while (r > step / 2) r -= step;
      while (r < -step / 2) r += step;
      est += r / rate;
      if (Math.abs(r) < 0.005) break;
    }
    return est;
  };
  // Truncate to the minute (drop seconds) — tithi/nakshatra end times are shown
  // minute-only, so 9:09:45 stays 9:09 instead of rounding up to 9:10.
  const fmt = (min) => (min == null ? null : { hm: minToHM(Math.floor(min)), nextDay: min >= 1440 });
  return {
    tithi: fmt(crossing(rawEl.diff, 12, vMoon - vSun, (m) => { const l = lonsAt(m); return norm360(l.moon - l.sun); })),
    karana: fmt(crossing(rawEl.diff, 6, vMoon - vSun, (m) => { const l = lonsAt(m); return norm360(l.moon - l.sun); })),
    nakshatra: fmt(crossing(rawEl.moonLon, 360 / 27, vMoon, (m) => { const l = lonsAt(m); return norm360(l.moon); })),
    yoga: fmt(crossing(rawEl.sumLon, 360 / 27, vMoon + vSun, (m) => { const l = lonsAt(m); return norm360(l.sun + l.moon); })),
  };
}

function attachEndTimes(elements, endTimes) {
  if (!elements) return;
  delete elements._raw;
  if (endTimes) {
    if (endTimes.tithi) elements.tithi.endsAt = endTimes.tithi;
    if (endTimes.nakshatra) elements.nakshatra.endsAt = endTimes.nakshatra;
    if (endTimes.yoga) elements.yoga.endsAt = endTimes.yoga;
    if (endTimes.karana) elements.karana.endsAt = endTimes.karana;
  }
}

// LOCAL provider — astronomy-engine (instant, no network, no rate limit).
function localPanchangPrimitives({ dateObj, tz, lat, lng, includeTransitions, includeMoonTimes }) {
  const tzMin = eph.parseTzMin(tz);
  const midUTC = eph.localMidnightUTC(dateObj, tzMin);
  const srMin = eph.riseSetMinutes('Sun', dateObj, lat, lng, tzMin, +1);
  const ssMin = eph.riseSetMinutes('Sun', dateObj, lat, lng, tzMin, -1);
  if (srMin == null || ssMin == null) throw new Error('local rise/set unavailable');
  const sunriseUTC = new Date(midUTC.getTime() + srMin * 60000);
  const sunLon = eph.siderealLon('Sun', sunriseUTC);
  const moonLon = eph.siderealLon('Moon', sunriseUTC);
  const sun = { lon: sunLon, ...signNakFromLon(sunLon) };
  const moon = { lon: moonLon, ...signNakFromLon(moonLon) };
  const elements = computePanchangElements(sunLon, moonLon);
  const mrMin = includeMoonTimes ? eph.riseSetMinutes('Moon', dateObj, lat, lng, tzMin, +1) : null;
  const msMin = includeMoonTimes ? eph.riseSetMinutes('Moon', dateObj, lat, lng, tzMin, -1) : null;
  let endTimes = null;
  if (includeTransitions && elements && elements._raw) {
    const lonsAt = (min) => {
      const d = new Date(midUTC.getTime() + min * 60000);
      return { sun: eph.siderealLon('Sun', d), moon: eph.siderealLon('Moon', d) };
    };
    try { endTimes = endTimesFromSampler(srMin, elements._raw, lonsAt); } catch (_) { endTimes = null; }
  }
  attachEndTimes(elements, endTimes);
  return {
    srMin: Math.round(srMin), ssMin: Math.round(ssMin),
    srStd: stdAtMinutes(dateObj, srMin, tz), ssStd: stdAtMinutes(dateObj, ssMin, tz),
    mrStd: mrMin != null ? stdAtMinutes(dateObj, mrMin, tz) : null,
    msStd: msMin != null ? stdAtMinutes(dateObj, msMin, tz) : null,
    sun, moon, elements, endTimes, provider: 'local',
  };
}

function localElementsAtMinute({ dateObj, tz, lat, lng, minute, includeTransitions }) {
  const tzMin = eph.parseTzMin(tz);
  const midUTC = eph.localMidnightUTC(dateObj, tzMin);
  const atUTC = new Date(midUTC.getTime() + minute * 60000);
  const sunLon = eph.siderealLon('Sun', atUTC);
  const moonLon = eph.siderealLon('Moon', atUTC);
  const sun = { lon: sunLon, ...signNakFromLon(sunLon) };
  const moon = { lon: moonLon, ...signNakFromLon(moonLon) };
  const elements = computePanchangElements(sunLon, moonLon);
  let endTimes = null;
  if (includeTransitions && elements && elements._raw) {
    const lonsAt = (min) => {
      const d = new Date(midUTC.getTime() + min * 60000);
      return { sun: eph.siderealLon('Sun', d), moon: eph.siderealLon('Moon', d) };
    };
    try { endTimes = endTimesFromSampler(minute, elements._raw, lonsAt); } catch (_) { endTimes = null; }
  }
  attachEndTimes(elements, endTimes);
  return { sun, moon, elements, endTimes };
}
// VEDASTRO provider — fallback (only if the local ephemeris ever fails).
async function vedastroPanchangPrimitives({ dateObj, dstr, tz, location, ayan, includeTransitions, includeMoonTimes }) {
  const calcBody = { Time: { StdTime: `12:00 ${dstr} ${tz}`, Location: location }, Ayanamsa: ayan };
  const calc = (name) => vedastroPostRetry(`/Calculate/${name}`, calcBody, (res) => !!payloadStdTime(res, name), name);
  const optionalCalc = (name) => calc(name).catch(() => null);
  const [srR, ssR, mrR, msR] = await Promise.all([
    calc('SunriseTime'), calc('SunsetTime'),
    includeMoonTimes ? optionalCalc('MoonriseTime') : Promise.resolve(null),
    includeMoonTimes ? optionalCalc('MoonsetTime') : Promise.resolve(null),
  ]);
  const srStd = payloadStdTime(srR, 'SunriseTime');
  const ssStd = payloadStdTime(ssR, 'SunsetTime');
  const mrStd = payloadStdTime(mrR, 'MoonriseTime');
  const msStd = payloadStdTime(msR, 'MoonsetTime');
  if (!srStd || !ssStd) throw Object.assign(new Error('Panchang provider did not return sunrise/sunset'), { status: 502 });
  const srMin = stdToMin(srStd);
  const ssMin = stdToMin(ssStd);
  const srHM = String(srStd).split(' ')[0];
  const sunriseStd = `${srHM} ${dstr} ${tz}`;
  const [sun, moon] = await Promise.all([
    planetLonSign('Sun', sunriseStd, location, ayan),
    planetLonSign('Moon', sunriseStd, location, ayan),
  ]);
  if (!Number.isFinite(sun.lon) || !Number.isFinite(moon.lon)) {
    throw Object.assign(new Error('Panchang provider did not return Sun/Moon longitude'), { status: 502 });
  }
  const elements = computePanchangElements(sun.lon, moon.lon);
  let endTimes = null;
  if (includeTransitions && elements && elements._raw) {
    const lonsAt = async (min) => {
      const std = stdAtMinutes(dateObj, min, tz);
      const [s, m] = await Promise.all([planetLonSign('Sun', std, location, ayan), planetLonSign('Moon', std, location, ayan)]);
      return { sun: s.lon, moon: m.lon };
    };
    try {
      const a = await lonsAt(srMin), b = await lonsAt(srMin + 60);
      const fwd = (x, y) => { let d = y - x; if (d < -180) d += 360; return d; };
      const vSun = fwd(a.sun, b.sun) / 60, vMoon = fwd(a.moon, b.moon) / 60;
      const crossing = async (theta0, step, rate, angleAt) => {
        if (!(rate > 0)) return null;
        const B = (Math.floor(theta0 / step) + 1) * step;
        let est = srMin + (B - theta0) / rate;
        for (let i = 0; i < 3; i++) {
          let ang = await angleAt(est);
          if (ang < theta0 - 0.001) ang += 360;
          let r = B - ang;
          while (r > step / 2) r -= step;
          while (r < -step / 2) r += step;
          est += r / rate;
          if (Math.abs(r) < 0.01) break;
        }
        return est;
      };
      // Truncate to the minute (drop seconds) — tithi/nakshatra end times are shown
  // minute-only, so 9:09:45 stays 9:09 instead of rounding up to 9:10.
  const fmt = (min) => (min == null ? null : { hm: minToHM(Math.floor(min)), nextDay: min >= 1440 });
      const safe = (args) => crossing(...args).catch(() => null);
      const [tEnd, kEnd, nEnd, yEnd] = await Promise.all([
        safe([elements._raw.diff, 12, vMoon - vSun, async (min) => { const l = await lonsAt(min); return norm360(l.moon - l.sun); }]),
        safe([elements._raw.diff, 6, vMoon - vSun, async (min) => { const l = await lonsAt(min); return norm360(l.moon - l.sun); }]),
        safe([elements._raw.moonLon, 360 / 27, vMoon, async (min) => { const l = await lonsAt(min); return norm360(l.moon); }]),
        safe([elements._raw.sumLon, 360 / 27, vMoon + vSun, async (min) => { const l = await lonsAt(min); return norm360(l.sun + l.moon); }]),
      ]);
      endTimes = { tithi: fmt(tEnd), karana: fmt(kEnd), nakshatra: fmt(nEnd), yoga: fmt(yEnd) };
    } catch (_) { endTimes = null; }
  }
  attachEndTimes(elements, endTimes);
  return { srMin, ssMin, srStd, ssStd, mrStd, msStd, sun, moon, elements, endTimes, provider: 'vedastro' };
}

async function getPanchang(input) {
  let { lat, lng, place, date, tz } = input; // date: 'DD/MM/YYYY' (optional -> today in requested timezone)
  tz = tz || '+05:30';
  const tzMin = eph.parseTzMin(tz);
  const nowParts = localNowParts(tzMin);
  const includeTransitions = input.includeTransitions !== false;
  const includeMoonTimes = input.includeMoonTimes !== false;
  let regionText = place || '';
  if ((lat == null || lng == null) && place) {
    const geo = await geocode(place);
    lat = geo.lat;
    lng = geo.lng;
    regionText = geo.name || place; // includes the state, e.g. "Jodhpur, Rajasthan, India"
  }
  if (lat == null || lng == null) throw Object.assign(new Error('lat/lng ya place chahiye'), { status: 400 });

  // Month-naming convention by region: Amanta (South/West states) vs Purnimanta (rest, default).
  const AMANTA_RE = /gujarat|maharashtra|goa|karnataka|kerala|tamil ?nadu|andhra|telangana|गुजरात|महाराष्ट्र|गोवा|कर्नाटक|केरल|तमिल|आंध्र|तेलंगा/i;
  const monthSystem = AMANTA_RE.test(regionText) ? 'amanta' : 'purnimanta';

  const ayan = env.vedastro.ayanamsa;
  const location = { Name: place || 'Place', Latitude: Number(lat), Longitude: Number(lng) };

  let dateObj, dstr = date;
  if (dstr) {
    dateObj = parseCivilDate(dstr);
    dstr = dmy(dateObj);
  } else {
    dateObj = new Date(nowParts.year, nowParts.month - 1, nowParts.day);
    dstr = `${pad2(nowParts.day)}/${pad2(nowParts.month)}/${nowParts.year}`;
  }
  const isSelectedToday = civilKey(dateObj) === nowParts.key;

  const detailMode = `${includeTransitions ? 'end' : 'noend'}|${includeMoonTimes ? 'moon' : 'nomoon'}`;
  const cacheKey = `${dstr}|${lat},${lng}|${tz}|${ayan}|${monthSystem}|${detailMode}`;
  if (!isSelectedToday) {
    const cHit = PANCHANG_CACHE.get(cacheKey);
    if (cHit && (!input.requireLocal || cHit.provider === 'local')) return cHit;
  }

  // Astronomy primitives: sunrise-based panchang is preserved for vrata/festival rules.
  // If the selected date is today, display limbs are recalculated at the current local minute,
  // so an expired tithi like Pratipada after 7:38 AM is not shown as the active tithi.
  let prim;
  try {
    prim = localPanchangPrimitives({ dateObj, tz, lat, lng, includeTransitions, includeMoonTimes });
  } catch (eLocal) {
    if (input.requireLocal) throw Object.assign(new Error('Local Panchang unavailable'), { status: 503 });
    prim = await vedastroPanchangPrimitives({ dateObj, dstr, tz, location, ayan, includeTransitions, includeMoonTimes });
  }
  const { srMin, ssMin, srStd, ssStd, mrStd, msStd } = prim;
  const sunriseSun = prim.sun;
  const sunriseMoon = prim.moon;
  const sunriseElements = prim.elements;
  const sunriseEndTimes = prim.endTimes;

  let displaySun = sunriseSun;
  let displayMoon = sunriseMoon;
  let displayElements = sunriseElements;
  let displayEndTimes = sunriseEndTimes;
  let currentTime = null;
  if (isSelectedToday) {
    try {
      const current = localElementsAtMinute({ dateObj, tz, lat, lng, minute: nowParts.minutes, includeTransitions });
      if (current && current.elements) {
        displaySun = current.sun;
        displayMoon = current.moon;
        displayElements = current.elements;
        displayEndTimes = current.endTimes;
        currentTime = minToParts(nowParts.minutes);
      }
    } catch (_) {
      currentTime = null;
    }
  }
  const elements = displayElements || sunriseElements;
  const endTimes = displayEndTimes || sunriseEndTimes;

  // inauspicious periods (day ko 8 hisson me)
  const wd = dateObj.getDay();
  const seg = (ssMin - srMin) / 8;
  const kaal = (partArr, name, note) => {
    const n = partArr[wd];
    return { name, note, start: minToHM(srMin + (n - 1) * seg), end: minToHM(srMin + n * seg) };
  };

  // auspicious muhurats (day = 15 muhurtas; Abhijit = 8th, midday)
  const dayLen = ssMin - srMin;
  const muh = dayLen / 15;
  const auspicious = [
    { name: 'Abhijit Muhurat', note: 'Most auspicious midday window for any work', start: minToHM(srMin + 7 * muh), end: minToHM(srMin + 8 * muh) },
    { name: 'Brahma Muhurat', note: 'Ideal for prayer, meditation & study', start: minToHM(srMin - 96), end: minToHM(srMin - 48) },
  ];

  // Ritu (season) + Ayana from Sun's sidereal sign; Samvat from Gregorian (approx around Chaitra new-year)
  const sIdx = displaySun && displaySun.sign != null ? SIGN_INDEX[displaySun.sign] : null;
  const RITU = [
    { en: 'Vasanta', hi: 'वसंत' }, { en: 'Grishma', hi: 'ग्रीष्म' }, { en: 'Grishma', hi: 'ग्रीष्म' },
    { en: 'Varsha', hi: 'वर्षा' }, { en: 'Varsha', hi: 'वर्षा' }, { en: 'Sharad', hi: 'शरद' },
    { en: 'Sharad', hi: 'शरद' }, { en: 'Hemanta', hi: 'हेमंत' }, { en: 'Hemanta', hi: 'हेमंत' },
    { en: 'Shishira', hi: 'शिशिर' }, { en: 'Shishira', hi: 'शिशिर' }, { en: 'Vasanta', hi: 'वसंत' },
  ];
  const ritu = sIdx != null ? RITU[sIdx] : null;
  const ayana = sIdx != null ? ([9, 10, 11, 0, 1, 2].includes(sIdx) ? { en: 'Uttarayana', hi: 'उत्तरायण' } : { en: 'Dakshinayana', hi: 'दक्षिणायन' }) : null;
  const gy = dateObj.getFullYear(); const gm = dateObj.getMonth();
  const samvat = { vikram: gy + (gm >= 3 ? 57 : 56), shaka: gy - (gm >= 3 ? 78 : 79) };
  const samvatsara = SAMVATSARA[((samvat.shaka + 11) % 60 + 60) % 60];

  // Lunar month (Masa) — taken from the observance engine's amavasya→amavasya model, which
  // names a month after the sign the Sun ENTERS during it and flags adhika (leap) months.
  // The Sun's current sign is not enough: before that month's sankranti it still reads as
  // the previous month (14 Sep 2026 would come out "Shravana" instead of "Bhadrapada").
  const sunriseIsKrishna = sunriseElements && sunriseElements.tithi && sunriseElements.tithi.paksha === 'Krishna';
  const sunriseUTC = new Date(eph.localMidnightUTC(dateObj, tzMin).getTime() + srMin * 60000);
  const lunar = masaFor(sunriseUTC, sunriseIsKrishna ? 'Krishna' : 'Shukla');
  const masa = !lunar ? null : {
    amanta: lunar.amanta,
    purnimanta: lunar.purnimanta,
    adhika: lunar.adhika,
    system: monthSystem, // 'amanta' | 'purnimanta' — which one to show for this region
  };
  // Festivals/vrats come from the deterministic observance engine (exact tithi boundaries +
  // per-festival reference moment), not from a same-day tithi/masa string match.
  const observances = observancesForDate({ dateObj, lat, lng, tz }).map(decorateObservance);
  const bhadra = bhadraObservance(elements);
  if (bhadra) observances.push(bhadra);

  // Panchak (Bichhuda / Vinchhudo): computed at the selected instant (now if today, else local
  // noon of the date) from the Moon's sidereal longitude — fully deterministic.
  const [pkD, pkM, pkY] = dstr.split('/').map(Number);
  const panchakRef = isSelectedToday ? new Date() : new Date(Date.UTC(pkY, pkM - 1, pkD, 12, 0, 0) - tzMin * 60000);
  const panchak = computePanchak(panchakRef, tzMin);

  const result = {
    date: dstr,
    weekday: WEEKDAYS[wd],
    weekdayHi: WEEKDAYS_HI[wd],
    location: location.Name,
    sunrise: minToHM(srMin),
    sunset: minToHM(ssMin),
    moonrise: mrStd ? stdToParts(mrStd).hm12 : null,
    moonset: msStd ? stdToParts(msStd).hm12 : null,
    timings: {
      sunrise: stdToParts(srStd),
      sunset: stdToParts(ssStd),
      moonrise: stdToParts(mrStd),
      moonset: stdToParts(msStd),
      midday: minToParts(srMin + dayLen / 2),
      daylight: durationInfo(dayLen),
      night: durationInfo(1440 - dayLen),
    },
    currentTime,
    isCurrent: !!currentTime,
    sun: { sign: displaySun && displaySun.sign, nakshatra: displaySun && displaySun.nakshatra },
    moon: { sign: displayMoon && displayMoon.sign, nakshatra: displayMoon && displayMoon.nakshatra },
    ...elements, // current active limbs for today; sunrise limbs for past/future dates
    sunriseTithi: sunriseElements && sunriseElements.tithi,
    sunriseNakshatra: sunriseElements && sunriseElements.nakshatra,
    sunriseYoga: sunriseElements && sunriseElements.yoga,
    sunriseKarana: sunriseElements && sunriseElements.karana,
    masa,
    ritu,
    ayana,
    samvat,
    samvatsara,
    bhadra: !!(elements && elements.karana && elements.karana.isBhadra),
    panchak,
    observances,
    dayChoghadiya: Array.from({ length: 8 }, (_, i) => ({
      ...CHOG_CYCLE[(DAY_FIRST_IDX[wd] + i) % 7],
      start: minToHM(srMin + i * seg), end: minToHM(srMin + (i + 1) * seg),
    })),
    auspicious,
    inauspicious: [
      kaal(RAHU_PART, 'Rahu Kaal', 'Avoid important new work'),
      kaal(YAMA_PART, 'Yamaganda', 'Inauspicious for beginnings'),
      kaal(GULI_PART, 'Gulika Kaal', 'Avoid auspicious activities'),
    ],
    calculation: {
      dayStartsAt: 'sunrise',
      ayanamsa: ayan,
      fiveLimbs: currentTime ? 'Sun/Moon sidereal longitude at current local time' : 'Sun/Moon sidereal longitude at local sunrise',
      endTimes: endTimes ? 'longitude crossing refined by resampling' : 'not available',
      observanceRule: 'sunrise tithi/month rule; active tithi is recalculated for today',
    },
    ayanamsa: ayan,
    provider: prim.provider,
    source: prim.provider === 'local'
      ? 'Local ephemeris (astronomy-engine, Lahiri) + classical Panchang'
      : 'Real planetary positions (Lahiri) + classical Panchang',
  };
  const hasAnyEndTime = !!(endTimes && (endTimes.tithi || endTimes.karana || endTimes.nakshatra || endTimes.yoga));
  if (!isSelectedToday && (!includeTransitions || hasAnyEndTime)) cacheResult(PANCHANG_CACHE, cacheKey, result, 512);
  return result;
}

// ════════════════════════════════════════════════════════════════════════════
//  GOCHAR (TRANSITS) — abhi grah kahan, natal Moon/Lagna se house, Sade Sati
// ════════════════════════════════════════════════════════════════════
// Transit positions = current planet signs (global at an instant).
// House-from-Moon = standard Chandra-gochar. Sade Sati = Saturn in 12/1/2 from natal Moon.
const TRANSIT_CACHE = new Map();

async function getLahiriTransitSnapshot(now, location, tz) {
  // Geocentric placements are shared by all users for the same UTC minute.
  const minute = Math.floor(+now / 60000);
  const key = `lahiri|${minute}`;
  return singleFlight(key, async () => {
    const cached = TRANSIT_CACHE.get(key);
    if (cached) return cached;
    const at = new Date(minute * 60000);
    const local = new Date(+at + eph.parseTzMin(tz) * 60000);
    const stdTime = `${local.toISOString().slice(11, 16)} ${local.toISOString().slice(0, 10).split('-').reverse().join('/')} ${tz}`;
    let planets;
    try { planets = PLANETS.map(name => eph.localPlanet(name, at)); } catch { planets = null; }
    let verification = 'local';
    if (!planets || unreliablePlanets(planets).size) {
      const backup = await providerPlanets(location, stdTime, 'LAHIRI');
      planets = backup.map(p => ({ ...p, nakshatra: p.nakshatra?.Name, pada: p.nakshatra?.Pada }));
      verification = 'provider-only';
    } else if (env.vedastro.verify && vedastroHealthy()) {
      const rows = await readVedAstroSigns('AllPlanetRasiSigns', location, stdTime, 'LAHIRI').catch(() => null);
      if (rows) verification = planets.every(p => matchesPlanetRow(rows, p)) ? 'cross-checked' : 'provider-mismatch';
    }
    const snapshot = { planets, verification };
    cacheResult(TRANSIT_CACHE, key, snapshot, 512);
    return snapshot;
  });
}

async function getGochar(input, kundli) {
  let { lat, lng, dob, tob, tz, place } = input;
  tz = tz || '+05:30';
  if ((lat == null || lng == null) && place) {
    const geo = await geocode(place);
    lat = geo.lat; lng = geo.lng;
  }
  if (lat == null || lng == null) throw Object.assign(new Error('lat/lng ya place chahiye'), { status: 400 });
  const ayan = env.vedastro.ayanamsa;
  const location = { Name: place || 'Place', Latitude: Number(lat), Longitude: Number(lng) };

  // natal Moon + Lagna (getKundli — forever cached)
  const natal = kundli ?? await getKundli({ lat, lng, dob, tob, tz, place });
  const nd = (natal && natal.data) || {};
  const natalMoonSign = nd.moonSign || null;
  const natalAsc = nd.ascendant || null;
  const moonIdx = natalMoonSign != null ? SIGN_INDEX[natalMoonSign] : null;
  const ascIdx = natalAsc != null ? SIGN_INDEX[natalAsc] : null;

  // Use the same UTC minute as the provider request.
  const now = new Date();
  const local = new Date(now.getTime() + eph.parseTzMin(tz) * 60000);
  const dstr = `${pad2(local.getUTCDate())}/${pad2(local.getUTCMonth() + 1)}/${local.getUTCFullYear()}`;
  const nowStd = `${pad2(local.getUTCHours())}:${pad2(local.getUTCMinutes())} ${dstr} ${tz}`;
  const ckey = `${dstr}|${nowStd}|${tz}|${ayan}|${lat},${lng}`;
  const snapshot = isLahiri(ayan) ? await getLahiriTransitSnapshot(now, location, tz) : null;
  let raw = snapshot?.planets || TRANSIT_CACHE.get(ckey);
  if (!raw) {
    // Non-Lahiri positions require a provider using that same ayanamsa.
    const fetchOne = async (p) => {
      if (vedastroHealthy()) {
        try {
          const json = await vedastroPost('/Calculate/AllPlanetData', {
            PlanetName: { Name: p }, Time: { StdTime: nowStd, Location: location }, Ayanamsa: ayan,
          }, 6000);
          const d = (json && json.Payload && json.Payload.AllPlanetData) || {};
          const sign = d.PlanetRasiD1Sign && d.PlanetRasiD1Sign.Name;
          if (Object.hasOwn(SIGN_INDEX, sign)) {
            clearVedastroCooldown();
            return { planet: p, sign, nakshatra: (d.PlanetConstellation && d.PlanetConstellation.Name) || null,
              isRetrograde: String(d.IsPlanetRetrograde).toLowerCase() === 'true' };
          }
          throw new Error('empty');
        } catch (e) { tripVedastro(); }
      }
      return { planet: p, error: 'unavailable' };
    };
    raw = await Promise.all(PLANETS.map(fetchOne));
    if (raw.every((t) => t.sign)) cacheResult(TRANSIT_CACHE, ckey, raw, 512);
  }
  if (!raw.every(t => t.sign)) throw chartUnavailable();

  const houseFrom = (signName, baseIdx) => {
    const si = signName != null ? SIGN_INDEX[signName] : null;
    if (si == null || baseIdx == null) return null;
    return ((si - baseIdx + 12) % 12) + 1;
  };

  const transits = raw.filter((t) => t.sign).map((t) => ({
    planet: t.planet,
    sign: t.sign,
    nakshatra: t.nakshatra,
    isRetrograde: t.isRetrograde,
    houseFromMoon: houseFrom(t.sign, moonIdx),
    houseFromLagna: houseFrom(t.sign, ascIdx),
  }));

  // Sade Sati (Saturn 12/1/2 from Moon) + Dhaiya/small-panoti (4 or 8)
  const sat = transits.find((t) => t.planet === 'Saturn');
  let sadeSati = { active: false, dhaiya: false, phase: null, phaseHi: null };
  if (sat && sat.houseFromMoon != null) {
    const h = sat.houseFromMoon;
    if (h === 12) sadeSati = { active: true, dhaiya: false, phase: 'Rising phase (1st)', phaseHi: 'आरंभिक चरण (पहला)' };
    else if (h === 1) sadeSati = { active: true, dhaiya: false, phase: 'Peak phase (2nd)', phaseHi: 'शिखर चरण (दूसरा)' };
    else if (h === 2) sadeSati = { active: true, dhaiya: false, phase: 'Setting phase (3rd)', phaseHi: 'अंतिम चरण (तीसरा)' };
    else if (h === 4 || h === 8) sadeSati = { active: false, dhaiya: true, phase: 'Dhaiya (Small Panoti)', phaseHi: 'ढैय्या (छोटी पनौती)' };
  }

  return { date: dstr, ayanamsa: ayan, verification: snapshot?.verification || 'provider-only', natalMoonSign, natalAsc, sadeSati, transits };
}

module.exports = { birthInstant, computePanchangElements, getKundli, getDasha, getYoga, getChoghadiya, getSunTimes, getPanchang, getGochar, getLahiriTransitSnapshot, vedastroPost, vedastroHealthy, tripVedastro, clearVedastroCooldown };
