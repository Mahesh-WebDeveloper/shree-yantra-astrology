import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Modal, Animated, Easing, ScrollView, useWindowDimensions } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Path, Polyline, Defs, RadialGradient, Stop, LinearGradient as SvgGrad } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../theme/ThemeProvider';
import { Theme, fonts, radii } from '../theme/tokens';
import { choghadiyaPalette, choghadiyaButtonInk } from '../theme/choghadiya';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Screen } from '../components/Screen';
import { BrandHeader } from '../components/BrandHeader';
import { ChoghadiyaSymbol } from '../components/icons/ChoghadiyaIcons';
import { CalendarIcon, ClockIcon } from '../components/icons/ProfileIcons';
import {
  buildPeriods, findActive, fmtTime, fmtDate, UPCOMING_BLURB, ColorKey, Period, SunTimes,
} from '../data/choghadiya';
import { ChoghadiyaActivities } from '../components/ChoghadiyaActivities';
import { ChoghadiyaSpecialMessage } from '../components/ChoghadiyaSpecialMessage';
import { hTap, hSelect, hPress, hSuccess } from '../lib/haptics';
import { openAppDrawer } from '../navigation/AppDrawerHost';
import { getSunTimes, getChoghadiyaMessage, getMuhuratPick, MuhuratPick } from '../lib/api';
import { birthFromProfile } from '../lib/birth';
import { locationForPanchang } from '../lib/deviceLocation';
import { useScreen } from '../context/AppConfigProvider';
import { useT, useLang } from '../i18n/LanguageProvider';
import { Lang } from '../i18n/strings';
import { aPeriod, aTag, aPeriodDesc, aBlurb, aDateHi } from '../i18n/astro';

const pad2 = (n: number) => (n < 10 ? '0' : '') + n;
const apiDate = (d: Date) => `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
const keepTimeTogether = (time: string) => time.replace(/ (?=[AP]M\b)/g, '\u00a0');

const accentFor = (theme: Theme, c: ColorKey) => choghadiyaPalette(theme)[c];

const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

// Common activities for the AI Muhurat Finder (en sent to AI, label shown by lang)
const MUHURAT_ACTIVITIES = [
  { en: 'Marriage', hi: 'विवाह' },
  { en: 'Travel / Journey', hi: 'यात्रा' },
  { en: 'New Business / Shop opening', hi: 'नया व्यापार' },
  { en: 'Buying a Vehicle', hi: 'वाहन खरीद' },
  { en: 'Griha Pravesh', hi: 'गृह-प्रवेश' },
  { en: 'Puja / Ritual', hi: 'पूजा' },
  { en: 'Important Meeting / Deal', hi: 'मीटिंग / डील' },
  { en: 'Interview / Exam', hi: 'इंटरव्यू / परीक्षा' },
];

const stripTime = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const sameDay = (a: Date, b: Date) => stripTime(a).getTime() === stripTime(b).getTime();

/** 4-point sparkle used in the Choghadiya titles (web cg-title svg). */
const Sparkle = ({ color, size = 15 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
    <Path d="M12 2l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
  </Svg>
);

/** Gold ornament (fading line → arrow → ring) that flanks the title — mirrors
    the Welcome brand ornament so the heading feels part of the same system. */
const TitleOrnament = ({ color, flip }: { color: string; flip?: boolean }) => (
  <Svg width={34} height={14} viewBox="0 0 60 14" style={flip ? { transform: [{ scaleX: -1 }] } : undefined}>
    <Defs>
      <SvgGrad id="cgOrn" x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0" stopColor={color} stopOpacity={0} />
        <Stop offset="0.6" stopColor={color} stopOpacity={0.9} />
        <Stop offset="1" stopColor="#fce8a8" />
      </SvgGrad>
    </Defs>
    <Path d="M0 7 H44" stroke="url(#cgOrn)" strokeWidth={1.2} />
    <Path d="M44 7 L52 3 L52 11 Z" fill={color} />
    <Circle cx={56} cy={7} r={2.2} fill="none" stroke={color} strokeWidth={1} />
  </Svg>
);

const Chev = ({ color, dir = 'down', size = 12 }: { color: string; dir?: 'down' | 'left' | 'right'; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <Polyline points={dir === 'down' ? '6 9 12 15 18 9' : dir === 'left' ? '15 18 9 12 15 6' : '9 18 15 12 9 6'} />
  </Svg>
);

const CheckIcon = ({ color, size = 17 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
    <Polyline points="20 6 9 17 4 12" />
  </Svg>
);

const PinIcon = ({ color, size = 12 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><Circle cx={12} cy={10} r={3} />
  </Svg>
);

/** Exact port of the web active-card yantra SVG (gold gradient rings + triangles). */
const YantraArt = React.memo(({ size = 64, dark = true }: { size?: number; dark?: boolean }) => (
  <Svg width={size} height={size} viewBox="0 0 120 120" fill="none">
    <Defs>
      <SvgGrad id="cgGold" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor={dark ? '#fce8a8' : '#70420a'} />
        <Stop offset="0.5" stopColor={dark ? '#e9b850' : '#5f3808'} />
        <Stop offset="1" stopColor={dark ? '#a17613' : '#332006'} />
      </SvgGrad>
    </Defs>
    {!dark && <Circle cx={60} cy={60} r={57} fill="#ffffff" opacity={0.86} />}
    <Circle cx={60} cy={60} r={56} stroke="url(#cgGold)" strokeWidth={dark ? 1.5 : 2.3} strokeDasharray="2 4" />
    <Circle cx={60} cy={60} r={48} stroke="url(#cgGold)" strokeWidth={dark ? 1 : 1.7} />
    <Circle cx={60} cy={60} r={32} stroke="url(#cgGold)" strokeWidth={dark ? 1 : 1.7} opacity={dark ? 0.6 : 0.95} />
    <Path d="M60 12 L96 78 H24 Z" stroke="url(#cgGold)" strokeWidth={dark ? 1.5 : 2.4} />
    <Path d="M60 108 L24 42 H96 Z" stroke="url(#cgGold)" strokeWidth={dark ? 1.5 : 2.4} />
    <Path d="M60 28 L80 64 H40 Z" stroke="url(#cgGold)" strokeWidth={dark ? 1 : 1.7} />
    <Path d="M60 92 L40 56 H80 Z" stroke="url(#cgGold)" strokeWidth={dark ? 1 : 1.7} />
    <Circle cx={60} cy={60} r={dark ? 4 : 5} fill="url(#cgGold)" />
  </Svg>
));

/** Pulsing live dot before "CURRENTLY ACTIVE" (web cg-pulse-dot, 1.6s). */
function LiveDot({ color, reduced }: { color: string; reduced: boolean }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true, isInteraction: false }),
        Animated.timing(a, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true, isInteraction: false }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [a, reduced]);
  const opacity = reduced ? 1 : a.interpolate({ inputRange: [0, 1], outputRange: [1, 0.5] });
  return (
    <Animated.View
      style={{
        width: 6, height: 6, borderRadius: 3, backgroundColor: color,
        opacity,
      }}
    />
  );
}

function fmtCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p = (n: number) => (n < 10 ? '0' : '') + n;
  return `${p(h)}:${p(m)}:${p(sec)}`;
}

function CountdownRing({ pct, color, track }: { pct: number; color: string; track: string }) {
  const r = 31;
  const c = 2 * Math.PI * r;
  return (
    <Svg width={70} height={70} viewBox="0 0 70 70">
      <Circle cx={35} cy={35} r={r} stroke={track} strokeWidth={4} fill="none" />
      <Circle
        cx={35} cy={35} r={r} stroke={color} strokeWidth={4} fill="none"
        strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, pct)))} strokeLinecap="round"
        transform="rotate(-90 35 35)"
      />
    </Svg>
  );
}

/** Isolated 1-second countdown ring — keeps the heavy parent screen (list,
    activities, cards) from re-rendering every second. Only this tiny tree ticks. */
function ActiveTimer({
  active, durMin, accent, track, textColor, mutedColor,
}: {
  active: Period | undefined;
  durMin: number;
  accent: string;
  track: string;
  textColor: string;
  mutedColor: string;
}) {
  const t = useT();
  const [, force] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => force((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [active]);

  const pad = (n: number) => (n < 10 ? '0' : '') + n;

  if (active) {
    const nowMs = Date.now();
    const pct = (nowMs - active.start.getTime()) / (active.end.getTime() - active.start.getTime());
    return (
      <View style={styles.ring}>
        <CountdownRing pct={pct} color={accent} track={track} />
        <View style={styles.ringLabel}>
          <Text style={[styles.ringTime, { color: textColor }]}>{fmtCountdown(active.end.getTime() - nowMs)}</Text>
          <Text style={[styles.ringLeft, { color: mutedColor }]}>{t('cg.left', 'LEFT')}</Text>
        </View>
      </View>
    );
  }
  return (
    <View style={styles.ring}>
      <CountdownRing pct={1} color={accent} track={track} />
      <View style={styles.ringLabel}>
        <Text style={[styles.ringTime, { color: textColor }]}>{pad(Math.floor(durMin / 60))}:{pad(durMin % 60)}</Text>
        <Text style={[styles.ringLeft, { color: mutedColor }]}>{t('cg.duration', 'DURATION')}</Text>
      </View>
    </View>
  );
}

function CgCalendar({
  visible, initial, onConfirm, onClose, reduced,
}: {
  visible: boolean;
  initial: Date;
  onConfirm: (d: Date) => void;
  onClose: () => void;
  reduced: boolean;
}) {
  const t = useT();
  const { lang } = useLang();
  const { theme } = useTheme();
  const palette = choghadiyaPalette(theme);
  const today = useMemo(() => stripTime(new Date()), []);
  const [sel, setSel] = useState<Date>(initial);
  const [view, setView] = useState({ y: initial.getFullYear(), m: initial.getMonth() });

  useEffect(() => {
    if (visible) {
      setSel(initial);
      setView({ y: initial.getFullYear(), m: initial.getMonth() });
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const cells = useMemo(() => {
    const first = new Date(view.y, view.m, 1).getDay();
    const days = new Date(view.y, view.m + 1, 0).getDate();
    const prevDays = new Date(view.y, view.m, 0).getDate();
    const arr: { d: number; muted: boolean }[] = [];
    for (let i = first - 1; i >= 0; i--) arr.push({ d: prevDays - i, muted: true });
    for (let d = 1; d <= days; d++) arr.push({ d, muted: false });
    const trailing = (7 - (arr.length % 7)) % 7;
    for (let t = 1; t <= trailing; t++) arr.push({ d: t, muted: true });
    return arr;
  }, [view]);

  const nav = (delta: number) => {
    hSelect();
    let m = view.m + delta;
    let y = view.y;
    if (m < 0) { m = 11; y--; }
    if (m > 11) { m = 0; y++; }
    setView({ y, m });
  };

  return (
    <Modal visible={visible} transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onClose} statusBarTranslucent>
      <View style={cgCal.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={lang === 'hi' ? 'कैलेंडर बंद करें' : 'Close calendar'} />
        <LinearGradient colors={palette.header} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={[cgCal.card, { borderColor: palette.line }]}>
            {/* head */}
            <View style={cgCal.head}>
              <Pressable onPress={() => nav(-1)} accessibilityRole="button" accessibilityLabel={lang === 'hi' ? 'पिछला महीना' : 'Previous month'} style={[cgCal.navBtn, { backgroundColor: palette.tile, borderColor: palette.line }]}>
                <Chev color={palette.gold} dir="left" size={14} />
              </Pressable>
              <Text accessibilityRole="header" style={[cgCal.title, { color: palette.text }]}>{MONTHS_FULL[view.m]} {view.y}</Text>
              <Pressable onPress={() => nav(1)} accessibilityRole="button" accessibilityLabel={lang === 'hi' ? 'अगला महीना' : 'Next month'} style={[cgCal.navBtn, { backgroundColor: palette.tile, borderColor: palette.line }]}>
                <Chev color={palette.gold} dir="right" size={14} />
              </Pressable>
            </View>

              {/* weekday row */}
            <View style={cgCal.dowRow}>
              {DOW.map((d) => <Text key={d} style={[cgCal.dow, { color: palette.textMuted }]}>{d}</Text>)}
            </View>

              {/* day grid */}
            <View style={cgCal.grid}>
              {cells.map((c, i) => {
                if (c.muted) {
                  return <View key={i} style={cgCal.cell}><Text style={[cgCal.dayMuted, { color: palette.textMuted }]}>{c.d}</Text></View>;
                }
                const cur = new Date(view.y, view.m, c.d);
                const isToday = sameDay(cur, today);
                const isSel = sameDay(cur, sel);
                return (
                  <View key={i} style={cgCal.cell}>
                    <Pressable
                      onPress={() => { hSelect(); setSel(cur); }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSel }}
                      style={({ pressed }) => [
                        cgCal.day,
                        isToday && !isSel && { borderColor: palette.gold, backgroundColor: palette.gold + '16' },
                        pressed && { backgroundColor: palette.inset },
                      ]}
                    >
                      {isSel ? (
                        <LinearGradient colors={palette.button} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={cgCal.daySel}>
                          <Text style={cgCal.daySelText}>{c.d}</Text>
                        </LinearGradient>
                      ) : (
                        <Text style={[cgCal.dayText, { color: palette.text }, isToday && { color: palette.gold, fontFamily: fonts.interBold }]}>{c.d}</Text>
                      )}
                    </Pressable>
                  </View>
                );
              })}
            </View>

              {/* footer: TODAY / CONFIRM */}
            <View style={[cgCal.foot, { borderTopColor: palette.line }]}>
              <Pressable
                onPress={() => { hTap(); setSel(today); setView({ y: today.getFullYear(), m: today.getMonth() }); }}
                accessibilityRole="button"
                style={({ pressed }) => [cgCal.btn, { backgroundColor: pressed ? palette.inset : palette.tile, borderColor: palette.line }]}
              >
                <Text style={[cgCal.btnText, { color: palette.gold, fontFamily: lang === 'hi' ? fonts.devanagariBold : fonts.interSemi }]}>{t('cg.calToday', 'TODAY')}</Text>
              </Pressable>
              <Pressable
                onPress={() => { hPress(); onConfirm(sel); }}
                accessibilityRole="button"
                style={({ pressed }) => [cgCal.btnPrimaryWrap, pressed && { opacity: 0.86 }]}
              >
                <LinearGradient colors={palette.button} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={cgCal.btnPrimary}>
                  <Text style={[cgCal.btnText, { color: choghadiyaButtonInk, fontFamily: lang === 'hi' ? fonts.devanagariBold : fonts.interSemi }]}>{t('cg.calConfirm', 'CONFIRM')}</Text>
                </LinearGradient>
              </Pressable>
            </View>
        </LinearGradient>
      </View>
    </Modal>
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

/* Consistent gold section header between blocks — label + thin gradient divider
   (same treatment as the Kundli screen's SectionTitle). */
function SectionTitle({ label }: { label: string }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const { gold, line, text } = choghadiyaPalette(theme);
  return (
    <View style={styles.secTitleWrap}>
      <View style={[styles.sectionMark, { backgroundColor: gold + '19', borderColor: line }]}><Sparkle color={gold} size={17} /></View>
      <Text accessibilityRole="header" style={[styles.secTitleText, { color: text, fontFamily: lang === 'hi' ? fonts.devanagariBold : fonts.cinzelSemi }]}>{label}</Text>
    </View>
  );
}

/* ☀️/🌙 emoji ka rang badla nahi ja sakta — active gold gradient par gold emoji gayab ho
   jaata tha (dono themes me). SVG glyphs stroke/fill lete hai, to ink color hamesha padhne
   laayak contrast me rehta hai. */
const SunGlyph = ({ color }: { color: string }) => (
  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round">
    <Circle cx={12} cy={12} r={4.2} />
    <Path d="M12 2v2.4M12 19.6V22M2 12h2.4M19.6 12H22M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M19.1 4.9l-1.7 1.7M6.6 17.4l-1.7 1.7" />
  </Svg>
);
const MoonGlyph = ({ color }: { color: string }) => (
  <Svg width={14} height={14} viewBox="0 0 24 24" fill={color}>
    <Path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </Svg>
);

/* ‹ › day-hop arrow with spring-press scale (matches the app's press feel).
   Opaque bg — this sits inside the rise()-animated header (Android composite bug). */
const DateArrow = React.memo(function DateArrow({ dir, onPress, theme, lang, reduced }: { dir: 'left' | 'right'; onPress: () => void; theme: Theme; lang: Lang; reduced: boolean }) {
  const sc = useRef(new Animated.Value(1)).current;
  const palette = choghadiyaPalette(theme);
  const pressIn = () => { if (!reduced) Animated.spring(sc, { toValue: 0.92, speed: 36, bounciness: 5, useNativeDriver: true }).start(); };
  const pressOut = () => { if (!reduced) Animated.spring(sc, { toValue: 1, speed: 22, bounciness: 6, useNativeDriver: true }).start(); };
  return (
    <Animated.View style={{ transform: [{ scale: sc }] }}>
      <Pressable
        onPress={onPress}
        onPressIn={pressIn}
        onPressOut={pressOut}
        accessibilityRole="button"
        accessibilityLabel={dir === 'left' ? (lang === 'hi' ? 'पिछला दिन' : 'Previous day') : (lang === 'hi' ? 'अगला दिन' : 'Next day')}
        style={[styles.dateArrow, { borderColor: palette.line, backgroundColor: palette.tile }]}
      >
        <Chev dir={dir} color={palette.gold} size={16} />
      </Pressable>
    </Animated.View>
  );
});

/** Very subtle breathing glow behind the yantra — opacity 0.12↔0.22 over 4s,
    transform/opacity only (native driver), pointerEvents none. */
function BreathGlow({ size, anchor, color, reduced }: { size: number; anchor: number; color: string; reduced: boolean }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: 4000, easing: Easing.inOut(Easing.ease), useNativeDriver: true, isInteraction: false }),
        Animated.timing(a, { toValue: 0, duration: 4000, easing: Easing.inOut(Easing.ease), useNativeDriver: true, isInteraction: false }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [a, reduced]);
  const opacity = reduced ? 0.17 : a.interpolate({ inputRange: [0, 1], outputRange: [0.12, 0.22] });
  const scale = reduced ? 1 : a.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  return (
    <Animated.View
      pointerEvents="none"
      style={{ position: 'absolute', left: -(size - anchor) / 2, top: -(size - anchor) / 2, width: size, height: size, opacity, transform: [{ scale }] }}
    >
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="cgBreath" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={color} stopOpacity={1} />
            <Stop offset="100%" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#cgBreath)" />
      </Svg>
    </Animated.View>
  );
}

/** Memoized rows keep live progress updates local to the active period. */
const PeriodRow = React.memo(function PeriodRow({
  idx, name, time, tag, tone, isActive, isPast, pct, theme, lang,
}: {
  idx: number; name: string; time: string; tag: string; tone: ColorKey;
  isActive: boolean; isPast: boolean; pct: number; theme: Theme; lang: Lang;
}) {
  const palette = choghadiyaPalette(theme);
  const accent = palette[tone];
  const tint = palette.tint[tone];
  const strong = lang === 'hi' ? fonts.devanagariBold : fonts.interSemi;
  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: isActive ? palette.tint.gold : isPast ? palette.inset : palette.tile,
          borderColor: isActive ? accent : palette.line,
        },
      ]}
    >
      {/* 4px left-edge strip in the period's accent — nature readable without reading */}
      <View style={[styles.rowEdge, { backgroundColor: accent }]} pointerEvents="none" />
      <View style={[styles.num, { backgroundColor: palette.tint.gold }]}>
        <Text style={[styles.numText, { color: palette.gold }]}>{idx + 1}</Text>
      </View>
      <View style={[styles.rowIcon, { backgroundColor: tint }]}>
        <ChoghadiyaSymbol name={name} color={accent} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.rowName, { color: palette.text, fontFamily: strong }]}>
          {aPeriod(name, lang).toUpperCase()}{isActive ? (lang === 'hi' ? ' (वर्तमान)' : ' (VARTMAN)') : ''}
        </Text>
        <Text style={[styles.rowTime, { color: palette.textSoft }]}>{keepTimeTogether(time)}</Text>
      </View>
      <Text style={[styles.rowTag, { color: accent, backgroundColor: tint, fontFamily: strong }]}>{tag}</Text>
      {/* live progress along the bottom edge of the running period (same fraction as the hero bar) */}
      {isActive && (
        <View style={[styles.rowFill, { backgroundColor: accent, width: `${Math.min(100, Math.max(0, pct))}%` }]} pointerEvents="none" />
      )}
    </View>
  );
});

/** Upcoming auspicious card — memoized so the 15s tick doesn't re-render the grid. */
const UpcomingCard = React.memo(function UpcomingCard({ name, time, theme, lang }: { name: string; time: string; theme: Theme; lang: Lang }) {
  const palette = choghadiyaPalette(theme);
  const tone = name === 'Amrit' ? 'green' : name === 'Labh' ? 'blue' : 'gold';
  const accent = palette[tone];
  const strong = lang === 'hi' ? fonts.devanagariBold : fonts.interSemi;
  return (
    <LinearGradient colors={palette.action} start={{ x: 0, y: 0 }} end={{ x: 0.85, y: 1 }}
      style={[styles.upCard, { backgroundColor: palette.tile, borderColor: palette.line }]}>
      <View style={[styles.upIcon, { backgroundColor: palette.tint[tone], borderColor: accent + '72' }]}>
        <ChoghadiyaSymbol name={name} color={accent} size={21} />
      </View>
      <Text style={[styles.upName, { color: accent, fontFamily: strong }]}>{aPeriod(name, lang).toUpperCase()}</Text>
      <Text style={[styles.upTime, { color: palette.text }]}>{keepTimeTogether(time)}</Text>
      <Text style={[styles.upBlurb, { color: palette.textSoft, fontFamily: lang === 'hi' ? fonts.devanagari : fonts.inter }]}>{lang === 'hi' ? (aBlurb(name, lang) || 'शुभ') : (UPCOMING_BLURB[name] || 'AUSPICIOUS')}</Text>
    </LinearGradient>
  );
});

export function ChoghadiyaScreen({ navigation }: any) {
  const { theme } = useTheme();
  const palette = choghadiyaPalette(theme);
  const reduced = useReducedMotion();
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const cg = useScreen('choghadiya'); // admin-managed content
  const tr = useT();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const adminSubtitle = cg.t('subtitle').trim();
  const subtitle = adminSubtitle && /[\u0904-\u0939]/.test(adminSubtitle) === hi ? adminSubtitle : tr('cg.subtitle');
  const titleFont = hi ? fonts.devanagariBold : fonts.cinzelSemi;
  const bodyFont = hi ? fonts.devanagari : fonts.inter;
  const labelFont = hi ? fonts.devanagariBold : fonts.interSemi;
  const yantraSize = width < 365 ? 48 : 62;
  const openMenu = () => openAppDrawer();

  // coarse clock — only drives which period is "active" (boundaries are ~100min
  // apart, so 15s is plenty). The per-second countdown lives in <ActiveTimer>.
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);

  const [selectedDate, setSelectedDate] = useState<Date>(() => stripTime(new Date()));
  const [calOpen, setCalOpen] = useState(false);

  // Location for sunrise/sunset — the user's CURRENT place (device GPS). Choghadiya is
  // driven entirely by sunrise/sunset, so it must follow where the user actually IS, not
  // where they were born. (Birth place is for the kundli.) No GPS permission → fall back
  // to the profile place, then Jaipur — exactly the old behaviour.
  const [placeName, setPlaceName] = useState('Jaipur');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  // Real sunrise/sunset (VedAstro / Swiss Ephemeris) for the selected date.
  // null until the first fetch lands → buildPeriods falls back to demo constants.
  const [sun, setSun] = useState<SunTimes | null>(null);
  // Next day's sunrise — the night choghadiya's true end (dawn drifts ~1 min/day).
  const [nextSunrise, setNextSunrise] = useState<{ h: number; m: number } | null>(null);

  useEffect(() => {
    let on = true;
    (async () => {
      const b: any = await birthFromProfile().catch(() => null);
      const fallback = b?.place || 'Jaipur';
      const loc = await locationForPanchang(fallback);
      if (!on) return;
      setPlaceName(loc.city);
      setCoords(loc.fromGps && loc.lat != null && loc.lng != null ? { lat: loc.lat, lng: loc.lng } : null);
    })();
    return () => { on = false; };
  }, []);

  // Fetch real sunrise/sunset whenever the date or place changes — selected date AND the
  // next day (its sunrise closes tonight's choghadiya), in parallel.
  useEffect(() => {
    let cancelled = false;
    setSun(null); // avoid showing stale times for the previous date
    setNextSunrise(null);
    const where = coords ? { lat: coords.lat, lng: coords.lng } : { place: placeName };
    const tomorrow = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() + 1);
    getSunTimes({ ...where, date: apiDate(selectedDate) })
      .then((r) => { if (!cancelled) setSun({ sunrise: r.sunrise, sunset: r.sunset }); })
      .catch(() => { /* network down → buildPeriods uses demo fallback */ });
    getSunTimes({ ...where, date: apiDate(tomorrow) })
      .then((r) => { if (!cancelled) setNextSunrise(r.sunrise); })
      .catch(() => { /* fallback: same-day sunrise (≤1 min off) */ });
    return () => { cancelled = true; };
  }, [selectedDate, placeName, coords]);

  const isToday = sameDay(selectedDate, now);
  const periods = useMemo(
    () => buildPeriods(selectedDate, sun ?? undefined, nextSunrise ?? undefined),
    [selectedDate, sun, nextSunrise]
  );
  const dayList = useMemo(() => periods.slice(0, 8), [periods]);
  const nightList = useMemo(() => periods.slice(8, 16), [periods]);

  // Before dawn, the running choghadiya belongs to YESTERDAY's night table — today's
  // periods only start at today's sunrise, so findActive(today) has a pre-dawn hole.
  const yesterdayPeriods = useMemo(() => {
    if (!isToday || !sun || now >= periods[0].start) return null;
    const y = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() - 1);
    return buildPeriods(y, sun ?? undefined, sun?.sunrise);
  }, [isToday, sun, now, periods, selectedDate]);

  // active period (today only); for other dates highlight the first auspicious daytime one
  const active = isToday ? (findActive(periods, now) ?? (yesterdayPeriods ? findActive(yesterdayPeriods, now) : undefined)) : undefined;

  // ☀️/🌙 list toggle — opens on the phase that is live right now (night after sunset
  // and before dawn), so the user lands on the table that answers "अभी कौनसा?"
  const [phaseTab, setPhaseTab] = useState<'day' | 'night'>('day');
  const autoPhased = useRef('');
  useEffect(() => {
    const key = `${selectedDate.toDateString()}|${sun ? 'live' : 'demo'}`;
    if (autoPhased.current === key) return;
    autoPhased.current = key;
    if (isToday && (active?.phase === 'night' || (sun && now < periods[0].start))) setPhaseTab('night');
    else setPhaseTab('day');
  }, [selectedDate, sun, isToday, active, now, periods]);
  const highlight: Period = active ?? dayList.find((p) => p.meta.nature === 'good') ?? periods[0];
  const hAccent = accentFor(theme, highlight.meta.color);

  const messagePeriod = isToday && active && sun ? active.name : null;
  const messageQuality = active?.meta.nature;
  const messageKey = messagePeriod ? `${lang}|${active?.start.getTime()}|${messagePeriod}` : null;
  const [aiMsg, setAiMsg] = useState<{ key: string; text: string } | null>(null);
  useEffect(() => {
    if (!messageKey || !messagePeriod) return;
    let current = true;
    (async () => {
      const birth = await birthFromProfile().catch(() => null);
      if (!current || !birth) return;
      try {
        const result = await getChoghadiyaMessage({ ...birth, period: messagePeriod, quality: messageQuality });
        const text = typeof result.message === 'string' ? result.message.trim() : '';
        // Older servers can still return the technical message with bracketed explanations.
        if (current && text && !/[()[\]（）［］]/u.test(text)) setAiMsg({ key: messageKey, text });
      } catch (_) { /* Use the period's local guidance when the request fails. */ }
    })();
    return () => { current = false; };
  }, [messageKey, messagePeriod, messageQuality]);

  // upcoming — next 3 good from now (today) or from day start (other dates)
  const upcoming = useMemo(() => {
    let pool = periods.filter((p) => p.meta.nature === 'good' && (!isToday || p.end > now));
    if (!pool.length) pool = periods.filter((p) => p.meta.nature === 'good');
    return pool.slice(0, 3);
  }, [periods, isToday, now]);

  // duration (minutes) of the highlighted period — used by the timer ring
  const durMin = Math.floor((highlight.end.getTime() - highlight.start.getTime()) / 60000);

  // how far through the CURRENT period we are — rides the existing 15s clock
  // tick (no extra timer). Rounded to whole % so the active row's memo only
  // breaks when the value actually moves.
  const progressPct = isToday && active
    ? Math.min(100, Math.max(0, Math.round(((now.getTime() - active.start.getTime()) / (active.end.getTime() - active.start.getTime())) * 100)))
    : 0;

  // if RIGHT NOW is inauspicious → the very next auspicious window (answers
  // the page's #1 question instantly). Pre-dawn the active period lives in
  // yesterday's table, so search both pools.
  const nextGood = useMemo(() => {
    if (!isToday || !active || active.meta.nature !== 'bad') return null;
    const pool = [...(yesterdayPeriods ?? []), ...periods]
      .filter((p) => p.meta.nature === 'good' && p.start > now)
      .sort((a, b) => a.start.getTime() - b.start.getTime());
    return pool[0] ?? null;
  }, [isToday, active, periods, yesterdayPeriods, now]);

  // which phase table contains the period running right now (today only) —
  // drives the tiny live dot on the day/night toggle
  const livePhase: 'day' | 'night' | null = isToday && active ? active.phase : null;

  // ‹ › one-day hops (stable refs for the memoized spring-press arrows)
  const goPrev = useCallback(() => { hTap(); setSelectedDate((d) => stripTime(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1))); }, []);
  const goNext = useCallback(() => { hTap(); setSelectedDate((d) => stripTime(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1))); }, []);

  // entrance — light fade+rise on the header + active card only (first paint stays instant)
  const enter = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) { enter.setValue(1); return; }
    const animation = Animated.timing(enter, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [enter, reduced]);
  const rise = (start: number) => ({
    opacity: enter.interpolate({ inputRange: [start, Math.min(1, start + 0.45)], outputRange: [0, 1], extrapolate: 'clamp' as const }),
    transform: [{ translateY: enter.interpolate({ inputRange: [start, Math.min(1, start + 0.45)], outputRange: [18, 0], extrapolate: 'clamp' as const }) }],
  });

  // 8-row list — rows are memoized (<PeriodRow/>) with primitive props, so the
  // 15s clock tick re-renders only the active row (its pct prop moves)
  const phaseList = phaseTab === 'night' ? nightList : dayList;

  // ── Muhurat Finder (AI): best upcoming Choghadiya window for the user's activity ──
  const [muhuratOpen, setMuhuratOpen] = useState(false);
  const [muhuratBusy, setMuhuratBusy] = useState(false);
  const [muhuratResult, setMuhuratResult] = useState<{ label: string; pick: MuhuratPick } | null>(null);
  const muhuratPeriods = useMemo(() => {
    let pool = periods.filter((p) => !isToday || p.end > now);
    if (pool.length < 3) pool = periods;
    return pool.slice(0, 12).map((p) => ({ name: p.name, time: `${fmtTime(p.start)} - ${fmtTime(p.end)}`, nature: p.meta.nature }));
  }, [periods, isToday, now]);
  const askMuhurat = async (activityEn: string, label: string) => {
    if (muhuratBusy) return;
    hTap(); setMuhuratBusy(true); setMuhuratResult(null);
    try {
      const pick = await getMuhuratPick({ activity: activityEn, periods: muhuratPeriods });
      setMuhuratResult({ label, pick });
    } catch { setMuhuratResult(null); }
    finally { setMuhuratBusy(false); }
  };
  const muhuratMatched = muhuratResult ? periods.find((p) => p.name === muhuratResult.pick.period) : null;

  const confirmDate = (d: Date) => {
    setSelectedDate(stripTime(d));
    setCalOpen(false);
    hSuccess();
  };

  return (
    <Screen header={<BrandHeader onMenu={openMenu} onBell={() => navigation.navigate('Notifications')} />}>

      {/* cg-header: ornament ✦ CHOGHADIYA ✦ ornament + subtitle + date pill.
          rise() entrance — every surface inside is opaque (Android hardware-layer
          white-composite bug with translucent fills in animated wrappers). */}
      <Animated.View style={[styles.cgHeader, rise(0), { borderColor: palette.line, backgroundColor: palette.panel }]}>
        <LinearGradient colors={palette.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <View style={styles.cgTitle}>
          <TitleOrnament color={palette.gold} />
          <Text accessibilityRole="header" style={[styles.cgTitleText, { color: palette.text, fontFamily: titleFont }]}>{lang === 'hi' ? 'चौघड़िया' : 'CHOGHADIYA'}</Text>
          <TitleOrnament color={palette.gold} flip />
        </View>
        <Text style={[styles.subtitle, { color: palette.text, fontFamily: labelFont }]}>{subtitle}</Text>

        {/* Drik-style date row: ‹ › hop one day (the common planning move), the pill opens
            the calendar for far dates, and today itself needs no navigation at all. */}
        <View style={styles.dateRow}>
          <DateArrow dir="left" onPress={goPrev} theme={theme} lang={lang} reduced={reduced} />

          <Pressable
            onPress={() => { hTap(); setCalOpen(true); }}
            accessibilityRole="button"
            accessibilityState={{ expanded: calOpen }}
            accessibilityHint={hi ? 'कैलेंडर खोलें' : 'Opens the calendar'}
            style={({ pressed }) => [
              styles.datePill,
              {
                backgroundColor: calOpen || pressed ? palette.inset : palette.tile,
                borderColor: calOpen ? palette.gold : palette.line,
              },
            ]}
          >
            <CalendarIcon color={palette.gold} size={16} />
            <Text style={[styles.dateText, { color: palette.text, fontFamily: labelFont }]}>
              {isToday ? (lang === 'hi' ? 'आज · ' : 'Today · ') : ''}{lang === 'hi' ? aDateHi(selectedDate) : fmtDate(selectedDate)}
            </Text>
            <View style={{ transform: [{ rotate: calOpen ? '180deg' : '0deg' }] }}>
              <Chev color={palette.gold} />
            </View>
          </Pressable>

          <DateArrow dir="right" onPress={goNext} theme={theme} lang={lang} reduced={reduced} />
        </View>

        {/* one tap back to the live view when browsing another date */}
        {!isToday && (
          <Pressable
            onPress={() => { hTap(); setSelectedDate(stripTime(new Date())); }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.todayChip, { borderColor: palette.line, backgroundColor: pressed ? palette.inset : palette.tile }]}
          >
            <Text style={[styles.todayChipText, { color: palette.gold, fontFamily: labelFont }]}>{lang === 'hi' ? '↩ आज पर लौटें' : '↩ Back to Today'}</Text>
          </Pressable>
        )}
      </Animated.View>

      {/* Active card — web: black bg + subtle gold radial at 30% 50%.
          rise() entrance → bg must be a solid hex (translucent fills inside
          transform-animated views composite white on Android). */}
      <Animated.View
        style={[
          styles.activeCard,
          rise(0.18),
          {
            backgroundColor: palette.panel,
            borderColor: palette.gold + '55',
          },
        ]}
      >
        <LinearGradient pointerEvents="none" colors={palette.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        {/* web ≤480 grid: label top-left, timer right, yantra | name+time below */}
        <View style={[styles.activeLabelRow, { backgroundColor: palette.tint[highlight.meta.color] }]}>
          <LiveDot color={hAccent} reduced={reduced || !active} />
          <Text style={[styles.activeLabel, { color: hAccent, fontFamily: labelFont }]}>{isToday && active ? tr('cg.currentlyActive', 'CURRENTLY ACTIVE') : tr('cg.dayBegins', 'DAY BEGINS WITH')}</Text>
        </View>
        <View style={[styles.activeBody, fontScale > 1.4 && styles.activeBodyStacked]}>
          <View style={styles.activeContent}>
            <View style={styles.activeRow}>
              <View style={{ width: yantraSize, height: yantraSize }}>
                <BreathGlow size={yantraSize + 38} anchor={yantraSize} color={palette.gold} reduced={reduced} />
                <View style={[styles.yantraWrap, { backgroundColor: palette.tint.gold, borderColor: palette.gold + '70' }]}>
                  <YantraArt size={yantraSize - 4} dark={theme.isDark} />
                </View>
              </View>
              <View style={styles.activeInfo}>
                <View style={styles.activeNameRow}>
                  <Text style={[styles.activeName, { color: hAccent, fontFamily: labelFont }]}>{aPeriod(highlight.name, lang).toUpperCase()}</Text>
                  <CheckIcon color={hAccent} size={14} />
                </View>
                <View style={[styles.timeRow, { backgroundColor: palette.tile, borderColor: palette.line }]}>
                  <ClockIcon color={palette.gold} size={12} />
                  <Text style={[styles.activeTime, { color: palette.text }]}>{keepTimeTogether(`${fmtTime(highlight.start)} - ${fmtTime(highlight.end)}`)}</Text>
                </View>
              </View>
            </View>
          </View>
          <ActiveTimer
            active={isToday ? active : undefined}
            durMin={durMin}
            accent={hAccent}
            track={hAccent + '30'}
            textColor={palette.text}
            mutedColor={palette.textMuted}
          />
        </View>
        {/* live progress — how far through the current period we are (15s tick) */}
        {isToday && !!active && (
          <View style={[styles.heroTrack, { backgroundColor: hAccent + '25' }]}>
            <View style={[styles.heroFill, { width: `${progressPct}%`, backgroundColor: hAccent }]} />
          </View>
        )}
        {/* inauspicious right now → answer the #1 question: when is the next good window? */}
        {isToday && !!active && active.meta.nature === 'bad' && !!nextGood && (
          <View style={[styles.nextGoodRow, { backgroundColor: palette.tint.gold }]}>
            <Sparkle color={palette.gold} size={13} />
            <Text style={[styles.nextGoodText, { color: palette.gold, fontFamily: labelFont }]}>
              {lang === 'hi'
                ? `अगला शुभ समय: ${aPeriod(nextGood.name, lang)} · ${fmtTime(nextGood.start)}`
                : `Next auspicious: ${aPeriod(nextGood.name, lang)} · ${fmtTime(nextGood.start)}`}
            </Text>
          </View>
        )}
        {/* description — separated by a soft gold rule (web ≤480 layout) */}
        <Text style={[styles.activeDesc, { color: palette.textSoft, borderTopColor: palette.line, fontFamily: bodyFont }]}>
          {aPeriodDesc(highlight.name, lang) || highlight.meta.desc}
        </Text>
      </Animated.View>

      {/* AI Muhurat Finder — best window for the user's activity */}
      <Pressable
        onPress={() => { hTap(); setMuhuratOpen(true); }}
        accessibilityRole="button"
        style={({ pressed }) => [pressed && { opacity: 0.86 }]}
      >
        <LinearGradient
          colors={palette.action}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={[styles.muhuratCta, { borderColor: palette.line }]}
        >
          <View style={[styles.muhuratIcon, { borderColor: palette.purple + '70', backgroundColor: palette.tint.purple }]}>
            <Sparkle color={palette.purple} size={22} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.muhuratTitle, { color: palette.text, fontFamily: titleFont }]}>{lang === 'hi' ? 'शुभ मुहूर्त खोजें' : 'Find Your Muhurat'}</Text>
            <Text style={[styles.muhuratSub, { color: palette.textSoft, fontFamily: bodyFont }]}>
              {lang === 'hi' ? 'अपने काम के लिए आज का सबसे शुभ समय जानें' : "Find today's best auspicious time for your work"}
            </Text>
          </View>
          <Chev color={palette.gold} dir="right" size={18} />
        </LinearGradient>
      </Pressable>

      {/* Today's list */}
      <SectionTitle
        label={isToday
          ? tr('cg.todays', lang === 'hi' ? 'आज का चौघड़िया' : "TODAY'S CHOGHADIYA")
          : (lang === 'hi'
            ? `चौघड़िया · ${selectedDate.getDate()} ${MONTHS_FULL[selectedDate.getMonth()].substring(0, 3).toUpperCase()}`
            : `CHOGHADIYA · ${selectedDate.getDate()} ${MONTHS_FULL[selectedDate.getMonth()].substring(0, 3).toUpperCase()}`)}
      />
      <View
        style={[
          styles.listCard,
          {
            backgroundColor: palette.panel,
            borderColor: palette.line,
          },
        ]}
      >
        {/* ☀️ दिन | 🌙 रात — full 24-hour choghadiya, 8 periods per phase */}
        <View accessibilityRole="tablist" style={[styles.phaseWrap, { borderColor: palette.line, backgroundColor: palette.inset }]}>
          {([['day', lang === 'hi' ? 'दिन' : 'Day'], ['night', lang === 'hi' ? 'रात' : 'Night']] as ['day' | 'night', string][]).map(([key, label]) => {
            const on = phaseTab === key;
            const live = livePhase === key; // this side holds the period running RIGHT NOW
            const day = key === 'day';
            const ink = on ? choghadiyaButtonInk : palette.text;
            return (
              <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { hTap(); setPhaseTab(key); }}
                style={[styles.phaseBtn, { backgroundColor: palette.tile }]}>
                {on && <LinearGradient colors={palette.button} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />}
                <View style={styles.phaseLabelRow}>
                  {day ? <SunGlyph color={on ? ink : palette.gold} /> : <MoonGlyph color={on ? ink : palette.purple} />}
                  <Text style={[styles.phaseBtnText, { color: ink, fontFamily: labelFont }]}>{label}</Text>
                  {live && <View style={[styles.phaseLiveDot, { backgroundColor: on ? ink : palette.green }]} />}
                </View>
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.phaseHint, { color: palette.textSoft, fontFamily: bodyFont }]}>
          {phaseTab === 'day'
            ? (lang === 'hi' ? 'सूर्योदय से सूर्यास्त तक' : 'Sunrise to sunset')
            : (lang === 'hi' ? 'सूर्यास्त से अगले सूर्योदय तक' : 'Sunset to next sunrise')}
        </Text>
        <View style={{ gap: 8 }}>
          {phaseList.map((p, i) => (
            <PeriodRow
              key={`${p.name}-${i}`}
              idx={i}
              name={p.name}
              time={`${fmtTime(p.start)} - ${fmtTime(p.end)}`}
              tag={aTag(p.meta.tag, lang)}
              tone={p.meta.color}
              isActive={active === p}
              isPast={isToday && p.end.getTime() <= now.getTime()}
              pct={active === p ? progressPct : 0}
              theme={theme}
              lang={lang}
            />
          ))}
        </View>
        {/* location line (web .cg-location) */}
        <View style={[styles.locationRow, { borderTopColor: palette.line }]}>
          <PinIcon color={palette.gold} size={15} />
          <Text style={[styles.locationText, { color: palette.textSoft, fontFamily: bodyFont }]}>
            {sun
              ? `${lang === 'hi' ? 'वास्तविक सूर्योदय/सूर्यास्त' : 'Real sunrise/sunset'} · ${placeName}`
              : `${lang === 'hi' ? 'आपके स्थान के अनुसार समय' : 'Timings based on your location'} (${placeName})`}
          </Text>
        </View>
      </View>

      {/* Everything below the list card mounts staggered — first paint stays instant */}
      <Deferred delay={80}>
        <ChoghadiyaActivities activeChoghadiya={isToday && active ? active.name : undefined} />
      </Deferred>

      <Deferred delay={160}>
        <ChoghadiyaSpecialMessage
          activeName={aPeriod(highlight.name, lang)}
          desc={(aiMsg?.key === messageKey ? aiMsg.text : null) || aPeriodDesc(highlight.name, lang) || highlight.meta.desc}
          timeRange={lang === 'hi'
            ? `${fmtTime(highlight.start)} से ${fmtTime(highlight.end)} तक`
            : `${fmtTime(highlight.start)} to ${fmtTime(highlight.end)}`}
          today={isToday && !!active}
        />
      </Deferred>

      {/* Upcoming — gold SectionTitle + memoized cards */}
      <Deferred delay={240}>
        <SectionTitle label={tr('cg.upcoming', lang === 'hi' ? 'आगामी शुभ समय' : 'UPCOMING AUSPICIOUS TIMINGS')} />
        <View style={styles.upGrid}>
          {upcoming.map((p, i) => (
            <UpcomingCard
              key={`${p.name}-${i}`}
              name={p.name}
              time={`${fmtTime(p.start)} - ${fmtTime(p.end)}`}
              theme={theme}
              lang={lang}
            />
          ))}
        </View>
      </Deferred>

      <Deferred delay={320}>
      {/* Gold calendar (web .cg-cal) */}
      <CgCalendar
        visible={calOpen}
        initial={selectedDate}
        onConfirm={confirmDate}
        onClose={() => setCalOpen(false)}
        reduced={reduced}
      />

      {/* Muhurat Finder bottom-sheet */}
      <Modal visible={muhuratOpen} transparent animationType={reduced ? 'none' : 'slide'} onRequestClose={() => setMuhuratOpen(false)}>
        <Pressable style={mh.backdrop} onPress={() => setMuhuratOpen(false)}>
          <Pressable style={[mh.sheet, { backgroundColor: palette.panel, borderColor: palette.line }]} onPress={(e) => e.stopPropagation()}>
            <View style={[mh.handle, { backgroundColor: palette.line }]} />
            <ScrollView bounces={false} contentContainerStyle={[mh.sheetContent, { paddingBottom: insets.bottom + 18 }]}>
            <View style={mh.headRow}>
              <Sparkle color={palette.purple} size={18} />
              <Text accessibilityRole="header" style={[mh.title, { color: palette.text, fontFamily: titleFont }]}>{lang === 'hi' ? 'शुभ मुहूर्त खोजें' : 'Find Your Muhurat'}</Text>
            </View>
            <Text style={[mh.sub, { color: palette.textSoft, fontFamily: bodyFont }]}>{lang === 'hi' ? 'काम चुनें — आज के चौघड़िया से सबसे अच्छा समय बताएँगे' : "Pick a task — we'll suggest today's best window from the Choghadiya"}</Text>

            <View style={mh.chips}>
              {MUHURAT_ACTIVITIES.map((a) => {
                const label = lang === 'hi' ? a.hi : a.en;
                const on = muhuratResult?.label === label;
                return (
                  <Pressable key={a.en} onPress={() => askMuhurat(a.en, label)} disabled={muhuratBusy} accessibilityRole="button" accessibilityState={{ selected: on, disabled: muhuratBusy }}
                    style={({ pressed }) => [mh.chip, { borderColor: on ? palette.gold : palette.line, backgroundColor: on || pressed ? palette.tint.gold : palette.tile }]}>
                    <Text style={[mh.chipTxt, { color: palette.text, fontFamily: labelFont }]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {muhuratBusy && <View style={mh.loading}><Text accessibilityLiveRegion="polite" style={[mh.loadingTxt, { color: palette.gold, fontFamily: labelFont }]}>{lang === 'hi' ? 'सबसे शुभ समय खोज रहे हैं…' : 'Finding the best window…'}</Text></View>}

            {!!muhuratResult && !muhuratBusy && (
              <LinearGradient colors={palette.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[mh.result, { borderColor: palette.gold + '55' }]}>
                  <Text style={[mh.resultLabel, { color: palette.textMuted, fontFamily: labelFont }]}>{(lang === 'hi' ? 'के लिए शुभ समय' : 'BEST TIME FOR').toUpperCase()} · {muhuratResult.label}</Text>
                  <View style={mh.resultNameRow}>
                    {!!muhuratMatched && <ChoghadiyaSymbol name={muhuratMatched.name} color={accentFor(theme, muhuratMatched.meta.color)} size={20} />}
                    <Text style={[mh.resultName, { color: muhuratMatched ? accentFor(theme, muhuratMatched.meta.color) : palette.gold, fontFamily: labelFont }]}>
                      {aPeriod(muhuratResult.pick.period, lang).toUpperCase()}
                    </Text>
                  </View>
                  {!!muhuratMatched && <Text style={[mh.resultTime, { color: palette.text }]}>{keepTimeTogether(`${fmtTime(muhuratMatched.start)} - ${fmtTime(muhuratMatched.end)}`)}</Text>}
                  <Text style={[mh.resultReason, { color: palette.textSoft, fontFamily: bodyFont }]}>{muhuratResult.pick.reason}</Text>
              </LinearGradient>
            )}

            <Pressable accessibilityRole="button" onPress={() => setMuhuratOpen(false)} style={[mh.close, { borderColor: palette.line, backgroundColor: palette.tile }]}><Text style={[mh.closeTxt, { color: palette.gold, fontFamily: labelFont }]}>{lang === 'hi' ? 'बंद करें' : 'Close'}</Text></Pressable>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
      </Deferred>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cgHeader: { alignItems: 'center', marginTop: 12, marginBottom: 15, borderWidth: 1, borderRadius: radii.xl, padding: 13, overflow: 'hidden' },
  cgTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  cgTitleText: { flexShrink: 1, textAlign: 'center', fontSize: 22, lineHeight: 30 },
  subtitle: { textAlign: 'center', fontSize: 14, lineHeight: 21, marginTop: 3, marginBottom: 12 },
  dateRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', gap: 6 },
  dateArrow: { width: 44, height: 44, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  todayChip: { marginTop: 8, borderWidth: 1, borderRadius: 12, minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 6 },
  todayChipText: { fontSize: 12, lineHeight: 18 },
  datePill: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1, borderRadius: 13, paddingHorizontal: 6, paddingVertical: 5 },
  dateText: { flexShrink: 1, textAlign: 'center', fontSize: 12, lineHeight: 18 },

  activeCard: {
    borderWidth: 1,
    borderRadius: radii.xl,
    padding: 13,
    marginBottom: 15,
    overflow: 'hidden',
  },
  activeBody: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  activeBodyStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
  activeContent: { flex: 1, minWidth: 0 },
  activeRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  yantraWrap: { flex: 1, borderRadius: 16, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1 },
  activeInfo: { flex: 1, minWidth: 0 },
  activeLabelRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 7, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 4, marginBottom: 9 },
  activeLabel: { flexShrink: 1, fontSize: 11, lineHeight: 16 },
  activeNameRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 },
  activeName: { flexShrink: 1, fontSize: 22, lineHeight: 28 },
  timeRow: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderRadius: 12,
  },
  activeTime: { flexShrink: 1, fontFamily: fonts.interSemi, fontSize: 11, lineHeight: 16, fontVariant: ['tabular-nums'] },
  ring: { width: 70, height: 70, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  ringLabel: { position: 'absolute', alignItems: 'center' },
  ringTime: { fontFamily: fonts.interBold, fontSize: 11, fontVariant: ['tabular-nums'], textAlign: 'center' },
  ringLeft: { fontFamily: fonts.interSemi, fontSize: 8, lineHeight: 11, marginTop: 2, textAlign: 'center' },
  activeDesc: { fontSize: 13, lineHeight: 20, marginTop: 10, paddingTop: 9, borderTopWidth: 1 },
  // live progress through the current period (hero bar)
  heroTrack: { height: 4, borderRadius: 2, marginTop: 14, overflow: 'hidden' },
  heroFill: { height: 4, borderRadius: 2 },
  nextGoodRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 6 },
  nextGoodText: { fontSize: 12, lineHeight: 18, flexShrink: 1 },

  // gold section header between blocks (Kundli SectionTitle treatment)
  secTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 9 },
  sectionMark: { width: 33, height: 33, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  secTitleText: { flex: 1, minWidth: 0, fontSize: 16, lineHeight: 23, textTransform: 'uppercase' },

  phaseWrap: { flexDirection: 'row', gap: 4, padding: 4, borderWidth: 1, borderRadius: 12, marginBottom: 6 },
  phaseBtn: { flex: 1, minHeight: 44, paddingVertical: 5, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center', borderRadius: 9, overflow: 'hidden' },
  phaseLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  phaseBtnText: { flexShrink: 1, fontSize: 14, lineHeight: 21 },
  phaseLiveDot: { width: 5, height: 5, borderRadius: 2.5 },
  phaseHint: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginBottom: 9 },
  listCard: {
    padding: 10,
    borderRadius: radii.xl,
    borderWidth: 1,
    marginBottom: 16,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingRight: 7, paddingLeft: 9, borderRadius: 13, borderWidth: 1, overflow: 'hidden' },
  // 4px accent strip on the left edge — nature visible at a glance
  rowEdge: { position: 'absolute', left: 0, top: 7, bottom: 7, width: 4, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  // active row's live progress along the bottom edge
  rowFill: { position: 'absolute', left: 0, bottom: 0, height: 3, borderRadius: 1.5, opacity: 0.6 },
  num: { minWidth: 18, minHeight: 18, paddingHorizontal: 2, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  numText: { fontFamily: fonts.interSemi, fontSize: 10 },
  rowIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  rowName: { fontSize: 13, lineHeight: 18 },
  rowTime: { fontFamily: fonts.interSemi, fontSize: 12, lineHeight: 18, marginTop: 1, fontVariant: ['tabular-nums'] },
  rowTag: { flexShrink: 1, maxWidth: '34%', fontSize: 10, lineHeight: 15, textTransform: 'uppercase', textAlign: 'center', borderRadius: 7, paddingHorizontal: 5, paddingVertical: 3, overflow: 'hidden' },
  locationRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 11, paddingTop: 9, borderTopWidth: 1 },
  locationText: { flexShrink: 1, fontSize: 11.5, lineHeight: 17 },

  upGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 8 },
  upCard: { flexGrow: 1, flexBasis: 100, minWidth: 100, borderRadius: 16, borderWidth: 1, padding: 9, gap: 4 },
  upIcon: {
    width: 35, height: 35, borderRadius: 11, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', marginBottom: 3,
  },
  upName: { fontSize: 15, lineHeight: 21 },
  upTime: { fontFamily: fonts.interSemi, fontSize: 11, lineHeight: 16, fontVariant: ['tabular-nums'] },
  upBlurb: { fontSize: 10.5, lineHeight: 16 },

  // AI Muhurat Finder CTA
  muhuratCta: { flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 18, padding: 12, marginBottom: 16 },
  muhuratIcon: { width: 42, height: 42, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  muhuratTitle: { fontSize: 17, lineHeight: 24 },
  muhuratSub: { fontSize: 12, lineHeight: 18, marginTop: 2 },
});

/* Muhurat Finder bottom-sheet styles */
const mh = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2,3,10,0.6)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, paddingTop: 10, maxHeight: '90%', overflow: 'hidden' },
  sheetContent: { paddingHorizontal: 15 },
  handle: { alignSelf: 'center', width: 42, height: 4, borderRadius: 2, marginBottom: 12 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  title: { flexShrink: 1, fontSize: 19, lineHeight: 26, textAlign: 'center' },
  sub: { fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 16 },
  chip: { borderWidth: 1, borderRadius: 13, paddingHorizontal: 11, paddingVertical: 6, minHeight: 44, justifyContent: 'center', maxWidth: '100%' },
  chipTxt: { fontSize: 12.5, lineHeight: 18, textAlign: 'center' },
  loading: { alignItems: 'center', paddingVertical: 18 },
  loadingTxt: { fontFamily: fonts.interSemi, fontSize: 12.5 },
  result: { borderRadius: 16, padding: 12, alignItems: 'center', borderWidth: 1, marginTop: 14 },
  resultLabel: { fontSize: 11, lineHeight: 16, textAlign: 'center' },
  resultNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 7 },
  resultName: { flexShrink: 1, fontSize: 21, lineHeight: 28, textAlign: 'center' },
  resultTime: { fontFamily: fonts.interSemi, fontSize: 13, marginTop: 4 },
  resultReason: { fontFamily: fonts.inter, fontSize: 12.5, lineHeight: 19, textAlign: 'center', marginTop: 9 },
  close: { alignSelf: 'center', marginTop: 14, minHeight: 44, paddingHorizontal: 20, justifyContent: 'center', borderRadius: 13, borderWidth: 1 },
  closeTxt: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
});

const cgCal = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(2,3,10,0.66)', alignItems: 'center', justifyContent: 'center', padding: 12 },
  card: { borderRadius: radii.xl, borderWidth: 1, width: 334, maxWidth: '100%', padding: 11 },

  head: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4, paddingBottom: 12 },
  title: { flex: 1, minWidth: 0, textAlign: 'center', fontFamily: fonts.cinzelSemi, fontSize: 14, lineHeight: 19, textTransform: 'uppercase' },
  navBtn: {
    width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1,
  },

  dowRow: { flexDirection: 'row', marginBottom: 6 },
  dow: { flex: 1, textAlign: 'center', fontFamily: fonts.interSemi, fontSize: 9.5, paddingVertical: 4 },

  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, padding: 2 },
  day: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: 'transparent' },
  dayText: { fontFamily: fonts.interMed, fontSize: 13 },
  dayMuted: { flex: 1, textAlign: 'center', textAlignVertical: 'center', fontFamily: fonts.inter, fontSize: 12, opacity: 0.62 },
  daySel: { alignSelf: 'stretch', flex: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  daySelText: { fontFamily: fonts.interBold, fontSize: 13, color: choghadiyaButtonInk },

  foot: { flexDirection: 'row', gap: 8, marginTop: 11, paddingTop: 10, borderTopWidth: 1 },
  btn: {
    flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1,
  },
  btnText: { fontSize: 12, lineHeight: 18, textAlign: 'center', padding: 4 },
  btnPrimaryWrap: { flex: 1, borderRadius: 12, overflow: 'hidden' },
  btnPrimary: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
