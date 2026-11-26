import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useLang } from '../i18n/LanguageProvider';
import type { PanchangResponse, PanchangTimePart } from '../lib/api';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radii } from '../theme/tokens';
import { PanchangGlyph } from './PanchangFestivals';

const TONES = {
  sun: { dark: '#f2d29c', light: '#805127', darkPanel: '#30241e', lightPanel: '#fff5e4' },
  moon: { dark: '#dcc7ef', light: '#684482', darkPanel: '#292032', lightPanel: '#fbf4ff' },
  duration: { dark: '#b8dfcf', light: '#366451', darkPanel: '#1e2a27', lightPanel: '#edf7ef' },
};

type Tile = {
  label: string;
  value?: string | null;
  icon: React.ComponentProps<typeof PanchangGlyph>['kind'];
  tone: keyof typeof TONES;
  full?: boolean;
};

export function PanchangDayTimings({ data }: { data: PanchangResponse }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 300 || fontScale > 1.25;
  const hi = lang === 'hi';
  const dark = theme.isDark;
  const body = hi ? fonts.devanagari : fonts.inter;
  const strong = hi ? fonts.devanagariBold : fonts.interSemi;
  const t = data.timings;
  const time = (part?: PanchangTimePart | null, fallback?: string | null) => (hi ? part?.hm24 : part?.hm12) || fallback;
  const tiles: Tile[] = [
    { label: hi ? 'सूर्योदय' : 'Sunrise', icon: 'rise', tone: 'sun', value: time(t?.sunrise, data.sunrise) },
    { label: hi ? 'सूर्यास्त' : 'Sunset', icon: 'set', tone: 'sun', value: time(t?.sunset, data.sunset) },
    { label: hi ? 'दिन की अवधि' : 'Day length', icon: 'clock', tone: 'duration', value: hi ? t?.daylight?.hi : t?.daylight?.text },
    { label: hi ? 'रात की अवधि' : 'Night length', icon: 'clock', tone: 'duration', value: hi ? t?.night?.hi : t?.night?.text },
    { label: hi ? 'चंद्रोदय' : 'Moonrise', icon: 'moon', tone: 'moon', value: time(t?.moonrise, data.moonrise) },
    { label: hi ? 'चंद्रास्त' : 'Moonset', icon: 'phase', tone: 'moon', value: time(t?.moonset, data.moonset) },
    { label: hi ? 'मध्याह्न' : 'Solar noon', icon: 'sun', tone: 'sun', value: time(t?.midday), full: true },
  ];

  return (
    <LinearGradient colors={dark ? ['#211925', '#1b1720'] : ['#fffaf2', '#fbf7fd']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={[styles.container, { borderColor: theme.cardBorder }]}>
      <View style={styles.heading}>
        <View style={[styles.headingIcon, { backgroundColor: theme.gold2 + '24' }]}><PanchangGlyph kind="sun" color={theme.goldText} size={26} /></View>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text, fontFamily: hi ? fonts.devanagariBold : fonts.playfairBold }]}>
          {hi ? 'सूरज और चाँद का समय' : 'Sun and Moon timings'}
        </Text>
      </View>
      <View style={styles.grid}>
        {tiles.map(({ label, value, icon, tone, full }) => {
          const palette = TONES[tone];
          const ink = dark ? palette.dark : palette.light;
          const displayValue = value?.replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966)).replace(/\s+(AM|PM)$/i, '\u00A0$1');
          return (
            <View key={label} style={[styles.tile, (full || stacked) && styles.full, full && styles.inline, {
              borderColor: ink + '37', backgroundColor: dark ? palette.darkPanel : palette.lightPanel,
            }]}>
              <View style={styles.tileLabel}>
                <View style={[styles.tileIcon, { backgroundColor: ink + '1c' }]}><PanchangGlyph kind={icon} color={ink} size={22} /></View>
                <Text style={[styles.label, { color: ink, fontFamily: strong }]}>{label}</Text>
              </View>
              {displayValue ? <Text style={[styles.value, { color: theme.text, fontFamily: tone === 'duration' ? strong : fonts.interSemi }]}>{displayValue}</Text>
                : <Text style={[styles.missing, { color: theme.textMuted, fontFamily: body }]}>{hi ? 'समय उपलब्ध नहीं' : 'Time unavailable'}</Text>}
            </View>
          );
        })}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { borderWidth: 1, borderRadius: radii.xl, padding: 12, gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  headingIcon: { width: 41, height: 41, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, minWidth: 0, fontSize: 20, lineHeight: 27 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexBasis: '45%', flexGrow: 1, borderWidth: 1, borderRadius: 14, padding: 8, gap: 6 },
  full: { flexBasis: '100%' },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 10 },
  tileLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  tileIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  label: { flexShrink: 1, fontSize: 12.5, lineHeight: 18 },
  value: { fontSize: 19, lineHeight: 25, fontVariant: ['tabular-nums'] },
  missing: { fontSize: 12, lineHeight: 18 },
});
