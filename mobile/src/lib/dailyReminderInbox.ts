import { useMemo, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppNotification } from './api';

const STORAGE_KEY = 'sy.dailyReminderInbox.v1';
type Entry = { id: string; time: number; read?: boolean; deleted?: boolean };
let entries: Entry[] = [];
let loaded = false;
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

export function subscribeDailyReminderInbox(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const snapshot = () => entries;
export const getDailyReminderUnread = () => entries.filter(entry => !entry.read && !entry.deleted).length;

function update(transform: (current: Entry[]) => Entry[]) {
  const task = queue.then(async () => {
    if (!loaded) {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      try {
        const saved = raw ? JSON.parse(raw) : [];
        entries = Array.isArray(saved) ? saved : [];
      } catch {
        entries = [];
      }
      loaded = true;
    }
    const next = transform(entries);
    if (next !== entries) {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      entries = next;
    }
    listeners.forEach(listener => listener());
  });
  queue = task.catch(() => {});
  return task;
}

export function syncDailyReminderInbox() {
  return update(current => current);
}

export function recordDailyReminder(deliveredAt: number, read = false) {
  if (!Number.isFinite(deliveredAt) || deliveredAt <= 0) return Promise.resolve();
  const date = new Date(deliveredAt);
  const id = `daily-reminder:${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  return update(current => {
    const existing = current.find(entry => entry.id === id);
    if (existing) {
      return read && !existing.read && !existing.deleted
        ? current.map(entry => entry.id === id ? { ...entry, read: true } : entry)
        : current;
    }
    return [{ id, time: deliveredAt, read }, ...current].sort((a, b) => b.time - a.time).slice(0, 90);
  });
}

export function updateDailyReminderItems(ids: string[], action: 'read' | 'delete') {
  if (!ids.length) return Promise.resolve();
  const targets = new Set(ids);
  return update(current => current.map(entry => {
    if (!targets.has(entry.id)) return entry;
    return action === 'delete' ? { ...entry, deleted: true } : { ...entry, read: true };
  }));
}

export const isDailyReminderItem = (id: string) => id.startsWith('daily-reminder:');

export const dailyReminderCopy = (hi: boolean) => hi
  ? { title: 'आज का राशिफल तैयार है', body: 'आज का अपना राशिफल, शुभ रंग, अंक और समय देखें।' }
  : { title: 'Today’s Rashifal is ready', body: 'See your personal horoscope, lucky colour, number and time.' };

export function useDailyReminderItems(hi: boolean): AppNotification[] {
  const items = useSyncExternalStore(subscribeDailyReminderInbox, snapshot);
  return useMemo(() => items.filter(entry => !entry.deleted).map(entry => ({
    _id: entry.id,
    type: 'prediction',
    createdAt: new Date(entry.time).toISOString(),
    read: entry.read,
    ...dailyReminderCopy(hi),
  })), [items, hi]);
}
