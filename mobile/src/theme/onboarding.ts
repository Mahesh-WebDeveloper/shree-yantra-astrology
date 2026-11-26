import type { Theme } from './tokens';

const dark = {
  page: ['#1b130f', '#0b090a', '#0b090a'], hero: ['#39281f', '#251a21', '#181319'],
  panel: '#1b1616', field: '#251e20', tile: '#352619', line: '#654931',
  gold: '#f3ce87', text: '#fff2df', muted: '#d3c0ac',
  plumTile: '#34263c', danger: '#ffb6a4',
  ripple: 'rgba(243,206,135,0.19)',
} as const;

const light = {
  page: ['#fbf0e2', '#fffaf3', '#fffaf3'], hero: ['#ffe9bf', '#fff2db', '#f2e7f2'],
  panel: '#fffdfa', field: '#fffdf8', tile: '#f7e5c6', line: '#cdb48e',
  gold: '#784611', text: '#352518', muted: '#674f3e',
  plumTile: '#f0e5f5', danger: '#89342a',
  ripple: 'rgba(120,70,17,0.16)',
} as const;

export const onboardingPalette = (theme: Theme) => theme.isDark ? dark : light;
export const onboardingGold = ['#fce8b5', '#eac17a'] as const;
export const onboardingInk = '#35230e';
export const onboardingHeading = (theme: Theme): Theme['headingGradient'] => theme.isDark
  ? ['#fff0bd', '#efc77d', '#c7995e']
  : ['#633514', '#77461c', '#4f2c20'];
