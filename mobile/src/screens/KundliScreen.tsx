import { PlanetIcon } from '../components/PlanetIcon';
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { ActivityIndicator, Animated as RNAnimated, Easing, Modal, Pressable, StyleSheet, Text, View, ViewStyle, StyleProp, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Stop, Rect, Line, Path, Polygon } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { useTheme } from '../theme/ThemeProvider';
import { Theme, fonts, radii } from '../theme/tokens';
import { Screen } from '../components/Screen';
import { BrandHeader } from '../components/BrandHeader';
import { openAppDrawer } from '../navigation/AppDrawerHost';
import { hTap } from '../lib/haptics';
import { track } from '../lib/analytics';
import { TABS, PlanetRow, ChartPlanet } from '../data/kundli';
import { getKundli, getDasha, getAiInsights, getVargaCharts, ApiPlanet, KundliInsight, VargaChart } from '../lib/api';
import { BirthTimeCheck } from '../components/BirthTimeCheck';
import { birthFromProfile, type BirthDetails } from '../lib/birth';
import { useScreen } from '../context/AppConfigProvider';
import { useT, useLang } from '../i18n/LanguageProvider';
import { aSign, aPlanet, aDosha, aYoga, aYogaDetail, aPhrase, aTag, aNakshatra, aAstroText } from '../i18n/astro';
import { ChartExplainModal } from '../components/ChartExplainModal';
import { DIAMOND_HOUSES, KundliChartLabels, squareChartCell } from '../components/KundliChartLabels';
import { ExplainView, explainHouse, explainPlanet, planetFromAbbr } from '../data/jyotish';

type KundliTab = typeof TABS[number]['key'];

const darkPalette = {
  hero: ['#302218', '#1d1713', '#151211'], card: ['#211a16', '#171413'],
  inset: '#110f0e', tile: '#292019', line: '#6b5237',
  ink: '#fff2df', muted: '#ddc9b2', gold: '#f6d28c', purple: '#d6b9ef', purpleTile: '#31253a',
} as const;
const lightPalette = {
  hero: ['#ffedc9', '#fff6e5', '#fffbf3'], card: ['#fffcf5', '#fff6e6'],
  inset: '#fffcf4', tile: '#faebcf', line: '#d6bd94',
  ink: '#2f231a', muted: '#63503e', gold: '#744711', purple: '#654681', purpleTile: '#f0e6f3',
} as const;
const goldButton = ['#fbe5ac', '#edc371'] as const;
const goldInk = '#352210';
const goldRipple = { color: 'rgba(135, 91, 29, 0.22)', foreground: true };
const kundliPalette = (theme: Theme) => theme.isDark ? darkPalette : lightPalette;
const isDevanagari = (value: string) => /[\u0900-\u097f]/.test(value);

// ── live backend → kundli mapping ──
const ABBR: Record<string, string> = { Sun: 'Su', Moon: 'Mo', Mars: 'Ma', Mercury: 'Me', Jupiter: 'Ju', Venus: 'Ve', Saturn: 'Sa', Rahu: 'Ra', Ketu: 'Ke' };
const GLYPH: Record<string, string> = { Sun: '☉', Moon: '☽', Mars: '♂', Mercury: '☿', Jupiter: '♃', Venus: '♀', Saturn: '♄', Rahu: '☊', Ketu: '☋' };
const SIGN_GLYPH: Record<string, string> = { Aries: '♈', Taurus: '♉', Gemini: '♊', Cancer: '♋', Leo: '♌', Virgo: '♍', Libra: '♎', Scorpio: '♏', Sagittarius: '♐', Capricorn: '♑', Aquarius: '♒', Pisces: '♓' };
// row model used by the tables — PlanetRow plus optional zebra/highlight decorations
type KRow = PlanetRow & { signGlyph?: string; highlight?: boolean };
// "00:00 18/06/2026 +05:30" → epoch ms (local); null if unparseable
function parseStd(std: string): number | null {
  const p = String(std).trim().split(/\s+/);
  const dmy = (p[1] || '').split('/');
  if (dmy.length !== 3) return null;
  const [hh, mm] = (p[0] || '00:00').split(':').map(Number);
  const t = new Date(Number(dmy[2]), (Number(dmy[1]) || 1) - 1, Number(dmy[0]) || 1, hh || 0, mm || 0).getTime();
  return Number.isFinite(t) ? t : null;
}

// ── chart-style support (sign-based for South/East Indian) ──
const SIGN_IDX: Record<string, number> = { Aries: 0, Taurus: 1, Gemini: 2, Cancer: 3, Leo: 4, Virgo: 5, Libra: 6, Scorpio: 7, Sagittarius: 8, Capricorn: 9, Aquarius: 10, Pisces: 11 };
const SIGN_ABBR = ['Ar', 'Ta', 'Ge', 'Cn', 'Le', 'Vi', 'Li', 'Sc', 'Sg', 'Cp', 'Aq', 'Pi'];
const SIGN_ABBR_HI = ['मे', 'वृ', 'मि', 'क', 'सिं', 'कन्', 'तु', 'वृश्', 'ध', 'मक', 'कुं', 'मी'];
const ABBR_HI: Record<string, string> = { Sun: 'सू', Moon: 'चं', Mars: 'मं', Mercury: 'बु', Jupiter: 'गु', Venus: 'शु', Saturn: 'श', Rahu: 'रा', Ketu: 'के' };
// Digits stay English (1, 2, 3) in BOTH languages — an app-wide rule. Hindi mode
// translates month names and labels, never the numerals.
const planetAbbr = (planet: string, lang: 'en' | 'hi') => (lang === 'hi' ? ABBR_HI[planet] : ABBR[planet]) || ABBR[planet] || planet.slice(0, 2);
const signAbbr = (i: number, lang: 'en' | 'hi') => (lang === 'hi' ? SIGN_ABBR_HI[i] : SIGN_ABBR[i]);
// South Indian: signs fixed in a 4x4 grid (Pisces top-left, clockwise). signIndex -> [row,col]
const SOUTH_CELL: Record<number, [number, number]> = {
  11: [0, 0], 0: [0, 1], 1: [0, 2], 2: [0, 3], 3: [1, 3], 4: [2, 3], 5: [3, 3], 6: [3, 2], 7: [3, 1], 8: [3, 0], 9: [2, 0], 10: [1, 0],
};
type ChartStyle = 'north' | 'south' | 'east';
const CHART_STYLES: ChartStyle[] = ['north', 'south', 'east'];
// raw planets -> { signIndex: [abbr,...] }
function planetsBySign(planets: ApiPlanet[], lang: 'en' | 'hi' = 'en'): Record<number, string[]> {
  const map: Record<number, string[]> = {};
  planets.forEach((p) => {
    if (!p.sign) return;
    const i = SIGN_IDX[p.sign]; if (i == null) return;
    (map[i] = map[i] || []).push(planetAbbr(p.planet, lang));
  });
  return map;
}
const houseNum = (h?: string) => { const m = (h || '').match(/\d+/); return m ? Number(m[0]) : null; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MON_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
const fmtDob = (ddmmyyyy: string, lang: 'en' | 'hi' = 'en') => { const [d, m, y] = String(ddmmyyyy || '').split('-'); const mon = lang === 'hi' ? MON_HI[(Number(m) || 1) - 1] : MON[(Number(m) || 1) - 1]; return `${d || ''} ${mon || ''} ${y || ''}`.trim(); }; // 15-06-1990 → 15 Jun 1990
// "00:00 18/06/2026 +05:30" → "Jun 2026"
const fmtMonYr = (std: string, lang: 'en' | 'hi' = 'en') => { const p = String(std || '').split(' '); const dmy = (p[1] || '').split('/'); if (dmy.length !== 3) return lang === 'hi' ? aAstroText(String(std || ''), lang) : String(std || ''); const mon = lang === 'hi' ? MON_HI[(Number(dmy[1]) || 1) - 1] : MON[(Number(dmy[1]) || 1) - 1]; return `${mon} ${dmy[2]}`; };
function dashaToRows(dasha: { lord: string; start: string; end: string; durationText: string }[], lang: 'en' | 'hi' = 'en'): KRow[] {
  const hi = lang === 'hi';
  return (dasha || []).map((d, i) => {
    const dLord = String(d?.lord || '');
    const dDur = String(d?.durationText || '');
    return {
      glyph: GLYPH[dLord] || '✦',
      name: hi ? aPlanet(dLord, lang) : (dLord ? dLord.toUpperCase() : '—'),
      detail: `${fmtMonYr(d?.start, lang)} – ${fmtMonYr(d?.end, lang)} · ${hi ? aAstroText(dDur.replace(/years?/i, 'वर्ष').replace(/months?/i, 'माह'), lang) : dDur}`,
      tag: i === 0 ? (hi ? 'अभी' : 'Now') : aTag('Upcoming', lang),
      strength: (i === 0 ? 'solid' : 'plain') as PlanetRow['strength'],
      highlight: i === 0,
    };
  });
}
// "SunaphaYoga" → "Sunapha Yoga" (trailing digits hata ke)
const prettyName = (n: string) => String(n || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\d+[A-Z]?$/, '').trim();

function yogaToRows(yogas: { name: string; description: string }[], lang: 'en' | 'hi' = 'en'): PlanetRow[] {
  const hi = lang === 'hi';
  return (yogas || []).map((y) => {
    try {
      const yName = prettyName(y?.name);
      const yDesc = String(y?.description || 'Beneficial yoga present in your chart');
      const safeYoga = hi && typeof aYoga === 'function' ? aYoga(yName, lang) : yName;
      const safeDetail = hi && typeof aYogaDetail === 'function' ? aYogaDetail(yDesc, lang) : yDesc;
      const finalDetail = typeof aAstroText === 'function' ? aAstroText(safeDetail, lang) : safeDetail;
      const safeTag = typeof aTag === 'function' ? aTag('Present', lang) : 'Present';
      return {
        glyph: '✦',
        name: safeYoga || yName,
        detail: finalDetail || yDesc,
        tag: safeTag,
        strength: 'soft' as PlanetRow['strength'],
      };
    } catch {
      return {
        glyph: '✦',
        name: String(y?.name || 'Yoga'),
        detail: String(y?.description || ''),
        tag: 'Present',
        strength: 'soft' as PlanetRow['strength'],
      };
    }
  });
}

function doshaToRows(doshas: { name: string; present: boolean; detail: string; tag: string; source?: string }[], lang: 'en' | 'hi' = 'en'): PlanetRow[] {
  const hi = lang === 'hi';
  const G: Record<string, string> = { 'Mangal Dosha': '♂', 'Kaal Sarp Dosha': '☊', 'Sade Sati': '♄' };
  return (doshas || []).map((d) => {
    try {
      const dName = String(d?.name || '');
      const dDetail = String(d?.detail || '');
      const safePhrase = hi && typeof aPhrase === 'function' ? aPhrase(dDetail, lang) : dDetail;
      const det = typeof aAstroText === 'function' ? aAstroText(safePhrase, lang) : safePhrase;
      const safeDosha = hi && typeof aDosha === 'function' ? aDosha(dName, lang) : dName;
      const safeTag = typeof aTag === 'function' ? aTag(String(d?.tag || (d?.present ? 'Present' : 'Clear')), lang) : String(d?.tag || 'Clear');
      return {
        glyph: G[dName] || '☉',
        name: safeDosha || dName,
        detail: det || dDetail,
        tag: safeTag,
        strength: (d?.present ? 'plain' : 'solid') as PlanetRow['strength'],
      };
    } catch {
      return {
        glyph: '☉',
        name: String(d?.name || 'Dosha'),
        detail: String(d?.detail || ''),
        tag: String(d?.tag || 'Clear'),
        strength: (d?.present ? 'plain' : 'solid') as PlanetRow['strength'],
      };
    }
  });
}

function toPlanetRows(planets: ApiPlanet[], lang: 'en' | 'hi' = 'en'): KRow[] {
  const hi = lang === 'hi';
  return (planets || [])
    .filter((p) => p && (p.sign || (p as any)?.Sign))
    .map((p: any) => {
      try {
        const pPlanet = typeof p?.planet === 'string' ? p.planet : (typeof p?.planet === 'object' && p?.planet ? p.planet.Name || '' : String(p?.planet || ''));
        const pSign = typeof p?.sign === 'string' ? p.sign : (typeof p?.sign === 'object' && p?.sign ? p.sign.Name || '' : String(p?.sign || ''));
        const pNakshatra = typeof p?.nakshatra === 'string' ? p.nakshatra : (typeof p?.nakshatra === 'object' && p?.nakshatra ? p.nakshatra.Name || '' : String(p?.nakshatra || ''));
        const rawNakshatra = pNakshatra ? String(pNakshatra).split(' - ')[0] : '';
        const houseRaw = typeof p?.house === 'string' ? p.house : (typeof p?.house === 'object' && p?.house ? p.house.Name || '' : String(p?.house || ''));
        const houseStr = houseRaw ? houseRaw.replace(/House/i, 'House ') : '';
        const house = hi && typeof aAstroText === 'function' ? aAstroText(houseStr, lang) : houseStr;
        const planetStr = pPlanet || '';
        const signStr = pSign || '';
        const degRaw = typeof p?.degreeInSign === 'string' ? p.degreeInSign : String(p?.degreeInSign || '');
        const degStr = degRaw ? degRaw.split("'")[0] : '';
        const planetName = hi && typeof aPlanet === 'function' ? aPlanet(planetStr, lang) : (planetStr ? planetStr.toUpperCase() : '—');
        const signName = hi && typeof aSign === 'function' ? aSign(signStr, lang) : signStr;
        const isRetro = String(p?.isRetrograde || '').toLowerCase() === 'true';
        const isComb = String(p?.isCombust || '').toLowerCase() === 'true';
        const nakName = rawNakshatra && typeof aNakshatra === 'function' ? aNakshatra(rawNakshatra, lang) : rawNakshatra;

        return {
          signGlyph: signStr ? SIGN_GLYPH[signStr] : undefined,
          glyph: GLYPH[planetStr] || '✦',
          name: planetName || planetStr || '—',
          detail: `${house || ''} · ${signName || signStr || ''} · ${degStr || ''}`,
          tag: isRetro
            ? (hi ? 'वक्री' : 'Retrograde')
            : (isComb
              ? (hi ? 'अस्त' : 'Combust')
              : (nakName ? nakName : (hi ? 'मार्गी' : 'Direct'))),
          strength: (isRetro ? 'soft' : 'plain') as PlanetRow['strength'],
        };
      } catch (err) {
        console.warn('[toPlanetRows] error:', err);
        return {
          glyph: '✦',
          name: String(p?.planet || '—'),
          detail: String(p?.sign || ''),
          tag: 'Direct',
          strength: 'plain' as PlanetRow['strength'],
        };
      }
    });
}
function toChartPlanets(planets: ApiPlanet[], lang: 'en' | 'hi' = 'en'): ChartPlanet[] {
  const out: ChartPlanet[] = [];
  (planets || []).forEach((p) => {
    try {
      if (!p || (!p.sign && !(p as any)?.Sign)) return;
      const house = houseNum(p.house);
      if (!house || !DIAMOND_HOUSES[house]) return;
      const pName = typeof p.planet === 'string' ? p.planet : (typeof p.planet === 'object' && p.planet ? (p.planet as any).Name || '' : String(p.planet || ''));
      out.push({ abbr: planetAbbr(pName, lang), house });
    } catch {}
  });
  return out;
}
function toChartPlanetsBySign(planets: ApiPlanet[], ascendantSign: string | null | undefined, lang: 'en' | 'hi' = 'en'): ChartPlanet[] {
  const lagnaIdx = ascendantSign ? SIGN_IDX[ascendantSign] : null;
  if (lagnaIdx == null) return [];
  const out: ChartPlanet[] = [];
  (planets || []).forEach((p) => {
    try {
      if (!p) return;
      const pSign = typeof p.sign === 'string' ? p.sign : (typeof p.sign === 'object' && p.sign ? (p.sign as any).Name || '' : String(p.sign || ''));
      if (!pSign) return;
      const idx = SIGN_IDX[pSign]; if (idx == null) return;
      const house = ((idx - lagnaIdx + 12) % 12) + 1;
      const pPlanet = typeof p.planet === 'string' ? p.planet : (typeof p.planet === 'object' && p.planet ? (p.planet as any).Name || '' : String(p.planet || ''));
      out.push({ abbr: planetAbbr(pPlanet, lang), house });
    } catch {}
  });
  return out;
}

function PageSparkle({ color }: { color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill={color}>
      <Path d="M12 2l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
    </Svg>
  );
}

function TitleOrnament({ color, flip }: { color: string; flip?: boolean }) {
  return (
    <Svg width={34} height={14} viewBox="0 0 60 14" style={flip ? { transform: [{ scaleX: -1 }] } : undefined}>
      <Defs>
        <SvgGradient id="kundliOrn" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={color} stopOpacity={0} />
          <Stop offset="0.6" stopColor={color} stopOpacity={0.9} />
          <Stop offset="1" stopColor="#fce8a8" />
        </SvgGradient>
      </Defs>
      <Path d="M0 7 H44" stroke="url(#kundliOrn)" strokeWidth={1.2} />
      <Path d="M44 7 L52 3 L52 11 Z" fill={color} />
      <Path d="M56 4.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z" fill="none" stroke={color} strokeWidth={1} />
    </Svg>
  );
}

function CrownIcon({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill={color}>
      <Path d="M2 8l4 6 5-7 5 7 4-4-2 12H4z" />
    </Svg>
  );
}

function PageHero() {
  const { theme } = useTheme();
  const k = useScreen('kundli');
  const hi = useLang().lang === 'hi';
  const palette = kundliPalette(theme);
  return (
    <View style={styles.pageHero}>
      <TitleOrnament color={palette.gold} />
      <PageSparkle color={palette.gold} />
      <Text accessibilityRole="header" style={[styles.pageHeroTitle, hi && styles.hindiBold, { color: palette.gold }]}>{k.t('pageTitle', hi ? 'कुंडली' : 'KUNDLI')}</Text>
      <PageSparkle color={palette.gold} />
      <TitleOrnament color={palette.gold} flip />
    </View>
  );
}

function BirthEmblem({ color, line }: { color: string; line: string }) {
  return (
    <Svg width={68} height={68} viewBox="0 0 68 68" fill="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Circle cx={34} cy={34} r={32} stroke={line} />
      <Circle cx={34} cy={34} r={26} stroke={line} strokeDasharray="1 2.6" />
      <Path d="M34 11L57 34 34 57 11 34Z" stroke={line} />
      <Path d="M34 16L38 30 52 34 38 38 34 52 30 38 16 34 30 30Z" fill={color} />
      <Circle cx={34} cy={34} r={4} fill={line} />
      <Path d="M12 8v8M8 12h8M55 52v8M51 56h8" stroke={color} strokeLinecap="round" />
    </Svg>
  );
}

function BirthDetail({ kind, label, value, palette }: {
  kind: 'date' | 'time' | 'place'; label: string; value: string; palette: ReturnType<typeof kundliPalette>;
}) {
  const path = kind === 'date'
    ? 'M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM7 2v4m10-4v4M3 9h18m-14 5h3m4 0h3'
    : kind === 'time'
      ? 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-15v5l3 2'
      : 'M20 10c0 5-8 11-8 11s-8-6-8-11a8 8 0 1 1 16 0Zm-8 2.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z';
  return (
    <View style={styles.metaCell}>
      <View style={[styles.metaIcon, { backgroundColor: palette.tile }]} importantForAccessibility="no-hide-descendants">
        <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={palette.gold} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><Path d={path} /></Svg>
      </View>
      <View style={styles.metaCopy}>
        <Text style={[styles.metaKey, isDevanagari(label) && styles.hindiBold, { color: palette.muted }]}>{label}</Text>
        <Text style={[styles.metaVal, isDevanagari(value) && styles.hindiBold, { color: palette.ink }]}>{value}</Text>
      </View>
    </View>
  );
}

function KundliCard({
  children,
  hero,
}: {
  children: React.ReactNode;
  hero?: boolean;
}) {
  const { theme } = useTheme();
  const palette = kundliPalette(theme);

  return (
    <LinearGradient
      colors={hero ? palette.hero : palette.card}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.cardBody, { borderColor: palette.line }]}
    >
      {children}
    </LinearGradient>
  );
}

function Pill({ label, solid }: { label: string; solid?: boolean }) {
  const { theme } = useTheme();
  const palette = kundliPalette(theme);
  return (
    <View style={[styles.pill, { borderColor: palette.line, backgroundColor: solid ? goldButton[1] : palette.tile }]}>
      <Text style={[styles.pillText, isDevanagari(label) && styles.hindiBold, { color: solid ? goldInk : palette.gold }]}>{label}</Text>
    </View>
  );
}

function CardHead({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  const hi = useLang().lang === 'hi';
  return <Text accessibilityRole="header" style={[styles.cardHead, hi && styles.hindiBold, { color: kundliPalette(theme).gold }]}>{children}</Text>;
}

function ReadingStatus({ label, busy }: { label: string; busy?: boolean }) {
  const { theme } = useTheme();
  const palette = kundliPalette(theme);
  return (
    <View style={styles.readingStatus} accessibilityLiveRegion="polite" accessibilityState={{ busy }}>
      {busy && <ActivityIndicator size="small" color={palette.gold} />}
      <Text style={[styles.statusText, { color: palette.muted }]}>{label}</Text>
    </View>
  );
}

const Row = React.memo(function Row({ row, theme, last, alt }: { row: KRow; theme: Theme; last?: boolean; alt?: boolean }) {
  const palette = kundliPalette(theme);
  return (
    <View
      style={[
        styles.planetRow,
        { borderBottomColor: palette.line },
        alt && { backgroundColor: palette.inset, borderRadius: 10 },
        row.highlight && { backgroundColor: palette.tile, borderRadius: 12, borderBottomWidth: 0 },
        last && styles.noBorder,
      ]}
    >
      <View style={[styles.glyph, { backgroundColor: palette.tile, borderColor: palette.line }]}>
        <PlanetIcon planet={row.glyph} size={26} color={palette.gold} />
      </View>
      <View style={styles.planetInfo}>
        <Text style={[styles.planetName, isDevanagari(row.name) && styles.hindiBold, { color: palette.ink }]}>{row.name}</Text>
        <Text style={[styles.planetDetail, { color: palette.muted }]}>{row.detail}</Text>
      </View>
      {!!row.signGlyph && <Text style={[styles.signGlyphCol, { color: palette.gold }]}>{row.signGlyph}</Text>}
      <Pill label={row.tag} solid={row.strength === 'solid'} />
    </View>
  );
});

function RowList({ rows, zebra }: { rows: KRow[]; zebra?: boolean }) {
  const { theme } = useTheme();
  return (
    <View>
      {rows.map((r, i) => (
        <Row key={`${r.name}-${r.tag}`} row={r} theme={theme} last={i === rows.length - 1} alt={!!zebra && i % 2 === 1} />
      ))}
    </View>
  );
}

/* Defers mounting of below-the-fold sections so the first paint is instant.
   Children stay unmounted until `delay` ms after this component appears. */
function Deferred({ delay = 60, children }: { delay?: number; children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  if (!ready) return null;
  return <>{children}</>;
}

/* Consistent gold section header between blocks — label + thin gradient divider. */
function SectionTitle({ label }: { label: string }) {
  const { theme } = useTheme();
  const palette = kundliPalette(theme);
  return (
    <View style={styles.secTitleWrap}>
      <Text accessibilityRole="header" style={[styles.secTitleText, isDevanagari(label) && styles.hindiBold, { color: palette.gold }]}>{label}</Text>
      <View style={[styles.secTitleRule, { backgroundColor: palette.line }]} />
    </View>
  );
}

function GlancePanel({ items }: { items: { glyph: string; label: string; value: string }[] }) {
  const { theme } = useTheme();
  const palette = kundliPalette(theme);
  const { fontScale } = useWindowDimensions();
  return (
    <View style={[styles.glanceRow, fontScale >= 1.5 && styles.stacked]}>
      {items.map((it, index) => (
        <View
          key={it.label}
          style={[
            styles.glanceCell,
            { borderColor: palette.line, backgroundColor: palette.tile },
          ]}
        >
          <View style={[styles.glanceGlyph, { backgroundColor: index === 2 ? palette.purpleTile : palette.inset }]}>
            <PlanetIcon planet={it.glyph} size={22} color={index === 2 ? palette.purple : palette.gold} />
          </View>
          <Text style={[styles.glanceLabel, isDevanagari(it.label) && styles.hindiBold, { color: palette.muted }]}>{it.label}</Text>
          <Text style={[styles.glanceValue, isDevanagari(it.value) && styles.hindiBold, { color: palette.ink }]}>{it.value}</Text>
        </View>
      ))}
    </View>
  );
}

/* Current Mahadasha strip — planet glyph, eyebrow, lord + range and a thin gold
   progress bar showing how far through the mahadasha we are right now. */
function DashaStrip({ lord, title, range, progress }: { lord: string; title: string; range: string; progress: number | null }) {
  const { theme } = useTheme();
  const palette = kundliPalette(theme);
  const hi = useLang().lang === 'hi';
  const pct = progress != null ? Math.round(progress * 100) : null;
  return (
    <View style={[styles.dashaStrip, { borderColor: palette.line, backgroundColor: palette.card[0] }]}>
      <View style={styles.dashaStripTop}>
        <View style={[styles.dashaStripGlyph, { backgroundColor: palette.tile, borderColor: palette.line }]}>
          <PlanetIcon planet={lord} size={32} color={palette.gold} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.dashaEyebrow, { color: palette.gold }]}>{hi ? 'वर्तमान महादशा' : 'CURRENT MAHADASHA'}</Text>
          <Text style={[styles.dashaStripTitle, hi && styles.hindiBold, { color: palette.ink }]}>{title}</Text>
          <Text style={[styles.dashaStripRange, { color: palette.muted }]}>{range}</Text>
        </View>
        {pct != null && (
          <View style={styles.dashaPctWrap}>
            <Text style={[styles.dashaPct, { color: palette.gold }]}>{pct}%</Text>
            <Text style={[styles.dashaPctSub, { color: palette.muted }]}>{hi ? 'पूर्ण' : 'done'}</Text>
          </View>
        )}
      </View>
      {pct != null && (
        <View style={[styles.dashaTrack, { backgroundColor: theme.isDark ? 'rgba(233,184,80,0.14)' : 'rgba(176,115,22,0.12)' }]}>
          <LinearGradient colors={goldButton} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.dashaFill, { flex: Math.max(2, pct) }]} />
          <View style={{ flex: 100 - Math.max(2, pct) }} />
        </View>
      )}
    </View>
  );
}

/* Feature grid glyphs shared by the Kundli tools. */
function FeatIcon({ kind, color }: { kind: string; color: string }) {
  switch (kind) {
    case 'milan':
      return <Svg width={22} height={22} viewBox="0 0 24 24" fill={color}><Path d="M12 21s-7.5-4.8-10-9.2C.6 9 1.6 5.5 4.8 4.7 7 4.1 9 5.3 12 8c3-2.7 5-3.9 7.2-3.3C22.4 5.5 23.4 9 22 11.8 19.5 16.2 12 21 12 21z" /></Svg>;
    case 'gochar':
      return <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2}><Path d="M12 2v4M12 18v4M2 12h4M18 12h4" strokeLinecap="round" /><Path d="M12 8a4 4 0 100 8 4 4 0 000-8z" /></Svg>;
    case 'remedies':
      return <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 21.6 7.1 18.2l.9-5.5-4-3.9L9.5 8z" /></Svg>;
    case 'reading':
      return <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d="M12 2l2.4 7.4H22l-6 4.5 2.3 7.1L12 16.9 5.7 21l2.3-7.1-6-4.5h7.6z" /></Svg>;
    case 'timeline':
      return <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d="M12 7v5l3 2" /><Path d="M12 3a9 9 0 100 18 9 9 0 000-18z" /></Svg>;
    default:
      return <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d="M3 17l5-5 4 4 8-8" /><Path d="M17 8h4v4" /></Svg>;
  }
}

const FeatureCard = React.memo(function FeatureCard({ kind, title, sub, nav, theme, onNav }: {
  kind: string; title: string; sub: string; nav: string; theme: Theme; onNav: (nav: string) => void;
}) {
  const palette = kundliPalette(theme);
  const purple = kind === 'reading';
  return (
    <Pressable accessibilityRole="button" android_ripple={goldRipple} onPress={() => onNav(nav)}
      style={[styles.featCard, { borderColor: palette.line, backgroundColor: palette.card[0] }]}>
      <View style={[styles.featIcon, { backgroundColor: purple ? palette.purpleTile : palette.tile }]}>
        <FeatIcon kind={kind} color={purple ? palette.purple : palette.gold} />
      </View>
      <Text style={[styles.featTitle, isDevanagari(title) && styles.hindiBold, { color: palette.ink }]}>{title}</Text>
      <Text style={[styles.featSub, { color: palette.muted }]}>{sub}</Text>
    </Pressable>
  );
});

const SegButton = React.memo(function SegButton({ label, on, theme, onPress, style }: { label: string; on: boolean; theme: Theme; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const palette = kundliPalette(theme);
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} android_ripple={goldRipple} onPress={onPress}
      style={[styles.segBtn, { borderColor: on ? goldButton[1] : palette.line, backgroundColor: palette.tile }, style]}>
      {on && <LinearGradient colors={goldButton} style={StyleSheet.absoluteFill} pointerEvents="none" />}
      <Text style={[styles.segText, isDevanagari(label) && styles.hindiBold, { color: on ? goldInk : palette.gold }]}>{label}</Text>
    </Pressable>
  );
});


type VargaSelection = { chart: VargaChart; style: ChartStyle };

function HoraPlacements({ planets, lang }: { planets: ApiPlanet[]; lang: 'en' | 'hi' }) {
  const { theme } = useTheme();
  const palette = kundliPalette(theme);
  const t = useT();
  const { fontScale } = useWindowDimensions();
  return (
    <View>
      <Text style={[styles.horaNote, { color: palette.muted }]}>{t('kundli.horaNote', 'In this Hora chart, planets are placed in Cancer or Leo.')}</Text>
      <View style={[styles.horaGroups, fontScale >= 1.4 && styles.stacked]}>
        {(['Cancer', 'Leo'] as const).map((sign) => {
          const members = planets.filter((planet) => planet.sign === sign);
          const lunar = sign === 'Cancer';
          const accent = lunar ? palette.purple : palette.gold;
          return (
            <View key={sign} style={[styles.horaGroup, { backgroundColor: lunar ? palette.purpleTile : palette.tile, borderColor: palette.line }]}>
              <Text accessibilityRole="header" style={[styles.horaTitle, lang === 'hi' && styles.hindiBold, { color: accent }]}>
                {lunar ? '☽' : '☉'} {aSign(sign, lang)} · {SIGN_IDX[sign] + 1}
              </Text>
              <View style={styles.horaPlanets}>
                {members.length ? members.map(({ planet }) => (
                  <Text key={planet} style={[styles.horaPlanet, { color: palette.ink, backgroundColor: palette.inset }]}>{aPlanet(planet, lang)}</Text>
                )) : <Text style={[styles.horaNote, { color: palette.muted }]}>{t('kundli.noHoraPlanets', 'No planets')}</Text>}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const VargaChartCard = React.memo(function VargaChartCard({ chart, onAsk, onOpen }: { chart: VargaChart; onAsk: (chart: VargaChart) => void; onOpen: (selection: VargaSelection) => void }) {
  const { theme } = useTheme();
  const palette = kundliPalette(theme);
  const t = useT();
  const { lang } = useLang();
  const isHora = chart.code === 'D2';
  const [localStyle, setLocalStyle] = useState<ChartStyle>(chart.ascendantSign ? 'north' : 'south');
  const important = [
    chart.ascendantSign ? { planet: 'Lagna', sign: chart.ascendantSign } : null,
    ...['Sun', 'Moon', 'Jupiter', 'Venus', 'Saturn', 'Mars']
      .map((name) => chart.planets.find((p) => p.planet === name))
      .filter(Boolean),
  ].filter(Boolean).slice(0, 6) as { planet: string; sign?: string | null }[];
  const northPlanets = toChartPlanetsBySign(chart.planets, chart.ascendantSign, lang);

  return (
    <KundliCard>
      <View style={styles.vargaHeader}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.vargaCode, { color: theme.gold2 }]}>{chart.code}</Text>
          <Text accessibilityRole="header" style={[styles.vargaName, lang === 'hi' && styles.hindiBold, { color: palette.ink }]}>{lang === 'hi' && chart.nameHi ? chart.nameHi : chart.name}</Text>
          {!!chart.sanskrit && <Text style={[styles.vargaSanskrit, { color: theme.textMuted }]}>{chart.sanskrit}</Text>}
        </View>
      </View>

      <ChartStylePicker value={localStyle} onChange={setLocalStyle} allowNorth={!!chart.ascendantSign} />

      <View style={styles.vargaBody}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('kundli.openChart', 'Open full chart')} ${chart.code}`}
          android_ripple={goldRipple}
          onPress={() => { hTap(); onOpen({ chart, style: localStyle }); }}
          style={[styles.vargaChartBox, { borderColor: palette.line, backgroundColor: palette.inset }]}
        >
          <BirthChart style={localStyle} rawPlanets={chart.planets} ascendant={chart.ascendantSign || null} northPlanets={northPlanets} lang={lang} hora={isHora} />
          <View style={[styles.vargaExpand, { borderColor: palette.line, backgroundColor: palette.tile }]}>
            <ExpandIcon color={palette.gold} />
          </View>
        </Pressable>
        {isHora ? <HoraPlacements planets={chart.planets} lang={lang} /> : <View style={styles.vargaPlanetList}>
          {important.map((p) => (
            <View key={`${chart.code}-${p.planet}`} style={[styles.vargaPlanetChip, { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(233,184,80,0.08)' : 'rgba(176,115,22,0.07)' }]}>
              <Text style={[styles.vargaPlanetName, { color: theme.goldText }]} numberOfLines={1}>
                {p.planet === 'Lagna' ? t('kundli.lagna', 'Lagna') : aPlanet(p.planet, lang)}
              </Text>
              <Text style={[styles.vargaPlanetSign, { color: theme.text }]} numberOfLines={1}>{p.sign ? aSign(p.sign, lang) : '-'}</Text>
            </View>
          ))}
        </View>}
      </View>

      <View style={[styles.vargaInfoBox, { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(0,0,0,0.42)' : 'rgba(176,115,22,0.05)' }]}>
        <Text style={[styles.vargaInfoLabel, { color: theme.goldText }]}>{t('kundli.whatItShows', 'What it shows')}</Text>
        <Text style={[styles.vargaInfoText, { color: theme.text }]}>{lang === 'hi' && chart.areaHi ? chart.areaHi : chart.area}</Text>
        <Text style={[styles.vargaWhy, { color: theme.textSoft }]}>{lang === 'hi' && chart.whyHi ? chart.whyHi : chart.why}</Text>
      </View>

      <Pressable
        accessibilityRole="button"
        android_ripple={goldRipple}
        onPress={() => onAsk(chart)}
        style={({ pressed }) => [
          styles.askChartBtn,
          { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(233,184,80,0.10)' : 'rgba(176,115,22,0.08)' },
          pressed && { transform: [{ scale: 0.98 }] },
        ]}
      >
        <Text style={[styles.askChartText, { color: theme.goldText }]}>{t('kundli.askChartAi', 'Explain this')}</Text>
      </Pressable>
    </KundliCard>
  );
});

function ChartStylePicker({ value, onChange, allowNorth = true }: { value: ChartStyle; onChange: (style: ChartStyle) => void; allowNorth?: boolean }) {
  const { theme } = useTheme();
  const t = useT();
  const { fontScale } = useWindowDimensions();
  const options = allowNorth ? CHART_STYLES : CHART_STYLES.filter((key) => key !== 'north');
  return (
    <View accessibilityRole="tablist" style={[styles.segWrap, fontScale >= 1.7 && styles.stacked]}>
      {options.map((key) => (
        <SegButton key={key} label={t(`kundli.${key}`, key)} on={value === key} theme={theme}
          onPress={() => { hTap(); onChange(key); }} />
      ))}
    </View>
  );
}

const BirthChart = React.memo(function BirthChart({ style, rawPlanets, ascendant, northPlanets, lang, svgRef, interactive = false, hora = false }: {
  style: ChartStyle; rawPlanets: ApiPlanet[] | null; ascendant: string | null; northPlanets: ChartPlanet[]; lang: 'en' | 'hi'; svgRef?: any; interactive?: boolean; hora?: boolean;
}) {
  const { theme } = useTheme();
  const palette = kundliPalette(theme);
  const gridGradientId = `kundliGrid${React.useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [a, b, c] = theme.isDark ? ['#fce8a8', '#e9b850', '#a17613'] : ['#3d2809', '#76460a', '#4e330c'];
  const stroke = `url(#${gridGradientId})`;
  const planetFill = palette.ink;
  const chip = palette.inset;
  const numFill = palette.gold;
  const signFill = palette.muted;
  const lagnaIdx = ascendant != null ? (SIGN_IDX[ascendant] ?? -1) : -1;
  const num = (n: number) => String(n); // always English numerals in charts (per request)
  // North: each house shows its RASHI (sign) number, computed from Lagna; fallback to house number
  const rashiOf = (houseN: number) => (lagnaIdx >= 0 ? ((lagnaIdx + houseN - 1) % 12) + 1 : houseN);
  const bySign = style !== 'north' && rawPlanets ? planetsBySign(rawPlanets, lang) : {};
  const horaFill = (signIndex: number) => {
    if (!hora) return undefined;
    if (signIndex === SIGN_IDX.Cancer) return palette.purpleTile;
    if (signIndex === SIGN_IDX.Leo) return palette.tile;
    return undefined;
  };

  // tap-to-explain: any box/number/sign/planet → easy explanation with example.
  // Only active when `interactive` (i.e. the full-screen viewer) — on small preview
  // charts a tap should instead open the full view (handled by the parent).
  const [view, setView] = useState<ExplainView | null>(null);
  const openHouse = interactive ? (h: number) => setView(explainHouse(rawPlanets, ascendant, h, lang)) : undefined;
  const openPlanet = interactive ? (ab: string) => { const name = planetFromAbbr(ab); if (name) setView(explainPlanet(rawPlanets, ascendant, name, lang)); } : undefined;
  const houseOfSignIdx = (si: number) => (lagnaIdx >= 0 ? ((si - lagnaIdx + 12) % 12) + 1 : si + 1);
  const planetLabels = (abbreviations: string[]) => abbreviations.map((abbr) => ({
    text: abbr,
    color: planetFill,
    onPress: openPlanet ? () => openPlanet(abbr) : undefined,
  }));


  return (
    <View style={styles.chartBare}>
      <Svg ref={svgRef} viewBox="0 0 200 200" width="100%" height="100%">
        <Defs>
          <SvgGradient id={gridGradientId} gradientUnits="userSpaceOnUse" x1={10} y1={10} x2={10} y2={190}>
            <Stop offset="0%" stopColor={a} /><Stop offset="60%" stopColor={b} /><Stop offset="100%" stopColor={c} />
          </SvgGradient>
        </Defs>

        {/* subtle filled backdrop → adds depth so the gold lines, numbers & planets pop */}
        <Rect x={10} y={10} width={180} height={180} rx={3} fill={theme.isDark ? 'rgba(12,10,5,0.55)' : 'rgba(255,251,242,0.6)'} />

        {style === 'south' ? (
          <>
            <Rect x={10} y={10} width={180} height={180} stroke={stroke} strokeWidth={1.5} fill="none" />
            {[1, 2, 3].map((i) => <Line key={`v${i}`} x1={10 + i * 45} y1={10} x2={10 + i * 45} y2={190} stroke={stroke} strokeWidth={1.1} />)}
            {[1, 2, 3].map((i) => <Line key={`hl${i}`} x1={10} y1={10 + i * 45} x2={190} y2={10 + i * 45} stroke={stroke} strokeWidth={1.1} />)}
            {Object.keys(SOUTH_CELL).map((si) => {
              const idx = Number(si);
              const [r, col] = SOUTH_CELL[idx];
              const x0 = 10 + col * 45, y0 = 10 + r * 45;
              const isLagna = idx === lagnaIdx;
              const fill = horaFill(idx);
              return (
                <React.Fragment key={si}>
                  {fill && <Rect x={x0 + 1} y={y0 + 1} width={43} height={43} fill={fill} />}
                  {isLagna && <Line x1={x0} y1={y0} x2={x0 + 14} y2={y0 + 14} stroke={planetFill} strokeWidth={1.6} />}
                  <KundliChartLabels
                    region={squareChartCell(x0, y0)}
                    heading={{
                      text: signAbbr(idx, lang),
                      color: isLagna ? planetFill : signFill,
                      onPress: openHouse ? () => openHouse(houseOfSignIdx(idx)) : undefined,
                    }}
                    planets={planetLabels(bySign[idx] || [])}
                    background={fill || chip}
                    dense={hora}
                  />
                </React.Fragment>
              );
            })}
          </>
        ) : style === 'east' ? (
          <>
            {/* East Indian — same square frame, but SIGNS fixed (Aries top-centre, clockwise) + Lagna marked */}
            <Rect x={10} y={10} width={180} height={180} stroke={stroke} strokeWidth={1.5} fill="none" />
            <Line x1={10} y1={10} x2={190} y2={190} stroke={stroke} strokeWidth={1.1} />
            <Line x1={190} y1={10} x2={10} y2={190} stroke={stroke} strokeWidth={1.1} />
            <Line x1={100} y1={10} x2={190} y2={100} stroke={stroke} strokeWidth={1.1} />
            <Line x1={190} y1={100} x2={100} y2={190} stroke={stroke} strokeWidth={1.1} />
            <Line x1={100} y1={190} x2={10} y2={100} stroke={stroke} strokeWidth={1.1} />
            <Line x1={10} y1={100} x2={100} y2={10} stroke={stroke} strokeWidth={1.1} />
            {Object.entries(DIAMOND_HOUSES).map(([house, region]) => {
              const signIdx = Number(house) - 1;
              const isLagna = signIdx === lagnaIdx;
              const fill = horaFill(signIdx);
              return (
                <React.Fragment key={house}>
                  {fill && <Polygon points={region.map(([x, y]) => `${x},${y}`).join(' ')} fill={fill} fillOpacity={0.62} />}
                  <KundliChartLabels
                    region={region}
                    heading={{
                      text: signAbbr(signIdx, lang),
                      color: isLagna ? planetFill : signFill,
                      marked: isLagna,
                      onPress: openHouse ? () => openHouse(houseOfSignIdx(signIdx)) : undefined,
                    }}
                    planets={planetLabels(bySign[signIdx] || [])}
                    background={fill || chip}
                    dense={hora}
                  />
                </React.Fragment>
              );
            })}
          </>
        ) : (
          <>
            <Rect x={10} y={10} width={180} height={180} stroke={stroke} strokeWidth={1.5} fill="none" />
            <Line x1={10} y1={10} x2={190} y2={190} stroke={stroke} strokeWidth={1.1} />
            <Line x1={190} y1={10} x2={10} y2={190} stroke={stroke} strokeWidth={1.1} />
            <Line x1={100} y1={10} x2={190} y2={100} stroke={stroke} strokeWidth={1.1} />
            <Line x1={190} y1={100} x2={100} y2={190} stroke={stroke} strokeWidth={1.1} />
            <Line x1={100} y1={190} x2={10} y2={100} stroke={stroke} strokeWidth={1.1} />
            <Line x1={10} y1={100} x2={100} y2={10} stroke={stroke} strokeWidth={1.1} />
            {Object.entries(DIAMOND_HOUSES).map(([key, region]) => {
              const house = Number(key);
              const sign = rashiOf(house);
              const fill = horaFill(sign - 1);
              return (
                <React.Fragment key={key}>
                  {fill && <Polygon points={region.map(([x, y]) => `${x},${y}`).join(' ')} fill={fill} fillOpacity={0.62} />}
                  <KundliChartLabels
                    region={region}
                    heading={{
                      text: num(sign),
                      color: numFill,
                      onPress: openHouse ? () => openHouse(house) : undefined,
                    }}
                    planets={planetLabels(northPlanets.filter((p) => p.house === house).map((p) => p.abbr))}
                    background={fill || chip}
                    numbered
                    dense={hora}
                  />
                </React.Fragment>
              );
            })}
          </>
        )}
      </Svg>
      {interactive && <ChartExplainModal view={view} lang={lang} onClose={() => setView(null)} />}
    </View>
  );
});

function ExpandIcon({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M15 3h6v6" /><Path d="M9 21H3v-6" /><Path d="M21 3l-7 7" /><Path d="M3 21l7-7" />
    </Svg>
  );
}
function ShareIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" /><Path d="M16 6l-4-4-4 4" /><Line x1={12} y1={2} x2={12} y2={15} />
    </Svg>
  );
}

// Full-screen chart viewer (ANY chart): zoom buttons (+/−/RESET),
// style toggle, share-as-image. Manages its own style state.
function ChartViewer({ visible, onClose, title, planets, ascendant, northPlanets, initialStyle, lang, t, hora }: {
  visible: boolean; onClose: () => void; title: string;
  planets: ApiPlanet[] | null; ascendant: string | null; northPlanets: ChartPlanet[]; initialStyle?: ChartStyle;
  lang: 'en' | 'hi'; t: (k: string, d?: string) => string; hora?: boolean;
}) {
  const { theme } = useTheme();
  const palette = kundliPalette(theme);
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const svgRef = useRef<any>(null);
  const [busy, setBusy] = useState(false);
  const [chartStyle, setChartStyle] = useState<ChartStyle>(initialStyle || (ascendant ? 'north' : 'south'));
  const [zoomLevel, setZoomLevel] = useState(1);
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const canvasSize = Math.min(stage.width, stage.height, 400);
  const panLimitX = Math.max(0, (canvasSize * zoomLevel - stage.width) / 2);
  const panLimitY = Math.max(0, (canvasSize * zoomLevel - stage.height) / 2);
  const offsetX = useSharedValue(0);
  const offsetY = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const chartTransform = useAnimatedStyle(() => ({
    transform: [
      { translateX: Math.max(-panLimitX, Math.min(panLimitX, offsetX.value)) },
      { translateY: Math.max(-panLimitY, Math.min(panLimitY, offsetY.value)) },
      { scale: zoomLevel },
    ],
  }));
  const pan = useMemo(() => Gesture.Pan().enabled(panLimitX > 0 || panLimitY > 0).minDistance(6)
    .onStart(() => {
      'worklet';
      startX.value = Math.max(-panLimitX, Math.min(panLimitX, offsetX.value));
      startY.value = Math.max(-panLimitY, Math.min(panLimitY, offsetY.value));
    })
    .onUpdate(({ translationX, translationY }) => {
      'worklet';
      offsetX.value = Math.max(-panLimitX, Math.min(panLimitX, startX.value + translationX));
      offsetY.value = Math.max(-panLimitY, Math.min(panLimitY, startY.value + translationY));
    }), [offsetX, offsetY, panLimitX, panLimitY, startX, startY]);

  const reset = useCallback(() => {
    setZoomLevel(1);
    offsetX.value = 0;
    offsetY.value = 0;
  }, [offsetX, offsetY]);
  useEffect(() => {
    if (visible) setChartStyle(initialStyle || (ascendant ? 'north' : 'south'));
  }, [ascendant, initialStyle, visible]);
  useEffect(() => { reset(); }, [chartStyle, reset, visible]);

  const zoom = (factor: number) => {
    setZoomLevel((prev) => Math.min(3, Math.max(0.7, Math.round(prev * factor * 100) / 100)));
  };

  const share = () => {
    const node = svgRef.current;
    if (!node || typeof node.toDataURL !== 'function' || busy) return;
    setBusy(true);
    try {
      node.toDataURL(async (b64: string) => {
        try {
          const uri = `${FileSystem.cacheDirectory}kundli-chart.png`;
          await FileSystem.writeAsStringAsync(uri, b64, { encoding: FileSystem.EncodingType.Base64 });
          if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: t('kundli.shareTitle', 'Kundli Chart') });
        } catch { /* ignore */ } finally { setBusy(false); }
      }, { width: 1080, height: 1080 });
    } catch { setBusy(false); }
  };

  if (!visible) return null;

  return (
    <Modal transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose} statusBarTranslucent>
      <GestureHandlerRootView style={[fv.root, { backgroundColor: palette.inset, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
        <View style={fv.header}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('kundli.closeChart', 'Close chart')} android_ripple={goldRipple}
            onPress={() => { hTap(); onClose(); }} style={[fv.iconBtn, { backgroundColor: palette.tile, borderColor: palette.line }]}>
            <Text style={[fv.close, { color: palette.gold }]}>✕</Text>
          </Pressable>
          <Text accessibilityRole="header" style={[fv.title, lang === 'hi' && styles.hindiBold, { color: palette.ink }]}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('kundli.shareChart', 'Share chart')} android_ripple={goldRipple}
            onPress={() => { hTap(); share(); }} style={[fv.iconBtn, { backgroundColor: palette.tile, borderColor: palette.line }, busy && { opacity: 0.4 }]} disabled={busy}>
            <ShareIcon color={palette.gold} />
          </Pressable>
        </View>
        <ChartStylePicker value={chartStyle} onChange={setChartStyle} allowNorth={!!ascendant} />

        <GestureDetector gesture={pan}>
          <View collapsable={false} style={fv.stage} onLayout={({ nativeEvent: { layout } }) => setStage({ width: layout.width, height: layout.height })}>
            <Animated.View style={[fv.canvas, { width: canvasSize, height: canvasSize }, chartTransform]} collapsable={false}>
              <BirthChart style={chartStyle} rawPlanets={planets} ascendant={ascendant} northPlanets={northPlanets} lang={lang} svgRef={svgRef} hora={hora} interactive />
            </Animated.View>
          </View>
        </GestureDetector>

        <View style={fv.zoomBar}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('kundli.zoomOut', 'Zoom out')} android_ripple={goldRipple}
            onPress={() => { hTap(); zoom(1 / 1.3); }} style={[fv.zoomBtn, { borderColor: palette.line, backgroundColor: palette.tile }]}>
            <Text style={[fv.zoomTxt, { color: palette.gold }]}>−</Text>
          </Pressable>
          <Pressable accessibilityRole="button" android_ripple={goldRipple} onPress={() => { hTap(); reset(); }}
            style={[fv.zoomBtn, fv.zoomReset, { borderColor: palette.line, backgroundColor: palette.tile }]}>
            <Text style={[fv.zoomResetTxt, { color: palette.gold }]}>{t('kundli.reset', 'RESET')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('kundli.zoomIn', 'Zoom in')} android_ripple={goldRipple}
            onPress={() => { hTap(); zoom(1.3); }} style={[fv.zoomBtn, { borderColor: palette.line, backgroundColor: palette.tile }]}>
            <Text style={[fv.zoomTxt, { color: palette.gold }]}>+</Text>
          </Pressable>
        </View>
        <Text style={[fv.hint, { color: palette.muted }]}>{zoomLevel > 1
          ? t('kundli.panHint', 'Drag the enlarged chart to see the edges.')
          : t('kundli.chartHint', 'Tap a house or planet for details. Use + or − to resize the chart.')}</Text>
      </GestureHandlerRootView>
    </Modal>
  );
}

function KundliTabs({ tab, onChange }: { tab: KundliTab; onChange: (next: KundliTab) => void }) {
  const { theme } = useTheme();
  const t = useT();
  const { fontScale } = useWindowDimensions();
  const twoColumns = fontScale >= 1.4;

  return (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {TABS.map(({ key, label }) => (
        <SegButton key={key} label={t('kundli.tab.' + key, label)} on={key === tab} theme={theme}
          style={twoColumns ? styles.tabWide : styles.tabCell} onPress={() => onChange(key)} />
      ))}
    </View>
  );
}

export function KundliScreen({ navigation }: any) {
  const { theme } = useTheme();
  const t = useT();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const palette = kundliPalette(theme);
  const reduceMotion = useReducedMotion();
  const { fontScale } = useWindowDimensions();
  const [tab, setTab] = useState<KundliTab>('charts');
  const openMenu = () => openAppDrawer();

  const [birth, setBirth] = useState<BirthDetails | null>();
  const [resolvedBirth, setResolvedBirth] = useState<BirthDetails | null>(null);
  const [live, setLive] = useState<ApiPlanet[] | null>(null);
  const [requestId, setRequestId] = useState(0);
  const loading = birth === undefined || (!!birth && resolvedBirth !== birth);
  const hasChart = !loading && !!birth && !!live?.length;
  const [ascendant, setAscendant] = useState<string | null>(null);
  const [chartStyle, setChartStyle] = useState<ChartStyle>('north');
  const mainStyle = chartStyle === 'north' && !ascendant ? 'south' : chartStyle;
  const [showFull, setShowFull] = useState(false);
  const [vargaSelection, setVargaView] = useState<VargaSelection | null>(null);
  const vargaView = vargaSelection?.chart;

  const [moonSign, setMoonSign] = useState<string | null>(null);
  const [dashaRows, setDashaRows] = useState<KRow[] | null | undefined>();
  const [currentDasha, setCurrentDasha] = useState<{ title: string; range: string; lord: string; progress: number | null } | null>(null);
  const [yogaRows, setYogaRows] = useState<PlanetRow[] | null>(null);
  const [doshaRowsLive, setDoshaRowsLive] = useState<PlanetRow[] | null>(null);
  const [insightsLive, setInsightsLive] = useState<KundliInsight[] | null>(null);
  const [vargaCharts, setVargaCharts] = useState<VargaChart[] | null>(null);
  const [vargaLoading, setVargaLoading] = useState(false);
  const [vargaErr, setVargaErr] = useState<string | null>(null);
  // Progressively mount the 16 heavy SVG divisional charts a few at a time so the
  // JS thread never freezes (rendering all at once on open hung the screen on scroll).
  const [visibleVarga, setVisibleVarga] = useState(3);

  useFocusEffect(useCallback(() => {
    let focused = true;
    void birthFromProfile().then((details) => {
      // Keep calculated data on return from a tool unless the profile changed.
      if (focused) setBirth((previous) => JSON.stringify(previous) === JSON.stringify(details) ? previous : details);
    });
    return () => { focused = false; };
  }, []));

  useEffect(() => {
    if (!birth) return;
    let active = true;
    setResolvedBirth(null);
    setLive(null);
    setAscendant(null);
    setMoonSign(null);
    setDashaRows(undefined);
    setCurrentDasha(null);
    setInsightsLive(null);
    setYogaRows(null);
    setDoshaRowsLive(null);
    setVargaCharts(null);
    setVargaErr(null);
    setVargaLoading(false);
    setVisibleVarga(3);
    setShowFull(false);
    setVargaView(null);

    // Dasha loads independently of the birth chart.
    void (async () => {
      try {
        const result = await getKundli(birth);
        if (!active) return;
        const { planets, ascendant, moonSign, doshas, yogas, insights } = result.data;
        setLive(planets);
        setAscendant(ascendant || null);
        setMoonSign(moonSign || null);
        setDoshaRowsLive(doshas ? doshaToRows(doshas, lang) : null);
        setYogaRows(yogas ? yogaToRows(yogas, lang) : null);
        setInsightsLive(insights || null);
        setVargaLoading(!!planets?.length);
        track('kundli_view');
        if (!planets?.length) return;
      } catch {
        return;
      } finally {
        if (active) setResolvedBirth(birth);
      }

      try {
        const result = await getVargaCharts(birth);
        if (active) setVargaCharts(result.data.charts || []);
      } catch {
        if (active) setVargaErr('unavailable');
      } finally {
        if (active) setVargaLoading(false);
      }
    })();

    void (async () => {
      try {
        const result = await getDasha(birth);
        if (!active) return;
        const dasha = result.dasha || [];
        setDashaRows(dashaToRows(dasha, lang));
        const current = dasha[0];
        if (!current) return;
        const start = parseStd(current.start);
        const end = parseStd(current.end);
        setCurrentDasha({
          title: lang === 'hi' ? aPlanet(current.lord, lang) + ' महादशा' : current.lord + ' Mahadasha',
          range: fmtMonYr(current.start, lang) + ' – ' + fmtMonYr(current.end, lang),
          lord: current.lord,
          progress: start != null && end != null && end > start ? Math.min(1, Math.max(0, (Date.now() - start) / (end - start))) : null,
        });
      } catch {
        if (active) setDashaRows(null);
      }
    })();
    return () => { active = false; };
  }, [birth, lang, requestId]);

  const shouldLoadInsights = hasChart && tab === 'overview';
  const insightsRequest = useRef<Promise<{ insights: KundliInsight[] }> | null>(null);
  useEffect(() => { insightsRequest.current = null; }, [birth, lang, requestId]);
  useEffect(() => {
    if (!birth || !shouldLoadInsights) return;
    let active = true;
    const request = insightsRequest.current ?? getAiInsights(birth);
    insightsRequest.current = request;
    void request.then(({ insights }) => {
      if (active && insights?.length) setInsightsLive(insights);
    }).catch(() => {
      if (insightsRequest.current === request) insightsRequest.current = null;
    });
    return () => { active = false; };
  }, [birth, lang, requestId, shouldLoadInsights]);

  // Reveal divisional charts in small batches (2 every ~140ms) once they're loaded and
  // the charts tab is open — keeps the first paint instant and scroll smooth, no freeze.
  useEffect(() => {
    if (tab !== 'charts') return;
    const total = vargaCharts ? vargaCharts.length : 0;
    if (visibleVarga >= total) return;
    const id = setTimeout(() => setVisibleVarga((n) => Math.min(n + 2, total)), 140);
    return () => clearTimeout(id);
  }, [tab, vargaCharts, visibleVarga]);

  const planetRows = useMemo(() => live ? toPlanetRows(live, lang) : [], [live, lang]);
  const dashaStatus = dashaRows === undefined ? t('kundli.dashaLoading', 'Preparing Dasha…') : t('kundli.dashaUnavailable', 'Dasha details are currently unavailable.');
  const chartPlanets = useMemo(() => live ? toChartPlanets(live, lang) : [], [live, lang]);

  const moonNakshatra = useMemo(() => {
    const m = live?.find((p) => p && p.planet === 'Moon');
    const nStr = typeof m?.nakshatra === 'string' ? m.nakshatra : (typeof m?.nakshatra === 'object' && m?.nakshatra ? (m.nakshatra as any).Name || '' : String(m?.nakshatra || ''));
    return nStr ? nStr.split(' - ')[0] : null;
  }, [live]);
  const glanceItems = useMemo(() => ([
    { glyph: '↑', label: hi ? 'लग्न' : 'Lagna', value: ascendant ? aSign(ascendant, lang) : '—' },
    { glyph: '☽', label: hi ? 'चंद्र राशि' : 'Moon Sign', value: moonSign ? aSign(moonSign, lang) : '—' },
    { glyph: '✦', label: hi ? 'नक्षत्र' : 'Nakshatra', value: moonNakshatra ? aNakshatra(moonNakshatra, lang) : '—' },
  ]), [hi, lang, ascendant, moonSign, moonNakshatra]);

  const enter = useRef(new RNAnimated.Value(1)).current;
  useEffect(() => {
    if (reduceMotion) return;
    enter.setValue(0);
    const animation = RNAnimated.timing(enter, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [enter, reduceMotion]);
  const enterStyle = reduceMotion ? undefined : { transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] };
  const emblemStyle = reduceMotion ? undefined : {
    transform: [{ rotate: enter.interpolate({ inputRange: [0, 1], outputRange: ['-16deg', '0deg'] }) }],
  };

  // feature grid — same six destinations, same order, same nav targets
  const goNav = useCallback((nav: string) => { hTap(); navigation.navigate(nav); }, [navigation]);
  const features = useMemo(() => ([
    { kind: 'milan', nav: 'KundliMatch', title: t('match.title', 'Kundli Milan'), sub: t('match.entrySub', hi ? '36 गुण मिलान — शादी की अनुकूलता जानें' : '36-guna matching — check marriage compatibility') },
    { kind: 'gochar', nav: 'Gochar', title: t('gochar.title', 'Gochar · Transits'), sub: t('gochar.entrySub', hi ? 'ग्रह अभी कहाँ हैं? उनकी चाल और साढ़े साती के बारे में जानें' : 'Where planets are now — Sade Sati & key transits') },
    { kind: 'remedies', nav: 'Remedies', title: t('rem.title', 'Remedies · Upaay'), sub: t('rem.entrySub', hi ? 'भाग्य रत्न, दोष उपाय और नवग्रह मंत्र' : 'Lucky gemstone, dosha remedies & graha mantras') },
    { kind: 'reading', nav: 'VedicReading', title: t('reading.title', 'Vedic Reading'), sub: t('reading.entrySub', hi ? 'गण-योनि-नाड़ी, गण्डमूल, राजयोग और शास्त्रीय फलादेश' : 'Gana-Yoni-Nadi, Gandmool, Rajyogas & classical readings') },
    { kind: 'timeline', nav: 'LifeTimeline', title: t('timeline.title', 'Life Timeline'), sub: t('timeline.entrySub', hi ? 'किस उम्र में कौन सी दशा — कारण, लाभ, सावधानी' : 'Which dasha at which age — why, benefits & cautions') },
    { kind: 'forecast', nav: 'TransitForecast', title: t('forecast.title', 'Year Forecast'), sub: t('forecast.entrySub', hi ? 'साल-दर-साल साढ़े साती और गुरु गोचर का फल' : 'Year-by-year Sade Sati & Jupiter transit effects') },
  ]), [t, hi]);

  const askAboutChart = useCallback((chart: VargaChart) => {
    hTap();
    navigation.navigate('AiAstrologer', {
      question: `Explain my ${chart.name} (${chart.code}) in simple language. Focus on ${chart.area}.`,
    });
  }, [navigation]);
  const askAboutMainChart = () => {
    hTap();
    navigation.navigate('AiAstrologer', {
      question: lang === 'hi'
        ? 'मेरी जन्म कुंडली का पूरा, सरल भाषा में विश्लेषण दें। अलग-अलग शीर्षकों में बताएँ — स्वभाव और व्यक्तित्व, करियर और धन, रिश्ते और विवाह, स्वास्थ्य, मुख्य शक्तियाँ, और सावधानियाँ — साथ में 1-2 आसान उपाय। मेरा लग्न, राशि, ग्रह-स्थिति और योग के आधार पर।'
        : 'Give a complete, easy-to-understand reading of my birth chart. Use separate sections — personality & nature, career & money, relationships & marriage, health, key strengths, and cautions — plus 1-2 simple remedies. Base it on my ascendant, moon sign, planet placements and yogas.',
    });
  };

  const switchTab = (next: KundliTab) => {
    if (next === tab) return;
    hTap();
    setTab(next);
  };

  return (
    <Screen header={<BrandHeader onMenu={openMenu} onBell={() => navigation.navigate('Notifications')} />}>
      <PageHero />

      <RNAnimated.View style={enterStyle}>
      <KundliCard hero>
        <View style={styles.heroIdentity}>
          <View style={styles.heroIdentityText}>
            <Text style={[styles.heroEyebrow, hi && styles.hindiBold, { color: palette.gold }]}>{t('kundli.birthChart', 'YOUR BIRTH CHART')}</Text>
            {!!birth?.name && (
              <Text accessibilityRole="header" style={[styles.heroName, isDevanagari(birth.name) && styles.hindiBold, { color: palette.ink }]}>{birth.name}</Text>
            )}
          </View>
          {fontScale < 1.5 && (
            <RNAnimated.View style={emblemStyle} pointerEvents="none">
              <BirthEmblem color={palette.gold} line={palette.line} />
            </RNAnimated.View>
          )}
        </View>
        <LinearGradient colors={[palette.gold, palette.line, 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.heroRule} />
        {!!birth && (
          <View style={[styles.metaGrid, { borderColor: palette.line, backgroundColor: palette.inset }]}>
            <View style={[styles.metaRow, fontScale >= 1.5 && styles.stacked]}>
              <BirthDetail kind="date" label={t('kundli.metaDob', 'DOB')} value={fmtDob(birth.dob, lang)} palette={palette} />
              <BirthDetail kind="time" label={t('kundli.metaTime', 'Time')} value={birth.tob} palette={palette} />
            </View>
            {!!birth.place && (
              <View style={[styles.metaPlace, { borderColor: palette.line }]}>
                <BirthDetail kind="place" label={t('kundli.metaPlace', 'Place')} value={birth.place} palette={palette} />
              </View>
            )}
          </View>
        )}

        {loading ? (
          <ReadingStatus busy label={t('kundli.loading', 'Preparing your chart…')} />
        ) : !hasChart ? (
          <>
            <ReadingStatus label={birth
              ? t('kundli.unavailable', 'Your chart is unavailable right now.')
              : t('kundli.birthDetailsNeeded', 'Add your date, time and place of birth to see your Kundli.')} />
            <Pressable accessibilityRole="button" android_ripple={goldRipple} style={styles.primaryAction}
              onPress={() => {
                hTap();
                if (birth) setRequestId((id) => id + 1);
                else navigation.navigate('EditProfile', { returnToKundli: true });
              }}>
              <LinearGradient colors={goldButton} style={styles.aiBtn}>
                <Text style={[styles.aiBtnText, hi && styles.hindiBold]}>{birth ? t('kundli.retry', 'Try again') : t('kundli.addBirthDetails', 'Add birth details')}</Text>
              </LinearGradient>
            </Pressable>
          </>
        ) : (
        <>
        <ChartStylePicker value={mainStyle} onChange={setChartStyle} allowNorth={!!ascendant} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('kundli.openChart', 'Open full chart')} android_ripple={goldRipple}
          onPress={() => { hTap(); setShowFull(true); }} style={[styles.chartAction, { borderColor: palette.line }]}>
          <LinearGradient colors={theme.isDark ? ['#211814', palette.inset] : ['#fff3dc', palette.inset]} style={styles.heroChartFrame}>
            <View style={styles.heroChartCanvas}>
              <BirthChart style={mainStyle} rawPlanets={live} ascendant={ascendant} northPlanets={chartPlanets} lang={lang} />
            </View>
          </LinearGradient>
          <View style={[styles.chartHintRow, { borderColor: palette.line, backgroundColor: palette.tile }]}>
            <Text style={[styles.chartHint, hi && styles.hindiBold, { color: palette.gold }]}>{t('kundli.openChart', 'Open full chart')}</Text>
            <ExpandIcon color={palette.gold} />
          </View>
        </Pressable>

        {/* at-a-glance identity — लग्न · चंद्र राशि · नक्षत्र, right under the chart */}
        <GlancePanel items={glanceItems} />

        {/* Understand this chart — gold CTA button + tagline */}
        <Pressable accessibilityRole="button" android_ripple={goldRipple} onPress={askAboutMainChart} style={styles.primaryAction}>
          <LinearGradient colors={goldButton} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.aiBtn}>
            <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="#2a1c00" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M9.94 14.06A2 2 0 0 0 8.5 12.6L2.4 11a.5.5 0 0 1 0-.96l6.1-1.58A2 2 0 0 0 9.94 7L11.5.9a.5.5 0 0 1 .96 0L14.06 7a2 2 0 0 0 1.44 1.44l6.1 1.58a.5.5 0 0 1 0 .96l-6.1 1.58a2 2 0 0 0-1.44 1.44L12.46 21a.5.5 0 0 1-.96 0z" />
              <Path d="M20 3v4M22 5h-4M4 17v2M5 18H3" />
            </Svg>
            <Text style={[styles.aiBtnText, hi && styles.hindiBold]}>{lang === 'hi' ? 'कुंडली समझें' : 'Understand This Chart'}</Text>
          </LinearGradient>
          <Text style={[styles.aiBtnTag, { color: palette.muted }]}>
            {lang === 'hi' ? 'सरल भाषा में — स्वभाव · करियर · रिश्ते · सेहत · उपाय' : 'In simple words — nature · career · relationships · health · remedies'}
          </Text>
        </Pressable>
        </>
        )}
      </KundliCard>
      </RNAnimated.View>

      {/* main birth chart viewer */}
      <ChartViewer
        visible={hasChart && showFull}
        onClose={() => setShowFull(false)}
        title={t('kundli.chartTitle', lang === 'hi' ? 'जन्मांग चक्र' : 'Birth Chart')}
        planets={live}
        ascendant={ascendant}
        northPlanets={chartPlanets}
        initialStyle={mainStyle}
        lang={lang}
        t={t}
      />
      {/* divisional chart viewer (opens any varga chart) */}
      <ChartViewer
        visible={hasChart && !!vargaView}
        onClose={() => setVargaView(null)}
        title={vargaView ? `${vargaView.code} · ${lang === 'hi' && vargaView.nameHi ? vargaView.nameHi : vargaView.name}` : ''}
        planets={vargaView ? vargaView.planets : null}
        ascendant={vargaView ? (vargaView.ascendantSign || null) : null}
        northPlanets={vargaView ? toChartPlanetsBySign(vargaView.planets, vargaView.ascendantSign || null, lang) : []}
        initialStyle={vargaSelection?.style}
        hora={vargaView?.code === 'D2'}
        lang={lang}
        t={t}
      />

      <Deferred delay={80}>
      {/* current mahadasha strip — skipped silently until dasha loads */}
      {hasChart && !!currentDasha && (
        <DashaStrip lord={currentDasha.lord} title={currentDasha.title} range={currentDasha.range} progress={currentDasha.progress} />
      )}

      <Pressable accessibilityRole="button" android_ripple={goldRipple}
        onPress={() => { hTap(); navigation.navigate('KundliLearn'); }}
        style={[styles.milanEntry, { borderColor: palette.line, backgroundColor: palette.card[0] }]}
      >
        <View style={[styles.milanIcon, { backgroundColor: palette.purpleTile }]}>
          <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={palette.purple} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5v-15z" />
            <Path d="M5 5.5A2.5 2.5 0 0 1 7.5 8H19" />
            <Path d="M9 11h5M9 14h4" />
            <Path d="M17 10l.7 1.7L19.5 12l-1.8.7L17 14.5l-.7-1.8-1.8-.7 1.8-.3z" />
          </Svg>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.milanTitle, hi && styles.hindiBold, { color: palette.ink }]}>{t('learnKundli.title', lang === 'hi' ? 'कुंडली सीखें' : 'Learn Kundli')}</Text>
          <Text style={[styles.milanSub, { color: palette.muted }]}>
            {t('learnKundli.entrySub', lang === 'hi' ? 'बिलकुल basic से chart, लग्न, चंद्र राशि, दशा, गोचर और पंचांग को कहानी की तरह समझें' : 'Start from zero: charts, lagna, moon sign, dasha, transits and panchang in story format')}
          </Text>
        </View>
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={theme.gold2} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d="M9 18l6-6-6-6" /></Svg>
      </Pressable>
      {birth && <BirthTimeCheck birth={birth} key={JSON.stringify(birth)} />}
      <Pressable accessibilityRole="button" android_ripple={goldRipple}
        onPress={() => { hTap(); navigation.navigate('BrihatKundli'); }}
        style={[styles.milanEntry, { marginTop: 10, borderColor: palette.line, backgroundColor: palette.card[0] }]}
      >
        <View style={[styles.milanIcon, { backgroundColor: palette.tile }]}>
          <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={palette.gold} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H20v18H7.5A2.5 2.5 0 0 0 5 22V4.5z" />
            <Path d="M5 4.5A2.5 2.5 0 0 1 7.5 7H20" />
            <Path d="M9 11h7M9 15h5" />
          </Svg>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.milanTitle, hi && styles.hindiBold, { color: palette.ink }]}>{t('brihat.title', lang === 'hi' ? 'बृहत कुंडली रिपोर्ट' : 'Brihat Kundli Report')}</Text>
          <Text style={[styles.milanSub, { color: palette.muted }]}>
            {t('brihat.entrySub', lang === 'hi' ? 'कुंडली, दशा और ग्रहों की चाल का आपके जीवन पर क्या असर है, जानें' : 'Charts, varga, dasha, dosha, transits and domain-wise advanced report')}
          </Text>
        </View>
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={theme.gold2} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d="M9 18l6-6-6-6" /></Svg>
      </Pressable>

      </Deferred>

      {/* feature grid — same six destinations, same order, premium 2-column cards */}
      <Deferred delay={160}>
        <SectionTitle label={hi ? 'कुंडली सेवाएँ' : 'KUNDLI TOOLS'} />
        <View style={styles.featGrid}>
          {features.map((f) => (
            <FeatureCard key={f.nav} kind={f.kind} title={f.title} sub={f.sub} nav={f.nav} theme={theme} onNav={goNav} />
          ))}
        </View>
      </Deferred>

      {hasChart && <>
      <Deferred delay={240}>
        <SectionTitle label={hi ? 'विस्तृत विश्लेषण' : 'DETAILED ANALYSIS'} />
        <KundliTabs tab={tab} onChange={switchTab} />
      </Deferred>

      <Deferred delay={320}>
      <View style={styles.tabContent} collapsable={false}>
        {tab === 'overview' && (
          <View style={styles.cardStack}>
            <KundliCard>
              <CardHead>{t('kundli.keyInsights', 'KEY INSIGHTS')}</CardHead>
              {insightsLive?.length ? (
                <View style={{ gap: 12 }}>
                  {insightsLive.map((it, i) => (
                    <View key={i} style={styles.insightRow}>
                      <View style={[styles.insightDot, { backgroundColor: theme.gold1 }]} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.insightTitle, { color: theme.gold1 }]}>{aAstroText(it.title, lang)}</Text>
                        <Text style={[styles.insight, { color: theme.textSoft, marginTop: 2 }]}>{aAstroText(it.text, lang)}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : (
                <ReadingStatus label={t("kundli.insightsUnavailable", "Insights are currently unavailable.")} />
              )}
            </KundliCard>
            <KundliCard>
              <CardHead>{t('kundli.planetaryPositions', 'PLANETARY POSITIONS')}</CardHead>
              <RowList rows={planetRows} zebra />
            </KundliCard>
            <KundliCard>
              <CardHead>{t('kundli.currentDasha', 'CURRENT DASHA')}</CardHead>
              {currentDasha ? <View style={styles.dashaRow}>
                <View style={styles.dashaText}>
                  <Text style={[styles.dashaTitle, { color: theme.text }]}>{currentDasha.title}</Text>
                  <Text style={[styles.dashaRange, { color: theme.textMuted }]}>{aAstroText(currentDasha.range, lang)}</Text>
                </View>
                <Pill label={t('kundli.running', 'Running')} solid />
              </View> : <ReadingStatus busy={dashaRows === undefined} label={dashaStatus} />}
            </KundliCard>
          </View>
        )}

        {tab === 'charts' && (
          <View style={styles.cardStack}>
            <KundliCard>
              <CardHead>{t('kundli.divisionalCharts', 'DIVISIONAL CHARTS')}</CardHead>
              <Text style={[styles.insight, { color: theme.textSoft }]}>
                {t('kundli.calculated', 'Calculated from your birth details and precise planetary positions')}.
              </Text>
              {vargaLoading && <ReadingStatus busy label={t('kundli.chartLoading', 'Preparing divisional charts...')} />}
              {(!!vargaErr || vargaCharts?.length === 0) && <ReadingStatus label={t('kundli.chartUnavailable', 'Divisional charts are unavailable right now.')} />}
            </KundliCard>

            {(vargaCharts || []).slice(0, visibleVarga).map((chart) => <VargaChartCard key={chart.code} chart={chart} onAsk={askAboutChart} onOpen={setVargaView} />)}
            {!!vargaCharts && visibleVarga < vargaCharts.length && (
              <Text style={[styles.statusText, { color: palette.gold, textAlign: 'center', paddingVertical: 10 }]}>
                {t('kundli.chartLoadingMore', 'Loading more charts…')}
              </Text>
            )}
          </View>
        )}

        {tab === 'planets' && (
          <KundliCard>
            <CardHead>{t('kundli.planetaryPositions', 'PLANETARY POSITIONS')}</CardHead>
            <RowList rows={planetRows} zebra />
          </KundliCard>
        )}

        {tab === 'dasha' && (
          <KundliCard>
            <CardHead>{t('kundli.vimshottari', 'VIMSHOTTARI TIMELINE')}</CardHead>
            {dashaRows?.length ? <RowList rows={dashaRows} /> : <ReadingStatus busy={dashaRows === undefined} label={dashaStatus} />}
          </KundliCard>
        )}

        {tab === 'yoga' && (
          <KundliCard>
            <CardHead>{t('kundli.auspiciousYogas', 'AUSPICIOUS YOGAS')}</CardHead>
            {yogaRows?.length ? <RowList rows={yogaRows} /> : <ReadingStatus label={yogaRows ? t("kundli.noYogas", "No yogas reported.") : t("kundli.dataUnavailable", "Details are currently unavailable.")} />}
          </KundliCard>
        )}

        {tab === 'dosha' && (
          <KundliCard>
            <CardHead>{t('kundli.doshaCheck', 'DOSHA CHECK')}</CardHead>
            {doshaRowsLive?.length ? <RowList rows={doshaRowsLive} /> : <ReadingStatus label={doshaRowsLive ? t("kundli.noDoshas", "No doshas reported.") : t("kundli.dataUnavailable", "Details are currently unavailable.")} />}
          </KundliCard>
        )}
      </View>
      </Deferred>
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHero: {
    marginTop: 13,
    marginBottom: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  pageHeroTitle: {
    fontFamily: fonts.cinzel,
    fontSize: 23,
    letterSpacing: 2,
    flexShrink: 1,
    textAlign: 'center',
    textTransform: 'uppercase',
  },

  hindiBold: { fontFamily: fonts.devanagariBold, letterSpacing: 0, textTransform: 'none', lineHeight: undefined },
  stacked: { flexDirection: 'column' },
  cardBody: {
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: 14,
    overflow: 'hidden',
  },
  cardStack: {
    gap: 15,
  },

  heroIdentity: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 4 },
  heroIdentityText: { flex: 1, minWidth: 0 },
  heroEyebrow: { fontFamily: fonts.interBold, fontSize: 11, letterSpacing: 1.2 },
  heroName: {
    fontFamily: fonts.playfairBold,
    fontSize: 29,
    marginTop: 3,
  },
  heroRule: { height: 1, marginVertical: 10 },
  readingStatus: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12, alignSelf: 'stretch' },
  statusText: { flexShrink: 1, fontFamily: fonts.interMed, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  metaGrid: { borderRadius: 15, borderWidth: 1, overflow: 'hidden' },
  metaRow: { flexDirection: 'row' },
  metaPlace: { borderTopWidth: StyleSheet.hairlineWidth },
  metaCell: {
    flex: 1,
    flexDirection: 'row',
    paddingVertical: 8,
    paddingHorizontal: 9,
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  metaIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  metaCopy: { flex: 1, minWidth: 0 },
  metaKey: {
    fontFamily: fonts.interSemi,
    fontSize: 11,
  },
  metaVal: {
    fontFamily: fonts.interSemi,
    fontSize: 13,
    marginTop: 1,
  },
  chartBare: { width: '100%', height: '100%' },
  milanEntry: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, padding: 14, borderRadius: radii.lg, borderWidth: 1, overflow: 'hidden' },
  milanIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  milanTitle: { fontFamily: fonts.playfairBold, fontSize: 17 },
  milanSub: { fontFamily: fonts.inter, fontSize: 12, marginTop: 3, lineHeight: 18 },
  chartAction: { alignSelf: 'stretch', borderRadius: radii.lg, borderWidth: 1, marginTop: 10, overflow: 'hidden' },
  heroChartFrame: { alignItems: 'center', padding: 6 },
  heroChartCanvas: { width: '100%', maxWidth: 356, aspectRatio: 1 },
  chartHintRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 46, paddingHorizontal: 14, paddingVertical: 5, borderTopWidth: StyleSheet.hairlineWidth },
  chartHint: { fontFamily: fonts.interSemi, fontSize: 14, flexShrink: 1 },
  segWrap: { flexDirection: 'row', gap: 6, marginTop: 14, alignSelf: 'stretch' },
  segBtn: { flex: 1, minWidth: 0, minHeight: 48, paddingVertical: 6, paddingHorizontal: 5, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  segText: { fontFamily: fonts.interSemi, fontSize: 13, textAlign: 'center' },

  // at-a-glance identity chips (लग्न · राशि · नक्षत्र)
  glanceRow: { flexDirection: 'row', gap: 7, marginTop: 12, alignSelf: 'stretch' },
  glanceCell: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 5, alignItems: 'center' },
  glanceGlyph: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  glanceGlyphText: { fontSize: 14, lineHeight: 18 },
  glanceLabel: { fontFamily: fonts.interSemi, fontSize: 11, textAlign: 'center', marginTop: 6 },
  glanceValue: { fontFamily: fonts.playfair, fontSize: 15, marginTop: 3, textAlign: 'center' },

  // current mahadasha strip
  dashaStrip: { borderWidth: 1, borderRadius: radii.lg, padding: 14, marginTop: 18 },
  dashaStripTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dashaStripGlyph: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dashaStripGlyphText: { fontSize: 21, lineHeight: 26 },
  dashaEyebrow: { fontFamily: fonts.interBold, fontSize: 9.5, letterSpacing: 1.4, textTransform: 'uppercase' },
  dashaStripTitle: { fontFamily: fonts.playfairBold, fontSize: 17, marginTop: 2 },
  dashaStripRange: { fontFamily: fonts.inter, fontSize: 11.5, marginTop: 1 },
  dashaPctWrap: { alignItems: 'flex-end' },
  dashaPct: { fontFamily: fonts.interBold, fontSize: 15 },
  dashaPctSub: { fontFamily: fonts.inter, fontSize: 9.5, marginTop: 1 },
  dashaTrack: { flexDirection: 'row', height: 5, borderRadius: 3, marginTop: 12, overflow: 'hidden' },
  dashaFill: { borderRadius: 3 },

  // feature 2-column grid
  featGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  featCard: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: radii.lg, padding: 12, overflow: 'hidden' },
  featIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  featTitle: { fontFamily: fonts.playfairBold, fontSize: 16, marginTop: 8 },
  featSub: { fontFamily: fonts.inter, fontSize: 12, lineHeight: 17, marginTop: 4 },

  secTitleWrap: { marginTop: 24, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  secTitleText: { fontFamily: fonts.cinzel, fontSize: 14, letterSpacing: 0.8, flexShrink: 1 },
  secTitleRule: { height: StyleSheet.hairlineWidth, flex: 1 },

  signGlyphCol: { fontSize: 14, marginRight: 5, flexShrink: 0 },

  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  tabCell: { flexBasis: '30%' },
  tabWide: { flexBasis: '45%' },
  tabContent: {
    minHeight: 162,
  },

  cardHead: {
    fontFamily: fonts.cinzel,
    fontSize: 15,
    letterSpacing: 0.6,
    marginBottom: 9,
    textTransform: 'uppercase',
  },
  insight: {
    fontFamily: fonts.inter,
    fontSize: 12.5,
    lineHeight: 19.4,
  },
  insightRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  insightDot: { width: 6, height: 6, borderRadius: 3, marginTop: 6 },
  insightTitle: { fontFamily: fonts.interSemi, fontSize: 11.5, letterSpacing: 0.4, textTransform: 'uppercase' },

  planetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    paddingHorizontal: 5,
    borderBottomWidth: StyleSheet.hairlineWidth,
    minHeight: 55,
  },
  noBorder: {
    borderBottomWidth: 0,
  },
  glyph: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  glyphText: {
    fontSize: 16,
    lineHeight: 20,
  },
  planetInfo: {
    flex: 1,
    marginHorizontal: 7,
    minWidth: 0,
  },
  planetName: {
    fontFamily: fonts.cinzelSemi,
    fontSize: 14,
  },
  planetDetail: {
    fontFamily: fonts.inter,
    fontSize: 12,
    marginTop: 3,
  },

  vargaHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  vargaCode: {
    fontFamily: fonts.cinzelSemi,
    fontSize: 11,
    letterSpacing: 1.2,
  },
  vargaName: {
    fontFamily: fonts.playfairBold,
    fontSize: 19,
    lineHeight: 24,
    marginTop: 2,
  },
  vargaSanskrit: {
    fontFamily: fonts.interSemi,
    fontSize: 11.5,
    marginTop: 2,
  },
  vargaInfoBox: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginTop: 12,
  },
  vargaInfoLabel: {
    fontFamily: fonts.interBold,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  vargaInfoText: {
    fontFamily: fonts.interSemi,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 5,
  },
  vargaWhy: {
    fontFamily: fonts.inter,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 6,
  },
  vargaBody: {
    gap: 12,
    marginTop: 12,
    alignItems: 'stretch',
  },
  vargaChartBox: {
    width: '100%',
    maxWidth: 330,
    aspectRatio: 1,
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: 18,
    padding: 10,
    overflow: 'hidden',
  },
  vargaExpand: { position: 'absolute', top: 10, right: 10, width: 28, height: 28, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  horaNote: { fontFamily: fonts.inter, fontSize: 12, lineHeight: 18 },
  horaGroups: { flexDirection: 'row', gap: 8, marginTop: 8 },
  horaGroup: { flex: 1, minWidth: 0, borderRadius: 14, borderWidth: 1, padding: 9 },
  horaTitle: { fontFamily: fonts.interBold, fontSize: 14 },
  horaPlanets: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 },
  horaPlanet: { fontFamily: fonts.interSemi, fontSize: 12, paddingVertical: 3, paddingHorizontal: 6, borderRadius: 7, maxWidth: '100%' },
  vargaPlanetList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  vargaPlanetChip: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 88,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 9,
  },
  vargaPlanetName: {
    fontFamily: fonts.interBold,
    fontSize: 10,
    textTransform: 'uppercase',
  },
  vargaPlanetSign: {
    fontFamily: fonts.interSemi,
    fontSize: 12.5,
    marginTop: 2,
  },
  askChartBtn: {
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 13,
  },
  askChartText: {
    fontFamily: fonts.cinzelSemi,
    fontSize: 11.5,
    letterSpacing: 1,
  },
  primaryAction: { marginTop: 14, alignSelf: 'stretch', borderRadius: 14, overflow: 'hidden' },
  aiBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14 },
  aiBtnText: { fontFamily: fonts.interBold, fontSize: 14, color: goldInk, flexShrink: 1, textAlign: 'center' },
  aiBtnTag: { fontFamily: fonts.inter, fontSize: 12, lineHeight: 17, textAlign: 'center', marginTop: 8 },

  dashaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dashaText: {
    flex: 1,
    minWidth: 0,
  },
  dashaTitle: {
    fontFamily: fonts.playfair,
    fontSize: 16,
  },
  dashaRange: {
    fontFamily: fonts.inter,
    fontSize: 11.5,
    marginTop: 2,
  },

  pill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
    maxWidth: '36%',
  },
  pillText: {
    fontFamily: fonts.interSemi,
    fontSize: 10.5,
    letterSpacing: 1.0,
    textTransform: 'uppercase',
  },
});

const fv = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  iconBtn: { width: 48, height: 48, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1, overflow: 'hidden' },
  close: { fontFamily: fonts.inter, fontSize: 20 },
  title: { fontFamily: fonts.playfairBold, fontSize: 19, flex: 1, textAlign: 'center' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginVertical: 10 },
  canvas: { alignSelf: 'center' },
  zoomBar: { flexDirection: 'row', gap: 12, alignSelf: 'center', alignItems: 'center' },
  zoomBtn: { minWidth: 52, minHeight: 48, paddingVertical: 4, paddingHorizontal: 14, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, overflow: 'hidden' },
  zoomTxt: { fontFamily: fonts.interBold, fontSize: 24, lineHeight: 28 },
  zoomReset: { minWidth: 96 },
  zoomResetTxt: { fontFamily: fonts.interSemi, fontSize: 12.5, letterSpacing: 0.5 },
  hint: { fontFamily: fonts.inter, fontSize: 12, textAlign: 'center', marginTop: 12 },
});
