/**
 * Kundli (birth-chart) data — ported 1:1 from the web prototype
 * (pages/kundli/index.html). Deterministic demo values; a real build
 * would swap these for an ephemeris/astrology API response.
 */

export type Strength = 'solid' | 'soft' | 'plain';

export interface ChartPlanet {
  abbr: string;
  house: number;
}

export interface PlanetRow {
  glyph: string;
  name: string;
  detail: string;
  tag: string;
  strength: Strength;
}

export interface Insight {
  title: string;
  body: string;
}

export interface Tab {
  key: string;
  label: string;
}

export const PROFILE = {
  name: 'Raj Kumar',
  ascendant: 'Leo Ascendant · Moon in Cancer',
  dob: '01 Jan 2000',
  time: '06:42 AM',
  place: 'Jaipur',
};

export const TABS: Tab[] = [
  { key: 'charts', label: 'CHARTS' },
  { key: 'overview', label: 'OVERVIEW' },
  { key: 'planets', label: 'PLANETS' },
  { key: 'dasha', label: 'DASHA' },
  { key: 'yoga', label: 'YOGA' },
  { key: 'dosha', label: 'DOSHA' },
];

export const CHART_PLANETS: ChartPlanet[] = [
  { abbr: 'Su', house: 1 },
  { abbr: 'Mo', house: 4 },
  { abbr: 'Ma', house: 4 },
  { abbr: 'Me', house: 4 },
  { abbr: 'Ve', house: 10 },
  { abbr: 'Ju', house: 10 },
  { abbr: 'Sa', house: 10 },
];

export const KEY_INSIGHT =
  'With Sun rising in your 1st house, you radiate natural leadership. Jupiter in the 8th brings deep wisdom but warns against speculation. Saturn’s aspect on your 10th house suggests slow but solid career growth — especially after 28.';

export const PLANETS: PlanetRow[] = [
  { glyph: '☉', name: 'SUN', detail: '1st House · Leo · 12°', tag: 'Exalted', strength: 'plain' },
  { glyph: '☽', name: 'MOON', detail: '12th House · Cancer · 04°', tag: 'Own Sign', strength: 'plain' },
  { glyph: '♂', name: 'MARS', detail: '3rd House · Libra · 22°', tag: 'Debilitated', strength: 'plain' },
  { glyph: '♃', name: 'JUPITER', detail: '8th House · Pisces · 18°', tag: 'Own Sign', strength: 'plain' },
  { glyph: '♄', name: 'SATURN', detail: '10th House · Taurus · 09°', tag: 'Friendly', strength: 'plain' },
];

export const CURRENT_DASHA = {
  title: 'Jupiter Mahadasha',
  range: 'Mar 2024 – Feb 2040 · 16 yr cycle',
  tag: 'Favourable',
};

export const DASHA_TIMELINE: PlanetRow[] = [
  { glyph: '♃', name: 'JUPITER', detail: 'Mar 2024 – Feb 2040 · running now', tag: 'Active', strength: 'solid' },
  { glyph: '♄', name: 'SATURN', detail: 'Feb 2040 – Feb 2059', tag: 'Upcoming', strength: 'plain' },
  { glyph: '☿', name: 'MERCURY', detail: 'Feb 2059 – Feb 2076', tag: 'Upcoming', strength: 'plain' },
  { glyph: '☵', name: 'KETU', detail: 'Feb 2076 – Feb 2083', tag: 'Upcoming', strength: 'plain' },
];

export const YOGAS: PlanetRow[] = [
  { glyph: '✦', name: 'Gajakesari Yoga', detail: 'Jupiter–Moon angle · wisdom & respect', tag: 'Strong', strength: 'solid' },
  { glyph: '☀', name: 'Budhaditya Yoga', detail: 'Sun–Mercury · sharp intellect', tag: 'Present', strength: 'plain' },
  { glyph: '♚', name: 'Raja Yoga', detail: '5th–9th lords · rise in status', tag: 'Forming', strength: 'plain' },
];

export const DOSHAS: PlanetRow[] = [
  { glyph: '♂', name: 'Mangal Dosha', detail: 'Mars in 3rd · mild effect', tag: 'Low', strength: 'plain' },
  { glyph: '☊', name: 'Kaal Sarp Dosha', detail: 'Not formed in your chart', tag: 'Clear', strength: 'solid' },
  { glyph: '♄', name: 'Sade Sati', detail: 'Begins ~2027 · prepare remedies', tag: 'Watch', strength: 'plain' },
];
