import React, { useEffect } from 'react';
import { Text, View, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import Animated, { Easing, interpolate, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, runOnJS, cancelAnimation, type SharedValue } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { BrandLogo } from './BrandLogo';
import { useTheme } from '../theme/ThemeProvider';
import { onboardingPalette } from '../theme/onboarding';
import { fonts } from '../theme/tokens';

const signs = Array.from('♈♉♊♋♌♍♎♏♐♑♒♓');

// One path for the engraved minute marks keeps the rotating layer lightweight.
const ticks = Array.from({ length: 120 }, (_, i) => {
  const angle = Math.PI * i / 60;
  const r = i % 5 === 0 ? 103 : 105;
  const point = (radius: number) => [120 + radius * Math.sin(angle), 120 - radius * Math.cos(angle)]
    .map(value => value.toFixed(2)).join(' ');
  return 'M' + point(r) + 'L' + point(108);
}).join(' ');

const SplashZodiac = React.memo(function SplashZodiac({ size, gold }: { size: number; gold: string }) {
  return <Svg width={size} height={size} viewBox="0 0 240 240">
    <G fill="none" stroke={gold}>
      {[76, 83, 100, 103, 110].map(radius => <Circle key={radius} cx={120} cy={120} r={radius}
        strokeWidth={radius === 110 ? 0.85 : 0.65} opacity={0.52} />)}
      <Path d={ticks} strokeWidth={0.7} opacity={0.64} />
      {signs.map((sign, i) => {
        const angle = i * Math.PI / 6;
        return <G key={sign}>
          <Path d="M120 20v17" transform={`rotate(${i * 30 + 15} 120 120)`} strokeWidth={0.75} opacity={0.58} />
          <SvgText x={120 + 91 * Math.sin(angle)} y={123.5 - 91 * Math.cos(angle)}
            textAnchor="middle" fontSize={11} fill={gold} stroke="none">{sign + '\uFE0E'}</SvgText>
        </G>;
      })}
      {[0, 90, 180, 270].map(angle => <Path key={angle} d="m120 2 2.5 3-2.5 3-2.5-3Z"
        transform={`rotate(${angle} 120 120)`} fill={gold} stroke="none" />)}
    </G>
  </Svg>;
});

const PenPath = Animated.createAnimatedComponent(Path);
const duration = 1570;
// Each continuous pen stroke starts where the preceding letter finishes.
const lettering = [
  { d: 'M34 12C30 2 11 6 12 16C13 24 33 23 29 34C25 46 3 42 6 32', length: 92 },
  { d: 'M30 36Q39 27 45 8Q48 0 43 8L32 39Q44 18 48 25Q49 27 44 35Q42 41 50 35L56 27Q56 21 59 22Q63 24 57 29Q64 23 67 25Q69 27 65 31Q77 32 78 25Q78 21 73 24Q63 31 67 37Q71 42 81 33Q93 30 93 25Q92 21 87 25Q77 35 84 38Q91 41 100 31', length: 281 },
  { d: 'M105 14Q117 -1 120 10Q120 15 114 25Q109 36 118 31Q126 26 135 9L122 40Q114 59 108 51Q104 45 126 35L133 30', length: 173 },
  { d: 'M147 26Q142 20 135 28Q126 40 135 38Q141 36 148 25L143 36Q141 41 149 35L155 27L151 38Q164 19 166 26Q166 29 161 36Q160 41 168 35Q175 29 182 12L172 35Q170 44 180 35L186 27Q185 21 190 23Q192 26 186 30Q195 23 198 25Q201 27 195 33Q192 40 200 36', length: 265 },
  { d: 'M169 23L189 21', length: 24 },
  { d: 'M216 26Q210 19 203 29Q195 40 203 38Q209 37 217 24L212 35Q210 43 226 33', length: 84 },
];

const totalLength = lettering.reduce((sum, stroke) => sum + stroke.length, 0);
const strokeStarts = lettering.map((_, index) =>
  lettering.slice(0, index).reduce((sum, stroke) => sum + stroke.length, 0));

function Stroke({ index, progress, ink }: { index: number; progress: SharedValue<number>; ink: string }) {
  const { d, length } = lettering[index];
  const start = strokeStarts[index];
  const props = useAnimatedProps(() => {
    const drawn = Math.min(length, Math.max(0, progress.value * totalLength - start));
    return { strokeDashoffset: length - drawn, opacity: drawn > 0 ? 1 : 0 };
  });
  return <PenPath d={d} fill="none" stroke={ink} strokeWidth={2.4} strokeLinecap="round"
    strokeLinejoin="round" strokeDasharray={[length, length]} animatedProps={props} />;
}

export function LaunchArtwork({ home, homeReady, finish, inkReady, inkComplete }: {
  inkReady: boolean; inkComplete: () => void;
  home?: boolean; homeReady: boolean; finish: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const { theme } = useTheme();
  const palette = onboardingPalette(theme);
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (reduced) { inkComplete(); return; }
    progress.value = withTiming(1, { duration, easing: Easing.linear }, done => {
      if (done) runOnJS(inkComplete)();
    });
    return () => cancelAnimation(progress);
  }, [progress, reduced, inkComplete]);
  useEffect(() => {
    if (home === undefined || !inkReady) return;
    if (!home || reduced) { finish(); return; }
    if (!homeReady) return;
    opacity.value = withTiming(0, { duration: 460, easing: Easing.inOut(Easing.cubic) }, done => {
      if (done) runOnJS(finish)();
    });
    return () => cancelAnimation(opacity);
  }, [home, homeReady, inkReady, reduced, finish, opacity]);
  const dissolve = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.32, 1], [0, 0.65, 1]),
    transform: [{ rotate: (-14 * (1 - progress.value) ** 2) + 'deg' }, { scale: 1 - 0.08 * (1 - progress.value) ** 2 }],
  }));
  const categoryStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.58, 1], [0, 0, 1]),
    transform: [{ translateY: (1 - progress.value) * 6 }],
  }));
  const size = Math.min(width * 0.59, height * 0.36, 238);
  const wordWidth = Math.min(width * 0.74, 282);
  return <Animated.View needsOffscreenAlphaCompositing style={[styles.page, dissolve]} accessible accessibilityLabel="Shree Yantra Astrology">
    <LinearGradient colors={palette.page} style={StyleSheet.absoluteFill} />
    <View style={[styles.emblem, { width: size, height: size }]}>
      <Animated.View renderToHardwareTextureAndroid style={[StyleSheet.absoluteFill, ringStyle]}>
        <SplashZodiac size={size} gold={theme.isDark ? '#E3BE7B' : '#AD844C'} />
      </Animated.View>
      <BrandLogo size={size * 0.54} />
    </View>
    <Svg width={wordWidth} height={wordWidth / 4} viewBox="0 0 232 58">
      {lettering.map((_, index) => <Stroke key={index} index={index} progress={progress} ink={palette.text} />)}
    </Svg>
    <Animated.View style={[styles.caption, categoryStyle]}>
      <View style={[styles.rule, { backgroundColor: palette.line }]} />
      <Text style={[styles.category, { color: palette.gold }]}>ASTROLOGY</Text>
      <View style={[styles.rule, { backgroundColor: palette.line }]} />
    </Animated.View>
  </Animated.View>;
}
const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emblem: { alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  caption: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rule: { width: 24, height: StyleSheet.hairlineWidth },
  category: { fontFamily: fonts.cinzelSemi, letterSpacing: 3, fontSize: 12 },
});
