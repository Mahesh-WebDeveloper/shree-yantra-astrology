import type { Theme } from './tokens';

const dark = {
  gold: '#ffdb96', green: '#b8e5c8', blue: '#b8d3f0', orange: '#f8c69b', red: '#f8b9af', purple: '#d3b9e7',
  text: '#fff5e5', textSoft: '#eadbca', textMuted: '#c7b7a4',
  panel: '#211b1b', tile: '#2b2224', inset: '#181315', line: '#78603f',
  tint: { gold: '#43321e', green: '#2b3a2f', blue: '#293443', orange: '#3e2e24', red: '#412e2b', purple: '#372a42' },
  header: ['#3d2b1c', '#271e17', '#1c1614'], hero: ['#45321e', '#2a2018', '#1d1714'],
  action: ['#36281b', '#211b17'], message: ['#3f2e1c', '#281e17'], button: ['#fce8b4', '#f0c877'],
} as const;

const light = {
  gold: '#794800', green: '#315c43', blue: '#2f527c', orange: '#81471d', red: '#893e39', purple: '#65477e',
  text: '#2b2119', textSoft: '#4a392b', textMuted: '#675442',
  panel: '#fffdfa', tile: '#fffaf3', inset: '#f8f0e3', line: '#d7bf99',
  tint: { gold: '#fae7bb', green: '#e6efe5', blue: '#e7eef7', orange: '#f8eadc', red: '#f7e6e1', purple: '#efe6f4' },
  header: ['#ffedc3', '#fff8ea', '#fbf4e7'], hero: ['#ffe8b6', '#fff5df', '#fffaf0'],
  action: ['#fbebc5', '#fffaf0'], message: ['#ffedc1', '#fff8e9'], button: ['#fce7ad', '#f3cf7a'],
} as const;

export function choghadiyaPalette(theme: Theme) {
  return theme.isDark ? dark : light;
}

export const choghadiyaButtonInk = '#482c18';
