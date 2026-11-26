import type { Theme } from './tokens';

const dark = {
  hero: ['#291e18', '#191515', '#131111'], paper: '#1b1616', inset: '#120e10', tile: '#30251e', border: '#6a523b',
  gold: '#f2ce89', ink: '#fff3e3', dim: '#d7c2ab', purple: '#d0b1e5', purpleTile: '#332639',
} as const;

const light = {
  hero: ['#ffedc7', '#fff5e2', '#fffaf2'], paper: '#fffdfa', inset: '#fffaf3', tile: '#f6e6cb', border: '#d1b98f',
  gold: '#754711', ink: '#30241b', dim: '#64503e', purple: '#65477d', purpleTile: '#f0e6f4',
} as const;

export const libraryPalette = (theme: Theme) => theme.isDark ? dark : light;
export const libraryRipple = { color: 'rgba(143, 94, 38, 0.2)', foreground: true } as const;
export const libraryGold = ['#fae6b1', '#eac078'] as const;
export const libraryGoldInk = '#352311';
