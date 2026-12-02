import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import type { PanchangFestivalDay, PanchangObservance } from '../lib/api';
import { useLang } from '../i18n/LanguageProvider';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radii } from '../theme/tokens';
import { useKeyboardAwareFocus } from './KeyboardAwareScroll';

export type FestivalRow = {
  date: string; weekday: string; weekdayHi?: string;
  tithi: PanchangFestivalDay['tithi']; obs: PanchangObservance; estimated?: boolean;
};
export type FestivalRange = 'day' | 'upcoming';
type Status = 'loading' | 'ready' | 'error';
type Glyph = 'orbit' | 'sun' | 'moon' | 'diya' | 'caution' | 'search' | 'close' | 'chevron' | 'calendar' | 'star' | 'phase' | 'rise' | 'set' | 'clock' | 'pin';

export function PanchangGlyph({ kind, color, size = 22 }: { kind: Glyph; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke={color} strokeWidth={1.55}
      strokeLinecap="round" strokeLinejoin="round" accessible={false}>
      {kind === 'orbit' && <>
        <Circle cx={16} cy={16} r={8} fill={color} fillOpacity={0.12} />
        <Ellipse cx={16} cy={16} rx={14} ry={4.3} rotation={-26} originX={16} originY={16} />
        <Circle cx={26} cy={8} r={1.6} fill={color} stroke="none" />
      </>}
      {kind === 'sun' && <>
        <Circle cx={16} cy={16} r={6} fill={color} fillOpacity={0.12} />
        <Path d="M16 4v3m0 18v3M4 16h3m18 0h3M7.5 7.5l2 2m13 13 2 2m0-17-2 2m-13 13-2 2" />
      </>}
      {kind === 'moon' && <Path d="M25.9 20A11.2 11.2 0 1 1 13 6a10 10 0 0 0 12.9 14Z" fill={color} fillOpacity={0.16} />}
      {kind === 'calendar' && <Path d="M8 7.5h16a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2Zm3-3v6m10-6v6M6 13h20m-10 3-1.2 2.9-2.9 1.1 2.9 1.1 1.2 2.9 1.2-2.9 2.9-1.1-2.9-1.1L16 16Z" />}
      {kind === 'star' && <Path d="M16 4c1.5 7 5 10.5 12 12-7 1.5-10.5 5-12 12C14.5 21 11 17.5 4 16 11 14.5 14.5 11 16 4Z" fill={color} fillOpacity={0.15} />}
      {kind === 'phase' && <><Circle cx={16} cy={16} r={10} /><Path d="M16 6a10 10 0 0 0 0 20Z" fill={color} fillOpacity={0.18} /></>}
      {(kind === 'rise' || kind === 'set') && <>
        <Path d="M4 22h24M8 27h16M9 22a7 7 0 0 1 14 0M6 14l2 2m18-2-2 2" />
        <Path d={kind === 'rise' ? 'M16 12V4m-3 3 3-3 3 3' : 'M16 4v8m-3-3 3 3 3-3'} />
      </>}
      {kind === 'clock' && <><Circle cx={16} cy={16} r={10} /><Path d="M16 10v6l4 3" /></>}
      {kind === 'pin' && <><Path d="M16 28s8-7 8-14a8 8 0 1 0-16 0c0 7 8 14 8 14Z" /><Circle cx={16} cy={14} r={2.7} /></>}
      {kind === 'diya' && <Path d="M5 18h22a11 9 0 0 1-22 0Zm11-2c-4-3-3-6 1-10-.3 3 5 5 1 8m-6 14h8" />}
      {kind === 'caution' && <Path d="M16 5 28 27H4L16 5Zm0 8v6m0 4h.01" />}
      {kind === 'search' && <><Circle cx={14} cy={14} r={7} /><Path d="m19 19 6 6" /></>}
      {kind === 'close' && <Path d="m10 10 12 12m0-12L10 22" />}
      {kind === 'chevron' && <Path d="m10 13 6 6 6-6" />}
    </Svg>
  );
}

const MONTHS = [
  ['Jan', 'जनवरी'], ['Feb', 'फ़रवरी'], ['Mar', 'मार्च'], ['Apr', 'अप्रैल'], ['May', 'मई'], ['Jun', 'जून'],
  ['Jul', 'जुलाई'], ['Aug', 'अगस्त'], ['Sep', 'सितंबर'], ['Oct', 'अक्टूबर'], ['Nov', 'नवंबर'], ['Dec', 'दिसंबर'],
];
const DETAILS_REVEAL = FadeIn.duration(170).reduceMotion(ReduceMotion.System);

function dateParts(date: string) {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(date);
  if (iso) return { year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3]) };
  const dmy = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})/.exec(date);
  if (dmy) return { day: Number(dmy[1]), month: Number(dmy[2]), year: Number(dmy[3]) };
  const text = /^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})/.exec(date);
  if (!text) return null;
  const month = MONTHS.findIndex(([label]) => label.toLowerCase() === text[2].slice(0, 3).toLowerCase()) + 1;
  return month ? { day: Number(text[1]), month, year: Number(text[3]) } : null;
}

export function festivalDateKey(date: string) {
  const parts = dateParts(date);
  return parts ? `${parts.year}-${parts.month}-${parts.day}` : date;
}

export function PanchangFestivals({
  range, onRange, isToday, query, onQuery, searching, status, rows, selected, loading,
  onToggle, onGuide, onRetry, detail,
}: {
  range: FestivalRange; onRange: (range: FestivalRange) => void; isToday: boolean;
  query: string; onQuery: (query: string) => void; searching: boolean; status: Status;
  rows: FestivalRow[]; selected: string; loading: boolean; onToggle: (row: FestivalRow) => void;
  onGuide: (row: FestivalRow) => void; onRetry: () => void; detail?: React.ReactNode;
}) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const liftSearch = useKeyboardAwareFocus();
  const [visibleCount, setVisibleCount] = useState(6);
  const changeQuery = (value: string) => { setVisibleCount(6); onQuery(value); };
  const hi = lang === 'hi';
  const dark = theme.isDark;
  const accent = dark ? '#f2ce91' : '#77491d';
  const line = dark ? '#533a32' : '#e8d5bd';
  const card = dark ? '#231923' : '#fffdf9';
  const body = hi ? fonts.devanagari : fonts.inter;
  const strong = hi ? fonts.devanagariBold : fonts.interSemi;
  const title = hi ? fonts.devanagariBold : fonts.playfairBold;
  const localized = (value: { en: string; hi: string }) => (hi ? value.hi || value.en : value.en || value.hi);
  const searchLabel = hi ? 'व्रत या त्योहार खोजें' : 'Search vrat or festivals';
  const label = { day: isToday ? (hi ? 'आज' : 'Today') : (hi ? 'चुना हुआ दिन' : 'Selected day'), upcoming: hi ? 'आगामी' : 'Upcoming' };
  const empty = searching
    ? (hi ? 'कोई व्रत या त्योहार नहीं मिला।' : 'No matching vrat or festival.')
    : range === 'day'
      ? (hi ? 'इस दिन कोई व्रत या त्योहार सूचीबद्ध नहीं है।' : 'No observances listed for this day.')
      : (hi ? 'अगले 7 दिनों के लिए कोई व्रत या त्योहार सूचीबद्ध नहीं है।' : 'No observances listed for the next 7 days.');

  return (
    <LinearGradient colors={dark ? ['#35211d', '#231722', '#1b131b'] : ['#fbe9d2', '#fff7ec', '#fffaf4']}
      start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={[styles.shell, { borderColor: line }]}>
      <View style={styles.heading}>
        <View style={[styles.headingIcon, { backgroundColor: dark ? '#4a3029' : '#f6dfbf' }]}>
          <PanchangGlyph kind="orbit" color={accent} size={30} />
        </View>
        <View style={styles.copy}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.text, fontFamily: title }]}>
            {hi ? 'व्रत और त्योहार' : 'Vrat & Festivals'}
          </Text>
          <Text style={[styles.meta, { color: theme.textSoft, fontFamily: body }]}>
            {hi ? 'तिथियाँ, शुभ समय और पूजा मार्गदर्शन' : 'Dates, muhurat and puja guidance'}
          </Text>
        </View>
      </View>
      <View style={[styles.search, { backgroundColor: card, borderColor: line }]}>
        <PanchangGlyph kind="search" color={accent} size={22} />
        <TextInput value={query} onChangeText={changeQuery} onFocus={() => liftSearch()} accessibilityLabel={searchLabel} placeholder={searchLabel}
          placeholderTextColor={theme.textMuted} selectionColor={accent} returnKeyType="search" autoCorrect={false} maxLength={80}
          style={[styles.input, { color: theme.text, fontFamily: body }]} />
        {!!query && <Pressable onPress={() => changeQuery('')} accessibilityRole="button" accessibilityLabel={hi ? 'खोज हटाएँ' : 'Clear search'}
          style={styles.clear}><PanchangGlyph kind="close" color={accent} /></Pressable>}
      </View>
      {!searching && <View style={[styles.tabs, { backgroundColor: card, borderColor: line }]}>
        {(['day', 'upcoming'] as const).map((key) => (
          <Pressable key={key} onPress={() => { setVisibleCount(6); onRange(key); }} accessibilityRole="tab" aria-selected={range === key}
            android_ripple={{ color: theme.ripple, foreground: true }}
            style={[styles.tab, range === key && { backgroundColor: dark ? '#efd09a' : '#f1d9b1' }]}>
            <Text style={[styles.tabText, { color: range === key ? '#3d2514' : theme.textSoft, fontFamily: strong }]}>{label[key]}</Text>
          </Pressable>
        ))}
      </View>}
      {rows.slice(0, visibleCount).map((row) => {
        const id = `${row.date}|${row.obs.key}`;
        const expanded = selected === id;
        const parts = dateParts(row.date);
        const mon = parts && MONTHS[parts.month - 1]?.[hi ? 1 : 0];
        const name = localized(row.obs.name);
        const guidance = localized(row.obs.guidance);
        const type = row.obs.type;
        const [category, icon, tint] = type === 'vrat'
          ? [hi ? 'व्रत' : 'Vrat', 'moon', dark ? '#c4b0e0' : '#674786'] as const
          : type === 'caution' ? [hi ? 'सावधानी' : 'Caution', 'caution', dark ? '#f2aaa2' : '#9a3d39'] as const
            : [hi ? 'त्योहार' : 'Festival', 'diya', accent] as const;
        const weekday = hi ? row.weekdayHi || row.weekday : row.weekday;
        const tithi = row.tithi && (hi ? row.tithi.hi || row.tithi.name : row.tithi.name);
        const when = [weekday, parts && mon ? `${parts.day} ${mon} ${parts.year}` : row.date, tithi].filter(Boolean).join(' · ');
        const dateStatus = row.date
          ? when : status === 'loading' ? (hi ? 'तिथि खोज रहे हैं…' : 'Looking up the date…') : (hi ? 'तिथि उपलब्ध नहीं है' : 'Date unavailable');
        return (
          <View key={row.obs.key + '|' + row.date} style={[styles.item, { backgroundColor: card, borderColor: expanded ? accent : line }]}>
            <Pressable onPress={() => onToggle(row)} disabled={!row.date} accessibilityRole="button"
              accessibilityLabel={name} accessibilityHint={dateStatus} aria-expanded={expanded}
              android_ripple={{ color: theme.ripple, foreground: true }} style={styles.itemButton}>
              <View style={[styles.dateTile, { backgroundColor: tint + (dark ? '24' : '17') }]}>
                {parts && mon ? <>
                  <Text style={[styles.day, { color: tint }]}>{parts.day}</Text>
                  <Text style={[styles.month, { color: tint, fontFamily: strong }]}>{mon}</Text>
                </> : <PanchangGlyph kind={icon} color={tint} />}
              </View>
              <View style={styles.copy}>
                <View style={styles.category}>
                  <PanchangGlyph kind={icon} color={tint} size={16} />
                  <Text style={[styles.meta, { color: tint, fontFamily: strong }]}>{category}</Text>
                </View>
                <Text style={[styles.itemName, { color: theme.text, fontFamily: strong }]}>{name}</Text>
                {!!dateStatus && <Text style={[styles.meta, { color: theme.textMuted, fontFamily: body }]}>{dateStatus}</Text>}
                {row.estimated && <Text style={[styles.meta, { color: tint, fontFamily: strong }]}>{hi ? 'अनुमानित तिथि' : 'Estimated date'}</Text>}
                {!!guidance && !expanded && <Text numberOfLines={2} style={[styles.meta, { color: theme.textSoft, fontFamily: body }]}>{guidance}</Text>}
              </View>
              {!!row.date && <View style={expanded ? styles.up : undefined}><PanchangGlyph kind="chevron" color={accent} size={20} /></View>}
            </Pressable>
            {expanded && <Animated.View entering={DETAILS_REVEAL} style={styles.details}>
              <Pressable disabled={loading} onPress={() => onGuide(row)} accessibilityRole="button"
                style={[styles.action, { borderColor: line }, loading && styles.disabled]} android_ripple={{ color: theme.ripple, foreground: true }}>
                <PanchangGlyph kind="diya" color={accent} size={18} />
                <Text style={[styles.tabText, { color: accent, fontFamily: strong }]}>{hi ? 'पूजा मार्गदर्शन' : 'Puja guide'}</Text>
              </Pressable>
              {loading ? <View style={styles.wait}><ActivityIndicator color={accent} /><Text style={[styles.meta, { color: theme.textSoft, fontFamily: body }]}>{hi ? 'विवरण लोड हो रहे हैं…' : 'Loading observance details…'}</Text></View> : detail}
            </Animated.View>}
          </View>
        );
      })}
      {rows.length > visibleCount && <Pressable onPress={() => setVisibleCount((count) => count + 6)}
        accessibilityRole="button" style={[styles.action, { borderColor: line }]}>
        <Text style={[styles.tabText, { color: accent, fontFamily: strong }]}>{hi ? 'और देखें' : 'Show more'}</Text>
      </Pressable>}
      {(status !== 'ready' || !rows.length) && (
        <View style={[styles.status, { backgroundColor: card, borderColor: line }]}>
          {status === 'loading' && <ActivityIndicator size="small" color={accent} />}
          <Text accessibilityLiveRegion="polite" style={[styles.meta, { color: theme.textSoft, fontFamily: body }]}>
            {status === 'loading' ? (hi ? 'पंचांग तिथियाँ लोड हो रही हैं…' : 'Loading observance dates…')
              : status === 'error' ? (hi ? 'तिथियाँ लोड नहीं हो पाईं।' : 'Could not load observance dates.') : empty}
          </Text>
          {status === 'error' && <Pressable onPress={onRetry} accessibilityRole="button" style={styles.action}>
            <Text style={[styles.tabText, { color: accent, fontFamily: strong }]}>{hi ? 'फिर कोशिश करें' : 'Retry'}</Text>
          </Pressable>}
        </View>
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  shell: { borderRadius: radii.xl, borderWidth: 1, padding: 13, gap: 11 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headingIcon: { width: 45, height: 45, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  title: { fontSize: 22, lineHeight: 28 },
  search: { flexDirection: 'row', alignItems: 'center', paddingLeft: 11, paddingRight: 4, gap: 7, borderRadius: radii.md, borderWidth: 1 },
  input: { flex: 1, minWidth: 0, paddingVertical: 9, minHeight: 46, fontSize: 14 },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', gap: 4, padding: 3, borderRadius: radii.md, borderWidth: 1 },
  tab: { flex: 1, minHeight: 43, borderRadius: 11, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: 5 },
  tabText: { textAlign: 'center', fontSize: 13, lineHeight: 19, flexShrink: 1 },
  item: { borderWidth: 1, borderRadius: radii.md, overflow: 'hidden' },
  itemButton: { flexDirection: 'row', gap: 9, alignItems: 'center', padding: 10, minHeight: 80 },
  dateTile: { width: 49, minHeight: 57, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  day: { fontSize: 21, lineHeight: 25, fontFamily: fonts.playfairBold },
  month: { fontSize: 11, lineHeight: 15 },
  category: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  itemName: { fontSize: 15, lineHeight: 21 },
  meta: { fontSize: 12, lineHeight: 17 },
  up: { transform: [{ rotate: '180deg' }] },
  details: { paddingHorizontal: 10, paddingBottom: 11, gap: 8 },
  wait: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, paddingHorizontal: 10, borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  disabled: { opacity: 0.55 },
  status: { alignItems: 'center', padding: 12, gap: 7, borderWidth: 1, borderRadius: radii.md },
});
