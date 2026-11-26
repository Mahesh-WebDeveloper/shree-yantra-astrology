import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator, FlatList, type ListRenderItem } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radii } from '../theme/tokens';
import { libraryPalette, libraryRipple, libraryGold, libraryGoldInk } from '../theme/library';
import { Page } from '../components/Page';
import { Chevron } from '../components/icons/CommonIcons';
import { OmGlyph } from '../components/icons/OmGlyph';
import { BookmarkIcon, PlayIcon, PauseIcon } from '../audio/PlayerIcons';
import { PlayerCover } from '../audio/PlayerCover';
import { usePlayer } from '../audio/PlayerProvider';
import { hTap, hSelect } from '../lib/haptics';
import { avatarUrl, getMedia, type MediaCategory, type MediaItem } from '../lib/api';
import { isBookChapterAudio } from '../lib/libraryMedia';
import { mediaTrack } from '../audio/mediaTrack';
import { useLibraryStore, toggleSaved } from '../lib/libraryStore';
import { useLang } from '../i18n/LanguageProvider';

const cleanEpisodeTitle = (title: string) => title.replace(/^(?:Ep\s*\d+\s*[-–]\s*|#\s*\d+\s*[-–]?\s*)/i, '').trim() || title;

export function AudioPlaylistScreen({ navigation, route }: any) {
  const { theme } = useTheme();
  const palette = libraryPalette(theme);
  const { lang } = useLang();
  const hi = lang === 'hi';
  const { track, loading, isPlaying, play } = usePlayer();
  const { saved } = useLibraryStore();
  const savedIds = useMemo(() => new Set(saved), [saved]);
  const params = route?.params;
  const subCategory: string | undefined = params?.subCategory;
  const category: MediaCategory | undefined = params?.category;
  const catalog = params?.catalog === true;
  const title: string = params?.title || (hi ? 'ऑडियो' : 'Audio');
  const attribution: string = params?.attribution || '';
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setItems(null);
    setError(false);
    void getMedia({ subCategory, category, limit: catalog ? 500 : 200 }).then(({ media }) => {
      if (!active) return;
      const rows = media || [];
      setItems(catalog ? rows.filter((item) => !isBookChapterAudio(item)) : rows);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [subCategory, category, catalog, lang, attempt]);

  const queue = useMemo(() => (items || []).filter((m) => m.sourceType === 'audio' && m.audioUrl).map(mediaTrack), [items]);
  const playItem = useCallback((item: MediaItem) => {
    hTap();
    if (item.sourceType === 'audio' && item.audioUrl) play(mediaTrack(item), queue);
    else navigation.navigate('MediaPlayer', { media: item });
  }, [navigation, play, queue]);

  const renderItem: ListRenderItem<MediaItem> = useCallback(({ item, index }) => {
    const current = track?.id === item._id;
    const active = current && isPlaying;
    const bookmarked = savedIds.has(item._id);
    const itemTitle = catalog ? item.title : cleanEpisodeTitle(item.title);
    const detail = [catalog ? item.artist || item.subtitle : null, item.durationText].filter(Boolean).join(' · ');
    const playable = item.sourceType === 'audio' && !!item.audioUrl;
    return (
      <View style={[styles.row, { borderColor: palette.border, backgroundColor: current ? palette.tile : palette.paper }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={itemTitle} android_ripple={libraryRipple} onPress={() => playItem(item)} style={styles.rowMain}>
          <PlayerCover uri={avatarUrl(item.thumbnailImage) || undefined} size={40} compact fallback={
            <View style={[styles.number, { backgroundColor: palette.tile }]}><Text style={[styles.index, { color: palette.gold }]}>{index + 1}</Text></View>
          } />
          <View style={styles.rowCopy}>
            <Text style={[styles.trackTitle, { color: palette.ink }]} numberOfLines={2}>{itemTitle}</Text>
            {!!detail && <Text style={[styles.duration, { color: palette.dim }]} numberOfLines={1}>{detail}</Text>}
          </View>
          <View style={[styles.play, { backgroundColor: active ? libraryGold[1] : palette.tile }]}>
            {!playable ? <Chevron color={palette.gold} size={16} /> : current && loading ? <ActivityIndicator color={palette.gold} size="small" />
              : active ? <PauseIcon color={libraryGoldInk} size={16} /> : <PlayIcon color={palette.gold} size={16} />}
          </View>
        </Pressable>
        <Pressable accessibilityRole="togglebutton" accessibilityState={{ checked: bookmarked }}
          accessibilityLabel={hi ? 'बुकमार्क' : 'Bookmark'} android_ripple={libraryRipple}
          onPress={() => { hSelect(); toggleSaved(item._id); }} style={styles.bookmark}>
          <BookmarkIcon active={bookmarked} color={palette.gold} size={17} />
        </Pressable>
      </View>
    );
  }, [track?.id, isPlaying, savedIds, catalog, palette, loading, playItem, hi]);

  return (
    <Page title={title} onBack={() => { hTap(); navigation.goBack(); }} scroll={false} contentStyle={styles.page}>
      <FlatList data={items} keyExtractor={(item) => item._id} renderItem={renderItem} initialNumToRender={8} maxToRenderPerBatch={8} windowSize={7}
        showsVerticalScrollIndicator={false} contentContainerStyle={[styles.list, !!track && styles.withPlayer]}
        ListHeaderComponent={
          <LinearGradient colors={palette.hero} style={[styles.hero, { borderColor: palette.border }]}>
            <View style={[styles.heroIcon, { backgroundColor: palette.tile }]}><OmGlyph size={27} /></View>
            <View style={styles.rowCopy}>
              <Text accessibilityRole="header" style={[styles.heroTitle, { color: palette.ink, fontFamily: hi ? fonts.devanagariBold : fonts.playfairBold }]}>{title}</Text>
              {!!items?.length && <Text style={[styles.duration, { color: palette.dim }]}>{items.length} {catalog ? (hi ? 'ट्रैक' : 'tracks') : (hi ? 'एपिसोड' : 'episodes')}</Text>}
            </View>
          </LinearGradient>
        }
        ListEmptyComponent={
          <View style={styles.empty} accessibilityLiveRegion="polite">
            {!items && !error ? <ActivityIndicator color={palette.gold} /> : (
              <>
                <Text style={[styles.emptyLabel, { color: palette.ink }]}>{error ? (hi ? 'ऑडियो लोड नहीं हो पाया' : 'Audio couldn’t load') : (hi ? 'अभी कोई ऑडियो उपलब्ध नहीं है' : 'No audio available yet')}</Text>
                {error && <Pressable accessibilityRole="button" android_ripple={libraryRipple} style={[styles.retry, { borderColor: palette.border }]} onPress={() => setAttempt((value) => value + 1)}>
                  <Text style={{ color: palette.gold }}>{hi ? 'फिर कोशिश करें' : 'Try again'}</Text>
                </Pressable>}
              </>
            )}
          </View>
        }
        ListFooterComponent={!!items?.length && !!attribution ? <Text style={[styles.credit, { color: palette.dim }]}>{attribution}</Text> : null}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 0, paddingTop: 4 },
  list: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 20, gap: 8, maxWidth: 540, width: '100%', alignSelf: 'center' },
  withPlayer: { paddingBottom: 94 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8, padding: 14, borderWidth: 1, borderRadius: radii.xl },
  heroIcon: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontSize: 21 },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: 4, borderWidth: 1, borderRadius: radii.md, overflow: 'hidden' },
  rowMain: { flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0, gap: 9, minHeight: 60, padding: 8 },
  rowCopy: { flex: 1, minWidth: 0 },
  number: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  index: { fontFamily: fonts.interBold, fontSize: 12, fontVariant: ['tabular-nums'] },
  trackTitle: { fontFamily: fonts.interSemi, fontSize: 13.5 },
  duration: { fontFamily: fonts.inter, fontSize: 11.5, marginTop: 3 },
  bookmark: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  play: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingVertical: 28, gap: 12 },
  emptyLabel: { fontFamily: fonts.interSemi, fontSize: 14, textAlign: 'center' },
  retry: { paddingHorizontal: 18, minHeight: 44, justifyContent: 'center', borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  credit: { fontFamily: fonts.inter, fontSize: 11, textAlign: 'center', marginTop: 12 },
});
