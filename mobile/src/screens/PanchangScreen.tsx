import { panchangCityInHindi } from '../i18n/homeCopy';
import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { Page } from '../components/Page';
import { PanchangFestivals, PanchangGlyph, festivalDateKey, type FestivalRange, type FestivalRow } from '../components/PanchangFestivals';
import { PanchangDayOverview } from '../components/PanchangDayOverview';
import { PanchangDayTimings } from '../components/PanchangDayTimings';
import { PanchangEclipses } from '../components/PanchangEclipses';
import { PanchangPeriods } from '../components/PanchangPeriods';
import { GradientText } from '../components/GradientText';
import { useTheme } from '../theme/ThemeProvider';
import { Theme, fonts, radii } from '../theme/tokens';
import { hTap } from '../lib/haptics';
import { track } from '../lib/analytics';
import { useT, useLang } from '../i18n/LanguageProvider';
import { birthFromProfile } from '../lib/birth';
import { locationForPanchang } from '../lib/deviceLocation';
import { getPanchang, getPanchangFestivals, searchPanchangFestivals, getPanchangFestivalDetail, getObservanceCatalog, PanchangResponse, PanchangFestivalDay, PanchangFestivalDetail, ObservanceCatalogItem } from '../lib/api';
import { rankObservances } from '../lib/fuzzyMatch';

const DEFAULT_PLACE = 'Jaipur';
const PANCHANG_LOCATION_MAX_AGE = 2 * 60 * 1000;
type PanchangLocation = { place: string; coords: { lat: number; lng: number } | null };
// The catalog is bilingual in itself (every row carries {en,hi}), so one cache entry serves
// both languages — switching language must not re-fetch or invalidate it.
const OBS_CATALOG_KEY = 'sy.obs.catalog';
const pad = (n: number) => (n < 10 ? '0' : '') + n;
const toDMY = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Force English (Latin) numerals everywhere — convert any Devanagari digit (०-९) the
// backend may return inside Hindi strings (durations, times…) back to 0-9.
const toEng = (v: unknown) => String(v ?? '').replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
const safeText = (value: unknown): string => {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(safeText).filter(Boolean).join('\n');
  if (typeof value === 'object') {
    const obj = value as { recommended?: unknown[]; auspicious?: unknown[]; avoid?: unknown[]; inauspicious?: unknown[]; name?: unknown; start?: unknown; end?: unknown; advice?: unknown; note?: unknown };
    const row = [obj.name, [obj.start, obj.end].filter(Boolean).join(' - '), obj.advice || obj.note].map(safeText).filter(Boolean).join(' | ');
    if (row) return row;
    const lines: string[] = [];
    if (Array.isArray(obj.recommended)) lines.push(safeText(obj.recommended));
    if (Array.isArray(obj.auspicious)) lines.push(safeText(obj.auspicious));
    if (Array.isArray(obj.avoid)) lines.push(safeText(obj.avoid));
    if (Array.isArray(obj.inauspicious)) lines.push(safeText(obj.inauspicious));
    return lines.filter(Boolean).join('\n');
  }
  return '';
};

const Arrow = ({ dir, c }: { dir: 'l' | 'r'; c: string }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
    <Path d={dir === 'l' ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} />
  </Svg>
);

// normalise a label for de-duping; detect Bhadra/Vishti (shown in its own card, so drop from lists)
const norm = (s?: string) => String(s || '').toLowerCase().replace(/[^a-z0-9ऀ-ॿ]/gi, '');
const isBhadra = (s?: string) => /bhadra|vishti/.test(norm(s)) || /भद्रा|विष्टि/.test(String(s || ''));
const dayToRows = (day: PanchangFestivalDay): FestivalRow[] => (day.observances || []).map((obs) => ({
  date: day.date, weekday: day.weekday, weekdayHi: day.weekdayHi, tithi: day.tithi, obs,
  estimated: day.catalog?.dateConfidence === 'ai-estimate' || !!obs.key?.startsWith('ai-'),
}));

// Festival detail / AI guide — rendered INLINE right below the clicked card.
function FestivalDetail({ detail, selected, mode, error, theme, lang }: { detail: PanchangFestivalDetail | null; selected: FestivalRow; mode: 'details' | 'ai'; error: string | null; theme: Theme; lang: 'en' | 'hi' }) {
  const L = (o?: { en: string; hi: string } | null) => (o ? (lang === 'hi' ? o.hi : o.en) : '');
  return (
    <View style={[styles.detailBox, { borderColor: theme.gold2 + '66', backgroundColor: theme.isDark ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.55)' }]}>
      <View style={styles.detailHero}>
        <View style={[styles.detailMark, { borderColor: theme.gold2 + '66', backgroundColor: 'rgba(214,160,59,0.12)' }]}>
          <Text style={[styles.detailMarkText, { color: theme.gold1 }]}>{mode === 'ai' && detail?.ai ? '✨' : 'Om'}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.detailKicker, { color: theme.gold2 }]}>{toEng(selected.date)} · {lang === 'hi' ? (selected.weekdayHi || selected.weekday) : selected.weekday}</Text>
          <Text style={[styles.detailTitle, { color: theme.text }]}>{detail?.title || L(selected.obs.name)}</Text>
        </View>
      </View>
      <Text style={[styles.detailLead, { color: theme.textMuted }]}>{safeText(detail?.ai?.summary) || (detail?.catalog?.guidance ? L(detail.catalog.guidance) : L(selected.obs.guidance))}</Text>
      {!!error && (
        <View style={[styles.detailWarn, { borderColor: '#e0a92e66', backgroundColor: 'rgba(224,169,46,0.11)' }]}>
          <Text style={[styles.detailWarnText, { color: theme.textMuted }]}>{error}</Text>
        </View>
      )}
      {!!detail && (
        <View style={styles.metaGrid}>
          {[
            { label: lang === 'hi' ? 'तिथि' : 'Tithi', value: [detail.panchang?.tithi, detail.panchang?.paksha].filter(Boolean).join(' · ') },
            { label: lang === 'hi' ? 'नक्षत्र' : 'Nakshatra', value: detail.panchang?.nakshatra },
            { label: lang === 'hi' ? 'सूर्योदय' : 'Sunrise', value: detail.panchang?.sunrise },
            { label: lang === 'hi' ? 'सूर्यास्त' : 'Sunset', value: detail.panchang?.sunset },
          ].filter((x) => !!x.value).map((x) => (
            <View key={x.label} style={[styles.metaPill, { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(255,255,255,0.025)' : 'rgba(255,253,247,0.76)' }]}>
              <Text style={[styles.metaLabel, { color: theme.textMuted }]}>{x.label}</Text>
              <Text style={[styles.metaValue, { color: theme.text }]} numberOfLines={1}>{toEng(x.value)}</Text>
            </View>
          ))}
        </View>
      )}
      {!!detail?.catalog?.why && (
        <View style={styles.detailSection}>
          <Text style={[styles.detailSub, { color: theme.gold1 }]}>{lang === 'hi' ? 'क्यों मनाया जाता है' : 'Why it matters'}</Text>
          <Text style={[styles.obsText, { color: theme.textMuted }]}>{L(detail.catalog.why)}</Text>
        </View>
      )}
      {!!(detail?.recommendedMuhurat || []).length && (
        <View style={styles.detailSection}>
          <Text style={[styles.detailSub, { color: theme.gold1 }]}>{lang === 'hi' ? 'शुभ समय' : 'Muhurat'}</Text>
          <View style={{ gap: 7 }}>
            {detail!.recommendedMuhurat.slice(0, 4).map((m) => (
              <View key={`${m.name}-${m.start}`} style={[styles.muhuratPill, { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(255,255,255,0.018)' : 'rgba(255,255,255,0.44)' }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.periodName, { color: theme.text }]}>{m.name}</Text>
                  {!!m.advice && <Text style={[styles.obsText, { color: theme.textMuted }]} numberOfLines={2}>{m.advice}</Text>}
                </View>
                <Text style={[styles.periodTime, { color: theme.gold2 }]}>{toEng(m.start)} - {toEng(m.end)}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
      {!!detail?.catalog?.samagri?.length && (
        <View style={styles.detailSection}>
          <Text style={[styles.detailSub, { color: theme.gold1 }]}>{lang === 'hi' ? 'पूजा सामग्री' : 'Puja Samagri'}</Text>
          <View style={styles.chipWrap}>
            {detail.catalog.samagri.slice(0, 10).map((x) => <Text key={x} style={[styles.infoChip, { color: theme.text, borderColor: theme.cardBorder }]}>{x}</Text>)}
          </View>
        </View>
      )}
      {!!(detail?.doList || []).length && (
        <View style={styles.detailCols}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.detailSub, { color: '#3ec77a' }]}>{lang === 'hi' ? 'करें' : 'Do'}</Text>
            {detail!.doList.slice(0, 3).map((x) => <Text key={x} style={[styles.obsText, { color: theme.textMuted }]}>• {x}</Text>)}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.detailSub, { color: '#e06a5a' }]}>{lang === 'hi' ? 'न करें' : 'Avoid'}</Text>
            {detail!.avoidList.slice(0, 3).map((x) => <Text key={x} style={[styles.obsText, { color: theme.textMuted }]}>• {x}</Text>)}
          </View>
        </View>
      )}
      {!!detail?.catalog?.steps?.length && (
        <View style={styles.detailSection}>
          <Text style={[styles.detailSub, { color: theme.gold1 }]}>{lang === 'hi' ? 'कैसे करें' : 'How to Perform'}</Text>
          {detail.catalog.steps.slice(0, 6).map((x, i) => <Text key={x} style={[styles.obsText, { color: theme.textMuted }]}>{i + 1}. {x}</Text>)}
        </View>
      )}
      {!!detail?.ai?.ritualSteps?.length && (
        <View style={styles.detailSection}>
          <Text style={[styles.detailSub, { color: theme.gold1 }]}>{lang === 'hi' ? 'पूजा मार्गदर्शन' : 'Puja Guide'}</Text>
          {detail.ai.ritualSteps.slice(0, 5).map((x, i) => <Text key={`${safeText(x)}-${i}`} style={[styles.obsText, { color: theme.textMuted }]}>{i + 1}. {safeText(x)}</Text>)}
        </View>
      )}
      {!!detail?.catalog?.mantras?.length && (
        <View style={styles.detailSection}>
          <Text style={[styles.detailSub, { color: theme.gold1 }]}>{lang === 'hi' ? 'मंत्र' : 'Mantras'}</Text>
          {detail.catalog.mantras.map((m) => <Text key={m.en} style={[styles.mantraText, { color: theme.text }]}>{lang === 'hi' ? m.hi : m.en}</Text>)}
        </View>
      )}
      {!!detail?.catalog?.aarti && (
        <View style={styles.detailSection}>
          <Text style={[styles.detailSub, { color: theme.gold1 }]}>{lang === 'hi' ? 'आरती' : 'Aarti'}</Text>
          <Text style={[styles.obsText, { color: theme.textMuted }]}>{L(detail.catalog.aarti)}</Text>
        </View>
      )}
      {!!safeText(detail?.ai?.muhuratAdvice) && (
        <View style={[styles.detailWarn, { borderColor: theme.gold2 + '55', backgroundColor: 'rgba(214,160,59,0.09)' }]}>
          <Text style={[styles.detailWarnText, { color: theme.textMuted }]}>{safeText(detail?.ai?.muhuratAdvice)}</Text>
        </View>
      )}
      {!!detail?.note && <Text style={[styles.detailNote, { color: theme.textMuted }]}>{detail.note}</Text>}
    </View>
  );
}

export function PanchangScreen({ navigation }: any) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const t = useT();
  const [location, setLocation] = useState<PanchangLocation | null>(null);
  const place = location?.place ?? DEFAULT_PLACE;
  const coords = location?.coords ?? null;
  const locReady = location !== null;
  const [date, setDate] = useState<Date>(new Date());
  const [data, setData] = useState<PanchangResponse | null>(null);
  const [festivals, setFestivals] = useState<PanchangFestivalDay[]>([]);
  const [festivalQuery, setFestivalQuery] = useState('');
  const [range, setRange] = useState<FestivalRange>('day');
  const [festivalStatus, setFestivalStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  const [searchRetry, setSearchRetry] = useState(0);
  const [obsCatalog, setObsCatalog] = useState<ObservanceCatalogItem[]>([]);
  // Engine-computed dates, keyed by observance. Kept across keystrokes: a date is a property
  // of the festival (+ this place & start date), so once computed it need never be re-fetched.
  const [festivalDates, setFestivalDates] = useState<Record<string, PanchangFestivalDay>>({});
  const [searchReply, setSearchReply] = useState<{ query: string; items: PanchangFestivalDay[]; error: boolean } | null>(null);
  const [selectedFestival, setSelectedFestival] = useState<FestivalRow | null>(null);
  const [festivalDetail, setFestivalDetail] = useState<PanchangFestivalDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailMode, setDetailMode] = useState<'details' | 'ai'>('details');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(false);
  const detailRequestRef = useRef(0);
  const closeFestival = useCallback(() => {
    detailRequestRef.current++;
    setSelectedFestival(null);
    setFestivalDetail(null);
    setDetailError(null);
    setDetailLoading(false);
  }, []);

  // Keep the display name and coordinates together so every section uses the same fix.
  useEffect(() => {
    let active = true;
    let pending = false;
    let previous: PanchangLocation | null = null;
    const updateLocation = async () => {
      if (pending) return;
      pending = true;
      try {
        const profile = await birthFromProfile().catch(() => null);
        const fallback = profile?.place || DEFAULT_PLACE;
        const loc = await locationForPanchang(fallback, PANCHANG_LOCATION_MAX_AGE).catch(() => null);
        if (!active) return;
        const fix = loc?.fromGps && loc.lat != null && loc.lng != null ? { lat: loc.lat, lng: loc.lng } : null;
        const name = fix ? loc?.gpsCity || '' : loc?.city || fallback;
        if (previous?.place === name && previous.coords?.lat === fix?.lat && previous.coords?.lng === fix?.lng) return;
        previous = { place: name, coords: fix };
        setLoading(true);
        setData(null);
        setLocation(previous);
      } finally {
        pending = false;
      }
    };
    void updateLocation();
    const unsubscribe = navigation.addListener?.('focus', updateLocation);
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') void updateLocation(); });
    return () => { active = false; unsubscribe?.(); subscription.remove(); };
  }, [navigation]);

  // The searchable catalog: ~230 tiny bilingual rows, no dates, no location. Cache first
  // (so search works instantly on the very first keystroke, and offline), then network.
  useEffect(() => {
    let on = true;
    AsyncStorage.getItem(OBS_CATALOG_KEY)
      .then((raw) => {
        if (!on || !raw) return;
        try {
          const items = JSON.parse(raw);
          if (Array.isArray(items) && items.length) setObsCatalog((prev) => (prev.length ? prev : items));
        } catch {}
      })
      .catch(() => {});
    getObservanceCatalog()
      .then((r) => {
        if (!on || !(r.items || []).length) return;
        setObsCatalog(r.items);
        AsyncStorage.setItem(OBS_CATALOG_KEY, JSON.stringify(r.items)).catch(() => {});
      })
      .catch(() => {});
    return () => { on = false; };
  }, []);

  const load = useCallback((d: Date, pl: string, c: { lat: number; lng: number } | null) => {
    let on = true;
    setLoading(true); setErr(false); setData(null);
    setFestivalStatus('loading'); setFestivals([]);
    setFestivalDates({}); setSearchReply(null);
    closeFestival();
    const where = c ? { lat: c.lat, lng: c.lng } : { place: pl }; // GPS ho to exact coords
    getPanchang({ ...where, date: toDMY(d), tz: '+05:30' }, { background: true })
      .then((r) => { if (on) { setData(r); setLoading(false); track('panchang_view', undefined, { city: pl, gps: !!c }); } })
      .catch(() => { if (on) { setErr(true); setLoading(false); } });
    getPanchangFestivals({ ...where, date: toDMY(d), tz: '+05:30', days: 8 })
      .then((r) => { if (on) { setFestivals(r.items || []); setFestivalStatus(r.errors?.length ? 'error' : 'ready'); } })
      .catch(() => { if (on) setFestivalStatus('error'); });
    return () => { on = false; detailRequestRef.current++; };
  }, [closeFestival]);

  useEffect(() => { if (locReady) return load(date, place, coords); }, [date, place, coords, locReady, load, retry]);

  // Auto-update the CURRENT tithi/time without a manual refresh: when viewing TODAY,
  // silently re-fetch every 60s and whenever the app returns to the foreground, so a
  // new tithi appears on its own the moment the previous one ends.
  const isTodayNow = () => toDMY(date) === toDMY(new Date());
  useEffect(() => {
    if (!isTodayNow() || !locReady) return;
    let on = true;
    const refresh = () => {
      getPanchang({ ...(coords || { place }), date: toDMY(date), tz: '+05:30' }, { background: true })
        .then((r) => { if (on) setData(r); })
        .catch(() => {});
    };
    const id = setInterval(refresh, 60000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => { on = false; clearInterval(id); sub.remove(); };
  }, [date, place, coords, locReady]);

  // SEARCH — pure, local, synchronous. Same fuzzy scorer the backend uses, so the matches
  // here and the dates fetched below always agree on WHICH observances are in play.
  const searchQ = festivalQuery.trim();
  const searching = searchQ.length >= 2;
  const searchMatches = useMemo(
    () => (searching ? rankObservances(searchQ, obsCatalog, { limit: 10 }) : []),
    [searching, searchQ, obsCatalog],
  );

  // DATES — the only thing that waits on the network. The list is already on screen; each
  // card's date drops in when the engine returns it. A date is NEVER guessed or derived
  // locally: it always comes from nextOccurrence() in the observance engine.
  useEffect(() => {
    if (!searching || !locReady) return;
    let on = true;
    const id = setTimeout(() => {
      const where = coords ? { lat: coords.lat, lng: coords.lng } : { place };
      searchPanchangFestivals({ ...where, date: toDMY(date), tz: '+05:30', query: searchQ, years: 2 })
        .then((r) => {
          if (!on) return;
          const items = r.items || [];
          setFestivalDates((prev) => {
            const next = { ...prev };
            for (const it of items) {
              const k = it.observances?.[0]?.key;
              if (k) next[k] = it;
            }
            return next;
          });
          setSearchReply({ query: searchQ, items, error: !!r.errors?.length });
        })
        .catch(() => { if (on) setSearchReply({ query: searchQ, items: [], error: true }); });
    }, 250);
    return () => { on = false; clearTimeout(id); };
  }, [searchQ, searching, place, coords, date, locReady, searchRetry, retry]);

  const shift = (days: number) => { hTap(); const d = new Date(date); d.setDate(d.getDate() + days); setDate(d); };
  const today = () => { hTap(); setDate(new Date()); };
  const isToday = toDMY(date) === toDMY(new Date());
  // Date is ALWAYS shown in English (English numerals + month) regardless of app language.
  const dLabel = `${date.getDate()} ${MON[date.getMonth()]} ${date.getFullYear()}`;
  const weekday = data ? (lang === 'hi' ? (data.weekdayHi || data.weekday) : data.weekday) : '';
  // Din ki tithi = SUNRISE wali (Drik/har parampara ka niyam) — pehle current-moment
  // tithi headline thi, to sunrise-tithi khatam hote hi app "ek aage" dikhne lagta tha
  // (16 Jul: aaj तृतीया, app me चतुर्थी). Ab headline sunrise limb hai apne end-time ke
  // saath, aur badal chuki ho to sub me "अभी …" note. Non-today dates par backend pehle
  // se sunrise limbs hi bhejta hai.
  const dispTithi = (data?.isCurrent && data.sunriseTithi) ? data.sunriseTithi : data?.tithi;
  const currentDate = toDMY(date);
  const matchedReply = searchReply?.query === searchQ ? searchReply : null;
  const festivalRows = useMemo<FestivalRow[]>(() => {
    if (!searching) return festivals.filter((f) => festivalDateKey(f.date) !== festivalDateKey(currentDate)).flatMap(dayToRows);
    const localKeys = new Set(searchMatches.map((match) => match.key));
    const rows: FestivalRow[] = searchMatches.map((match) => {
      const day = festivalDates[match.key];
      const dated = day?.observances.find((o) => o.key === match.key);
      return { date: day?.date || '', weekday: day?.weekday || '', weekdayHi: day?.weekdayHi, tithi: day?.tithi,
        obs: dated || { ...match, guidance: { en: '', hi: '' } } };
    });
    return rows.concat((matchedReply?.items || []).flatMap(dayToRows).filter((row) => !localKeys.has(row.obs.key)));
  }, [searching, currentDate, festivals, searchMatches, festivalDates, matchedReply]);
  // Today's observances — de-duped; Bhadra/Vishti dropped here since it has its own card above.
  const observancesClean = useMemo(() => {
    const seen = new Set<string>();
    return (data?.observances || []).filter((o) => {
      if (data?.bhadra && isBhadra(o.name?.en || o.name?.hi)) return false;
      const k = o.key || norm(o.name?.en || o.name?.hi);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [data]);

  // Upcoming festivals — drop exact duplicates (same day + same festival) the API may repeat,
  // and drop Bhadra/Vishti (it's a caution shown in its own card, not a festival).
  const festivalRowsClean = useMemo(() => {
    const seen = new Set<string>();
    return festivalRows.filter((f) => {
      if (isBhadra(f.obs.name?.en || f.obs.name?.hi) || isBhadra(f.obs.key)) return false;
      const k = `${f.date}|${f.obs.key || norm(f.obs.name?.en || f.obs.name?.hi)}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [festivalRows]);
  const dayRows = useMemo<FestivalRow[]>(() => observancesClean.map((obs) => ({
    date: data?.date || currentDate, weekday: data?.weekday || '', weekdayHi: data?.weekdayHi, tithi: dispTithi, obs,
  })), [observancesClean, data, currentDate, dispTithi]);
  const chooseRange = (next: FestivalRange) => { if (next !== range) { hTap(); closeFestival(); setRange(next); } };
  const search = (query: string) => { closeFestival(); setSearchReply(null); setFestivalQuery(query); };
  const openFestival = async (row: FestivalRow, withAi = false) => {
    if (!row.date) return;
    hTap();
    if (!withAi && selectedFestival?.date === row.date && selectedFestival.obs.key === row.obs.key) {
      closeFestival(); return;
    }
    const where = coords || { place };
    const requestId = detailRequestRef.current + 1;
    detailRequestRef.current = requestId;
    setSelectedFestival(row);
    setFestivalDetail(null);
    setDetailError(null);
    setDetailMode(withAi ? 'ai' : 'details');
    setDetailLoading(true);
    try {
      const detail = await getPanchangFestivalDetail({ ...where, date: row.date, tz: '+05:30', key: row.obs.key, lang, ai: withAi });
      if (detailRequestRef.current !== requestId) return;
      setFestivalDetail(detail);
      if (withAi && detail.aiError) {
        setDetailError(lang === 'hi'
          ? 'पूजा मार्गदर्शन अभी उपलब्ध नहीं है। नीचे पंचांग और पूजा के विवरण दिए गए हैं।'
          : 'The guide is unavailable right now. Verified panchang and puja details are shown below.');
      }
    } catch {
      if (detailRequestRef.current !== requestId) return;
      if (withAi) {
        try {
          const detail = await getPanchangFestivalDetail({ ...where, date: row.date, tz: '+05:30', key: row.obs.key, lang, ai: false });
          if (detailRequestRef.current !== requestId) return;
          setFestivalDetail(detail);
          setDetailError(lang === 'hi'
            ? 'विस्तृत मार्गदर्शन अभी लोड नहीं हो पाया — गणना-आधारित त्योहार विवरण नीचे उपलब्ध हैं।'
            : 'The detailed guide could not load — calculation-based festival details are shown below.');
          return;
        } catch {}
      }
      setDetailError(lang === 'hi'
        ? 'त्योहार विवरण लोड नहीं हो पाया — कृपया इंटरनेट जाँचकर फिर कोशिश करें।'
        : 'Festival details could not load — please check your internet and try again.');
    } finally {
      if (detailRequestRef.current === requestId) setDetailLoading(false);
    }
  };

  const sectionRows = !searching && range === 'day' ? dayRows : festivalRowsClean;
  const sectionStatus = searching ? (matchedReply ? (matchedReply.error ? 'error' : 'ready') : 'loading')
    : range === 'day' ? (loading ? 'loading' : err ? 'error' : 'ready') : festivalStatus;
  const retrySection = () => {
    if (searching) { setSearchReply(null); setSearchRetry((n) => n + 1); }
    else setRetry((n) => n + 1);
  };

  return (
    <Page title={t('panchang.title', 'Panchang')} onBack={() => { hTap(); navigation.goBack(); }}>
      <LinearGradient colors={theme.isDark ? ['#302016', '#201624', '#19121b'] : ['#f9e7cf', '#fff6e8', '#fffaf3']}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.nav, { borderColor: theme.cardBorder }]}>
        <Pressable onPress={() => shift(-1)} accessibilityRole="button" accessibilityLabel={lang === 'hi' ? 'पिछला दिन' : 'Previous day'}
          android_ripple={{ color: theme.ripple, foreground: true }} style={[styles.navBtn, { borderColor: theme.cardBorder }]}><Arrow dir="l" c={theme.gold1} /></Pressable>
        <Pressable onPress={today} accessibilityRole="button" accessibilityLabel={lang === 'hi' ? 'आज पर जाएँ' : 'Go to today'} style={styles.navCenter}>
          <PanchangGlyph kind="orbit" color={theme.gold2} size={24} />
          <GradientText style={styles.navDate}>{dLabel}</GradientText>
          <Text style={[styles.navWd, { color: theme.gold2 }]}>{[weekday, isToday ? (lang === 'hi' ? 'आज' : 'Today') : (lang === 'hi' ? 'आज पर जाएँ' : 'Go to today')].filter(Boolean).join(' · ')}</Text>
          {locReady && <Text style={[styles.navLocation, { color: theme.textSoft }]} numberOfLines={2}>{(lang === 'hi' && place ? panchangCityInHindi(place) : place) || (lang === 'hi' ? 'आपकी मौजूदा जगह' : 'Current location')}</Text>}
        </Pressable>
        <Pressable onPress={() => shift(1)} accessibilityRole="button" accessibilityLabel={lang === 'hi' ? 'अगला दिन' : 'Next day'}
          android_ripple={{ color: theme.ripple, foreground: true }} style={[styles.navBtn, { borderColor: theme.cardBorder }]}><Arrow dir="r" c={theme.gold1} /></Pressable>
      </LinearGradient>
      {loading && <View style={styles.center}><ActivityIndicator color={theme.gold1} /><Text style={[styles.loadTxt, { color: theme.textMuted }]}>{lang === 'hi' ? 'सटीक पंचांग गणना हो रही है…' : 'Computing precise panchang…'}</Text></View>}
      {err && <Text style={[styles.err, { color: theme.textMuted }]}>{lang === 'hi' ? 'पंचांग लोड नहीं हो पाया — इंटरनेट जाँचें।' : 'Could not load Panchang — check internet.'}</Text>}

      {data && !loading && (
        <View style={{ gap: 14 }}>
          <PanchangDayOverview data={data} tithi={dispTithi ?? data.tithi} />

          <PanchangDayTimings data={data} />
        </View>
      )}
      <View style={styles.festivalSection}>
        <PanchangFestivals range={range} onRange={chooseRange} isToday={isToday} query={festivalQuery} onQuery={search}
          searching={searching} status={sectionStatus} rows={sectionRows}
          selected={selectedFestival ? selectedFestival.date + '|' + selectedFestival.obs.key : ''} loading={detailLoading}
          onToggle={(row) => void openFestival(row)} onGuide={(row) => void openFestival(row, true)} onRetry={retrySection}
          detail={selectedFestival && <FestivalDetail detail={festivalDetail} selected={selectedFestival} mode={detailMode}
            error={detailError} theme={theme} lang={lang} />} />
      </View>
      <PanchangEclipses place={place} coords={coords} ready={locReady} />
      {data && !loading && (
        <View style={{ gap: 14 }}>
          {data.bhadra && (
            <View style={[styles.bhadra, { borderColor: '#e0a92e88', backgroundColor: 'rgba(224,169,46,0.12)' }]}>
              <Text style={[styles.bhadraTxt, { color: '#e0a92e' }]}>⚠ {lang === 'hi' ? 'भद्रा (विष्टि करण) सक्रिय — शुभ कार्य और यात्रा से बचें।' : 'Bhadra (Vishti Karana) active — avoid auspicious work & travel.'}</Text>
            </View>
          )}

          <PanchangPeriods data={data} isToday={isToday} />
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: radii.xl, padding: 12, marginBottom: 9 },
  navBtn: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  navCenter: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
  navDate: { fontFamily: fonts.cinzelSemi, fontSize: 18, lineHeight: 24 },
  navWd: { fontFamily: fonts.interSemi, fontSize: 12, textAlign: 'center' },
  navLocation: { fontFamily: fonts.inter, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  festivalSection: { marginTop: 15, marginBottom: 15 },
  center: { paddingVertical: 50, alignItems: 'center', gap: 12 },
  loadTxt: { fontFamily: fonts.inter, fontSize: 12.5 },
  err: { fontFamily: fonts.inter, fontSize: 13, textAlign: 'center', paddingVertical: 30 },


  bhadra: { borderWidth: 1, borderRadius: 12, padding: 11 },
  bhadraTxt: { fontFamily: fonts.interSemi, fontSize: 12.5, lineHeight: 18, textAlign: 'center' },


  periodName: { flex: 1, fontFamily: fonts.interSemi, fontSize: 13.5 },
  periodTime: { fontFamily: fonts.inter, fontSize: 12.5 },
  obsText: { fontFamily: fonts.inter, fontSize: 11.5, lineHeight: 16, marginTop: 3 },
  detailBox: { borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 12, gap: 12 },
  detailHero: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  detailMark: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  detailMarkText: { fontFamily: fonts.interBold, fontSize: 11 },
  detailKicker: { fontFamily: fonts.interSemi, fontSize: 11, marginBottom: 3 },
  detailTitle: { fontFamily: fonts.cinzelSemi, fontSize: 17, lineHeight: 22 },
  detailLead: { fontFamily: fonts.inter, fontSize: 12.5, lineHeight: 18 },
  detailSub: { fontFamily: fonts.interSemi, fontSize: 12, marginBottom: 3 },
  detailSection: { gap: 5 },
  detailWarn: { borderWidth: 1, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 10 },
  detailWarnText: { fontFamily: fonts.inter, fontSize: 11.5, lineHeight: 16 },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metaPill: { width: '48%', borderWidth: 1, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 9 },
  metaLabel: { fontFamily: fonts.inter, fontSize: 10.5 },
  metaValue: { fontFamily: fonts.interSemi, fontSize: 12, marginTop: 2 },
  muhuratPill: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderWidth: 1, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 10 },
  detailCols: { gap: 10, marginTop: 2 },
  detailNote: { fontFamily: fonts.inter, fontSize: 10.5, lineHeight: 15, marginTop: 10 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  infoChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5, fontFamily: fonts.inter, fontSize: 11 },
  mantraText: { fontFamily: fonts.cinzelSemi, fontSize: 13.5, lineHeight: 21, marginTop: 4 },

});
