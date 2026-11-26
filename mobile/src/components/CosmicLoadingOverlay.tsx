import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, Easing, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLang } from '../i18n/LanguageProvider';
import { subscribeNetworkActivity, type NetworkActivitySnapshot } from '../lib/networkActivity';
import { useTheme } from '../theme/ThemeProvider';
import { onboardingPalette } from '../theme/onboarding';
import { fonts } from '../theme/tokens';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { LoadingTrack } from './LoadingTrack';

const EMPTY: NetworkActivitySnapshot = { active: false, count: 0, primaryActive: false, items: [], latest: null };

export function CosmicLoadingOverlay() {
  const { theme } = useTheme();
  const { lang } = useLang();
  const insets = useSafeAreaInsets();
  const palette = onboardingPalette(theme);
  const reduced = useReducedMotion();
  const [snapshot, setSnapshot] = useState(EMPTY);
  const [visible, setVisible] = useState<'panel' | 'bar' | null>(null);
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => subscribeNetworkActivity(setSnapshot), []);

  const requested = snapshot.primaryActive ? 'panel' : snapshot.active ? 'bar' : null;
  useEffect(() => {
    setVisible(null);
    if (!requested) return;
    // Brief requests finish before the indicator is shown.
    const timer = setTimeout(() => setVisible(requested), requested === 'panel' ? 600 : 160);
    return () => clearTimeout(timer);
  }, [requested]);

  const blocking = requested === 'panel' && visible === 'panel';
  useEffect(() => {
    if (!blocking) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [blocking]);

  useEffect(() => {
    if (!blocking || reduced) { fade.setValue(1); return; }
    fade.setValue(0.6);
    const entrance = Animated.timing(fade, {
      toValue: 1, duration: 165, easing: Easing.out(Easing.quad), useNativeDriver: true, isInteraction: false,
    });
    entrance.start();
    return () => entrance.stop();
  }, [blocking, reduced, fade]);

  if (!requested || visible !== requested) return null;
  if (requested === 'bar') {
    return (
      <View pointerEvents="none" style={[styles.topBar, { top: insets.top }]}>
        <LoadingTrack color={palette.gold} trackColor={palette.tile} reduced={reduced} />
      </View>
    );
  }

  // Show the action holding the panel open, even when a background request starts later.
  const foreground = snapshot.items.find((item) => item.primary);
  const hi = lang === 'hi';
  const title = hi ? (foreground?.titleHi || 'लोड हो रहा है…') : (foreground?.titleEn || 'Loading…');

  return (
    <View pointerEvents="auto" accessibilityViewIsModal style={[
      StyleSheet.absoluteFillObject, styles.overlay,
      { backgroundColor: theme.isDark ? 'rgba(11,8,12,0.76)' : 'rgba(51,35,37,0.37)', paddingTop: insets.top, paddingBottom: insets.bottom },
    ]}>
      <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel={title} accessibilityLiveRegion="polite"
        style={[styles.panel, { opacity: fade, borderColor: palette.line, backgroundColor: palette.panel }]}>
        <LinearGradient colors={palette.hero} pointerEvents="none" style={StyleSheet.absoluteFill} />
        <View style={styles.row}>
          <View style={[styles.indicator, { backgroundColor: palette.tile, borderColor: palette.line }]} importantForAccessibility="no-hide-descendants">
            {reduced ? <View style={[styles.staticDot, { backgroundColor: palette.gold }]} />
              : <ActivityIndicator color={palette.gold} size="small" />}
          </View>
          <Text style={[styles.title, hi && styles.hindi, { color: palette.text }]}>{title}</Text>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { position: 'absolute', left: 0, right: 0, zIndex: 9999, elevation: 9999 },
  overlay: { zIndex: 9999, elevation: 9999, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
  panel: { width: '100%', maxWidth: 314, borderWidth: 1, borderRadius: 20, overflow: 'hidden', padding: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  indicator: { width: 42, height: 42, borderRadius: 13, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  staticDot: { width: 8, height: 8, borderRadius: 4 },
  title: { flex: 1, minWidth: 0, fontFamily: fonts.interSemi, fontSize: 15 },
  hindi: { fontFamily: fonts.devanagari },
});
