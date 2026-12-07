import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Theme, ThemeName, themes } from './tokens';

const STORE_KEY = 'sy.theme';
const launchTheme = requireOptionalNativeModule<{ setLight: (light: boolean) => void }>('LaunchTheme');

interface ThemeCtx {
  theme: Theme;
  name: ThemeName;
  setTheme: (t: ThemeName) => void;
  toggleTheme: () => void;
  ready: boolean;
}

const Ctx = createContext<ThemeCtx | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Dark is the client-approved default (matches the web app).
  const [name, setName] = useState<ThemeName>('dark');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(STORE_KEY);
        if (saved === 'light' || saved === 'dark') setName(saved);
      } catch {}
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (ready) launchTheme?.setLight(name === 'light');
  }, [ready, name]);

  const setTheme = useCallback((t: ThemeName) => {
    setName(t);
    AsyncStorage.setItem(STORE_KEY, t).catch(() => {});
  }, []);

  const toggleTheme = useCallback(() => {
    setName((prev) => {
      const next: ThemeName = prev === 'dark' ? 'light' : 'dark';
      AsyncStorage.setItem(STORE_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo<ThemeCtx>(
    () => ({ theme: themes[name], name, setTheme, toggleTheme, ready }),
    [name, ready, setTheme, toggleTheme]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): ThemeCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}
