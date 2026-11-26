import React, { useEffect } from 'react';
import { ActivityIndicator, Text, StyleSheet, Pressable, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { Extrapolation, interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NAV_CONTENT_HEIGHT, NAV_TOP_RADIUS } from '../navigation/CustomTabBar';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';
import { libraryPalette, libraryGold, libraryGoldInk, libraryRipple } from '../theme/library';
import { usePlayer, usePlayerTime } from './PlayerProvider';
import { usePlayerSheetGesture } from './usePlayerSheetGesture';
import { PlayerCover } from './PlayerCover';
import { PlayerOm } from './PlayerOm';
import { useT } from '../i18n/LanguageProvider';
import { PlayIcon, PauseIcon, PrevIcon, NextIcon, CloseIcon, EqBars, BookmarkIcon } from './PlayerIcons';
import { toggleSaved, useLibraryStore } from '../lib/libraryStore';
import { hSelect } from '../lib/haptics';

// Isolated progress line — the ONLY part that re-renders on playback ticks.
// The rest of the bar (title, buttons, gesture) stays still → no per-tick work.
function ProgressLine({ trackColor, fillColor }: { trackColor: string; fillColor: string }) {
  const { position, duration } = usePlayerTime();
  const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
  return (
    <View style={[styles.progress, { backgroundColor: trackColor }]}>
      <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: fillColor }]} />
    </View>
  );
}

export function NowPlayingBar({ hasBottomNav = true }: { hasBottomNav?: boolean }) {
  const { theme } = useTheme();
  const palette = libraryPalette(theme);
  const insets = useSafeAreaInsets();
  const t = useT();
  const {
    track, isPlaying, loading, toggle, next, prev, canStep, stop, openSheet, artworkUrl, expanded,
    setDockHeight, setDockBottom, sheetProgress,
  } = usePlayer();
  const { width } = useWindowDimensions();
  const { saved } = useLibraryStore();
  const compact = width < 365;
  const docked = hasBottomNav;
  const dockBottom = insets.bottom + (docked ? NAV_CONTENT_HEIGHT : 14);
  const pan = usePlayerSheetGesture(true);
  const dockAnimation = useAnimatedStyle(() => ({
    opacity: interpolate(sheetProgress.value, [0, 0.55, 1], [1, 0.55, 0], Extrapolation.CLAMP),
  }));

  useEffect(() => { setDockBottom(dockBottom); }, [dockBottom, setDockBottom]);

  if (!track) return null;
  const isSaved = saved.includes(track.id);

  return (
    <View
      style={[styles.wrap, docked ? styles.wrapDocked : styles.wrapFloating, { bottom: dockBottom }]}
      pointerEvents="box-none"
      accessibilityElementsHidden={expanded}
      aria-hidden={expanded}
      importantForAccessibility={expanded ? "no-hide-descendants" : "auto"}
    >
      <GestureDetector gesture={pan}>
        <Animated.View
          collapsable={false}
          onLayout={(event) => setDockHeight(event.nativeEvent.layout.height)}
          style={[
            styles.bar,
            docked ? styles.barDocked : styles.barFloating,
            compact && styles.barCompact,
            {
              backgroundColor: palette.paper,
              borderColor: palette.border,
            },
            dockAnimation,
          ]}
        >
          {docked ? (
            // gold top hairline — the unified card's top-edge accent while music plays
            <LinearGradient
              colors={theme.isDark
                ? ['rgba(252,232,168,0)', 'rgba(252,232,168,0.85)', 'rgba(233,184,80,0.55)', 'rgba(252,232,168,0)']
                : ['rgba(146,64,14,0)', 'rgba(146,64,14,0.55)', 'rgba(146,64,14,0.32)', 'rgba(146,64,14,0)']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.topHairline}
              pointerEvents="none"
            />
          ) : null}
          <View style={[styles.handle, { backgroundColor: palette.border }]} />
          <ProgressLine trackColor={palette.border} fillColor={palette.gold} />

          <Pressable
            style={({ pressed }) => [styles.expandZone, pressed && styles.pressed]}
            onPress={openSheet}
            android_ripple={libraryRipple}
            accessibilityRole="button"
            accessibilityLabel={track.title}
            accessibilityHint={t('player.expand', 'Expand music player')}
          >
            <PlayerCover compact uri={artworkUrl} size={42} fallback={
              <View style={[styles.art, { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? '#352517' : '#f5e5cb' }]}>
                <View style={{ opacity: isPlaying && !expanded ? 0.25 : 1 }}>
                  <PlayerOm size={22} color={palette.gold} />
                </View>
                {isPlaying && !expanded && (
                  <View style={styles.artEq} pointerEvents="none">
                    <EqBars color={theme.gold1} playing height={13} barWidth={2.5} gap={2} />
                  </View>
                )}
              </View>
            } />
            <View style={styles.info}>
              <Text style={[styles.title, { color: palette.ink }]} numberOfLines={1}>{track.title}</Text>
              <Text style={[styles.sub, { color: palette.dim }]} numberOfLines={1}>{track.sub}</Text>
            </View>
          </Pressable>

          {width >= 425 && canStep && (
            <Pressable accessibilityRole="button" accessibilityLabel={t('player.previous', 'Previous track')} onPress={prev} style={styles.btn}>
              <PrevIcon color={theme.goldText} />
            </Pressable>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel={isPlaying ? t('player.pause', 'Pause') : t('player.play', 'Play')} onPress={toggle} style={styles.btn}>
            <LinearGradient colors={libraryGold} style={styles.playInner}>
              {loading ? <ActivityIndicator size="small" color={libraryGoldInk} /> :
                isPlaying ? <PauseIcon color={libraryGoldInk} size={16} /> : <PlayIcon color={libraryGoldInk} size={16} />}
            </LinearGradient>
          </Pressable>
          {width >= 425 && canStep && (
            <Pressable accessibilityRole="button" accessibilityLabel={t('player.next', 'Next track')} onPress={next} style={styles.btn}>
              <NextIcon color={theme.goldText} />
            </Pressable>
          )}
          {!compact && (
            <Pressable accessibilityRole="button" accessibilityLabel={isSaved ? t('player.unsave', 'Remove bookmark') : t('player.save', 'Bookmark track')}
              onPress={() => { hSelect(); toggleSaved(track.id); }} style={styles.btn}>
              <BookmarkIcon color={isSaved ? theme.gold1 : theme.textMuted} active={isSaved} />
            </Pressable>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel={t('player.close', 'Close player')} onPress={stop} style={styles.btn}>
            <CloseIcon color={theme.textMuted} />
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute' },
  wrapFloating: { left: 12, right: 12 },
  wrapDocked: { left: 0, right: 0 },
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingTop: 14, paddingBottom: 9,
    overflow: 'hidden',
  },
  /* classic pill on screens without the bottom nav */
  barFloating: {
    borderRadius: 16, borderWidth: 1,
    shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 10,
  },
  /* docked on the nav bar: takes the unified card's rounded top; square bottom sits
     flush on the nav bar. elevation 0 → no Android shadow smudge on the seam. */
  barDocked: {
    borderTopLeftRadius: NAV_TOP_RADIUS, borderTopRightRadius: NAV_TOP_RADIUS,
    paddingHorizontal: 14,
    shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: -8 },
    elevation: 0,
  },
  barCompact: { gap: 4, paddingHorizontal: 8 },
  pressed: { opacity: 0.78 },
  topHairline: { position: 'absolute', top: 0, left: 0, right: 0, height: 1.5 },
  handle: { position: 'absolute', top: 5, left: '50%', marginLeft: -18, width: 36, height: 3, borderRadius: 2, opacity: 0.9 },
  /* progress line lives at the BOTTOM edge — in docked mode it doubles as the fine
     seam between player and nav bar within the unified card */
  progress: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 2 },
  progressFill: { height: 2 },
  expandZone: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  art: { width: 42, height: 42, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  artEq: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, minWidth: 0 },
  title: { fontFamily: fonts.interSemi, fontSize: 13 },
  sub: { fontFamily: fonts.inter, fontSize: 10.5, marginTop: 1 },
  btn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  playInner: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
