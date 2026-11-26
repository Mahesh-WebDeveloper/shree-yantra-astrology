/**
 * Device ki CURRENT location — ek hi jagah, poore app ke liye.
 *
 * KYUN ZAROORI: Panchang aur Choghadiya user ke ABHI ke sheher par depend karte hain
 * (sunrise/sunset se tithi, nakshatra aur choghadiya ke timings bante hain). Pehle ye
 * JANM-STHAAN use karte the — Jodhpur me paida hua banda Delhi me baitha ho to usko
 * galat sunrise/tithi dikhta tha. Janm-sthaan sirf KUNDLI ke liye hai.
 *
 * Permission ek hi baar maangi jaati hai (app start par, analytics ke saath). Mana kar
 * diya to sab kuch pehle jaisa chalta hai — profile ke place par fallback.
 *
 * Accuracy.Low is enough for city-level results. Callers can opt into a fresher fix.
 */
import * as Location from 'expo-location';

export type Coords = { lat: number; lng: number; accuracy?: number };

const TTL_MS = 30 * 60 * 1000; // 30 min

let cache: Coords | null = null;
let cacheAt = 0;
let asked = false;
let cityCache: { lat: number; lng: number; name: string } | null = null;
let pendingCoords: { maxAgeMs: number; promise: Promise<Coords | null> } | null = null;

/** Current coords (permission mile to). Na mile → null → caller fallback kare. */
export function getDeviceCoords(maxAgeMs = TTL_MS): Promise<Coords | null> {
  if (pendingCoords) {
    const pending = pendingCoords;
    return maxAgeMs >= pending.maxAgeMs ? pending.promise : pending.promise.then(() => getDeviceCoords(maxAgeMs));
  }
  const promise = readDeviceCoords(maxAgeMs).finally(() => { pendingCoords = null; });
  pendingCoords = { maxAgeMs, promise };
  return promise;
}

async function readDeviceCoords(maxAgeMs: number): Promise<Coords | null> {
  try {
    let { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted') {
      cache = null;
      cityCache = null;
      if (asked) return null;
      asked = true;
      ({ status } = await Location.requestForegroundPermissionsAsync());
      if (status !== 'granted') return null;
    }
    if (!(await Location.hasServicesEnabledAsync())) return null;
    if (cache && Date.now() - cacheAt < maxAgeMs) return cache;
    const pos =
      (await Location.getLastKnownPositionAsync({ maxAge: maxAgeMs })) ||
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
    if (!pos?.coords) return null;
    cache = {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: typeof pos.coords.accuracy === 'number' ? pos.coords.accuracy : undefined,
    };
    cacheAt = Math.min(Date.now(), pos.timestamp);
    return cache;
  } catch {
    return null; // location services off / koi bhi error → fallback
  }
}

/** Sheher ka naam (dikhane ke liye) — on-device reverse geocode, network ke bina bhi chal jaata hai. */
async function cityForCoords(c: Coords): Promise<string | null> {
  if (cityCache?.lat === c.lat && cityCache.lng === c.lng) return cityCache.name;
  try {
    const [p] = await Location.reverseGeocodeAsync({ latitude: c.lat, longitude: c.lng });
    const name = p?.city || p?.subregion || p?.district || null;
    if (name && c === cache) cityCache = { lat: c.lat, lng: c.lng, name };
    return name;
  } catch {
    return null;
  }
}

export async function getDeviceCity(): Promise<string | null> {
  const coords = await getDeviceCoords();
  return coords ? cityForCoords(coords) : null;
}

/** Panchang/Choghadiya ke liye ready location: GPS mile to coords, warna diya hua place. */
export async function locationForPanchang(fallbackPlace: string, maxAgeMs?: number): Promise<{
  lat?: number; lng?: number; place?: string; city: string; gpsCity?: string | null; fromGps: boolean;
}> {
  const c = await getDeviceCoords(maxAgeMs);
  if (!c) return { place: fallbackPlace, city: fallbackPlace, fromGps: false };
  const gpsCity = await cityForCoords(c);
  return { lat: c.lat, lng: c.lng, city: gpsCity || fallbackPlace, gpsCity, fromGps: true };
}
