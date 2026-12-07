import AsyncStorage from '@react-native-async-storage/async-storage';
import { AiAstrologerResponse } from './api';

export interface CachedTurn {
  id: string;
  question: string;
  response?: AiAstrologerResponse | null;
  error?: string;
  createdAt: string; // ISO
}

const keyFor = (userId?: string | null) => `sy.chat.${userId || 'guest'}`;


// Store each completed exchange separately to stay below Android's per-row limit.
// The index is published only after all its records have been written.
let pending: Promise<void> = Promise.resolve();
export async function loadCachedChat(userId?: string | null): Promise<CachedTurn[]> {
  const key = keyFor(userId);
  try {
    await pending;
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return [];
    const index = JSON.parse(raw);
    if (Array.isArray(index)) return index; // Legacy single-record cache.
    const ids: string[] = index.ids;
    const result: CachedTurn[] = [];
    for (let offset = 0; offset < ids.length; offset += 50) {
      const rows = await AsyncStorage.multiGet(ids.slice(offset, offset + 50).map(id => key + '.' + id));
      for (const [, value] of rows) if (value) result.push(JSON.parse(value));
    }
    return result;
  } catch { return []; }
}

export function saveCachedChat(userId: string | null | undefined, turns: CachedTurn[]): Promise<void> {
  const key = keyFor(userId);
  pending = pending.then(async () => {
    const previous = JSON.parse(await AsyncStorage.getItem(key) || '{}');
    const existing = new Set<string>(Array.isArray(previous) ? previous.map(turn => turn.id) : previous.ids || []);
    for (let offset = 0; offset < turns.length; offset += 50) {
      await AsyncStorage.multiSet(turns.slice(offset, offset + 50).map(turn => [key + '.' + turn.id, JSON.stringify(turn)]));
    }
    await AsyncStorage.setItem(key, JSON.stringify({ ids: turns.map(turn => turn.id) }));
    const live = new Set(turns.map(turn => turn.id));
    const removed = [...existing].filter(id => !live.has(id));
    if (removed.length) await AsyncStorage.multiRemove(removed.map(id => key + '.' + id));
  }).catch(() => {});
  return pending;
}

export function clearCachedChat(userId?: string | null): Promise<void> {
  const key = keyFor(userId);
  pending = pending.then(async () => {
    const index = JSON.parse(await AsyncStorage.getItem(key) || '{}');
    await AsyncStorage.multiRemove([key, ...(index.ids || []).map((id: string) => key + '.' + id)]);
  }).catch(() => {});
  return pending;
}
