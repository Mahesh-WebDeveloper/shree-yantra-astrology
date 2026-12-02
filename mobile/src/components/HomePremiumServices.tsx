import React from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { useScreen } from '../context/AppConfigProvider';
import { useLang, useT } from '../i18n/LanguageProvider';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radii } from '../theme/tokens';

const FEATURES = [
  {
    key: 'kundli', route: 'Kundli', titleKey: 'home.feat.kundli.title', descKey: 'home.feat.kundli.desc',
    cmsTitle: 'featureKundliTitle', cmsDescription: 'featureKundliDesc', layout: 'tile',
    image: require('../../assets/kundli-card.png'),
    dark: ['#202f48', '#142033', '#111723'], light: ['#e9f2ff', '#f1f7ff', '#fbfcff'],
    darkAccent: '#c2d7f7', lightAccent: '#335884',
  },
  {
    key: 'palm', route: 'PalmReading', titleKey: 'home.feat.palm.title', descKey: 'home.feat.palm.desc', layout: 'tile',
    image: require('../../assets/images/palm-reading-art.webp'),
    dark: ['#4a2834', '#351b28', '#24141e'], light: ['#fbe6eb', '#fdf0f3', '#fff9fa'],
    darkAccent: '#f1b7be', lightAccent: '#883d55',
  },
  {
    key: 'patri', route: 'JanamPatri', titleKey: 'home.feat.patri.title', descKey: 'home.feat.patri.desc', layout: 'wide',
    image: require('../../assets/janampatri-namkaran.png'),
    dark: ['#2e2015', '#49301d', '#563921'], light: ['#fffbf4', '#fff3df', '#f9e7cc'],
    darkAccent: '#f5cb87', lightAccent: '#84501b',
  },
] as const;

function FeatureArrow({ color, size = 17 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d="M4.5 12h14m-5.5-5.5 5.5 5.5-5.5 5.5" stroke={color} strokeWidth={1.8}
        strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export const HomePremiumServices = React.memo(function HomePremiumServices({ onNavigate }: {
  onNavigate: (route: string) => void;
}) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const t = useT();
  const home = useScreen('home');
  const { width, fontScale } = useWindowDimensions();
  const largeText = fontScale > 1.25;
  const stackTiles = width < 350 || largeText;
  const titleFont = lang === 'hi' ? fonts.devanagariBold : fonts.playfairBold;
  const bodyFont = lang === 'hi' ? fonts.devanagari : fonts.inter;

  return (
    <View style={styles.grid}>
      {FEATURES.map((feature) => {
        const split = feature.layout === 'tile' && !stackTiles;
        const title = 'cmsTitle' in feature ? home.t(feature.cmsTitle, t(feature.titleKey)) : t(feature.titleKey);
        const description = 'cmsDescription' in feature ? home.t(feature.cmsDescription, t(feature.descKey)) : t(feature.descKey);
        const accent = theme.isDark ? feature.darkAccent : feature.lightAccent;
        const palette = theme.isDark ? feature.dark : feature.light;
        const artSize = feature.layout === 'wide' ? (largeText ? 64 : 92) : split ? 75 : 60;
        const innerSize = artSize * 0.68;
        const art = (
          <View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none"
            style={[styles.art, { width: artSize, height: artSize }]}>
            <View style={[styles.artHalo, {
              width: innerSize, height: innerSize, backgroundColor: accent + '16', borderColor: accent + '34',
            }]} />
            <Image source={feature.image} resizeMode="contain" resizeMethod="resize" fadeDuration={0}
              style={{ width: artSize * 0.94, height: artSize * 0.94 }} />
          </View>
        );

        return (
          <Pressable key={feature.key} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={description}
            onPress={() => onNavigate(feature.route)}
            android_ripple={{ color: theme.ripple, foreground: true }}
            style={({ pressed }) => [
              styles.card, split ? styles.split : styles.full,
              { borderColor: accent + '55', backgroundColor: palette[0] }, pressed && styles.pressed,
            ]}>
            <LinearGradient colors={palette}
              start={{ x: split ? 0.85 : 0, y: 0 }} end={{ x: split ? 0.18 : 1, y: 1 }}
              style={[styles.surface, split ? styles.tile : styles.row]}>
              {split && <View style={styles.tileArt}>{art}</View>}
              <View style={styles.copy}>
                <Text style={[styles.title, { color: theme.text, fontFamily: titleFont }]}>{title}</Text>
                <Text style={[styles.description, { color: theme.textSoft, fontFamily: bodyFont }]}>{description}</Text>
              </View>
              {!split && art}
              <View pointerEvents="none" importantForAccessibility="no-hide-descendants"
                style={[styles.arrow, split && styles.tileArrow, { backgroundColor: accent + '16', borderColor: accent + '34' }]}>
                <FeatureArrow color={accent} size={15} />
              </View>
            </LinearGradient>
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  full: { flexBasis: '100%' },
  split: { flexBasis: '46%', flexGrow: 1, minWidth: 0 },
  card: { borderRadius: radii.xl, borderWidth: 1, overflow: 'hidden' },
  pressed: { opacity: 0.86 },
  surface: { flexGrow: 1, padding: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  tile: { gap: 9, paddingTop: 10 },
  tileArt: { alignItems: 'center', paddingRight: 14 },
  copy: { flex: 1, minWidth: 0, gap: 5 },
  title: { fontSize: 17, lineHeight: 24 },
  description: { fontSize: 13, lineHeight: 19 },
  arrow: { width: 29, height: 29, borderRadius: radii.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tileArrow: { position: 'absolute', right: 10, top: 10 },
  art: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  artHalo: { position: 'absolute', borderRadius: radii.pill, borderWidth: 1 },
});
