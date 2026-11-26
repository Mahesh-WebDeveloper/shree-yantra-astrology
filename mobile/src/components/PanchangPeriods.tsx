import React, { type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { PanchangPeriod, PanchangResponse } from '../lib/api';
import { useLang } from '../i18n/LanguageProvider';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radii } from '../theme/tokens';
import { PanchangGlyph } from './PanchangFestivals';

const GUIDE = {
  'Brahma Muhurat': { hi: 'ब्रह्म मुहूर्त', en: 'Brahma Muhurat', hintHi: 'ध्यान, पूजा और अध्ययन के लिए अच्छा समय माना जाता है।', hintEn: 'Traditionally favoured for meditation, prayer and study.' },
  'Abhijit Muhurat': { hi: 'अभिजीत मुहूर्त', en: 'Abhijit Muhurat', hintHi: 'सामान्य शुभ काम शुरू करने का पारंपरिक समय।', hintEn: 'Traditionally used to begin everyday auspicious work.' },
  'Rahu Kaal': { hi: 'राहुकाल', en: 'Rahu Kaal', hintHi: 'नया शुभ काम शुरू करना हो तो दूसरा समय चुनें।', hintEn: 'Traditionally avoided for starting important new work.' },
  Yamaganda: { hi: 'यमगंड काल', en: 'Yamaganda', hintHi: 'परंपरा के अनुसार नए शुभ काम कुछ देर टालें।', hintEn: 'Traditionally avoided for auspicious beginnings.' },
  'Gulika Kaal': { hi: 'गुलिक काल', en: 'Gulika Kaal', hintHi: 'परंपरा के अनुसार शुभ काम की शुरुआत के लिए दूसरा समय चुनें।', hintEn: 'Traditionally avoided for starting auspicious work.' },
} satisfies Record<string, { hi: string; en: string; hintHi: string; hintEn: string }>;

const PANCHAK_CUSTOMS = {
  hi: ['दक्षिण दिशा की नई यात्रा टालें।', 'छत डलवाने या नया पलंग बनवाने का काम टालें।', 'लकड़ी या ईंधन का बड़ा भंडारण टालें।', 'अंतिम संस्कार के रीति-रिवाज़ के लिए अपने परिवार के पुरोहित से पूछें।'],
  en: ['Postpone trips starting toward the south.', 'Postpone laying a roof or making a new bed.', 'Avoid stocking large amounts of wood or fuel.', 'Ask your family priest about funeral customs.'],
};

const PALETTES = {
  moon: { dark: ['#34243d', '#1d1727'], light: ['#f4eafd', '#fcf9ff'], darkInk: '#e3c7f5', lightInk: '#683782' },
  sun: { dark: ['#213a32', '#16241f'], light: ['#e7f5eb', '#f7fcf8'], darkInk: '#b5e5c9', lightInk: '#235e42' },
  caution: { dark: ['#3c2b24', '#241b19'], light: ['#faebdc', '#fffaf5'], darkInk: '#f4ce9e', lightInk: '#8c4726' },
} as const;

const MONTH_HI: Record<string, string> = {
  Jan: 'जनवरी', Feb: 'फ़रवरी', Mar: 'मार्च', Apr: 'अप्रैल', May: 'मई', Jun: 'जून',
  Jul: 'जुलाई', Aug: 'अगस्त', Sep: 'सितंबर', Oct: 'अक्टूबर', Nov: 'नवंबर', Dec: 'दिसंबर',
};

function localLabel(value: string, hi: boolean) {
  if (!hi) return value;
  return value.replace(/\b([A-Z][a-z]{2})\b/, (month) => MONTH_HI[month] || month);
}

function minutes(value: string) {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(value.trim());
  if (!match) return Number.POSITIVE_INFINITY;
  const [, hour, minute, half] = match;
  return (half ? Number(hour) % 12 + (half.toUpperCase() === 'PM' ? 12 : 0) : Number(hour)) * 60 + Number(minute);
}

function PeriodCard({ kind, title, children }: { kind: keyof typeof PALETTES; title: string; children: (ink: string) => ReactNode }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const palette = PALETTES[kind];
  const ink = theme.isDark ? palette.darkInk : palette.lightInk;
  return (
    <LinearGradient colors={theme.isDark ? palette.dark : palette.light} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={[styles.card, { borderColor: ink + '40' }]}>
      <View style={styles.heading}>
        <View style={[styles.mark, { borderColor: ink + '30', backgroundColor: ink + '18' }]}>
          <PanchangGlyph kind={kind} color={ink} size={27} />
        </View>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text, fontFamily: lang === 'hi' ? fonts.devanagariBold : fonts.playfairBold }]}>{title}</Text>
      </View>
      {children(ink)}
    </LinearGradient>
  );
}

function PanchakCard({ panchak, isToday }: { panchak: NonNullable<PanchangResponse['panchak']>; isToday: boolean }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const strong = hi ? fonts.devanagariBold : fonts.interSemi;
  const body = hi ? fonts.devanagari : fonts.inter;
  const type = panchak.type.key === 'sadharan' ? (hi ? 'सामान्य पंचक' : 'Regular Panchak') : panchak.type[lang];
  const status = isToday
    ? (panchak.active ? (hi ? 'अभी पंचक चल रहा है' : 'Panchak is underway') : (hi ? 'अभी पंचक नहीं है' : 'No Panchak right now'))
    : (panchak.active ? (hi ? 'इस तारीख की दोपहर में पंचक है' : 'Panchak at noon on this date') : (hi ? 'इस तारीख की दोपहर में पंचक नहीं है' : 'No Panchak at noon on this date'));

  return <PeriodCard kind="moon" title={hi ? 'पंचक (बिच्छुड़ो)' : 'Panchak (Bichhuda)'}>{(ink) => <>
    <View style={[styles.status, { backgroundColor: ink + '19' }]}>
      <View style={[styles.statusDot, { backgroundColor: ink, opacity: panchak.active ? 1 : 0.5 }]} />
      <Text style={[styles.small, { color: ink, fontFamily: strong }]}>{status}</Text>
    </View>
    <Text style={[styles.name, { color: theme.text, fontFamily: strong }]}>
      {panchak.active ? type : (hi ? `अगला पंचक · ${type}` : `Next Panchak · ${type}`)}
    </Text>
    <View style={styles.window}>
      {[
        { label: hi ? 'शुरू' : 'Starts', value: panchak.startLabel },
        { label: hi ? 'समाप्त' : 'Ends', value: panchak.endLabel },
      ].map(({ label, value }) => (
        <View key={label} style={[styles.tile, { borderColor: ink + '29', backgroundColor: theme.isDark ? '#131019' : '#fffcff' }]}>
          <Text style={[styles.small, { color: ink, fontFamily: body }]}>{label}</Text>
          <Text style={[styles.windowTime, { color: theme.text, fontFamily: strong }]}>{localLabel(value, hi)}</Text>
        </View>
      ))}
    </View>
    {panchak.active && <View style={[styles.customs, { borderTopColor: ink + '29' }]}>
      <Text style={[styles.name, { color: theme.text, fontFamily: strong }]}>{hi ? 'पंचक की परंपरा' : 'Panchak customs'}</Text>
      {PANCHAK_CUSTOMS[lang].map((item) => <View key={item} style={styles.custom}>
        <View style={[styles.bullet, { backgroundColor: ink }]} />
        <Text style={[styles.copy, styles.flex, { color: theme.textSoft, fontFamily: body }]}>{item}</Text>
      </View>)}
      <Text style={[styles.copy, { color: theme.textSoft, fontFamily: body }]}>
        {hi ? 'पूजा, ध्यान और रोज़ के काम जारी रख सकते हैं।' : 'Puja, meditation and daily routines can continue.'}
      </Text>
    </View>}
  </>}</PeriodCard>;
}

function MuhuratCard({ periods, auspicious, wednesday }: { periods: PanchangPeriod[]; auspicious: boolean; wednesday?: boolean }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const strong = hi ? fonts.devanagariBold : fonts.interSemi;
  const body = hi ? fonts.devanagari : fonts.inter;
  const title = auspicious ? (hi ? 'शुभ मुहूर्त' : 'Auspicious Muhurat') : (hi ? 'अशुभ काल' : 'Inauspicious periods');
  return <PeriodCard kind={auspicious ? 'sun' : 'caution'} title={title}>{(ink) => <>
    {periods.map((period) => {
      const guide = GUIDE[period.name as keyof typeof GUIDE];
      return <View key={`${period.name}-${period.start}`} style={[styles.period, { borderColor: ink + '29', backgroundColor: theme.isDark ? '#10110f50' : '#ffffffa0' }]}>
        <View style={styles.periodContent}>
          <Text style={[styles.name, { color: theme.text, fontFamily: strong }]}>{guide?.[lang] || period.name}</Text>
          <Text style={[styles.copy, { color: theme.textSoft, fontFamily: body }]}>{guide ? (hi ? guide.hintHi : guide.hintEn) : period.note}</Text>
        </View>
        <View style={[styles.timeRange, { backgroundColor: ink + '17' }]}>
          <Text style={[styles.time, { color: ink }]}>{period.start}</Text>
          <Text style={[styles.time, { color: ink }]}>–</Text>
          <Text style={[styles.time, { color: ink }]}>{period.end}</Text>
        </View>
      </View>;
    })}
    {wednesday && <Text style={[styles.copy, { color: theme.textSoft, fontFamily: body }]}>
      {hi ? 'बुधवार को अभिजीत मुहूर्त शुभ नहीं माना जाता।' : 'Traditionally, Abhijit Muhurat is avoided on Wednesdays.'}
    </Text>}
  </>}</PeriodCard>;
}

export function PanchangPeriods({ data, isToday }: { data: PanchangResponse; isToday: boolean }) {
  const wednesday = data.weekday === 'Wednesday';
  const auspicious = data.auspicious || [];
  const skipAbhijit = wednesday && auspicious.some((period) => period.name === 'Abhijit Muhurat');
  const good = auspicious.filter((period) => !(skipAbhijit && period.name === 'Abhijit Muhurat')).sort((a, b) => minutes(a.start) - minutes(b.start));
  const avoid = [...(data.inauspicious || [])].sort((a, b) => minutes(a.start) - minutes(b.start));
  return <>
    {data.panchak && <PanchakCard panchak={data.panchak} isToday={isToday} />}
    {(good.length > 0 || skipAbhijit) && <MuhuratCard periods={good} auspicious wednesday={skipAbhijit} />}
    {avoid.length > 0 && <MuhuratCard periods={avoid} auspicious={false} />}
  </>;
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.xl, borderWidth: 1, padding: 14, gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, minWidth: 0, fontSize: 21, lineHeight: 28 },
  status: { alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 5 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  window: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexGrow: 1, flexBasis: 114, gap: 3, borderRadius: 13, borderWidth: 1, padding: 10 },
  windowTime: { fontSize: 14, lineHeight: 21, fontVariant: ['tabular-nums'] },
  small: { flexShrink: 1, fontSize: 12, lineHeight: 18 },
  customs: { gap: 6, borderTopWidth: 1, paddingTop: 9 },
  custom: { flexDirection: 'row', gap: 8 },
  bullet: { marginTop: 8, width: 4, height: 4, borderRadius: 2 },
  flex: { flex: 1, minWidth: 0 },
  period: { gap: 8, borderRadius: 14, borderWidth: 1, padding: 10 },
  periodContent: { gap: 2 },
  name: { fontSize: 15, lineHeight: 22 },
  copy: { fontSize: 12.5, lineHeight: 19 },
  timeRange: { alignSelf: 'flex-start', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4 },
  time: { fontFamily: fonts.interSemi, fontVariant: ['tabular-nums'], fontSize: 13, lineHeight: 18 },
});
