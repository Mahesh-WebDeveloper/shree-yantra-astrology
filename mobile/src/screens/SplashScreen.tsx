import { BrandLogo } from '../components/BrandLogo';
﻿import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { LoadingTrack } from '../components/LoadingTrack';
import { useLang } from '../i18n/LanguageProvider';
import { getStartRoute } from '../lib/auth';
import { useTheme } from '../theme/ThemeProvider';
import { onboardingPalette } from '../theme/onboarding';
import { fonts } from '../theme/tokens';

export function SplashScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { lang } = useLang();
  const { theme } = useTheme();
  const palette = onboardingPalette(theme);
  const reduced = useReducedMotion();
  const entrance = useRef(new Animated.Value(1)).current;
  const markSize = Math.min(154, width * 0.42, height * 0.28);
  const label = lang === 'hi' ? 'ऐप खुल रहा है…' : 'Opening the app…';

  useEffect(() => {
    let active = true;
    const go = (route: string) => {
      if (!active) return;
      active = false;
      navigation.replace(route);
    };
    // The route opens as soon as the session is ready.
    getStartRoute().then(go).catch(() => go('LanguageSelect'));
    return () => { active = false; };
  }, [navigation]);

  useEffect(() => {
    if (reduced) { entrance.setValue(1); return; }
    entrance.setValue(0.7);
    const fade = Animated.timing(entrance, {
      toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false,
    });
    fade.start();
    return () => fade.stop();
  }, [reduced, entrance]);

  return (
    <LinearGradient colors={palette.page} style={styles.fill}>
      <View style={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        <Animated.View style={[styles.brand, { opacity: entrance }]}>
          <BrandLogo size={markSize} />
          <Text accessibilityRole="header" style={[styles.brandName, { color: palette.text }]}>Shree Yantra</Text>
          <Text style={[styles.category, { color: palette.gold }]}>{lang === 'hi' ? 'ज्योतिष' : 'ASTROLOGY'}</Text>
        </Animated.View>
        <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={styles.loading}>
          <LoadingTrack color={palette.gold} trackColor={palette.tile} reduced={reduced} />
          <Text style={[styles.status, { color: palette.muted }]}>{label}</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 18, gap: 26 },
  brand: { alignItems: 'center', gap: 6 },
  brandName: { fontFamily: fonts.playfairBold, fontSize: 32, textAlign: 'center' },
  category: { fontFamily: fonts.interBold, letterSpacing: 2.4, fontSize: 12, textAlign: 'center' },
  loading: { width: '75%', maxWidth: 170, gap: 10 },
  status: { textAlign: 'center', fontFamily: fonts.inter, fontSize: 13 },
});
