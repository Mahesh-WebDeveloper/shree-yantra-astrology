import React, { useEffect } from 'react';
import {
  ActivityIndicator, BackHandler, ScrollView, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  useReducedMotion,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Circle } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, Theme } from '../theme/tokens';
import { libraryGold, libraryGoldInk, libraryPalette } from '../theme/library';
import { Seekbar } from './Seekbar';
import { PlayerOm } from './PlayerOm';
import { usePlayer, usePlayerTime, fmtTime } from './PlayerProvider';
import { PlayerCover } from './PlayerCover';
import { usePlayerSheetGesture } from './usePlayerSheetGesture';
import { useScreen } from '../context/AppConfigProvider';
import { useDialog } from '../components/DialogProvider';
import { PlayIcon, PauseIcon, PrevIcon, NextIcon, BookmarkIcon, SkipIcon, SpringPressable } from './PlayerIcons';
import { toggleSaved, useLibraryStore } from '../lib/libraryStore';
import { useLang, useT } from '../i18n/LanguageProvider';
import { hTap, hPress, hSelect } from '../lib/haptics';

/* ── Rotating sacred disc — gold mandala medallion, spins while playing ──
 * Transform-only (rotate + opacity) → runs entirely on the UI thread.
 * Layers (bottom→top): breathing glow → static outer hairline ring →
 * SPINNING groove plate → STEADY centre hub with the ॐ glyph.
 * The stationary hub centers the vector outline while the outer plate rotates. */
function RotatingDisc({ size, playing, theme }: { size: number; playing: boolean; theme: Theme }) {
  const reduceMotion = useReducedMotion();
  const rot = useSharedValue(0);
  const glow = useSharedValue(0.14);

  useEffect(() => {
    if (playing && !reduceMotion) {
      // 360° / 14s, seamless loop (repeat snaps back exactly one revolution)
      rot.value = rot.value % 360;
      rot.value = withRepeat(withTiming(rot.value + 360, { duration: 14000, easing: Easing.linear }), -1, false);
      glow.value = withRepeat(
        withSequence(
          withTiming(0.22, { duration: 2000, easing: Easing.inOut(Easing.sin) }),
          withTiming(0.12, { duration: 2000, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      );
    } else {
      cancelAnimation(rot);
      rot.value = rot.value % 360; // freeze where it is
      cancelAnimation(glow);
      glow.value = withTiming(0.14, { duration: 420 });
    }
    return () => { cancelAnimation(rot); cancelAnimation(glow); };
  }, [playing, reduceMotion, rot, glow]);

  const discStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.value}deg` }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));

  const palette = libraryPalette(theme);
  const ring = palette.gold;
  // gold1 is near-black in light mode — glow must stay warm amber in BOTH themes
  const glowColor = theme.isDark ? theme.gold1 : '#f59e0b';
  const outer = size + 16;              // static hairline ring just outside the plate
  const hub = Math.round(size * 0.54);  // steady medallion the glyph sits on
  const om = Math.round(hub * 0.5);

  return (
    <View style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        pointerEvents="none"
        style={[
          { position: 'absolute', width: size + 34, height: size + 34, borderRadius: (size + 34) / 2, backgroundColor: glowColor },
          glowStyle,
        ]}
      />
      {/* static outer gold hairline — frames the spinning plate */}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', width: outer, height: outer, borderRadius: outer / 2, borderWidth: 1, borderColor: ring, opacity: 0.4 }}
      />
      <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }, discStyle]}>
        <LinearGradient
          colors={theme.isDark ? ['#392819', '#141110'] : ['#fff4d9', '#f3e0b8']}
          style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: 1, borderColor: theme.cardBorder }]}
        />
        <Svg width={size} height={size} viewBox="0 0 200 200">
          {/* concentric mandala grooves — these are what visibly spin */}
          <Circle cx={100} cy={100} r={95} stroke={ring} strokeOpacity={0.5} strokeWidth={1.6} fill="none" />
          <Circle cx={100} cy={100} r={86} stroke={ring} strokeOpacity={0.35} strokeWidth={1.2} strokeDasharray="2 6" fill="none" />
          <Circle cx={100} cy={100} r={74} stroke={ring} strokeOpacity={0.28} strokeWidth={4} strokeDasharray="1 11" fill="none" />
          <Circle cx={100} cy={100} r={62} stroke={ring} strokeOpacity={0.4} strokeWidth={1} strokeDasharray="12 7" fill="none" />
        </Svg>
      </Animated.View>
      {/* steady centre hub — the ॐ does NOT rotate with the plate */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: hub,
          height: hub,
          borderRadius: hub / 2,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 1,
          borderColor: theme.isDark ? 'rgba(246,210,122,0.45)' : 'rgba(146,64,14,0.35)',
          backgroundColor: palette.inset,
        }}
      >
        <PlayerOm color={palette.gold} size={om} />
      </View>
    </View>
  );
}

/* ── HOT leaf: seekbar + time labels — the ONLY sheet part re-rendering per tick ── */
function SeekSection() {
  const { theme } = useTheme();
  const palette = libraryPalette(theme);
  const { seekFraction } = usePlayer();
  const { position, duration } = usePlayerTime();
  const pct = duration > 0 ? position / duration : 0;
  return (
    <View style={styles.seekWrap}>
      <Seekbar progress={pct} onSeek={duration > 0 ? seekFraction : undefined} showThumb />
      <View style={styles.timeRow}>
        <Text style={[styles.time, { color: palette.dim }]}>{fmtTime(position)}</Text>
        <Text style={[styles.time, { color: palette.dim }]}>{duration > 0 ? fmtTime(duration) : '--:--'}</Text>
      </View>
    </View>
  );
}

/* ── HOT leaf: ±10s — subscribes to time itself so the sheet body never ticks ── */
function SkipButton({ dir }: { dir: -1 | 1 }) {
  const { theme } = useTheme();
  const palette = libraryPalette(theme);
  const { seekTo } = usePlayer();
  const t = useT();
  const { position, duration } = usePlayerTime();
  const onPress = () => {
    hTap();
    const target = dir === -1 ? Math.max(0, position - 10) : position + 10;
    seekTo(duration > 0 ? Math.min(duration, target) : target);
  };
  return (
    <SpringPressable
      onPress={onPress}
      accessibilityLabel={dir === -1 ? t('player.rewind', 'Back 10 seconds') : t('player.forward', 'Forward 10 seconds')}
      hitSlop={5}
      scaleTo={0.86}
      style={[styles.skipBtn, { borderColor: palette.border, backgroundColor: palette.inset }]}
    >
      <SkipIcon color={palette.gold} size={21} forward={dir === 1} />
    </SpringPressable>
  );
}

export function FullPlayer() {
  const { theme } = useTheme();
  const palette = libraryPalette(theme);
  const insets = useSafeAreaInsets();
  const { lang } = useLang();
  const t = useT();
  const library = useScreen('library');
  const dialog = useDialog();
  const {
    track, artworkUrl, isPlaying, loading, toggle, next, prev, canStep, expanded,
    sheetProgress, sheetTravel, closeSheet, setSheetHeight,
  } = usePlayer();
  const { saved } = useLibraryStore();
  const { width, height } = useWindowDimensions();
  const narrow = width < 365;
  const artSize = Math.max(108, Math.min(width - 76, height * 0.32, 248));
  const swipeDown = usePlayerSheetGesture(false);

  useEffect(() => {
    if (!expanded) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      closeSheet();
      return true;
    });
    return () => back.remove();
  }, [closeSheet, expanded]);

  // Keep the sheet mounted while a track is selected. Every gesture and button
  // uses the same progress and the actual dock distance for the sliding surface.
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - sheetProgress.value) * sheetTravel.value }],
    opacity: interpolate(sheetProgress.value, [0, 0.12], [0, 1], Extrapolation.CLAMP),
  }));
  const detailStyle = useAnimatedStyle(() => ({
    opacity: interpolate(sheetProgress.value, [0.08, 0.48], [0, 1], Extrapolation.CLAMP),
  }));

  if (!track) return null;
  const isSaved = saved.includes(track.id);
  const metadata = [track.artist, track.sub !== track.artist ? track.sub : null].filter(Boolean).join(' · ');
  const buttonFill = { borderColor: palette.border, backgroundColor: palette.inset };

  return (
    <View pointerEvents={expanded ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, styles.host]}
      onLayout={(event) => setSheetHeight(event.nativeEvent.layout.height)}
      accessibilityElementsHidden={!expanded}
      aria-hidden={!expanded}
      importantForAccessibility={expanded ? 'yes' : 'no-hide-descendants'}>
      <Animated.View accessibilityViewIsModal={expanded} style={[StyleSheet.absoluteFill, styles.surface, { backgroundColor: palette.inset }, sheetStyle]}>
        <LinearGradient
          colors={palette.hero}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />

        <GestureDetector gesture={swipeDown}>
          <View collapsable={false} style={{ paddingTop: insets.top + 7 }}>
            <View style={[styles.handle, { backgroundColor: theme.goldDim }]} />
            <View style={styles.headerRow}>
              <SpringPressable onPress={() => { hTap(); closeSheet(); }}
                accessibilityLabel={t('player.minimize', 'Minimize player')}
                style={[styles.iconBtn, buttonFill]}>
                <Svg width={23} height={23} viewBox="0 0 24 24" fill="none" stroke={theme.gold1} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d="M6 9l6 6 6-6" /></Svg>
              </SpringPressable>
              <Text accessibilityRole="header" numberOfLines={2}
                style={[styles.eyebrow, { color: theme.goldText, fontFamily: lang === 'hi' ? fonts.devanagariBold : fonts.cinzelSemi }]}>
                {library.t('playerTitle', t('player.nowPlaying', 'Now playing'))}
              </Text>
              <SpringPressable
                onPress={() => { hSelect(); toggleSaved(track.id); }}
                accessibilityLabel={isSaved ? t('player.unsave', 'Remove bookmark') : t('player.save', 'Bookmark track')}
                style={[styles.iconBtn, buttonFill, isSaved && { borderColor: theme.gold2 }]}>
                <BookmarkIcon color={isSaved ? theme.gold1 : theme.goldText} active={isSaved} size={18} />
              </SpringPressable>
            </View>
          </View>
        </GestureDetector>

        {expanded && <ScrollView style={styles.scroll} contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never">
          <Animated.View style={[styles.details, detailStyle]}>
            <View style={styles.artWrap} importantForAccessibility="no-hide-descendants">
              <PlayerCover size={artSize + 16} uri={artworkUrl}
                fallback={<RotatingDisc size={artSize} playing={expanded && isPlaying} theme={theme} />} />
            </View>
            <View style={styles.metadata}>
              {!!track.category && (
                <View style={[styles.category, { borderColor: palette.border, backgroundColor: palette.purpleTile }]}>
                  <Text style={[styles.categoryText, { color: palette.purple }]}>
                    {t(`player.category.${track.category}`, track.category)}
                  </Text>
                </View>
              )}
              <Text accessibilityRole="header" style={[styles.title, {
                color: palette.ink, fontFamily: lang === 'hi' ? fonts.devanagariBold : fonts.playfairBold,
              }]}>{track.title}</Text>
              {!!(metadata || track.credit) && (
                <View style={styles.artistRow}>
                  {!!metadata && <Text style={[styles.sub, { color: palette.dim }]}>{metadata}</Text>}
                  {!!track.credit && (
                    <SpringPressable accessibilityLabel={lang === 'hi' ? 'ऑडियो का स्रोत' : 'Audio credits'}
                      style={styles.creditButton} onPress={() => { hTap(); dialog(track.title, track.credit!); }}>
                      <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={palette.gold} strokeWidth={1.7} strokeLinecap="round">
                        <Circle cx={12} cy={12} r={9} /><Path d="M12 11v5m0-8h.01" />
                      </Svg>
                    </SpringPressable>
                  )}
                </View>
              )}
            </View>

            <View style={[styles.controlCard, narrow && styles.narrowControlCard, { borderColor: palette.border, backgroundColor: palette.paper }]}>
            <SeekSection />

            <View style={[styles.transport, narrow && styles.narrowTransport]}>
              <SkipButton dir={-1} />
              <SpringPressable onPress={() => { hTap(); prev(); }}
                disabled={!canStep} accessibilityLabel={t('player.previous', 'Previous track')}
                style={[styles.tBtn, buttonFill, !canStep && styles.disabled]}>
                <PrevIcon color={theme.goldText} size={22} />
              </SpringPressable>
              <SpringPressable onPress={() => { hPress(); toggle(); }} scaleTo={0.94}
                accessibilityLabel={isPlaying ? t('player.pause', 'Pause') : t('player.play', 'Play')}>
                <LinearGradient colors={libraryGold} style={[styles.playBig, narrow && styles.narrowPlay]}>
                  {loading ? <ActivityIndicator color={libraryGoldInk} /> :
                    isPlaying ? <PauseIcon color={libraryGoldInk} size={27} /> : <PlayIcon color={libraryGoldInk} size={27} />}
                </LinearGradient>
              </SpringPressable>
              <SpringPressable onPress={() => { hTap(); next(); }}
                disabled={!canStep} accessibilityLabel={t('player.next', 'Next track')}
                style={[styles.tBtn, buttonFill, !canStep && styles.disabled]}>
                <NextIcon color={theme.goldText} size={22} />
              </SpringPressable>
              <SkipButton dir={1} />
            </View>
            </View>
          </Animated.View>
        </ScrollView>}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { zIndex: 50, overflow: 'hidden' },
  surface: { overflow: 'hidden' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18 },
  iconBtn: { width: 44, height: 44, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { flex: 1, textAlign: 'center', fontSize: 13, lineHeight: 19 },
  handle: { width: 38, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 10, opacity: 0.55 },
  scroll: { flex: 1 },
  body: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22, paddingTop: 18 },
  details: { alignItems: 'center', width: '100%', maxWidth: 520, alignSelf: 'center', gap: 18 },
  artWrap: { alignItems: 'center', justifyContent: 'center', marginVertical: 7 },
  metadata: { alignItems: 'center', alignSelf: 'stretch', gap: 6 },
  category: { paddingHorizontal: 11, paddingVertical: 4, borderRadius: 30, borderWidth: 1 },
  categoryText: { fontSize: 11, fontFamily: fonts.interSemi, lineHeight: 16 },
  title: { fontSize: 25, lineHeight: 33, textAlign: 'center' },
  artistRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, maxWidth: '100%' },
  sub: { fontSize: 14, lineHeight: 20, textAlign: 'center', flexShrink: 1 },
  creditButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  controlCard: { alignSelf: 'stretch', borderRadius: 22, borderWidth: 1, paddingHorizontal: 13, paddingTop: 6, paddingBottom: 14, gap: 12 },
  narrowControlCard: { paddingHorizontal: 6 },
  seekWrap: { alignSelf: 'stretch' },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 5 },
  time: { fontFamily: fonts.inter, fontSize: 12, fontVariant: ['tabular-nums'] },
  transport: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 11 },
  narrowTransport: { gap: 5 },
  tBtn: { width: 45, height: 45, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  skipBtn: { width: 43, height: 43, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  playBig: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', shadowColor: '#9c6b24', shadowOpacity: 0.32, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 6 },
  narrowPlay: { width: 60, height: 60, borderRadius: 30 },
  disabled: { opacity: 0.38 },
});
