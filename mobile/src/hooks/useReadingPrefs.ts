import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fonts } from '../theme/tokens';

const KEY = 'sy.rashifal.reading';
export type ReadingScale = 0.9 | 1 | 1.15;
export const READING_SCALES: readonly ReadingScale[] = [0.9, 1, 1.15];
let savedScale: ReadingScale | undefined;

export function useReadingPrefs() {
  const [scale, setScale] = useState<ReadingScale>(savedScale ?? 1);

  useEffect(() => {
    if (savedScale !== undefined) return;
    let current = true;
    AsyncStorage.getItem(KEY).then(raw => {
      if (!current || savedScale !== undefined || !raw) return;
      const stored = JSON.parse(raw)?.scale as ReadingScale;
      if (READING_SCALES.includes(stored)) {
        savedScale = stored;
        setScale(stored);
      }
    }).catch(() => {});
    return () => { current = false; };
  }, []);

  const stepScale = useCallback((direction: 1 | -1) => {
    const index = READING_SCALES.indexOf(savedScale ?? 1) + direction;
    const next = READING_SCALES[index];
    if (next === undefined) return;
    savedScale = next;
    setScale(next);
    void AsyncStorage.setItem(KEY, JSON.stringify({ scale: next })).catch(() => {});
  }, []);

  return { scale, stepScale };
}

export const readingStyle = (scale: number, size: number, lineHeight: number) => ({
  fontSize: size * scale, lineHeight: lineHeight * scale, fontFamily: fonts.inter,
});
