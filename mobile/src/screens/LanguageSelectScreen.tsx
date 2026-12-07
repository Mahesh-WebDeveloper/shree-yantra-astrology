import { useReducedMotion } from 'react-native-reanimated';
import { BrandLogo } from '../components/BrandLogo';
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Animated, Easing, ScrollView } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, G } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';
import { useLang } from '../i18n/LanguageProvider';
import { fonts, type Theme } from '../theme/tokens';
import { CosmicBackground } from '../components/CosmicBackground';
import { onboardingGold, onboardingHeading, onboardingInk, onboardingPalette } from '../theme/onboarding';
import { GradientText } from '../components/GradientText';
import { GoldButton } from '../components/GoldButton';
import { hTap, hSelect } from '../lib/haptics';

type Choice = 'hi' | 'en';

// The options ride a vertical slide (full-width stacked cards in a ScrollView) —
// adding a future language is just one more entry here, the list scrolls by itself.
const LANGS: { code: Choice; glyph: string; title: string; native: string; line: string }[] = [
  { code: 'hi', glyph: 'अ', title: 'हिंदी', native: 'Hindi · देवनागरी', line: 'ऐप हिंदी में देखें' },
  { code: 'en', glyph: 'A', title: 'English', native: 'English', line: 'Use the app in English' },
];

// A glowing gold mandala medallion with the language's script glyph in the centre.
function ScriptMedallion({ glyph, active, theme }: { glyph: string; active: boolean; theme: Theme }) {
  const reduced = useReducedMotion();
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return;
    const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 16000, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [spin, reduced]);
  const rot = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const palette = onboardingPalette(theme);
  const gold = palette.gold;
  return (
    <View style={styles.medallion}>
      <Animated.View style={{ position: 'absolute', transform: [{ rotate: rot }] }}>
        <Svg width={72} height={72} viewBox="0 0 72 72">
          <G opacity={active ? 0.95 : 0.5}>
            <Circle cx={36} cy={36} r={33} fill="none" stroke={gold} strokeWidth={1} strokeDasharray="2 6" />
            {[...Array(8)].map((_, i) => {
              const a = (i * Math.PI) / 4;
              return <Circle key={i} cx={36 + 33 * Math.cos(a)} cy={36 + 33 * Math.sin(a)} r={1.4} fill={gold} />;
            })}
          </G>
        </Svg>
      </Animated.View>
      <LinearGradient
        colors={active ? onboardingGold : palette.hero}
        start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }}
        style={[styles.medallionInner, { borderColor: active ? '#fff0c0' : theme.cardBorder }]}
      >
        <Text style={[styles.glyph, { color: active ? onboardingInk : palette.gold }]}>{glyph}</Text>
      </LinearGradient>
    </View>
  );
}

function LangCard({ item, active, onPress, theme, anim }: { item: (typeof LANGS)[number]; active: boolean; onPress: () => void; theme: Theme; anim: Animated.Value }) {
  const palette = onboardingPalette(theme);
  const { glyph, title, native, line } = item;
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });
  const border = active ? onboardingGold : ([palette.line, palette.line] as const);
  return (
    <Animated.View style={{ opacity: anim, transform: [{ translateY }] }}>
      <Pressable accessibilityRole="radio" accessibilityLabel={title} accessibilityState={{ checked: active }} onPress={() => { hSelect(); onPress(); }} style={({ pressed }) => [pressed && { transform: [{ scale: 0.98 }] }]}>
        <LinearGradient colors={border} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.cardRing, active && styles.cardRingActive]}>
          <LinearGradient
            colors={active
              ? [palette.tile, palette.panel]
              : [palette.plumTile, palette.panel]}
            style={styles.card}
          >
            <ScriptMedallion glyph={glyph} active={active} theme={theme} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.cardTitle, { color: active ? palette.gold : palette.text }]}>{title}</Text>
              <Text style={[styles.cardNative, { color: theme.gold2 }]}>{native}</Text>
              <Text style={[styles.cardLine, { color: palette.muted }]}>{line}</Text>
            </View>
            <View style={[styles.check, { borderColor: active ? theme.gold1 : theme.cardBorder, backgroundColor: active ? theme.gold1 : 'transparent' }]}>
              {active && (
                <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={theme.isDark ? '#2a1800' : theme.goldInk} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round"><Path d="M20 6L9 17l-5-5" /></Svg>
              )}
            </View>
          </LinearGradient>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

export function LanguageSelectScreen({ navigation, route }: any) {
  const { theme } = useTheme();
  const palette = onboardingPalette(theme);
  const { lang, setLang } = useLang();
  const insets = useSafeAreaInsets();
  const [choice, setChoice] = useState<Choice>(lang === 'hi' ? 'hi' : 'en');
  // Language is now the FIRST onboarding step (right after Splash), so the next step is login.
  // From Profile → Language it opens in 'settings' mode and Continue simply goes back.
  const isSettings = route?.params?.mode === 'settings';
  const next: string = route?.params?.next || 'PhoneAuth';

  const reduced = useReducedMotion();
  const fade = useRef(new Animated.Value(0)).current;
  const cardAnims = useRef(LANGS.map(() => new Animated.Value(0))).current;
  const railRef = useRef<ScrollView>(null);

  useEffect(() => {
    if (reduced) {
      fade.setValue(1);
      cardAnims.forEach(value => value.setValue(1));
      return;
    }
    const entrance = Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 280, useNativeDriver: true }),
      Animated.stagger(72, cardAnims.map(value => Animated.timing(value, {
        toValue: 1, duration: 330, easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }))),
    ]);
    entrance.start();
    return () => entrance.stop();
  }, [fade, cardAnims, reduced]);

  const pick = (c: Choice, _idx: number) => {
    setChoice(c);
    setLang(c);
  };

  const onContinue = () => {
    hTap();
    setLang(choice);
    if (isSettings) navigation.goBack();
    else navigation.replace(next);
  };

  return (
    <LinearGradient colors={palette.page} style={styles.fill}>
      <CosmicBackground transparent />
      <Animated.View style={[styles.content, { opacity: fade, paddingTop: insets.top + 28, paddingBottom: insets.bottom + 22 }]}>
        <View style={styles.header}>
          <BrandLogo size={72} />
          <GradientText colors={onboardingHeading(theme)} style={styles.h1}>{choice === 'hi' ? 'अपनी भाषा चुनें' : 'Choose Your Language'}</GradientText>
          <Text style={[styles.h1Hi, { color: theme.gold2 }]}>{choice === 'hi' ? 'Choose Your Language' : 'अपनी भाषा चुनें'}</Text>
          <Text style={[styles.sub, { color: palette.muted }]}>
            You can change this anytime in Settings · इसे आप कभी भी सेटिंग्स में बदल सकते हैं
          </Text>
        </View>

        {/* Vertical slide — cards poori width ke, upar-neeche scroll; future languages
            list me judti jaayengi aur page khud scroll karega (user ki pasand: vertical). */}
        <View style={styles.cards}>
          <ScrollView
            ref={railRef}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.rail}
          >
            {LANGS.map((l, i) => (
              <LangCard key={l.code} item={l} active={choice === l.code} onPress={() => pick(l.code, i)} theme={theme} anim={cardAnims[i]} />
            ))}
          </ScrollView>
        </View>

        <View style={styles.footer}>
          <GoldButton
            label={isSettings ? (choice === 'hi' ? 'हो गया' : 'Done') : (choice === 'hi' ? 'आगे बढ़ें' : 'Continue')}
            onPress={onContinue}
          />
        </View>
      </Animated.View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flex: 1, paddingHorizontal: 22 },
  header: { alignItems: 'center', gap: 6 },
  h1: { fontFamily: fonts.cinzel, fontSize: 24, letterSpacing: 1, textAlign: 'center', marginTop: 12 },
  h1Hi: { fontFamily: fonts.devanagari, fontSize: 19, textAlign: 'center', marginTop: 2 },
  sub: { fontFamily: fonts.inter, fontSize: 11.5, textAlign: 'center', lineHeight: 17, marginTop: 8, maxWidth: 320 },
  cards: { flex: 1, justifyContent: 'center' },
  rail: { flexGrow: 1, justifyContent: 'center', gap: 16, paddingVertical: 12 },
  cardRing: { borderRadius: 22, padding: 1.4 },
  cardRingActive: { shadowColor: '#e9b850', shadowOpacity: 0.4, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 21, paddingHorizontal: 18, paddingVertical: 20 },
  medallion: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center' },
  medallionInner: { width: 54, height: 54, borderRadius: 27, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontFamily: fonts.devanagari, fontSize: 30, lineHeight: 38 },
  cardTitle: { fontFamily: fonts.cinzelSemi, fontSize: 21 },
  cardNative: { fontFamily: fonts.interSemi, fontSize: 12, marginTop: 2 },
  cardLine: { fontFamily: fonts.inter, fontSize: 11.5, marginTop: 3 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.6, alignItems: 'center', justifyContent: 'center' },
  footer: { gap: 10 },
});
