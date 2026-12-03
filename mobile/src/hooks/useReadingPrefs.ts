import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fonts } from '../theme/tokens';

const KEY = 'sy.rashifal.reading';
export type ReadingScale = 0.9 | 0.95 | 1 | 1.05 | 1.1 | 1.15 | 1.2 | 1.25 | 1.3 | 1.35;
export const READING_SCALES: readonly ReadingScale[] = [0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.35];
let savedScale: ReadingScale | undefined;

const listeners = new Set<(scale: ReadingScale) => void>();

export function useReadingPrefs() {
  const [scale, setScale] = useState<ReadingScale>(savedScale ?? 1);

  useEffect(() => {
    listeners.add(setScale);
    if (savedScale !== undefined) setScale(savedScale);
    return () => { listeners.delete(setScale); };
  }, []);

  useEffect(() => {
    if (savedScale !== undefined) return;
    let current = true;
    AsyncStorage.getItem(KEY).then(raw => {
      if (!current || savedScale !== undefined || !raw) return;
      const stored = JSON.parse(raw)?.scale as ReadingScale;
      if (READING_SCALES.includes(stored)) {
        savedScale = stored;
        listeners.forEach(update => update(stored));
      }
    }).catch(() => {});
    return () => { current = false; };
  }, []);

  const chooseScale = useCallback((next: ReadingScale) => {
    if (next === savedScale) return;
    savedScale = next;
    listeners.forEach(update => update(next));
    void AsyncStorage.setItem(KEY, JSON.stringify({ scale: next })).catch(() => {});
  }, []);

  return { scale, chooseScale };
}

export const readingStyle = (scale: number, size: number, lineHeight: number) => ({
  fontSize: size * scale, lineHeight: lineHeight * scale, fontFamily: fonts.inter,
});
