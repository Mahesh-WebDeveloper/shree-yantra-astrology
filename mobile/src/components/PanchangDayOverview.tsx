import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useLang } from '../i18n/LanguageProvider';
import { aSign } from '../i18n/astro';
import type { AngaEnd, PanchangResponse } from '../lib/api';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radii } from '../theme/tokens';
import { PanchangGlyph } from './PanchangFestivals';

function CalendarSummary({ data, stacked }: { data: PanchangResponse; stacked: boolean }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const dark = theme.isDark;
  const heading = hi ? fonts.devanagariBold : fonts.playfairBold;
  const strong = hi ? fonts.devanagariBold : fonts.interSemi;
  const body = hi ? fonts.devanagari : fonts.inter;
  const ink = dark ? '#f0ce9b' : '#80501e';
  const moonInk = dark ? '#e1c8f3' : '#6e4383';
  const { samvat, samvatsara, masa, ritu, ayana } = data;
  const amanta = masa?.system === 'amanta';
  const month = amanta ? masa?.amanta : masa?.purnimanta;
  const alternative = amanta ? masa?.purnimanta : masa?.amanta;
  const system = amanta ? (hi ? 'अमांत' : 'Amanta') : (hi ? 'पूर्णिमांत' : 'Purnimanta');
  const otherSystem = amanta ? (hi ? 'पूर्णिमांत' : 'Purnimanta') : (hi ? 'अमांत' : 'Amanta');
  const name = (item?: { hi: string; en: string } | null) => item?.[lang] || item?.en;
  const monthName = name(month);
  const otherMonthName = name(alternative);
  const secondary = [
    { label: hi ? 'ऋतु' : 'Season', value: name(ritu) },
    { label: hi ? 'अयन' : 'Ayana', value: name(ayana) },
  ].filter(({ value }) => !!value);

  if (!samvat && !monthName && !secondary.length) return null;

  return (
    <LinearGradient colors={dark ? ['#3a271e', '#251924', '#201824'] : ['#f9ecd7', '#fff9ef', '#f8eff9']}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.shell, { borderColor: theme.cardBorder }]}>
      <View style={styles.tiles}>
        {samvat && <View style={[styles.calendarTile, stacked && styles.full, { borderColor: ink + '36', backgroundColor: dark ? '#271a1c' : '#fff9ec' }]}>
          <View style={[styles.calendarMark, { backgroundColor: ink + '1a' }]}><PanchangGlyph kind="calendar" color={ink} size={23} /></View>
          <Text style={[styles.label, { color: ink, fontFamily: strong }]}>{hi ? 'विक्रम संवत्' : 'Vikram Samvat'}</Text>
          <Text style={[styles.calendarValue, { color: theme.text, fontFamily: fonts.playfairBold, fontVariant: ['tabular-nums'] }]}>{samvat.vikram}</Text>
          {!!samvatsara && <Text style={[styles.copy, { color: theme.textSoft, fontFamily: body }]}>{samvatsara}</Text>}
        </View>}
        {!!monthName && <View style={[styles.calendarTile, stacked && styles.full, { borderColor: moonInk + '35', backgroundColor: dark ? '#251b2c' : '#fffaff' }]}>
          <View style={[styles.calendarMark, { backgroundColor: moonInk + '1a' }]}><PanchangGlyph kind="moon" color={moonInk} size={23} /></View>
          <Text style={[styles.label, { color: moonInk, fontFamily: strong }]}>{hi ? 'हिंदू मास' : 'Hindu month'}</Text>
          <Text style={[styles.calendarValue, { color: theme.text, fontFamily: heading }]}>{monthName}</Text>
          <Text style={[styles.copy, { color: theme.textSoft, fontFamily: body }]}>{hi ? `${system} पद्धति` : `${system} calendar`}</Text>
          {!!otherMonthName && monthName !== otherMonthName && (
            <Text style={[styles.copy, { color: theme.textMuted, fontFamily: body }]}>{`${otherSystem} · ${otherMonthName}`}</Text>
          )}
        </View>}
      </View>
      {secondary.length > 0 && <View style={styles.tiles}>
        {secondary.map(({ label, value }) => <View key={label} style={[styles.calendarMeta, stacked && styles.full, { borderColor: ink + '2b' }]}>
          <Text style={[styles.copy, { color: theme.textMuted, fontFamily: body }]}>{label}</Text>
          <Text style={[styles.label, { color: theme.text, fontFamily: strong }]}>{value}</Text>
        </View>)}
      </View>}
    </LinearGradient>
  );
}

type Anga = { num?: number; name: string; hi?: string; endsAt?: AngaEnd };
const angaName = (item: Anga | undefined, hi: boolean) => (hi ? item?.hi || item?.name : item?.name) || '';
const currentName = (sunrise: Anga | undefined, current: Anga | undefined, hi: boolean) =>
  sunrise && current && (sunrise.num ?? sunrise.name) !== (current.num ?? current.name) ? angaName(current, hi) : '';

function AngaCard({ icon, label, value, detail, endsAt, current, full, featured }: {
  icon: React.ComponentProps<typeof PanchangGlyph>['kind']; label: string; value: string; detail?: string;
  endsAt?: AngaEnd; current?: string; full?: boolean; featured?: boolean;
}) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const strong = hi ? fonts.devanagariBold : fonts.interSemi;
  const body = hi ? fonts.devanagari : fonts.inter;
  const ink = theme.isDark ? '#edcf9d' : '#764820';
  const nowInk = theme.isDark ? '#b6e2ce' : '#2e654e';
  const end = endsAt?.hm?.replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966)).replace(/\s+(AM|PM)$/i, '\u00A0$1');
  const nextDay = endsAt?.nextDay;
  return (
    <View style={[styles.anga, (full || featured) && styles.full, featured && styles.featured, {
      borderColor: featured ? ink + '55' : theme.cardBorder,
      backgroundColor: featured ? (theme.isDark ? '#2c211c' : '#fff5e2') : (theme.isDark ? '#211a25' : '#fffdf8'),
    }]}>
      <View style={styles.angaLabel}>
        <View style={[styles.angaMark, { backgroundColor: ink + '19' }]}><PanchangGlyph kind={icon} color={ink} size={20} /></View>
        <Text style={[styles.label, featured && styles.featuredLabel, { color: ink, fontFamily: strong, flexShrink: 1 }]}>{label}</Text>
      </View>
      <View style={[styles.angaValueGroup, featured && styles.featuredGroup]}>
        <Text style={[styles.angaValue, featured && styles.featuredValue, { color: theme.text, fontFamily: hi ? fonts.devanagariBold : fonts.playfairBold }]}>{value || '—'}</Text>
        {!!detail && <Text style={[styles.copy, featured && styles.featuredCopy, { color: theme.textSoft, fontFamily: body }]}>{detail}</Text>}
      </View>
      {!!end && <Text style={[styles.ending, featured && styles.featuredEnding, { color: ink, backgroundColor: ink + '17', fontFamily: strong }]}>
        {hi ? `${nextDay ? 'अगले दिन\n' : ''}${end} तक` : `Until ${end}${nextDay ? '\nnext day' : ''}`}
      </Text>}
      {!!current && <View style={[styles.now, featured && styles.featuredNow, { borderTopColor: nowInk + '34' }]}>
        <Text style={[styles.copy, featured && styles.featuredCopy, { color: nowInk, fontFamily: strong }]}>{hi ? 'अभी' : 'Now'}</Text>
        <Text style={[styles.copy, featured && styles.featuredCopy, { color: theme.text, fontFamily: strong, flexShrink: 1 }]}>{current}</Text>
      </View>}
    </View>
  );
}

export function PanchangDayOverview({ data, tithi }: { data: PanchangResponse; tithi: PanchangResponse['tithi'] }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 300 || fontScale > 1.25;
  const hi = lang === 'hi';
  const nakshatra = (data.isCurrent && data.sunriseNakshatra) || data.nakshatra;
  const yoga = (data.isCurrent && data.sunriseYoga) || data.yoga;
  const karana = (data.isCurrent && data.sunriseKarana) || data.karana;
  const atSunrise = !data.isCurrent || (data.sunriseTithi && data.sunriseNakshatra && data.sunriseYoga && data.sunriseKarana);
  const paksha = hi ? tithi?.pakshaHi : tithi?.paksha ? `${tithi.paksha} Paksha` : '';
  const moonSign = data.moon?.sign && aSign(data.moon.sign, lang);
  const strong = hi ? fonts.devanagariBold : fonts.interSemi;
  const body = hi ? fonts.devanagari : fonts.inter;

  return (
    <View style={styles.overview}>
      <CalendarSummary data={data} stacked={stacked} />
      <View style={[styles.shell, { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? '#19141d' : '#fffbf4' }]}>
        <View style={styles.sectionHeading}>
          <View style={[styles.sectionMark, { backgroundColor: theme.gold2 + '24' }]}><PanchangGlyph kind="orbit" color={theme.goldText} size={28} /></View>
          <View style={styles.flex}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.text, fontFamily: hi ? fonts.devanagariBold : fonts.playfairBold }]}>{hi ? 'पंचांग के पाँच अंग' : 'Five parts of the Panchang'}</Text>
            {atSunrise && <Text style={[styles.copy, { color: theme.textMuted, fontFamily: body }]}>{hi ? 'मुख्य जानकारी सूर्योदय के समय की है।' : 'The main values are for sunrise.'}</Text>}
          </View>
        </View>

        <View style={styles.tiles}>
          <AngaCard featured icon="moon" label={hi ? 'तिथि' : 'Tithi'} value={angaName(tithi, hi)} detail={paksha} endsAt={tithi?.endsAt}
            current={currentName(tithi, data.tithi, hi)} />
          <AngaCard full={stacked} icon="star" label={hi ? 'नक्षत्र' : 'Nakshatra'} value={angaName(nakshatra, hi)}
            detail={nakshatra?.pada ? `${hi ? 'चरण' : 'Pada'} ${nakshatra.pada}` : ''} endsAt={nakshatra?.endsAt}
            current={currentName(nakshatra, data.nakshatra, hi)} />
          <AngaCard full={stacked} icon="orbit" label={hi ? 'योग' : 'Yoga'} value={angaName(yoga, hi)} endsAt={yoga?.endsAt}
            current={currentName(yoga, data.yoga, hi)} />
          <AngaCard full={stacked} icon="phase" label={hi ? 'करण' : 'Karana'} value={angaName(karana, hi)} endsAt={karana?.endsAt}
            current={currentName(karana, data.karana, hi)} />
          <AngaCard full={stacked} icon="sun" label={hi ? 'वार' : 'Weekday'} value={hi ? data.weekdayHi || data.weekday : data.weekday} />
        </View>

        {!!moonSign && <View style={[styles.moonSign, {
          borderColor: theme.isDark ? '#55405e' : '#e9d9ed', backgroundColor: theme.isDark ? '#261c2d' : '#faf2fb',
        }]}>
          <PanchangGlyph kind="moon" color={theme.isDark ? '#ddbee9' : '#754884'} size={22} />
          <Text style={[styles.label, { color: theme.textSoft, fontFamily: body }]}>{hi ? 'चंद्र राशि' : 'Moon sign'}</Text>
          <Text style={[styles.label, { color: theme.text, fontFamily: strong }]}>{moonSign}</Text>
        </View>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overview: { gap: 14 },
  shell: { borderRadius: radii.xl, borderWidth: 1, padding: 12, gap: 9 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  calendarTile: { flexBasis: '45%', flexGrow: 1, borderRadius: 15, borderWidth: 1, padding: 10, gap: 4 },
  calendarMark: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  label: { fontSize: 13, lineHeight: 19 },
  copy: { fontSize: 12, lineHeight: 18 },
  calendarValue: { fontSize: 23, lineHeight: 32 },
  calendarMeta: { flexBasis: '45%', flexGrow: 1, flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 7, rowGap: 2, paddingHorizontal: 9, paddingVertical: 6, borderWidth: 1, borderRadius: 11 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 1, paddingBottom: 2 },
  sectionMark: { width: 43, height: 43, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  sectionTitle: { fontSize: 20, lineHeight: 27 },
  anga: { flexBasis: '45%', flexGrow: 1, padding: 10, gap: 6, borderRadius: 14, borderWidth: 1 },
  full: { flexBasis: '100%' },
  angaLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  angaMark: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  angaValueGroup: { gap: 2 },
  angaValue: { fontSize: 17, lineHeight: 23 },
  featured: { alignItems: 'center', paddingVertical: 12, gap: 5 },
  featuredLabel: { fontSize: 15, lineHeight: 22 },
  featuredGroup: { alignItems: 'center', maxWidth: '100%', gap: 0 },
  featuredValue: { fontSize: 31, lineHeight: 40, textAlign: 'center' },
  featuredCopy: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
  featuredEnding: { alignSelf: 'center', fontSize: 13, lineHeight: 19, textAlign: 'center', paddingHorizontal: 10 },
  featuredNow: { alignSelf: 'stretch', justifyContent: 'center', marginTop: 2 },
  ending: { alignSelf: 'flex-start', maxWidth: '100%', fontSize: 12, lineHeight: 18, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4, overflow: 'hidden', fontVariant: ['tabular-nums'] },
  now: { borderTopWidth: 1, paddingTop: 5, flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 6, rowGap: 1 },
  moonSign: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 7, rowGap: 2, borderWidth: 1, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 7 },
});
