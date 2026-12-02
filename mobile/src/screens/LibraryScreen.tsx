import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { View, Text, StyleSheet, Pressable, Animated, Easing, ActivityIndicator, TextInput, Image, ScrollView, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import Svg, {
  Path, Circle, Line, G,
} from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';
import { Theme, fonts } from '../theme/tokens';
import { Screen } from '../components/Screen';
import { BrandHeader } from '../components/BrandHeader';
import { ShubhAvsar } from '../components/ShubhAvsar';
import { Chevron, Sparkle } from '../components/icons/CommonIcons';
import { usePlayer, usePlayerTime, fmtTime } from '../audio/PlayerProvider';
import { Seekbar } from '../audio/Seekbar';
import { mediaTrack } from '../audio/mediaTrack';
import { PlayIcon, PauseIcon, PrevIcon, NextIcon } from '../audio/PlayerIcons';
import { PlayerCover } from '../audio/PlayerCover';
import { useReducedMotion } from 'react-native-reanimated';
import { groupLibraryMedia, isBookChapterAudio, isGitaCommentary } from '../lib/libraryMedia';
import { libraryPalette, libraryRipple, libraryGold, libraryGoldInk } from '../theme/library';
import { openAppDrawer } from '../navigation/AppDrawerHost';
import { useScreen } from '../context/AppConfigProvider';
import { useLang, useT } from '../i18n/LanguageProvider';
import { avatarUrl, getLibrary, getMedia, getDailyShloka, ContentBook, MediaItem, DailyShloka, MediaCategory } from '../lib/api';
import { hTap, hSelect } from '../lib/haptics';
import {
  LIB_FILTERS, SCRIPTURES, booksByCat,
  itemById, TrackColor, LibraryItem, FilterKey, LibFilter,
} from '../data/library';
import { useLibraryStore, toggleSaved } from '../lib/libraryStore';
import { cmsToLibraryItem, isCmsBookId, cmsRawId } from '../lib/cmsBooks';

const colorFor = (theme: Theme, c: TrackColor) =>
  c === 'purple' ? theme.purple : c === 'green' ? theme.green : c === 'blue' ? theme.blue : c === 'rose' ? theme.red : theme.gold1;

/* ── icon sets ───────────────────────────────────────────────────────── */
const fic = (c: string) => ({ width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none' as const, stroke: c, strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });
function FilterIcon({ name, color }: { name: LibFilter['icon']; color: string }) {
  switch (name) {
    case 'sparkle': return <Svg {...fic(color)}><Path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill={color} /></Svg>;
    case 'mantra': return <Svg {...fic(color)}><Circle cx={12} cy={12} r={8} strokeDasharray="2 3" /><Circle cx={12} cy={4} r={2} fill={color} /></Svg>;
    case 'flame': return <Svg {...fic(color)}><Path d="M12 3c1.6 2.7 4 4.4 4 7.8A4 4 0 0 1 8 11c0-1.6.8-2.8 1.8-3.8.4 1 .9 1.6 2.2 1.2-1.2-1.6-1.1-3.4 0-5.4z" fill={color} fillOpacity={0.15} /></Svg>;
    case 'scroll': return <Svg {...fic(color)}><Path d="M7 4h10v13a3 3 0 0 1-3 3H6a3 3 0 0 0 3-3V6a2 2 0 0 0-2-2z" /><Path d="M10 8h4M10 12h4" /></Svg>;
    case 'stack': return <Svg {...fic(color)}><Path d="M12 3l8 4-8 4-8-4z" /><Path d="M4 12l8 4 8-4M4 17l8 4 8-4" /></Svg>;
    case 'lotus': return <Svg {...fic(color)}><Path d="M12 5c1.3 1.7 2 3.6 2 6 1-1.4 2.3-2.2 4-2.6-.3 2.3-1.6 4.2-3.6 5.2 1.8.5 3.6.2 5.1-.8-.7 3-3.6 5.2-7.5 5.2s-6.8-2.2-7.5-5.2c1.5 1 3.3 1.3 5.1.8C7.6 12.6 6.3 10.7 6 8.4c1.7.4 3 1.2 4 2.6 0-2.4.7-4.3 2-6z" fill={color} fillOpacity={0.15} /></Svg>;
    case 'music': return <Svg {...fic(color)}><Path d="M9 18V5l12-2v13" /><Circle cx={6} cy={18} r={3} /><Circle cx={18} cy={16} r={3} /></Svg>;
    case 'bookmark': return <Svg {...fic(color)}><Path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></Svg>;
    default: return null;
  }
}

const gl = (c: string) => ({ width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none' as const, stroke: c, strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });
function ItemGlyph({ name, color }: { name?: LibraryItem['glyph']; color: string }) {
  switch (name) {
    case 'sun': return <Svg {...gl(color)}><Circle cx={12} cy={12} r={8} /><Path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" /></Svg>;
    case 'target': return <Svg {...gl(color)}><Circle cx={12} cy={12} r={8} /><Circle cx={12} cy={12} r={4} /></Svg>;
    case 'star': return <Svg {...gl(color)}><Path d="M12 2l3 9h9l-7 5 3 9-8-6-8 6 3-9-7-5h9z" /></Svg>;
    case 'bells': return <Svg {...gl(color)}><Path d="M5 8h14M7 8v9a5 5 0 0 0 10 0V8M9 5h6" /><Circle cx={12} cy={20} r={2} fill={color} /></Svg>;
    case 'flute': return <Svg {...gl(color)}><Path d="M4 17L17 4l3 3L7 20H4zM14 7l3 3" /></Svg>;
    case 'rain': return <Svg {...gl(color)}><Path d="M8 19v2M12 19v2M16 19v2M7 16a4 4 0 1 1 .8-7.9A5 5 0 0 1 17.7 10 3 3 0 0 1 17 16z" /></Svg>;
    case 'mix': return <Svg {...gl(color)}><Path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /></Svg>;
    case 'om': return <Svg {...gl(color)}><Circle cx={12} cy={12} r={9} strokeDasharray="2 3" /></Svg>;
    default: return null;
  }
}

const hasHindi = (value: string) => /[\u0900-\u097F]/.test(value);
const KRISHNA_ART = require('../../assets/images/krishna.png');
const OVERVIEW_TRACKS = 3;
const CATEGORY_TRACKS = 6;

/* Bookmark toggle — filled gold when saved. Memoized; its own Pressable so it
   captures the tap and never triggers the parent card's onPress. */
const BookmarkBtn = React.memo(function BookmarkBtn({ active, onPress, theme }: { active: boolean; onPress: () => void; theme: Theme }) {
  const hi = useLang().lang === 'hi';
  const palette = libraryPalette(theme);
  return (
    <Pressable
      onPress={(event) => { event.stopPropagation(); onPress(); }}
      accessibilityRole="togglebutton"
      accessibilityState={{ checked: active }}
      accessibilityLabel={hi ? 'बुकमार्क' : 'Bookmark'}
      android_ripple={libraryRipple}
      hitSlop={5}
      style={({ pressed }) => [
        styles.saveBtn,
        {
          borderColor: palette.border,
          backgroundColor: active ? palette.tile : palette.inset,
        },
        pressed && { transform: [{ scale: 0.85 }] },
      ]}
    >
      <Svg width={16} height={16} viewBox="0 0 24 24" fill={active ? palette.gold : 'none'} stroke={palette.gold} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
      </Svg>
    </Pressable>
  );
});

const GitaCover = React.memo(function GitaCover({ theme }: { theme: Theme }) {
  return (
    <LinearGradient colors={['#2a2f6b', '#161a44', '#0a0c24']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.boostCover}>
      <View style={[styles.boostFrame, { borderColor: 'rgba(238,203,122,0.55)' }]}>
        <Text style={styles.bcOm}>ॐ</Text>
        <Text style={styles.bcHi}>श्रीमद्{'\n'}भगवद् गीता</Text>
        <Svg width={40} height={40} viewBox="0 0 48 48" fill="none">
          <Circle cx={24} cy={24} r={13} stroke="rgba(238,203,122,0.92)" strokeWidth={1.3} />
          <Circle cx={24} cy={24} r={4} fill="rgba(238,203,122,0.92)" />
          <G stroke="rgba(238,203,122,0.92)" strokeWidth={1.1}>
            <Line x1={24} y1={6} x2={24} y2={42} /><Line x1={6} y1={24} x2={42} y2={24} />
            <Line x1={11} y1={11} x2={37} y2={37} /><Line x1={37} y1={11} x2={11} y2={37} />
          </G>
        </Svg>
        <Text style={styles.bcEn}>BHAGAVAD GITA</Text>
      </View>
    </LinearGradient>
  );
});

function LibCard({ children, theme }: { children: React.ReactNode; theme: Theme }) {
  const palette = libraryPalette(theme);
  return <View style={[styles.secCard, { backgroundColor: palette.paper, borderColor: palette.border }]}>{children}</View>;
}

function SectionHead({ label, theme, count }: { label: string; theme: Theme; count?: number }) {
  const palette = libraryPalette(theme);
  return (
    <View style={styles.secHead}>
      <Text accessibilityRole="header" style={[styles.secLabel, hasHindi(label) && styles.hindi, { color: palette.ink }]}>{label}</Text>
      {!!count && (
        <View style={[styles.countChip, { backgroundColor: palette.tile }]}>
          <Text style={[styles.countChipText, { color: palette.gold }]}>{count}</Text>
        </View>
      )}
    </View>
  );
}

const FilterChip = React.memo(function FilterChip({ active, label, icon, theme, onPress, wide }: {
  active: boolean; label: string; icon: LibFilter['icon']; theme: Theme; onPress: () => void; wide: boolean;
}) {
  const palette = libraryPalette(theme);
  const special = icon === 'bookmark';
  const ink = active ? libraryGoldInk : palette.ink;
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: active }} android_ripple={libraryRipple}
      style={[styles.catCard, wide ? styles.catWide : styles.catThird, { borderColor: palette.border, backgroundColor: palette.paper }]}>
      {active && <LinearGradient colors={libraryGold} style={StyleSheet.absoluteFill} pointerEvents="none" />}
      <View style={[styles.catGlyph, { backgroundColor: active ? 'rgba(110,68,16,0.11)' : special ? palette.purpleTile : palette.tile }]}>
        <FilterIcon name={icon} color={active ? ink : special ? palette.purple : palette.gold} />
      </View>
      <Text style={[styles.catLabel, hasHindi(label) && styles.hindi, { color: ink }]}>{label}</Text>
    </Pressable>
  );
});

const BookCard = React.memo(function BookCard({ item, title, subtitle, theme, hi, dim, saved, onOpen, onToggleSave }: {
  item: LibraryItem; title: string; subtitle: string; theme: Theme; hi: boolean; dim: string;
  saved: boolean; onOpen: (bookId: string) => void; onToggleSave: (id: string) => void;
}) {
  const palette = libraryPalette(theme);
  const cover = item.color === 'purple' ? ['#49334b', '#251d2c'] as const : ['#795529', '#322419'] as const;
  return (
    <View style={styles.vedaCardWrap}>
      <Pressable
        key={theme.name}
        onPress={() => onOpen(item.bookId!)}
        accessibilityRole="button"
        android_ripple={libraryRipple}
        style={[styles.vedaCard, { borderColor: palette.border, backgroundColor: palette.inset }]}
      >
        <LinearGradient colors={cover} start={{ x: 0.2, y: 0.1 }} end={{ x: 0.8, y: 1 }} style={styles.vedaCover}>
          {item.coverImage ? (
            <>
              <Image source={{ uri: avatarUrl(item.coverImage) || undefined }} style={StyleSheet.absoluteFillObject} resizeMode="cover" resizeMethod="resize" fadeDuration={0} />
              <LinearGradient colors={['transparent', 'rgba(0,0,0,0.7)']} style={StyleSheet.absoluteFillObject} />
              <Text style={styles.vedaCoverName} numberOfLines={2}>{item.hindi}</Text>
            </>
          ) : (
            <>
              <FilterIcon name={item.bookId === 'mahabharat' ? 'lotus' : 'scroll'} color="#f5d99c" />
              <Text style={styles.vedaCoverName} numberOfLines={2}>{item.hindi}</Text>
            </>
          )}
        </LinearGradient>
        <Text style={[styles.vedaName, hasHindi(title) && styles.hindi, { color: palette.ink }]} numberOfLines={2}>{title}</Text>
        <Text style={[styles.vedaSub, { color: dim }]}>{subtitle}</Text>
        <View style={[styles.readPill, { borderColor: theme.isDark ? 'rgba(220,180,80,0.4)' : theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(233,184,80,0.10)' : '#ffffff' }]}>
          <Text style={[styles.readPillText, { color: theme.goldText }]}>{hi ? 'पढ़ें' : 'READ'}</Text>
          <Chevron color={theme.goldText} size={13} />
        </View>
        <View style={styles.saveBtnAbs} pointerEvents="box-none">
          <BookmarkBtn active={saved} onPress={() => onToggleSave(item.id)} theme={theme} />
        </View>
      </Pressable>
    </View>
  );
});

// Continue-listening seekbar + time labels — isolated so ONLY these tiny pieces re-render
// on playback ticks (usePlayerTime), not the whole heavy Library screen.
function ContinueSeek({ live, onSeek }: { live: boolean; onSeek?: (f: number) => void }) {
  const { position, duration } = usePlayerTime();
  const progress = live && duration > 0 ? position / duration : 0.45;
  return <Seekbar progress={progress} onSeek={live ? onSeek : undefined} showThumb={live} style={{ marginTop: 10 }} />;
}
function ContTime({ live, kind, color, right }: { live: boolean; kind: 'pos' | 'dur'; color: string; right?: boolean }) {
  const { position, duration } = usePlayerTime();
  const txt = live ? fmtTime(kind === 'pos' ? position : duration) : kind === 'pos' ? '12:45' : '28:36';
  return <Text style={[styles.timeText, { color, textAlign: right ? 'right' : 'left' }]}>{txt}</Text>;
}

export function LibraryScreen({ navigation, route }: any) {
  const { theme } = useTheme();
  const palette = libraryPalette(theme);
  const { fontScale } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const player = usePlayer();
  const { saved, progress } = useLibraryStore();
  const [filter, setFilter] = useState<FilterKey>('all');
  const scrollRef = useRef<ScrollView>(null);
  const scrollToCategory = useRef(false);
  const [query, setQuery] = useState('');
  const [searchLimit, setSearchLimit] = useState(12);
  const [cmsBooks, setCmsBooks] = useState<ContentBook[]>([]);
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [mediaError, setMediaError] = useState(false);
  const [mediaLoading, setMediaLoading] = useState(true);
  const [mediaRetry, retryMedia] = useState(0);
  const lastMedia = useRef<{ lang: string; time: number } | null>(null);
  const [daily, setDaily] = useState<DailyShloka | null>(null);
  const lib = useScreen('library'); // admin-managed content
  const tr = useT();
  const { lang } = useLang();
  const hi = lang === 'hi';

  useFocusEffect(useCallback(() => {
    if (route?.params?.section !== 'saved') return;
    setQuery('');
    setFilter('saved');
    navigation.setParams({ section: undefined });
  }, [route?.params?.section, navigation]));

  const cmsLibraryItems = useMemo(() => cmsBooks.map(cmsToLibraryItem), [cmsBooks]);

  const openMenu = () => openAppDrawer();
  const openReader = useCallback((bookId: string) => {
    hTap();
    // Bhagavad Gita / Ramayana → poora dynamic reader (DB se)
    if (bookId === 'gita') return navigation.navigate('Gita');
    if (bookId === 'ramayan') return navigation.navigate('Ramayan');
    if (bookId === 'ramcharitmanas') return navigation.navigate('Ramcharitmanas');
    if (bookId === 'hanuman-chalisa') return navigation.navigate('HanumanChalisa');
    if (bookId === 'aarti-sangrah') return navigation.navigate('AartiSangrah');
    if (bookId === 'mantra-sangrah') return navigation.navigate('MantraSangrah');
    if (bookId === 'stotra-sangrah') return navigation.navigate('StotraSangrah');
    if (bookId === 'rigveda') return navigation.navigate('Rigveda');
    if (bookId === 'yajurveda' || bookId === 'samaveda' || bookId === 'atharvaveda' || bookId === 'upanishads')
      return navigation.navigate('Veda', { veda: bookId });
    if (bookId === 'mahabharat') return navigation.navigate('Veda', { veda: 'mahabharata' });
    // 18 Mahapuranas → same DB-backed VedaScreen flow (chapters → verses + per-verse AI meaning)
    if (bookId.startsWith('puran-')) return navigation.navigate('Veda', { veda: bookId });
    if (isCmsBookId(bookId)) return navigation.navigate('ContentBook', { id: cmsRawId(bookId) });
    navigation.navigate('LibraryReader', { id: bookId });
  }, [navigation]);
  const handleToggleSave = useCallback((id: string) => { hSelect(); toggleSaved(id); }, []);
  // `section` = jis list se item khela gaya — wahi player ki queue banti hai, isi se
  // popup ke next/prev buttons chalte hai (bina queue ke wo kuch nahi karte).
  const openMedia = (media: MediaItem, section?: MediaItem[]) => {
    hTap();
    if (media.sourceType === 'audio' && media.audioUrl) {
      const queue = (section || []).filter((m) => m.sourceType === 'audio' && m.audioUrl).map(mediaTrack);
      player.play(mediaTrack(media), queue);
      return;
    }
    navigation.navigate('MediaPlayer', { media });
  };
  const openItem = (it: LibraryItem) => {
    if (it.bookId) return openReader(it.bookId);
    hTap(); // demo trackId play retired — playable audio sirf admin media se aata hai
  };

  const isCurrent = (id?: string) => !!id && player.track?.id === id;
  const playing = (id?: string) => isCurrent(id) && player.isPlaying;


  const dim = palette.dim;
  const { byCategory, discoverable } = useMemo(() => groupLibraryMedia(mediaItems), [mediaItems]);
  const mediaById = useMemo(() => new Map(mediaItems.map((item) => [item._id, item])), [mediaItems]);
  const savedIds = useMemo(() => new Set(saved), [saved]);

  /* localized title/subtitle for a scripture card (shared: grids + search + continue-reading) */
  const bookTitle = (b: LibraryItem) =>
    b.bookId === 'gita' ? tr('gita.title', b.title)
      : b.bookId === 'ramayan' ? tr('ram.title', b.title)
      : b.bookId === 'ramcharitmanas' ? tr('rcm.title', b.title)
      : b.bookId === 'rigveda' ? tr('rig.title', b.title)
      : hi && b.hindi ? b.hindi.replace(/\n/g, ' ') : b.title;
  const bookSub = (b: LibraryItem) =>
    b.bookId === 'gita' ? tr('gita.subtitle', '18 Chapters · 700 Verses')
      : b.bookId === 'ramayan' ? tr('ram.subtitle', 'Sanskrit & English · 7 Kanda')
      : b.bookId === 'ramcharitmanas' ? tr('rcm.subtitle', 'Hindi · 7 Kand · 1074 Verses')
      : b.bookId === 'rigveda' ? tr('rig.subtitle', 'Sanskrit & English · 10 Mandala')
      : (b.subtitle || '');

  /* ── library-wide search (local filter, no debounce needed) ── */
  const qRaw = query.trim();
  const q = qRaw.toLowerCase();
  const searching = q.length >= 2;
  const searchBooks = useMemo<LibraryItem[]>(() => {
    if (!searching) return [];
    const staticHits = SCRIPTURES.filter((b) =>
      b.title.toLowerCase().includes(q)
      || (b.hindi || '').replace(/\n/g, '').includes(qRaw)
      || (b.subtitle || '').toLowerCase().includes(q));
    const cmsHits = cmsLibraryItems.filter((b) =>
      b.title.toLowerCase().includes(q)
      || (b.hindi || '').replace(/\n/g, '').includes(qRaw)
      || (b.subtitle || '').toLowerCase().includes(q));
    return [...staticHits, ...cmsHits];
  }, [searching, q, qRaw, cmsLibraryItems]);
  const searchMedia = useMemo<MediaItem[]>(() => {
    if (!searching) return [];
    return discoverable.filter((m) =>
      (m.title || '').toLowerCase().includes(q)
      || (m.subtitle || '').toLowerCase().includes(q)
      || (m.artist || '').toLowerCase().includes(q));
  }, [searching, q, discoverable]);

  /* ── continue reading — deepest in-progress book (progress map has no timestamps) ── */
  const contRead = useMemo(() => {
    let best: { book: LibraryItem; chapter: number; percent: number } | null = null;
    const allBooks = [...SCRIPTURES, ...cmsLibraryItems];
    for (const b of allBooks) {
      const p = progress[b.id];
      if (!p || !(p.percent > 0) || p.percent >= 100) continue;
      if (!best || p.percent > best.percent) best = { book: b, chapter: p.chapter, percent: p.percent };
    }
    return best;
  }, [progress, cmsLibraryItems]);

  useEffect(() => {
    let active = true;
    void getLibrary().then(({ books }) => { if (active) setCmsBooks(books || []); }).catch(() => {});
    void getDailyShloka().then(({ shloka }) => { if (active) setDaily(shloka); }).catch(() => {});
    return () => { active = false; };
  }, [lang]);

  useFocusEffect(useCallback(() => {
    if (lastMedia.current?.lang === lang && Date.now() - lastMedia.current.time < 60_000) return;
    let active = true;
    setMediaLoading(true);
    setMediaError(false);
    void getMedia({ limit: 500 }).then(({ media }) => {
      if (!active) return;
      setMediaItems(media || []);
      lastMedia.current = { lang, time: Date.now() };
    }).catch(() => {
      if (active) setMediaError(true);
    }).finally(() => {
      if (active) setMediaLoading(false);
    });
    return () => { active = false; };
  }, [lang, mediaRetry]));

  const activeTrack = player.track;
  const liveActive = !!activeTrack;
  const onContPlay = () => { hTap(); player.toggle(); };
  const { mantra: mediaMantras, spiritual_music: mediaMusic, bhajan: mediaBhajans, aarti: mediaAarti, meditation: mediaMeditation } = byCategory;

  /* Saved list — static library items (books/mantras/music) + dynamic media
     (mantra/bhajan/audio) resolved by id, into one normalized render shape. */
  interface SavedEntry { id: string; title: string; subtitle: string; glyph?: LibraryItem['glyph']; scripture: boolean; playable: boolean; trackId?: string; open: () => void }
  const savedEntries: SavedEntry[] = (filter === 'saved' ? saved : [])
    .map((id): SavedEntry | null => {
      const s = itemById(id);
      if (s) return { id, title: s.title, subtitle: s.subtitle || '', glyph: s.glyph, scripture: s.type === 'scripture', playable: !!s.trackId, trackId: s.trackId, open: () => openItem(s) };
      const cms = cmsLibraryItems.find((x) => x.id === id);
      if (cms) return { id, title: cms.title, subtitle: cms.subtitle || '', glyph: cms.glyph, scripture: true, playable: false, open: () => openReader(cms.bookId!) };
      const m = mediaById.get(id);
      if (m) return {
        id, title: m.title,
        subtitle: [m.subtitle, m.artist, m.subCategory].filter(Boolean).join(' • '),
        glyph: (m.category === 'bhajan' ? 'star' : m.category === 'spiritual_music' ? 'mix' : 'om') as LibraryItem['glyph'],
        scripture: false, playable: m.sourceType === 'audio', trackId: m._id,
        open: () => openMedia(m, isGitaCommentary(m)
          ? mediaItems.filter(isGitaCommentary)
          : isBookChapterAudio(m)
            ? mediaItems.filter((item) => item.subCategory === m.subCategory)
            : byCategory[m.category]),
      };
      return null; // (purane demo-track saves ab resolve nahi hote)
    })
    .filter(Boolean) as SavedEntry[];

  const enter = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduceMotion) return;
    enter.setValue(0);
    const animation = Animated.timing(enter, { toValue: 1, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [enter, reduceMotion]);
  const introStyle = reduceMotion ? undefined : { transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] };

  const renderMediaRows = (items: MediaItem[], shown = items.length) => (
    <View style={styles.catalogRows}>
      {items.slice(0, shown).map((item) => {
        const glyph = item.category === 'meditation' || item.subCategory === 'flute' ? 'flute'
          : item.category === 'aarti' || item.subCategory === 'temple_bells' ? 'bells'
          : item.category === 'mantra' ? 'om' : item.category === 'bhajan' ? 'star' : 'mix';
        const playable = item.sourceType === 'audio' && !!item.audioUrl;
        const current = isCurrent(item._id);
        const active = playing(item._id);
        const subtitle = [item.artist || item.subtitle || item.sourceName, item.durationText].filter(Boolean).join(' · ');
        return (
          <View key={item._id} style={[styles.catalogRow, { backgroundColor: current ? palette.tile : palette.inset, borderColor: palette.border }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={item.title} onPress={() => openMedia(item, items)}
              android_ripple={libraryRipple} style={styles.catalogMain}>
              <PlayerCover uri={avatarUrl(item.thumbnailImage) || undefined} size={42} compact fallback={
                <View style={[styles.catalogThumb, { backgroundColor: palette.tile }]}><ItemGlyph name={glyph} color={palette.gold} /></View>
              } />
              <View style={styles.rowCopy}>
                <Text style={[styles.mantraTitle, hasHindi(item.title) && styles.hindi, { color: palette.ink }]} numberOfLines={2}>{item.title}</Text>
                {!!subtitle && <Text style={[styles.itemSub, { color: palette.dim }]} numberOfLines={1}>{subtitle}</Text>}
              </View>
              <View style={[styles.playDot, { backgroundColor: active ? libraryGold[1] : palette.tile, borderColor: palette.border }]}>
                {!playable ? <Chevron color={palette.gold} size={14} /> : current && player.loading
                  ? <ActivityIndicator color={palette.gold} size="small" />
                  : active ? <PauseIcon color={libraryGoldInk} size={14} /> : <PlayIcon color={palette.gold} size={14} />}
              </View>
            </Pressable>
            <BookmarkBtn active={savedIds.has(item._id)} onPress={() => handleToggleSave(item._id)} theme={theme} />
          </View>
        );
      })}
    </View>
  );

  const renderMediaSection = (label: string, items: MediaItem[], category: MediaCategory) => {
    const shown = filter === 'all' ? OVERVIEW_TRACKS : CATEGORY_TRACKS;
    return (
      <LibCard theme={theme}>
        <SectionHead label={label} theme={theme} count={items.length} />
        {renderMediaRows(items, shown)}
        {items.length > shown && (
          <Pressable accessibilityRole="button" android_ripple={libraryRipple} style={[styles.seeAll, { borderColor: palette.border }]}
            onPress={() => { hTap(); navigation.navigate('AudioPlaylist', { category, title: label, catalog: true }); }}>
            <Text style={[styles.seeAllLabel, hi && styles.hindi, { color: palette.gold }]}>{hi ? 'सभी सुनें' : 'Browse all tracks'}</Text>
            <Chevron color={palette.gold} size={16} />
          </Pressable>
        )}
      </LibCard>
    );
  };

  // Grid of memoized BookCards (shared by category sections + search results)
  const renderBookCards = (books: LibraryItem[]) => (
    <View style={styles.vedaGrid}>
      {books.map((b) => (
        <BookCard
          key={b.id}
          item={b}
          title={bookTitle(b)}
          subtitle={bookSub(b)}
          theme={theme}
          hi={hi}
          dim={dim}
          saved={savedIds.has(b.id)}
          onOpen={openReader}
          onToggleSave={handleToggleSave}
        />
      ))}
    </View>
  );

  // Book grid for one topic category (Vedas / Puranas / Gita & Epics / etc.)
  const renderBookGrid = (label: string, books: LibraryItem[], target?: FilterKey) => {
    if (!books.length) return null;
    return (
      <LibCard theme={theme}>
        <SectionHead label={label} theme={theme} count={books.length} />
        {renderBookCards(filter === 'all' && target ? books.slice(0, 4) : books)}
        {filter === 'all' && !!target && books.length > 4 && (
          <Pressable accessibilityRole="button" android_ripple={libraryRipple} style={[styles.seeAll, { borderColor: palette.border }]}
            onPress={() => { hSelect(); scrollToCategory.current = true; setFilter(target); }}>
            <Text style={[styles.seeAllLabel, hi && styles.hindi, { color: palette.gold }]}>{hi ? 'सभी ग्रंथ देखें' : 'Browse all books'}</Text>
            <Chevron color={palette.gold} size={16} />
          </Pressable>
        )}
      </LibCard>
    );
  };

  return (
    <Screen
      header={<BrandHeader onMenu={openMenu} onBell={() => navigation.navigate('Notifications')} />}
      contentStyle={player.track ? { paddingBottom: 230 } : undefined}
      scrollRef={scrollRef}
    >
      <Animated.View style={[styles.hero, introStyle]}>
        <LinearGradient colors={palette.hero} style={[styles.heroCard, { borderColor: palette.border }]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <View style={styles.heroCopy}>
            <Text accessibilityRole="header" style={[styles.heroTitle, hi && styles.hindi, { color: palette.ink }]}>
              {lib.t('heading', hi ? 'भक्ति संग्रह' : 'Divine Library')}
            </Text>
            <Text style={[styles.heroSub, { color: palette.dim }]}>
              {lib.t('subtitle', hi ? 'मंत्र, शास्त्र और वैदिक ज्ञान' : 'Mantras, Scriptures & Vedic Wisdom')}
            </Text>
            <View style={[styles.heroRule, { backgroundColor: palette.gold }]} />
          </View>
          {fontScale < 1.5 && (
            <View style={styles.heroArt} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={[styles.artCircle, { borderColor: palette.border, backgroundColor: palette.tile }]} />
              <Image source={KRISHNA_ART} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={styles.krishna} />
              <View style={styles.heroSpark}><Sparkle size={14} color={palette.gold} /></View>
            </View>
          )}
        </LinearGradient>
      </Animated.View>

      {/* ── Library-wide search ── */}
      <View>
        <View style={[styles.searchBar, { borderColor: palette.border, backgroundColor: palette.inset }]}>
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={theme.goldText} strokeWidth={1.8} strokeLinecap="round">
            <Circle cx={11} cy={11} r={7} /><Line x1={20.5} y1={20.5} x2={16} y2={16} />
          </Svg>
          <TextInput
            value={query}
            onChangeText={(value) => { setQuery(value); setSearchLimit(12); }}
            accessibilityLabel={hi ? 'भक्ति संग्रह में खोजें' : 'Search library'}
            placeholder={hi ? 'मंत्र, ग्रंथ, आरती खोजें…' : 'Search mantras, scriptures, aarti…'}
            placeholderTextColor={palette.dim}
            style={[styles.searchInput, { color: palette.ink }]}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {query.length > 0 && (
            <Pressable accessibilityRole="button" accessibilityLabel={hi ? 'खोज साफ़ करें' : 'Clear search'} onPress={() => { hSelect(); setQuery(''); }} style={[styles.searchClear, { backgroundColor: theme.isDark ? 'rgba(233,184,80,0.15)' : 'rgba(176,115,22,0.10)' }]}>
              <Svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke={theme.goldText} strokeWidth={2.4} strokeLinecap="round">
                <Line x1={5} y1={5} x2={19} y2={19} /><Line x1={19} y1={5} x2={5} y2={19} />
              </Svg>
            </Pressable>
          )}
        </View>
      </View>

      {/* ── SEARCH RESULTS — replaces the normal sections while a query is active ── */}
      {searching && (
        <LibCard theme={theme}>
          <SectionHead label={hi ? 'परिणाम' : 'RESULTS'} theme={theme} count={searchBooks.length + searchMedia.length} />
          {searchBooks.length === 0 && searchMedia.length === 0 ? (
            <View style={styles.empty}>
              <View style={[styles.emptyIc, { borderColor: theme.cardBorder }]}>
                <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={theme.gold2} strokeWidth={1.6} strokeLinecap="round">
                  <Circle cx={11} cy={11} r={7} /><Line x1={20.5} y1={20.5} x2={16} y2={16} />
                </Svg>
              </View>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>{hi ? 'कुछ नहीं मिला' : 'Nothing found'}</Text>
              <Text style={[styles.emptySub, { color: theme.textMuted }]}>{hi ? 'कोई और शब्द आज़माएँ — जैसे "गीता", "हनुमान" या "आरती"।' : 'Try another word — like "Gita", "Hanuman" or "aarti".'}</Text>
            </View>
          ) : (
            <View style={{ gap: 16 }}>
              {searchBooks.length > 0 && renderBookCards(searchBooks)}
              {searchMedia.length > 0 && renderMediaRows(searchMedia, searchLimit)}
              {searchMedia.length > searchLimit && (
                <Pressable accessibilityRole="button" android_ripple={libraryRipple} style={[styles.seeAll, { borderColor: palette.border }]}
                  onPress={() => setSearchLimit((limit) => limit + 12)}>
                  <Text style={[styles.seeAllLabel, { color: palette.gold }]}>{hi ? 'और परिणाम देखें' : 'Show more results'}</Text>
                  <Chevron color={palette.gold} size={16} />
                </Pressable>
              )}
            </View>
          )}
        </LibCard>
      )}

      {!searching && (
        <View style={styles.categories}>
          <SectionHead label={hi ? 'श्रेणियाँ' : 'Categories'} theme={theme} />
          <View accessibilityRole="tablist" style={styles.catGrid}>
            {LIB_FILTERS.map((c) => (
              <FilterChip key={c.key} active={c.key === filter} label={tr('lib.filter.' + c.key, c.label)}
                icon={c.icon} theme={theme} wide={fontScale >= 1.35}
                onPress={() => { hSelect(); setFilter(c.key); }} />
            ))}
          </View>
        </View>
      )}

      {/* ── 🌸 Shubh Avsar — occasion slider (below the filter slider; the highlight) ── */}
      {!searching && filter === 'all' && (
        <View style={styles.occasion}>
          <ShubhAvsar onOpen={(id) => navigation.navigate('Occasion', { id })} />
        </View>
      )}

      {!searching && (
      <View key={filter} onLayout={({ nativeEvent }) => {
        if (!scrollToCategory.current) return;
        scrollToCategory.current = false;
        scrollRef.current?.scrollTo({ y: nativeEvent.layout.y, animated: !reduceMotion });
      }}>
      {/* ── SAVED (only when the Saved filter is active) ── */}
      {filter === 'saved' && (
        <LibCard theme={theme}>
          <SectionHead label={hi ? 'मेरे ग्रंथ' : 'MY LIBRARY'} theme={theme} count={savedEntries.length} />
          {savedEntries.length === 0 ? (
            <View style={styles.empty}>
              <View style={[styles.emptyIc, { borderColor: theme.cardBorder }]}>
                <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={theme.gold2} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"><Path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></Svg>
              </View>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>{hi ? 'अभी कुछ सहेजा नहीं गया' : 'Nothing saved yet'}</Text>
              <Text style={[styles.emptySub, { color: theme.textMuted }]}>{hi ? 'किसी भी शास्त्र, मंत्र, भजन या ट्रैक पर बुकमार्क दबाएँ ताकि वह यहाँ सुरक्षित रहे।' : 'Tap the bookmark on any scripture, mantra, bhajan or track to keep it here.'}</Text>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {savedEntries.map((it) => (
                <Pressable key={it.id} onPress={it.open} style={({ pressed }) => [styles.mantra, pressed && { backgroundColor: theme.isDark ? 'rgba(230,194,119,0.06)' : 'rgba(176,115,22,0.06)' }]}>
                  <LinearGradient colors={theme.isDark ? ['rgba(230,194,119,0.18)', 'rgba(0,0,0,0.85)'] : ['rgba(176,115,22,0.16)', 'rgba(255,250,240,0.9)']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={[styles.mantraImg, { borderColor: theme.cardBorder }]}>
                    {it.scripture ? <Text style={{ color: theme.goldText, fontSize: 20, fontFamily: fonts.devanagari }}>ॐ</Text> : <ItemGlyph name={it.glyph} color={theme.goldText} />}
                  </LinearGradient>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.mantraTitle, { color: theme.isDark ? '#fff' : theme.text }]} numberOfLines={1}>{it.title}</Text>
                    {!!it.subtitle && <Text style={[styles.itemSub, { color: theme.textMuted }]} numberOfLines={1}>{it.subtitle}</Text>}
                  </View>
                  <BookmarkBtn active onPress={() => { hSelect(); toggleSaved(it.id); }} theme={theme} />
                  {it.scripture
                    ? <Chevron color={theme.gold2} size={18} />
                    : <View style={[styles.playDot, { borderColor: 'rgba(220,180,80,0.4)', backgroundColor: it.playable && playing(it.trackId) ? theme.gold1 : (theme.isDark ? 'rgba(0,0,0,0.3)' : 'rgba(176,115,22,0.06)') }]}>{it.playable && playing(it.trackId) ? <PauseIcon color={theme.goldInk} size={14} /> : <PlayIcon color={theme.goldText} size={13} />}</View>}
                </Pressable>
              ))}
            </View>
          )}
        </LibCard>
      )}

      {/* ── TODAY'S SPIRITUAL BOOST — daily rotating shloka + AI detail ── */}
      {filter === 'all' && (
        <LibCard theme={theme}>
          <SectionHead label={tr('daily.boostLabel', "TODAY'S SPIRITUAL BOOST")} theme={theme} />
          {daily ? (
            <Pressable
              onPress={() => { hTap(); navigation.navigate('DailyShloka', { shloka: daily }); }}
              style={({ pressed }) => [styles.boostRow, pressed && { opacity: 0.88 }]}
            >
              <LinearGradient colors={[colorFor(theme, daily.cover as TrackColor) + 'cc', '#0c0c18']} start={{ x: 0.2, y: 0.1 }} end={{ x: 0.8, y: 1 }} style={styles.vedaCover}>
                <Text style={styles.vedaCoverOm}>ॐ</Text>
                <Text style={styles.vedaCoverName} numberOfLines={2}>{daily.hindi}</Text>
              </LinearGradient>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.boostTitle, { color: theme.goldText }]}>{tr('daily.todayShloka', "Today's Shloka")}</Text>
                <Text style={[styles.sanskrit, { color: theme.isDark ? '#fff' : theme.text }]} numberOfLines={2}>{daily.sanskrit}</Text>
                <Text style={[styles.ref, { color: dim }]}>– {daily.refLabel}</Text>
                <View style={[styles.readLink, { borderColor: theme.isDark ? 'rgba(220,180,80,0.4)' : theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(233,184,80,0.1)' : '#ffffff' }]}>
                  <Sparkle color={theme.goldText} size={13} />
                  <Text style={[styles.readLinkText, { color: theme.goldText }]}>{tr('daily.learnMore', 'Learn more')}</Text>
                  <Chevron color={theme.goldText} size={14} />
                </View>
              </View>
            </Pressable>
          ) : (
            <View style={styles.boostRow}>
              <GitaCover theme={theme} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.boostTitle, { color: theme.goldText }]}>{tr('daily.todayShloka', "Today's Shloka")}</Text>
                <Text style={[styles.sanskrit, { color: theme.isDark ? '#fff' : theme.text }]}>कर्मण्येवाधिकारस्ते मा फलेषु कदाचन ।</Text>
                <Text style={[styles.ref, { color: dim }]}>– Bhagavad Gita (2.47)</Text>
              </View>
            </View>
          )}
        </LibCard>
      )}

      {/* ── CONTINUE LISTENING — only when there's REAL audio (playing, or Gita audio loaded); no demo ── */}
      {filter === 'all' && liveActive && (
        <LibCard theme={theme}>
          <SectionHead label={hi ? 'सुनना जारी रखें' : 'CONTINUE LISTENING'} theme={theme} />
          <Pressable style={styles.contRow} onPress={() => { if (liveActive) { hTap(); player.openSheet(); } }} disabled={!liveActive}>
            <PlayerCover compact uri={player.artworkUrl} size={60} fallback={
              <View style={[styles.contCover, { borderColor: palette.border, backgroundColor: palette.tile }]}>
                <Text style={{ color: palette.gold, fontSize: 26, fontFamily: fonts.devanagari }}>ॐ</Text>
              </View>
            } />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.contTitle, { color: theme.isDark ? '#fff' : theme.text }]} numberOfLines={1}>{activeTrack?.title}</Text>
              <Text style={[styles.itemSub, { color: theme.textMuted }]} numberOfLines={1}>{activeTrack?.sub}</Text>
            </View>
            {liveActive && <Chevron color={theme.gold2} size={18} />}
          </Pressable>
          <ContinueSeek live={liveActive} onSeek={player.seekFraction} />
          <View style={styles.contFooter}>
            <ContTime live={liveActive} kind="pos" color={theme.textMuted} />
            <View style={styles.transport}>
              <Pressable onPress={() => { hTap(); player.prev(); }} hitSlop={8} style={[styles.tBtn, { borderColor: 'rgba(233,184,80,0.2)', backgroundColor: 'rgba(233,184,80,0.05)' }]}><PrevIcon color={theme.goldText} /></Pressable>
              <Pressable onPress={onContPlay} hitSlop={8}>
                <LinearGradient colors={['#fce8a8', '#b87f1a']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.tPlay}>
                  {player.loading ? <ActivityIndicator color="#1a0e00" size="small" /> : (liveActive && player.isPlaying) ? <PauseIcon color="#1a0e00" size={18} /> : <PlayIcon color="#1a0e00" size={18} />}
                </LinearGradient>
              </Pressable>
              <Pressable onPress={() => { hTap(); player.next(); }} hitSlop={8} style={[styles.tBtn, { borderColor: 'rgba(233,184,80,0.2)', backgroundColor: 'rgba(233,184,80,0.05)' }]}><NextIcon color={theme.goldText} /></Pressable>
            </View>
            <ContTime live={liveActive} kind="dur" color={theme.textMuted} right />
          </View>
        </LibCard>
      )}

      {/* ── CONTINUE READING — deepest in-progress book (only when real progress exists) ── */}
      {filter === 'all' && contRead && (
        <LibCard theme={theme}>
          <SectionHead label={hi ? 'पढ़ना जारी रखें' : 'CONTINUE READING'} theme={theme} />
          <Pressable onPress={() => openReader(contRead.book.bookId!)} style={({ pressed }) => [styles.crRow, pressed && { opacity: 0.88 }]}>
            <LinearGradient colors={[colorFor(theme, contRead.book.color) + 'cc', '#0c0c18']} start={{ x: 0.2, y: 0.1 }} end={{ x: 0.8, y: 1 }} style={styles.crCover}>
              <Text style={styles.crCoverOm}>ॐ</Text>
              <Text style={styles.crCoverName} numberOfLines={2}>{contRead.book.hindi}</Text>
            </LinearGradient>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.mantraTitle, { color: theme.isDark ? '#fff' : theme.text }]} numberOfLines={1}>{bookTitle(contRead.book)}</Text>
              <View style={[styles.crTrack, { backgroundColor: theme.isDark ? 'rgba(233,184,80,0.14)' : 'rgba(176,115,22,0.12)' }]}>
                <LinearGradient
                  colors={theme.buttonGradient}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                  style={[styles.crFill, { width: `${Math.min(100, Math.max(2, contRead.percent))}%` as `${number}%` }]}
                />
              </View>
              <Text style={[styles.crPct, { color: dim }]}>{contRead.percent}% {hi ? 'पूर्ण' : 'complete'}</Text>
            </View>
            <View style={[styles.readPill, { marginTop: 0, borderColor: theme.isDark ? 'rgba(220,180,80,0.4)' : theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(233,184,80,0.10)' : '#ffffff' }]}>
              <Text style={[styles.readPillText, { color: theme.goldText }]}>
                {hi ? `पढ़ें · अध्याय ${contRead.chapter + 1}` : `READ · CH ${contRead.chapter + 1}`}
              </Text>
              <Chevron color={theme.goldText} size={13} />
            </View>
          </Pressable>
        </LibCard>
      )}

      {(filter === 'all' || filter === 'gita') && renderBookGrid(tr('lib.sec.gita', 'Gita, Ramayana & Epics'), booksByCat('gita'), 'gita')}
      {(filter === 'all' || filter === 'mantra') && renderBookGrid(tr('lib.sec.mantra', 'Mantras & Chants'), booksByCat('mantra'), 'mantra')}
      {(filter === 'all' || filter === 'aarti') && renderBookGrid(tr('lib.sec.aarti', 'Aarti & Devotion'), booksByCat('aarti'), 'aarti')}

      {(filter === 'all' || filter === 'mantra') && mediaMantras.length > 0 && renderMediaSection(hi ? 'मंत्र सुनें' : 'Listen to mantras', mediaMantras, 'mantra')}
      {(filter === 'all' || filter === 'aarti') && mediaAarti.length > 0 && renderMediaSection(tr('lib.dynamicAarti', 'Aarti'), mediaAarti, 'aarti')}
      {(filter === 'all' || filter === 'aarti') && mediaBhajans.length > 0 && renderMediaSection(tr('lib.dynamicBhajans', 'Bhajans'), mediaBhajans, 'bhajan')}
      {(filter === 'all' || filter === 'meditation') && mediaMeditation.length > 0 && renderMediaSection(tr('lib.dynamicMeditation', 'Meditation music'), mediaMeditation, 'meditation')}

      {(filter === 'all' || filter === 'veda') && renderBookGrid(tr('lib.sec.veda', 'The Vedas'), booksByCat('veda'), 'veda')}
      {(filter === 'all' || filter === 'purana') && renderBookGrid(tr('lib.sec.purana', '18 Mahapuranas'), booksByCat('purana'), 'purana')}
      {filter === 'all' && cmsLibraryItems.length > 0 && renderBookGrid(tr('lib.sec.books', 'Books & Learning'), cmsLibraryItems)}

      {(filter === 'all' || filter === 'music') && mediaMusic.length > 0 &&
        renderMediaSection(tr('lib.dynamicMusic', 'Spiritual music'), mediaMusic, 'spiritual_music')}

      {filter !== 'saved' && filter !== 'veda' && filter !== 'purana' && (mediaLoading || mediaError ||
        (filter === 'music' && !mediaMusic.length) ||
        (filter === 'meditation' && !mediaMeditation.length)) && (
        <LibCard theme={theme}>
          <View style={styles.empty} accessibilityLiveRegion="polite">
            {mediaLoading && <ActivityIndicator color={palette.gold} />}
            <Text style={[styles.emptyTitle, { color: palette.ink }]}>
              {mediaLoading ? (hi ? 'ऑडियो लोड हो रहा है…' : 'Loading audio…') :
                mediaError ? (hi ? 'ऑडियो लोड नहीं हो पाया' : 'Audio couldn’t load') :
                  (hi ? 'अभी कोई ऑडियो उपलब्ध नहीं है' : 'No audio available yet')}
            </Text>
            {mediaError && (
              <Pressable accessibilityRole="button" android_ripple={libraryRipple} style={styles.seeAll}
                onPress={() => { lastMedia.current = null; retryMedia((count) => count + 1); }}>
                <Text style={[styles.seeAllLabel, { color: palette.gold }]}>{hi ? 'फिर कोशिश करें' : 'Try again'}</Text>
              </Pressable>
            )}
          </View>
        </LibCard>
      )}
      </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { marginTop: 8, marginBottom: 12 },
  heroCard: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 24, minHeight: 143, overflow: 'hidden' },
  heroCopy: { flex: 1, minWidth: 0, paddingVertical: 18, paddingLeft: 16, paddingRight: 6 },
  heroTitle: { fontFamily: fonts.playfairBold, fontSize: 27 },
  hindi: { fontFamily: fonts.devanagariBold, letterSpacing: 0, textTransform: 'none' },
  heroSub: { fontFamily: fonts.inter, fontSize: 13, lineHeight: 19, marginTop: 6 },
  heroRule: { marginTop: 12, width: 29, height: 2, borderRadius: 1 },
  heroArt: { width: 116, height: 128, marginRight: 6, alignItems: 'center', justifyContent: 'center' },
  artCircle: { width: 93, height: 93, borderRadius: 47, borderWidth: 1, position: 'absolute' },
  krishna: { width: 137, height: 137 },
  heroSpark: { position: 'absolute', right: 3, top: 16 },
  categories: { marginTop: 3, marginBottom: 17 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  catCard: { minWidth: 0, minHeight: 72, borderWidth: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4, paddingVertical: 6, overflow: 'hidden' },
  catThird: { flexBasis: '31%', flexGrow: 1 },
  catWide: { flexBasis: '47%', flexGrow: 1 },
  catGlyph: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  catLabel: { fontFamily: fonts.interSemi, fontSize: 11.5, textAlign: 'center' },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 15, paddingHorizontal: 12, minHeight: 50, marginBottom: 14 },
  searchInput: { flex: 1, minWidth: 0, fontFamily: fonts.inter, fontSize: 13.5, paddingVertical: 9 },
  searchClear: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  occasion: { marginBottom: 6 },
  catalogRows: { gap: 7 },
  catalogRow: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingRight: 5, borderRadius: 13, borderWidth: 1, overflow: 'hidden' },
  catalogMain: { flex: 1, minWidth: 0, minHeight: 59, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 6 },
  catalogThumb: { width: 42, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1, minWidth: 0 },
  seeAll: { minHeight: 46, marginTop: 8, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 6, paddingHorizontal: 3 },
  seeAllLabel: { fontFamily: fonts.interSemi, fontSize: 13, flexShrink: 1 },

  countChip: { minWidth: 24, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 },
  countChipText: { fontFamily: fonts.interSemi, fontSize: 10, letterSpacing: 0.2 },

  crRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  crCover: { width: 46, height: 62, borderRadius: 6, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 3, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  crCoverOm: { color: '#fff7d6', fontSize: 12, fontFamily: fonts.devanagari, lineHeight: 15 },
  crCoverName: { color: '#fff7d6', fontSize: 7.5, fontFamily: fonts.devanagari, lineHeight: 10, textAlign: 'center' },
  crTrack: { height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 9, alignSelf: 'stretch' },
  crFill: { height: '100%', borderRadius: 2 },
  crPct: { fontFamily: fonts.interSemi, fontSize: 10, marginTop: 5 },

  secCard: { borderRadius: 20, borderWidth: 1, padding: 13, marginBottom: 14, overflow: 'hidden' },
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 },
  secLabel: { fontFamily: fonts.playfairBold, fontSize: 17, flexShrink: 1 },

  empty: { alignItems: 'center', paddingVertical: 18, gap: 10 },
  emptyIc: { width: 54, height: 54, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: fonts.interSemi, fontSize: 14.5 },
  emptySub: { fontFamily: fonts.inter, fontSize: 12, lineHeight: 18, textAlign: 'center', paddingHorizontal: 20 },

  boostRow: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  boostCover: { width: 104, height: 146, borderRadius: 5, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(220,180,80,0.4)', alignSelf: 'flex-start' },
  boostFrame: { flex: 1, margin: 8, marginLeft: 12, borderWidth: 1, borderRadius: 4, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 6 },
  bcOm: { fontFamily: fonts.devanagari, fontSize: 20, color: '#fff7d6', lineHeight: 22 },
  bcHi: { fontFamily: fonts.devanagari, fontSize: 11, fontWeight: '600', color: '#e6c277', textAlign: 'center', lineHeight: 14 },
  bcEn: { fontFamily: fonts.cinzel, fontSize: 7.5, letterSpacing: 1.2, color: 'rgba(238,203,122,0.78)' },
  boostTitle: { fontFamily: fonts.playfairBold, fontSize: 14, marginBottom: 8 },
  sanskrit: { fontFamily: fonts.devanagari, fontSize: 15, lineHeight: 22, marginBottom: 6 },
  english: { fontFamily: fonts.inter, fontSize: 11, lineHeight: 16, marginBottom: 8 },
  ref: { fontFamily: fonts.interSemi, fontSize: 10, marginBottom: 12 },
  readLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 6, paddingVertical: 8, paddingHorizontal: 12 },
  readLinkText: { fontFamily: fonts.interMed, fontSize: 12 },

  contRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  contCover: { width: 60, height: 60, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  contTitle: { fontFamily: fonts.interSemi, fontSize: 13 },
  itemSub: { fontFamily: fonts.inter, fontSize: 11, marginTop: 3 },
  contFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  timeText: { fontFamily: fonts.inter, fontSize: 10, minWidth: 42 },
  transport: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  tBtn: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tPlay: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },

  mantra: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 8, marginHorizontal: -8, borderRadius: 12 },
  mantraImg: { width: 48, height: 48, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  mantraTitle: { fontFamily: fonts.interSemi, fontSize: 13.5 },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  countText: { flexShrink: 1, fontFamily: fonts.inter, fontSize: 11 },
  playDot: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },

  musicHint: { fontFamily: fonts.inter, fontSize: 11, marginTop: 4 },
  musicItem: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 12, borderWidth: 1 },
  musicIc: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  musicTitle: { fontFamily: fonts.interBold, fontSize: 13, letterSpacing: 0.5, textTransform: 'uppercase' },

  vedaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  vedaCardWrap: { width: '47%', flexGrow: 1 },
  vedaCard: { width: '100%', flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 8, borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  vedaCover: { width: 68, height: 92, borderRadius: 8, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  vedaCoverOm: { color: '#fff7d6', fontSize: 18, fontFamily: fonts.devanagari, lineHeight: 22 },
  vedaCoverName: { color: '#fff7d6', fontSize: 10.5, fontFamily: fonts.devanagari, lineHeight: 14, textAlign: 'center' },
  vedaPlay: { position: 'absolute', bottom: -6, right: -6 },
  vedaPlayInner: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  vedaName: { fontFamily: fonts.interSemi, fontSize: 14, marginTop: 12, textAlign: 'center', alignSelf: 'stretch' },
  vedaSub: { fontFamily: fonts.inter, fontSize: 10.5, letterSpacing: 0.2, marginTop: 2, textAlign: 'center', alignSelf: 'stretch', lineHeight: 15 },
  scriptHint: { fontFamily: fonts.inter, fontSize: 11.5, lineHeight: 16, marginBottom: 12, marginTop: -4 },
  readPill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, marginTop: 10 },
  readPillText: { fontFamily: fonts.interSemi, fontSize: 10.5, letterSpacing: 1 },
  saveBtnAbs: { position: 'absolute', top: 8, right: 8 },
  saveBtn: { width: 34, height: 34, borderRadius: 11, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
