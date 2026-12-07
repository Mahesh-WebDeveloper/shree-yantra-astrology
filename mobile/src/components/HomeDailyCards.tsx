import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path } from 'react-native-svg';
import { aColor, aSign } from '../i18n/astro';
import { panchangCityInHindi } from '../i18n/homeCopy';
import { useLang, useT } from '../i18n/LanguageProvider';
import type { DailyPrediction, PanchangResponse } from '../lib/api';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radii } from '../theme/tokens';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { ServiceIcon, type ServiceIconName } from './icons/ServiceIcons';
import { GlassReflection } from './GlassReflection';
import { SunArt } from './icons/WelcomeArt';

function Arrow({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d="M4 12h15m-6-6 6 6-6 6" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function Daybreak({ size, color, evening = false }: { size: number; color: string; evening?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M2.5 18h19M6.5 16a5.5 5.5 0 0 1 11 0M12 3v2.5M4.5 7l1.8 1.8m13.2-1.8-1.8 1.8"
        stroke={color} strokeWidth={1.6} strokeLinecap="round"
      />
      {evening && <Path d="m10 8 2 2 2-2" stroke={color} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />}
    </Svg>
  );
}

function DailyMotion({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) { progress.setValue(1); return; }
    progress.setValue(0);
    const reveal = Animated.timing(progress, {
      toValue: 1, duration: 450, easing: Easing.out(Easing.cubic),
      useNativeDriver: true, isInteraction: false,
    });
    reveal.start();
    return () => reveal.stop();
  }, [progress, reduced]);

  return (
    <Animated.View style={{
      opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.76, 1] }),
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [7, 0] }) }],
    }}>
      {children}
    </Animated.View>
  );
}

type Metric = { key: string; label: string; value: string; icon?: ServiceIconName | 'sunrise' | 'sunset'; wide?: boolean };

function DailyMetrics({ items, accent, tint }: { items: Metric[]; accent: string; tint: string }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const { fontScale } = useWindowDimensions();
  const hi = lang === 'hi';

  return (
    <View style={styles.metrics}>
      {items.map(({ key, label, value, icon, wide }) => (
        <View key={key} style={[
          styles.metric, wide || fontScale > 1.25 ? styles.metricWide : styles.metricHalf,
          { backgroundColor: tint, borderColor: accent + '2C' },
        ]}>
          <View style={styles.metricLabelRow} importantForAccessibility="no">
            {icon === 'sunrise' || icon === 'sunset'
              ? <Daybreak size={17} color={accent} evening={icon === 'sunset'} />
              : icon && <ServiceIcon name={icon} color={accent} size={15} />}
            <Text style={[styles.metricLabel, { color: theme.textSoft, fontFamily: hi ? fonts.devanagari : fonts.interSemi }]}>
              {label}
            </Text>
          </View>
          <Text style={[styles.metricValue, { color: theme.text, fontFamily: hi ? fonts.devanagariBold : fonts.interSemi }]}>
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}

export const HomePanchangCard = React.memo(function HomePanchangCard({ panchang, city, date, loading, onOpen }: {
  panchang: PanchangResponse | null; city: string | null; date: string; loading: boolean; onOpen: () => void;
}) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const t = useT();
  const hi = lang === 'hi';
  const accent = theme.isDark ? '#f3cc80' : '#844207';
  const title = t('dp.panchang');
  const place = city || panchang?.location;
  const location = hi && place ? panchangCityInHindi(place) : place;
  // The sunrise values anchor the calendar day even after today's tithi changes.
  const tithi = panchang?.sunriseTithi || panchang?.tithi;
  const star = panchang?.sunriseNakshatra || panchang?.nakshatra;
  const items = ([
    { key: 'tithi', label: t('home.panchang.tithi'), value: (hi && tithi?.hi) || tithi?.name || '' },
    { key: 'star', label: t('dp.nakshatra'), value: (hi && star?.hi) || star?.name || '' },
    { key: 'sunrise', label: t('home.panchang.sunrise'), value: panchang?.sunrise || '', icon: 'sunrise' },
    { key: 'sunset', label: t('home.panchang.sunset'), value: panchang?.sunset || '', icon: 'sunset' },
  ] satisfies Metric[]).filter((item) => item.value);
  const end = tithi?.endsAt;
  const month = panchang?.masa?.amanta;
  const time = end?.hm ? `${end.hm}${end.nextDay ? ` (${t('home.panchang.nextDay')})` : ''}` : '';
  const note = time
    ? (hi ? `तिथि ${time} तक` : `Tithi until ${time}`)
    : (hi && month?.hi) || month?.en || '';
  const status = loading ? t('home.panchang.loading') : t('home.panchang.unavailable');
  const summary = [date, location, ...(items.length ? items.map(({ label, value }) => `${label}, ${value}`) : [status]), note]
    .filter(Boolean).join('. ');
  const tile = theme.isDark ? '#23190e' : '#fffaf3';

  return (
    <DailyMotion>
      <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={summary}
        android_ripple={{ color: theme.ripple, foreground: true }} onPress={onOpen}
        style={({ pressed }) => [styles.card, { backgroundColor: tile, borderColor: accent + '55' }, pressed && styles.pressed]}>
        <LinearGradient colors={theme.isDark ? ['#392614', '#21170e', '#17110c'] : ['#fff0da', '#fff7e9', '#fffaf5']}
          start={{ x: 0.95, y: 0 }} end={{ x: 0.1, y: 1 }} style={styles.surface}>
          <GlassReflection accent={accent} dark={theme.isDark} />
          <View style={styles.panchangArc} pointerEvents="none" importantForAccessibility="no-hide-descendants">
            <Svg width={166} height={166} viewBox="0 0 166 166" fill="none">
              <Circle cx={83} cy={83} r={81} stroke={accent} strokeOpacity={0.22} />
              <Circle cx={83} cy={83} r={68} stroke={accent} strokeOpacity={0.19} strokeDasharray="2 6" />
              <Circle cx={83} cy={83} r={55} stroke={accent} strokeOpacity={0.13} />
              <Circle cx={128} cy={133} r={3} fill={accent} opacity={0.65} />
            </Svg>
          </View>
          <View style={styles.header}>
            <View style={[styles.calendar, { backgroundColor: accent + '19', borderColor: accent + '55' }]} importantForAccessibility="no-hide-descendants">
              <ServiceIcon name="calendar" color={accent} size={23} />
            </View>
            <View style={styles.headerCopy}>
              <Text style={[styles.heading, { color: theme.text, fontFamily: hi ? fonts.devanagariBold : fonts.playfairBold }]}>{title}</Text>
              <Text style={[styles.meta, { color: theme.textSoft, fontFamily: hi ? fonts.devanagari : fonts.inter }]}>
                {[date, location].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <View style={[styles.arrow, { borderColor: accent + '45', backgroundColor: accent + '17' }]} importantForAccessibility="no-hide-descendants">
              <Arrow color={accent} />
            </View>
          </View>
          {items.length ? <DailyMetrics items={items} accent={accent} tint={tile} /> : (
            <Text style={[styles.body, { color: theme.textSoft, fontFamily: hi ? fonts.devanagari : fonts.inter }]}>{status}</Text>
          )}
          {!!note && (
            <View style={styles.note}>
              <ServiceIcon name={time ? 'clock' : 'calendar'} color={accent} size={15} />
              <Text style={[styles.meta, styles.noteText, { color: theme.textSoft, fontFamily: hi ? fonts.devanagari : fonts.inter }]}>{note}</Text>
            </View>
          )}
        </LinearGradient>
      </Pressable>
    </DailyMotion>
  );
});

export const homeRashifalPalette = (dark: boolean) => ({
  accent: dark ? '#efd293' : '#743f7d',
  gradient: dark ? ['#392348', '#261834', '#1b1226'] as const : ['#f4e7fb', '#fff6fa', '#fffaf1'] as const,
});

export const HomeRashifalCard = React.memo(function HomeRashifalCard({ prediction, loading, title, date, sign, artwork, onOpen }: {
  prediction: DailyPrediction | null; loading: boolean; title: string; date: string;
  sign: string | null; artwork: ImageSourcePropType | null; onOpen: () => void;
}) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const t = useT();
  const { width, fontScale } = useWindowDimensions();
  const hi = lang === 'hi';
  const reading = prediction && !prediction._fallback ? prediction : null;
  const { accent, gradient } = homeRashifalPalette(theme.isDark);
  const colour = reading?.luckyColour?.trim();
  const highlights = ([
    { key: 'number', label: t('dp.luckyNumber'), value: String(reading?.luckyNumber ?? '').trim() },
    { key: 'colour', label: t('dp.luckyColour'), value: colour ? aColor(colour, lang) : '', icon: 'gem' },
    { key: 'time', label: t('home.luckyTime'), value: reading?.luckyTime?.trim() || '', icon: 'clock', wide: true },
  ] satisfies Metric[]).filter((item) => item.value);
  const summary = reading?.overall?.trim() || t(loading ? 'home.rashifal.loading' : 'home.rashifal.unavailable');
  const action = t('home.feat.pred.action');
  const bodyFont = hi ? fonts.devanagari : fonts.inter;
  const titleFont = hi ? fonts.devanagariBold : fonts.playfairBold;
  const artSize = fontScale > 1.25 || width < 350 ? 76 : 100;

  return (
    <DailyMotion>
      <Pressable key={theme.name} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={action}
        onPress={onOpen} android_ripple={{ color: theme.ripple, foreground: true }}
        style={({ pressed }) => [styles.card, { borderColor: accent + '61' }, pressed && styles.pressed]}>
        <LinearGradient colors={gradient}
          start={{ x: 1, y: 0 }} end={{ x: 0.12, y: 1 }}
          style={styles.surface}>
          <GlassReflection accent={accent} dark={theme.isDark} />
          <View style={styles.header}>
            <View style={styles.rashifalCopy}>
              <Text style={[styles.meta, { color: accent, fontFamily: hi ? fonts.devanagariBold : fonts.interSemi }]}>{date}</Text>
              <Text accessibilityRole="header" style={[styles.rashifalTitle, { color: theme.text, fontFamily: titleFont }]}>{title}</Text>
              {!!sign && (
                <Text style={[styles.sign, { color: accent, borderColor: accent + '44', backgroundColor: accent + '13', fontFamily: bodyFont }]}>
                  {t(reading ? 'home.rashifal.birthSign' : 'home.rashifal.nameSign')} · {aSign(sign, lang)}
                </Text>
              )}
            </View>
            <View style={[styles.zodiac, { width: artSize, height: artSize }]} pointerEvents="none"
              accessible={false} importantForAccessibility="no-hide-descendants">
              <Svg width={artSize} height={artSize} viewBox="0 0 100 100" fill="none" style={StyleSheet.absoluteFill}>
                <Circle cx={50} cy={50} r={48} stroke={accent} strokeOpacity={0.37} />
                <Circle cx={50} cy={50} r={39} stroke={accent} strokeOpacity={0.42} strokeDasharray="2 4" />
                <Circle cx={50} cy={50} r={31} fill={accent} fillOpacity={0.11} />
                <Circle cx={83} cy={15} r={2.5} fill={accent} />
                <Circle cx={20} cy={87} r={2} fill={accent} opacity={0.65} />
              </Svg>
              {artwork ? <Image source={artwork} resizeMode="contain" fadeDuration={0} style={{ width: artSize * 0.82, height: artSize * 0.82 }} />
                : <SunArt size={artSize * 0.59} dark={theme.isDark} />}
            </View>
          </View>
          <View style={[styles.reading, { borderLeftColor: accent + '84', backgroundColor: theme.isDark ? '#30203e' : '#fffdfb' }]}>
            <Text style={[styles.body, { fontFamily: bodyFont, color: theme.text }]}
              numberOfLines={fontScale > 1.25 || !reading ? undefined : 4}>{summary}</Text>
          </View>
          {!!highlights.length && <DailyMetrics items={highlights} accent={accent} tint={theme.isDark ? '#281b35' : '#fffafd'} />}
          <View style={styles.cta}>
            <LinearGradient colors={theme.isDark ? ['#f8dfa1', '#edc373'] : ['#f9e7c1', '#f3d59a']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.ctaFill}>
              <Text style={[styles.ctaText, { fontFamily: hi ? fonts.devanagariBold : fonts.interSemi }]}>{action}</Text>
              <Arrow color="#513315" />
            </LinearGradient>
          </View>
        </LinearGradient>
      </Pressable>
    </DailyMotion>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: radii.xl, borderWidth: 1, overflow: 'hidden' },
  surface: { padding: 15, gap: 12 },
  pressed: { opacity: 0.88 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerCopy: { flex: 1, minWidth: 0, gap: 3 },
  calendar: { width: 43, height: 43, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  heading: { fontSize: 21, lineHeight: 27 },
  meta: { fontSize: 12, lineHeight: 17 },
  arrow: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  panchangArc: { position: 'absolute', top: -93, right: -38 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  metric: { gap: 3, paddingHorizontal: 9, paddingVertical: 7, borderRadius: 12, borderWidth: 1, minWidth: 0 },
  metricHalf: { flexBasis: '46%', flexGrow: 1 },
  metricWide: { flexBasis: '100%' },
  metricLabelRow: { flexDirection: 'row', gap: 5, alignItems: 'center' },
  metricLabel: { fontSize: 11, lineHeight: 16, flexShrink: 1 },
  metricValue: { fontSize: 14, lineHeight: 20 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  noteText: { flex: 1 },
  rashifalCopy: { flex: 1, minWidth: 0, gap: 5 },
  rashifalTitle: { fontSize: 26, lineHeight: 33 },
  sign: { alignSelf: 'flex-start', fontSize: 11.5, lineHeight: 17, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderRadius: 9 },
  zodiac: { flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  reading: { paddingHorizontal: 11, paddingVertical: 9, borderLeftWidth: 2, borderRadius: 10 },
  body: { fontSize: 14, lineHeight: 21 },
  cta: { borderRadius: 14, overflow: 'hidden' },
  ctaFill: { minHeight: 47, paddingHorizontal: 13, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  ctaText: { flexShrink: 1, textAlign: 'center', fontSize: 14, lineHeight: 20, color: '#39220f' },
});
