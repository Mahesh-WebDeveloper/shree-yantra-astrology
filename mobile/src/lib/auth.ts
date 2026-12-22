/**
 * Auth session — token + user ko AsyncStorage me persist karta hai aur
 * api client ke Authorization header se sync rakhta hai.
 *
 * App start par bootstrapAuth() call karo → token storage se load hokar
 * api ko mil jaata hai (protected calls chalti rehti hain).
 *
 * Register/Login success par saveAuth(token,user) — ye sy.profile bhi seed
 * karta hai taaki kundli/panchang/choghadiya screens birth details utha sakein.
 */
import { clearWidget } from './panchangWidget';
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setAuthToken, AuthUser, getMe } from './api';
import { secureSet, secureDelete, readMigratedSecret } from './secureStore';
import { syncUserData, clearUserData } from './userDataSync';

const TOKEN_KEY = 'sy.token';
const LEGACY_PREMIUM_KEY = 'sy.premium';
const USER_KEY = 'sy.user';
const PROFILE_KEY = 'sy.profile'; // birth.ts isi se padhta hai

// server user.profile (dob 'DD-MM-YYYY') → sy.profile shape (dob 'YYYY-MM-DD')
function syncLocalProfile(user: AuthUser) {
  const p = user.profile || {};
  if (!p.dob || !p.tob || (!p.place && (p.lat == null || p.lng == null))) {
    return AsyncStorage.removeItem(PROFILE_KEY).catch(() => {});
  }
  const [d, mo, y] = String(p.dob).split('-');
  const iso = y && mo && d ? `${y}-${mo}-${d}` : p.dob;
  const local = { name: user.name, dob: iso, tob: p.tob, tz: p.tz, place: p.place || `${p.lat},${p.lng}`, gender: p.gender, lat: p.lat, lng: p.lng };
  return AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(local)).catch(() => {});
}

export async function saveAuth(token: string, user: AuthUser) {
  setAuthToken(token);
  // TOKEN → SecureStore (Keystore-encrypted, device-bound). Cloud backup me nahi
  // jaata, isliye reinstall/doosre device par restore hokar login nahi kar sakta.
  await secureSet(TOKEN_KEY, token);
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
  await syncLocalProfile(user);
  syncUserData().catch(() => {}); // login → jaap/bookmarks/progress server se wapas
}

export async function clearAuth() {
  // logout par is user ka local chat cache bhi hata do — agle user ko kabhi
  // pichle user ki chat na dikhe (DB me uski history surakshit rehti hai).
  setAuthToken(null);
  clearWidget();
  const prev = await getStoredUser().catch(() => null);
  await secureDelete(TOKEN_KEY);
  await secureDelete(LEGACY_PREMIUM_KEY);
  await AsyncStorage.multiRemove([USER_KEY, PROFILE_KEY, 'sy.avatar']);
  if (prev?.id) await AsyncStorage.removeItem(`sy.chat.${prev.id}`).catch(() => {});
  await clearUserData(); // agle user ko pichle user ke jaap/bookmarks na dikhein
}

export async function getStoredUser(): Promise<AuthUser | null> {
  try {
    const raw = await AsyncStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** App start par token storage se load karke api client ko de do. */
export async function bootstrapAuth(): Promise<boolean> {
  try {
    const [token] = await Promise.all([readMigratedSecret(TOKEN_KEY), secureDelete(LEGACY_PREMIUM_KEY)]);
    if (token) { setAuthToken(token); return true; }
  } catch {}
  return false;
}

/** Is the signed-in user's onboarding actually finished (name + birth details)? */
export function isProfileComplete(user: AuthUser | null): boolean {
  const p = user?.profile;
  return !!(user?.name && p?.dob && p?.tob && (p?.place || (p?.lat != null && p?.lng != null)));
}

export function routeAfterSignIn(user: AuthUser | null): 'BirthDetails' | 'Main' | 'Subscribe' {
  if (!isProfileComplete(user)) return 'BirthDetails';
  return hasPremiumAccess(user) ? 'Main' : 'Subscribe';
}

export function hasPremiumAccess(user: AuthUser | null): boolean {
  if (!user) return false;
  if (user.access) {
    return user.access.active && (!user.access.expiresAt || new Date(user.access.expiresAt).getTime() > Date.now());
  }
  // Older cached users do not have the access field. Their paid mirror is a
  // fallback only while the server refresh is unavailable.
  return user.plan === 'premium' && user.subscription?.entitlementActive === true
    && !!user.subscription.accessUntil && new Date(user.subscription.accessUntil).getTime() > Date.now();
}

/**
 * Where the app should open on launch — resumes the onboarding at the right step so an
 * abandoned flow can't slip into Home as the placeholder "Friend" user, and the paywall
 * isn't bypassed by killing & reopening the app:
 *  - no token                                 → 'PhoneAuth' (log in)
 *  - token, not subscribed                    → 'Subscribe' (finish the paywall)
 *  - token, subscribed, profile incomplete    → 'BirthDetails' (finish setup)
 *  - token, subscribed, profile complete      → 'Main'
 */
export async function getStartRoute(): Promise<'LanguageSelect' | 'Subscribe' | 'BirthDetails' | 'Main'> {
  try {
    const [token, cached] = await Promise.all([
      readMigratedSecret(TOKEN_KEY), getStoredUser(), secureDelete(LEGACY_PREMIUM_KEY),
    ]);
    if (!token) return 'LanguageSelect'; // fresh: pick language → login → subscribe → …
    setAuthToken(token);

    // SESSION VALIDATION: sirf local token par bharosa mat karo. Account DB se delete
    // ho sakta hai, block ho sakta hai, ya doosre device par login se revoke ho sakta
    // hai — phir bhi app "logged in" khulta tha. Server se ek baar poocho.
    //   401 (AUTH_INVALID / SESSION_REVOKED) → session mar chuka hai → logout.
    //   network error (offline) → FAIL-OPEN: cached user se chalne do, warna offline
    //   user bina wajah logout ho jaayega.
    let fresh: AuthUser | null = null;
    const SESSION_CHECK_MS = cached ? 1500 : 6000; // slow network par splash na atke
    try {
      const check = getMe();
      check.catch(() => {}); // race ke baad bhi unhandled rejection na ho
      const settled = await Promise.race([
        check.then((r) => r.user),
        new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), SESSION_CHECK_MS)),
      ]);
      if (settled) {
        fresh = settled;
        await updateStoredUser(fresh); // plan/profile bhi taaza ho jaata hai
      }
      // timeout hua → fail-open (cached se chalte hain). Agar wo call baad me 401 de,
      // to pehli hi API call par global handler force-logout kar dega.
    } catch (e: any) {
      if (e?.status === 401) {
        // account delete/blocked (AUTH_INVALID) ya doosre device par login (SESSION_REVOKED)
        await clearAuth();
        return 'LanguageSelect';
      }
      // offline / server down → cached data se aage badho
    }

    // jaap counts / bookmarks / progress server se pull (background — splash na roke)
    syncUserData().catch(() => {});

    // A valid cached access record avoids a paywall flash during slow startup.
    // Premium API routes still validate the entitlement on the server.
    const user = fresh || cached;
    return routeAfterSignIn(user);
  } catch {
    return 'LanguageSelect';
  }
}

/** Stored user me partial merge karke wapas save (profile bhi deep-merge). */
export async function updateStoredUser(patch: Partial<AuthUser>): Promise<AuthUser | null> {
  const cur = await getStoredUser();
  if (!cur) return null;
  const next: AuthUser = {
    ...cur,
    ...patch,
    profile: { ...(cur.profile || {}), ...(patch.profile || {}) },
  };
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(next));
  return next;
}

/** Screen me current logged-in user — focus par refresh hota hai. */
export function useCurrentUser(): AuthUser | null {
  const [user, setUser] = useState<AuthUser | null>(null);
  useFocusEffect(
    useCallback(() => {
      let on = true;
      getStoredUser().then((u) => { if (on) setUser(u); });
      return () => { on = false; };
    }, [])
  );
  return user;
}
