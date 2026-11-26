import React from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radii } from '../theme/tokens';
import { choghadiyaPalette } from '../theme/choghadiya';
import { useT, useLang } from '../i18n/LanguageProvider';

/* The flame animates in the GIF itself, so nothing here drives it — the hand-rolled SVG
   diya this replaced had to flicker its flame through a JS-driven Animated loop.
   Animated GIFs need Fresco's animated-gif decoder on Android; it is already in the
   Gradle config, so this plays rather than freezing on the first frame. */
function DiyaIcon() {
  return (
    <View style={styles.iconWrap}>
      <Image source={require('../../assets/images/diya.gif')} style={styles.diya} resizeMode="contain" />
    </View>
  );
}

export const ChoghadiyaSpecialMessage = React.memo(function ChoghadiyaSpecialMessage({
  activeName, desc, timeRange, today = true,
}: {
  activeName: string;
  desc: string;
  timeRange: string;
  /** false when showing a non-today date — switches to the web's "On this day…" copy */
  today?: boolean;
}) {
  const { theme } = useTheme();
  const t = useT();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const palette = choghadiyaPalette(theme);
  const copyStyle = [styles.p, { color: palette.textSoft, fontFamily: hi ? fonts.devanagari : fonts.inter }];
  const nameEl = (
    <Text style={{ color: palette.gold, fontFamily: hi ? fonts.devanagariBold : fonts.interBold }}>
      {activeName}{hi ? ' चौघड़िया' : ' Choghadiya'}
    </Text>
  );
  return (
    <LinearGradient colors={palette.message} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={[styles.container, { borderColor: palette.gold + '4d' }]}>
      <View style={styles.content}>
        <Text accessibilityRole="header" style={[styles.h4, { color: palette.gold, fontFamily: hi ? fonts.devanagariBold : fonts.cinzelSemi }]}>
          {t('cg.special', hi ? 'आज का विशेष संदेश' : "TODAY'S SPECIAL MESSAGE")}
        </Text>
        <Text style={copyStyle}>
          {hi
            ? <>{timeRange} {nameEl} {today ? 'है' : 'रहेगा'}। {desc}</>
            : <>{nameEl} {today ? 'runs' : 'will run'} from {timeRange}. {desc}</>}
        </Text>
      </View>
      <DiyaIcon />
    </LinearGradient>
  );
});

const styles = StyleSheet.create({
  container: {
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: 13,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  content: { flex: 1, minWidth: 0 },
  h4: { fontSize: 15, lineHeight: 22, textTransform: 'uppercase', marginBottom: 5 },
  p: { fontSize: 14, lineHeight: 22 },
  /* no solid bg — the diya art carries its own glow, and the GIF is transparent */
  iconWrap: {
    width: 54,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  diya: { width: 54, height: 54 },
});
