import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, BackHandler, Platform, StyleSheet, Text, View, useWindowDimensions,
  type ViewProps,
} from 'react-native';
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';
import { libraryGold, libraryGoldInk, libraryPalette } from '../theme/library';
import { Seekbar } from './Seekbar';
import { PlayerOm } from './PlayerOm';
import { usePlayer, usePlayerTime, fmtTime } from './PlayerProvider';
import { PlayerCover } from './PlayerCover';
import { NowPlayingBar } from './NowPlayingBar';
import { usePlayerSheetGesture } from './usePlayerSheetGesture';
import { NAV_CONTENT_HEIGHT, NAV_TOP_RADIUS } from '../navigation/CustomTabBar';
import { useScreen } from '../context/AppConfigProvider';
import { PlayIcon, PauseIcon, PrevIcon, NextIcon, BookmarkIcon, SkipIcon, SpringPressable } from './PlayerIcons';
import { toggleSaved, useLibraryStore } from '../lib/libraryStore';
import { useLang, useT } from '../i18n/LanguageProvider';
import { hTap, hPress, hSelect } from '../lib/haptics';

interface NativeAudioControlsProps extends ViewProps {
  player: number;
  canStep: boolean;
  foreground: string;
  secondary: string;
  trackColor: string;
  onPlaybackRequest: (event: { nativeEvent: { play: boolean } }) => void;
  onTrackStep: (event: { nativeEvent: { forward: boolean } }) => void;
}

const NativeAudioControls = Platform.OS === 'android' && requireOptionalNativeModule('LibraryAudioControls')
  ? requireNativeView<NativeAudioControlsProps>('LibraryAudioControls')
  : null;

function CoverFallback({ size }: { size: number }) {
  const { theme } = useTheme();
  const palette = libraryPalette(theme);
  const ringSize = size * 0.62;

  return (
    <LinearGradient colors={palette.hero} style={[styles.cover, { width: size, height: size, borderColor: palette.border }]}>
      <View style={[styles.coverRing, { width: ringSize, height: ringSize, borderColor: palette.border }]} />
      <View style={[styles.coverRing, { width: ringSize * 0.8, height: ringSize * 0.8, borderColor: palette.border }]} />
      <PlayerOm size={Math.round(size * 0.3)} color={palette.gold} />
    </LinearGradient>
  );
}

function SeekSection() {
  const { theme } = useTheme();
  const { dim } = libraryPalette(theme);
  const { seekFraction } = usePlayer();
  const { position, duration } = usePlayerTime();

  return (
    <View style={styles.seekWrap}>
      <Seekbar progress={duration > 0 ? position / duration : 0} onSeek={duration > 0 ? seekFraction : undefined} />
      <View style={styles.timeRow}>
        <Text style={[styles.time, { color: dim }]}>{fmtTime(position)}</Text>
        <Text style={[styles.time, { color: dim }]}>{duration > 0 ? fmtTime(duration) : '--:--'}</Text>
      </View>
    </View>
  );
}

function PlayerControls({ narrow }: { narrow: boolean }) {
  const { theme } = useTheme();
  const palette = libraryPalette(theme);
  const t = useT();
  const { fontScale } = useWindowDimensions();
  const { nativePlayerId, canStep, setPlayback, next, prev, skipBy, isPlaying, loading, toggle } = usePlayer();

  return (
    <View style={[styles.controlCard, { backgroundColor: palette.paper, borderColor: palette.border }]}>
      {NativeAudioControls && nativePlayerId ? (
        <NativeAudioControls
          style={[styles.nativeControls, { height: 140 + Math.ceil(16 * Math.max(0, fontScale - 1)) }]}
          player={nativePlayerId}
          canStep={canStep}
          foreground={palette.gold}
          secondary={palette.dim}
          trackColor={palette.border}
          onPlaybackRequest={({ nativeEvent }) => { hPress(); setPlayback(nativeEvent.play); }}
          onTrackStep={({ nativeEvent }) => { hTap(); if (nativeEvent.forward) next(); else prev(); }}
        />
      ) : (
        <>
          <SeekSection />
          <View style={[styles.transport, narrow && styles.narrowTransport]}>
            <SpringPressable onPress={() => { hTap(); prev(); }}
              disabled={!canStep} accessibilityLabel={t('player.previous', 'Previous track')}
              style={[styles.tBtn, !canStep && styles.disabled]}>
              <PrevIcon color={palette.gold} size={22} />
            </SpringPressable>
            <SpringPressable onPress={() => { hTap(); skipBy(-10); }}
              accessibilityLabel={t('player.rewind', 'Back 10 seconds')} style={styles.tBtn}>
              <SkipIcon color={palette.gold} />
            </SpringPressable>
            <SpringPressable onPress={() => { hPress(); toggle(); }} scaleTo={0.94}
              accessibilityLabel={isPlaying ? t('player.pause', 'Pause') : t('player.play', 'Play')}>
              <LinearGradient colors={libraryGold} style={styles.playBig}>
                {loading ? <ActivityIndicator color={libraryGoldInk} /> :
                  isPlaying ? <PauseIcon color={libraryGoldInk} size={29} /> : <PlayIcon color={libraryGoldInk} size={29} />}
              </LinearGradient>
            </SpringPressable>
            <SpringPressable onPress={() => { hTap(); skipBy(10); }}
              accessibilityLabel={t('player.forward', 'Forward 10 seconds')} style={styles.tBtn}>
              <SkipIcon color={palette.gold} forward />
            </SpringPressable>
            <SpringPressable onPress={() => { hTap(); next(); }}
              disabled={!canStep} accessibilityLabel={t('player.next', 'Next track')}
              style={[styles.tBtn, !canStep && styles.disabled]}>
              <NextIcon color={palette.gold} size={22} />
            </SpringPressable>
          </View>
        </>
      )}
    </View>
  );
}

export function PlayerSheet({ hasBottomNav, hideDock = false }: { hasBottomNav: boolean; hideDock?: boolean }) {
  const { theme } = useTheme();
  const palette = libraryPalette(theme);
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [viewport, setViewport] = useState<{ width: number; height: number }>();
  const width = viewport?.width ?? window.width;
  const height = viewport?.height ?? window.height;
  const { track, expanded, sheetProgress, sheetTravel, setDockBottom, setSheetHeight } = usePlayer();
  const dockBottom = insets.bottom + (hasBottomNav ? NAV_CONTENT_HEIGHT : 14);
  const dockInset = hasBottomNav ? 0 : 12;
  const dockRadius = hasBottomNav ? NAV_TOP_RADIUS : 16;

  useLayoutEffect(() => { setDockBottom(dockBottom); }, [dockBottom, setDockBottom]);

  // Both layouts share this frame. Its edges move directly between the dock and the viewport.
  const frameStyle = useAnimatedStyle(() => {
    const remaining = 1 - sheetProgress.value;
    return {
      top: sheetTravel.value * remaining,
      bottom: dockBottom * remaining,
      left: dockInset * remaining,
      right: dockInset * remaining,
      borderTopLeftRadius: dockRadius * remaining,
      borderTopRightRadius: dockRadius * remaining,
      borderBottomLeftRadius: hasBottomNav ? 0 : dockRadius * remaining,
      borderBottomRightRadius: hasBottomNav ? 0 : dockRadius * remaining,
    };
  });
  const gradientStyle = useAnimatedStyle(() => ({ opacity: sheetProgress.value }));
  const outlineStyle = useAnimatedStyle(() => ({ opacity: 1 - sheetProgress.value }));
  const handleStyle = useAnimatedStyle(() => ({ top: 5 + (insets.top + 2) * sheetProgress.value }));

  if (!track || (hideDock && !expanded)) return null;

  return (
    <View pointerEvents={expanded ? 'auto' : 'box-none'} style={[StyleSheet.absoluteFill, styles.host]}
      onLayout={({ nativeEvent: { layout: { width, height } } }) => {
        setViewport({ width, height });
        setSheetHeight(height);
      }}>
      <Animated.View style={[styles.surface, { backgroundColor: palette.paper }, frameStyle]}>
        <Animated.View pointerEvents="none" style={[styles.expandedContent, { width, height }, gradientStyle]}>
          <LinearGradient colors={palette.hero} style={StyleSheet.absoluteFill} />
        </Animated.View>
        {!hasBottomNav && (
          <Animated.View pointerEvents="none"
            style={[StyleSheet.absoluteFill, styles.outline, { borderColor: palette.border, borderRadius: dockRadius }, outlineStyle]} />
        )}
        <NowPlayingBar docked={hasBottomNav} />
        {expanded && <ExpandedPlayer width={width} height={height} />}
        <Animated.View pointerEvents="none" style={[styles.handle, { backgroundColor: palette.border }, handleStyle]} />
      </Animated.View>
    </View>
  );
}

function ExpandedPlayer({ width, height }: { width: number; height: number }) {
  const { theme } = useTheme();
  const palette = libraryPalette(theme);
  const insets = useSafeAreaInsets();
  const { lang } = useLang();
  const t = useT();
  const library = useScreen('library');
  const { track, artworkUrl, sheetProgress, closeSheet } = usePlayer();
  const { saved } = useLibraryStore();
  const artSize = Math.max(96, Math.min(width - 64, height * 0.41, 332));
  const scrollOffset = useSharedValue(0);
  const scrollTop = useSharedValue(0);
  const swipeDown = usePlayerSheetGesture(false, scrollOffset, scrollTop);
  const scrollGesture = useMemo(() => Gesture.Native().simultaneousWithExternalGesture(swipeDown), [swipeDown]);
  const onScroll = useAnimatedScrollHandler(({ contentOffset }) => { scrollOffset.value = contentOffset.y; });

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      closeSheet();
      return true;
    });
    return () => back.remove();
  }, [closeSheet]);

  const contentStyle = useAnimatedStyle(() => ({
    opacity: interpolate(sheetProgress.value, [0.15, 0.65], [0, 1], Extrapolation.CLAMP),
  }));

  if (!track) return null;

  const isSaved = saved.includes(track.id);
  const metadata = [track.artist, track.sub !== track.artist ? track.sub : null].filter(Boolean).join(' · ');
  const buttonFill = { borderColor: palette.border, backgroundColor: palette.paper };

  return (
    <GestureDetector gesture={swipeDown}>
      <Animated.View collapsable={false} accessibilityViewIsModal
        style={[styles.expandedContent, { width, height }, contentStyle]}>
        <View style={{ paddingTop: insets.top + 21 }}
          onLayout={({ nativeEvent }) => { scrollTop.value = nativeEvent.layout.height; }}>
          <View style={styles.headerRow}>
            <SpringPressable onPress={() => { hTap(); closeSheet(); }}
              accessibilityLabel={t('player.minimize', 'Minimize player')}
              style={[styles.iconBtn, buttonFill]}>
              <Svg width={23} height={23} viewBox="0 0 24 24" fill="none" stroke={palette.gold} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M6 9l6 6 6-6" />
              </Svg>
            </SpringPressable>
            <Text accessibilityRole="header" numberOfLines={2}
              style={[styles.eyebrow, { color: palette.gold, fontFamily: lang === 'hi' ? fonts.devanagariBold : fonts.cinzelSemi }]}>
              {library.t('playerTitle', t('player.nowPlaying', 'Now playing'))}
            </Text>
            <SpringPressable
              onPress={() => { hSelect(); toggleSaved(track.id); }}
              accessibilityLabel={isSaved ? t('player.unsave', 'Remove bookmark') : t('player.save', 'Bookmark track')}
              style={[styles.iconBtn, buttonFill, isSaved && { borderColor: palette.gold }]}>
              <BookmarkIcon color={palette.gold} active={isSaved} size={19} />
            </SpringPressable>
          </View>
        </View>
        <GestureDetector gesture={scrollGesture}>
          <Animated.ScrollView style={styles.scroll} contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}
            onScroll={onScroll} scrollEventThrottle={16}
            showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never">
            <View style={styles.details}>
              <View style={styles.trackDetails}>
                <View style={styles.artWrap} importantForAccessibility="no-hide-descendants">
                  <PlayerCover size={artSize} uri={artworkUrl} fallback={<CoverFallback size={artSize} />} />
                </View>
                <View style={styles.metadata}>
                  <Text accessibilityRole="header" style={[styles.title, {
                    color: palette.ink, fontFamily: lang === 'hi' ? fonts.devanagariBold : fonts.playfairBold,
                  }]}>{track.title}</Text>
                  {!!metadata && <Text style={[styles.sub, { color: palette.dim }]}>{metadata}</Text>}
                </View>
              </View>
              <PlayerControls narrow={width < 365} />
            </View>
          </Animated.ScrollView>
        </GestureDetector>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  host: { zIndex: 50 },
  surface: { position: 'absolute', overflow: 'hidden' },
  outline: { borderWidth: StyleSheet.hairlineWidth },
  expandedContent: { position: 'absolute', top: 0, left: 0 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { flex: 1, textAlign: 'center', fontSize: 13, lineHeight: 19 },
  handle: { position: 'absolute', left: '50%', marginLeft: -19, width: 38, height: 4, borderRadius: 2 },
  scroll: { flex: 1 },
  body: { flexGrow: 1, paddingHorizontal: 10, paddingTop: 8 },
  details: { flexGrow: 1, width: '100%', maxWidth: 500, alignSelf: 'center', gap: 12 },
  trackDetails: { flexGrow: 1, justifyContent: 'center', gap: 16, paddingVertical: 10 },
  artWrap: { alignItems: 'center', justifyContent: 'center' },
  cover: { alignItems: 'center', justifyContent: 'center', borderRadius: 26, borderWidth: 1 },
  coverRing: { position: 'absolute', borderWidth: 1, borderRadius: 999 },
  metadata: { alignItems: 'center', alignSelf: 'stretch', gap: 5, paddingHorizontal: 4 },
  title: { fontSize: 27, lineHeight: 36, textAlign: 'center' },
  sub: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
  controlCard: { alignSelf: 'stretch', borderRadius: 24, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8 },
  nativeControls: { width: '100%' },
  seekWrap: { alignSelf: 'stretch', marginHorizontal: 6 },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { fontFamily: fonts.inter, fontSize: 12, fontVariant: ['tabular-nums'] },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', marginTop: 14, marginBottom: 6 },
  narrowTransport: { justifyContent: 'space-between' },
  tBtn: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  playBig: { width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.38 },
});
