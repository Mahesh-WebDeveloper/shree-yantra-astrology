import { panchangCityInHindi } from '../i18n/homeCopy';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { getPanchangEclipses, type EclipseClock, type EclipseEvent, type PanchangEclipseResponse } from '../lib/api';
import { fonts, radii } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { useLang } from '../i18n/LanguageProvider';
import { PanchangGlyph } from './PanchangFestivals';

const PHOTO = {
  // NASA / Carla Thomas and NASA Ames / Brian Day, historical illustrative photos.
  solar: require('../../assets/images/eclipse-solar-nasa.webp'),
  lunar: require('../../assets/images/eclipse-lunar-nasa.webp'),
};
const KIND = {
  total: ['Total', 'पूर्ण'], partial: ['Partial', 'आंशिक'], annular: ['Annular', 'वलयाकार'],
  penumbral: ['Penumbral', 'उपच्छाया'], hybrid: ['Hybrid', 'संकर'],
};

type Coordinate = { lat: number; lng: number };

function EclipsePhoto({ type, color }: { type: EclipseEvent['type']; color: string }) {
  const [failed, setFailed] = useState(false);
  return <View style={styles.photo}>
    <PanchangGlyph kind={type === 'solar' ? 'sun' : 'moon'} color={color} size={30} />
    {!failed && <Image source={PHOTO[type]} resizeMode="cover" accessible={false} onError={() => setFailed(true)} style={styles.photoImage} />}
  </View>;
}

function dateLabel(date: string, hi: boolean, short = false) {
  return new Intl.DateTimeFormat(hi ? 'hi-IN-u-nu-latn' : 'en-IN', {
    day: 'numeric', month: short ? 'short' : 'long', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(date + 'T12:00:00Z'));
}

function clockLabel(clock: EclipseClock, date: string, hi: boolean) {
  return clock.time.slice(0, 5) + (clock.date === date ? '' : ' · ' + dateLabel(clock.date, hi, true));
}

export function PanchangEclipses({ place, coords, ready }: { place: string; coords: Coordinate | null; ready: boolean }) {
  const { lang } = useLang();
  const { theme } = useTheme();
  const hi = lang === 'hi';
  const i = hi ? 1 : 0;
  const dark = theme.isDark;
  const accent = dark ? '#f2ce96' : '#76471f';
  const line = dark ? '#634236' : '#e9d4be';
  const panel = dark ? '#211723' : '#fffdf9';
  const strong = hi ? fonts.devanagariBold : fonts.interSemi;
  const body = hi ? fonts.devanagari : fonts.inter;
  const heading = hi ? fonts.devanagariBold : fonts.playfairBold;
  const bodyStyle = [styles.body, { color: theme.textSoft, fontFamily: body }];
  const titleStyle = [styles.title, { color: theme.text, fontFamily: heading }];
  const subStyle = [styles.subtitle, { color: theme.text, fontFamily: strong }];
  const [kind, setKind] = useState<'solar' | 'lunar'>('solar');
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; data: PanchangEclipseResponse | null } | null>(null);
  const lat = coords?.lat;
  const lng = coords?.lng;
  const key = JSON.stringify(coords ? [lat, lng, revision] : [place, revision]);
  const response = result?.key === key ? result : null;
  const data = response?.data;

  useEffect(() => {
    if (!ready) return;
    let active = true;
    const input = lat !== undefined && lng !== undefined ? { lat, lng } : { place };
    const refresh = () => {
      getPanchangEclipses(input)
        .then((value) => { if (active) setResult({ key, data: value }); })
        .catch(() => {
          if (active) setResult((previous) => previous?.key === key ? previous : { key, data: null });
        });
    };
    refresh();
    const timer = setInterval(refresh, 60 * 60 * 1000);
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => { active = false; clearInterval(timer); subscription.remove(); };
  }, [key, lat, lng, place, ready]);

  const label = (type: EclipseEvent['type']) => type === 'solar'
    ? (hi ? 'सूर्य ग्रहण' : 'Solar eclipse') : (hi ? 'चंद्र ग्रहण' : 'Lunar eclipse');
  const cityLabel = (hi && place ? panchangCityInHindi(place) : place) || (hi ? 'आपकी मौजूदा जगह' : 'Current location');
  const inCity = hi ? (place ? `${place} में` : 'आपकी लोकेशन पर') : (place ? `in ${place}` : 'at your location');
  const fromCity = place ? `${place} से` : 'आपकी लोकेशन से';
  const visibility = (event: EclipseEvent) => {
    if (event.localKind === 'penumbral') return hi ? `${inCity} चाँद पर हल्की छाया दिख सकती है` : `A faint shadow may be visible on the Moon ${inCity}`;
    if (event.visible) return hi ? `${fromCity} ग्रहण दिखेगा` : `The eclipse will be visible ${inCity}`;
    return hi ? `${fromCity} ग्रहण नहीं दिखेगा` : `The eclipse will not be visible ${inCity}`;
  };
  const event = data?.[kind];
  const contacts = event?.contacts;
  const sutak = event?.sutak;
  const rect = { backgroundColor: panel, borderColor: line };

  return (
    <View style={styles.section}>
      <LinearGradient colors={dark ? ['#412922', '#251725', '#19131c'] : ['#f9e8d1', '#fffaf4', '#fff5ee']}
        start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={[styles.card, { borderColor: line }]}>
        <View style={styles.heading}>
          <View style={[styles.badge, { backgroundColor: accent + '26' }]}><PanchangGlyph kind="orbit" color={accent} size={27} /></View>
          <View style={styles.flex}>
            <Text accessibilityRole="header" style={titleStyle}>{hi ? 'ग्रहण एवं सूतक' : 'Eclipse & Sutak'}</Text>
            {ready && <View style={styles.cityLine}>
              <PanchangGlyph kind="pin" color={accent} size={14} />
              <Text style={[bodyStyle, styles.cityName]}>{cityLabel}</Text>
            </View>}
          </View>
        </View>

        <View style={[styles.tabs, rect]}>
          {(['solar', 'lunar'] as const).map((type) => (
            <Pressable key={type} accessibilityRole="tab" accessibilityState={{ selected: kind === type }} onPress={() => setKind(type)}
              style={[styles.tab, kind === type && { backgroundColor: dark ? '#efd09a' : '#f3d9b4' }]}>
              <PanchangGlyph kind={type === 'solar' ? 'sun' : 'moon'} color={kind === type ? '#4a2b15' : accent} size={18} />
              <Text style={[subStyle, { color: kind === type ? '#4a2b15' : theme.text, flexShrink: 1 }]}>{label(type)}</Text>
            </Pressable>
          ))}
        </View>

        {!response ? <View style={styles.wait}><ActivityIndicator color={accent} />
          <Text style={bodyStyle}>{hi ? 'ग्रहण की जानकारी लोड हो रही है…' : 'Loading eclipse details…'}</Text>
        </View> : !event ? <View style={styles.stack}>
          <Text style={bodyStyle}>{hi ? 'ग्रहण की जानकारी लोड नहीं हो पाई।' : 'Could not load eclipse details.'}</Text>
          <Pressable accessibilityRole="button" onPress={() => setRevision((n) => n + 1)} style={[styles.button, { borderColor: line }]}>
            <Text style={subStyle}>{hi ? 'फिर कोशिश करें' : 'Retry'}</Text>
          </Pressable>
        </View> : <>
          <View style={[styles.dateBox, rect]}>
            <Text style={bodyStyle}>{hi ? 'ग्रहण की तारीख' : 'Eclipse date'}</Text>
            <Text style={titleStyle}>{dateLabel(event.date, hi)}</Text>
            <Text style={[subStyle, { color: accent }]}>{visibility(event)}</Text>
            {!event.visible && <Text style={bodyStyle}>{hi ? `${inCity} सूतक नहीं लगेगा।` : `No Sutak is observed ${inCity}.`}</Text>}
          </View>
          {contacts && <View style={[styles.detail, rect]}>
            <Text accessibilityRole="header" style={subStyle}>{hi ? 'ग्रहण का समय' : 'Eclipse timings'}</Text>
            {([
              [hi ? 'दिखना शुरू' : 'First visible', contacts.start],
              [hi ? 'ग्रहण सबसे ज़्यादा' : 'Peak visibility', contacts.maximum],
              [hi ? 'दिखना बंद' : 'Last visible', contacts.end],
            ] as const).map(([name, clock]) => <View key={name} style={styles.timeRow}>
              <Text style={[bodyStyle, styles.flex]}>{name}</Text>
              <Text style={subStyle}>{clockLabel(clock, event.date, hi)}</Text>
            </View>)}
          </View>}
          {sutak && <View style={[styles.detail, rect]}>
            <Text accessibilityRole="header" style={subStyle}>{hi ? 'सूतक काल' : 'Sutak period'}</Text>
            {[
              { name: hi ? 'सूतक शुरू' : 'Sutak begins', clock: sutak.start },
              { name: hi ? 'सूतक खत्म' : 'Sutak ends', clock: sutak.end },
            ].map(({ name, clock }) => <View key={name} style={styles.timeRow}>
              <Text style={[bodyStyle, styles.flex]}>{name}</Text><Text style={subStyle}>{clockLabel(clock, event.date, hi)}</Text>
            </View>)}
          </View>}
          {event.localKind === 'penumbral' && <Text style={bodyStyle}>{hi ? 'इस हल्के चंद्र ग्रहण में सूतक नहीं माना जाता।' : 'Traditionally, no Sutak is observed for this faint lunar eclipse.'}</Text>}
        </>}
      </LinearGradient>

      <View style={[styles.card, rect]}>
        <Text accessibilityRole="header" style={titleStyle}>{hi ? 'आगामी ग्रहण' : 'Upcoming eclipses'}</Text>
        {data ? ([data.solar, data.lunar].sort((a, b) => a.globalMaximum.utc.localeCompare(b.globalMaximum.utc))).map((next) => (
          <View key={next.type} style={[styles.upcoming, { borderColor: line }]}>
            <EclipsePhoto type={next.type} color="#efd09a" />
            <View style={styles.flex}>
              <Text style={subStyle}>{label(next.type)}</Text>
              <Text style={bodyStyle}>{dateLabel(next.date, hi)} · {KIND[next.localKind || next.globalKind][i]}</Text>
              <Text style={bodyStyle}>{visibility(next)}</Text>
            </View>
          </View>
        )) : <Text style={bodyStyle}>{!response ? (hi ? 'आगामी तारीखें लोड हो रही हैं…' : 'Loading upcoming dates…') : (hi ? 'आगामी तारीखें अभी उपलब्ध नहीं हैं।' : 'Upcoming dates are currently unavailable.')}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 13, marginBottom: 15 },
  card: { padding: 14, gap: 11, borderWidth: 1, borderRadius: radii.xl },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  cityLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cityName: { flexShrink: 1 },
  badge: { width: 43, height: 43, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 21, lineHeight: 28 },
  subtitle: { fontSize: 14, lineHeight: 20 },
  body: { fontSize: 12.5, lineHeight: 18 },
  flex: { flex: 1, minWidth: 0 },
  button: { minHeight: 42, paddingHorizontal: 8, paddingVertical: 6, justifyContent: 'center', alignItems: 'center', borderRadius: 10, borderWidth: 1 },
  tabs: { flexDirection: 'row', borderWidth: 1, borderRadius: 14, padding: 3, gap: 4 },
  tab: { flex: 1, minHeight: 45, padding: 4, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  dateBox: { borderWidth: 1, borderRadius: 14, padding: 11, gap: 3 },
  detail: { borderWidth: 1, borderRadius: 14, padding: 11, gap: 7 },
  timeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8, rowGap: 2 },
  wait: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  stack: { gap: 8 },
  upcoming: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 7, borderRadius: 14, borderWidth: 1 },
  photo: { width: 75, height: 70, borderRadius: 10, overflow: 'hidden', backgroundColor: '#08070c', alignItems: 'center', justifyContent: 'center' },
  photoImage: { position: 'absolute', width: '100%', height: '100%' },
});
