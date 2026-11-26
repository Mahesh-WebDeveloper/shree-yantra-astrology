import React from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Rect, Circle } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';

// fixed star positions — hoisted so the array isn't re-created on every render
const STARS = [
  [47, 185, 0.9], [117, 118, 0.7], [273, 68, 0.7], [359, 320, 0.75],
  [70, 506, 0.7], [250, 608, 0.55], [343, 726, 0.75], [23, 338, 0.6],
] as const;

// React.memo: this is rendered on EVERY screen. Without it, any parent re-render (loading
// state, scroll, AI updates) re-builds the whole SVG. It only re-renders when
// the theme or backdrop option changes.
export const CosmicBackground = React.memo(function CosmicBackground({ transparent = false }: { transparent?: boolean }) {
  const { theme } = useTheme();
  if (!theme.isDark) {
    return (
      <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="lg1" cx="16%" cy="4%" r="38%">
            <Stop offset="0%" stopColor="#f59e0b" stopOpacity={0.055} />
            <Stop offset="100%" stopColor="#ffffff" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="lg2" cx="88%" cy="16%" r="34%">
            <Stop offset="0%" stopColor="#111827" stopOpacity={0.028} />
            <Stop offset="100%" stopColor="#ffffff" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {!transparent && <Rect width="390" height="844" fill={theme.bgDeep} />}
        <Rect width="390" height="844" fill="url(#lg1)" />
        <Rect width="390" height="844" fill="url(#lg2)" />
      </Svg>
    );
  }

  const stars = STARS;

  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="none">
      <Defs>
        <RadialGradient id="g1" cx="12%" cy="8%" r="32%">
          <Stop offset="0%" stopColor="#e9b850" stopOpacity={0.04} />
          <Stop offset="100%" stopColor="#000000" stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="g2" cx="88%" cy="18%" r="34%">
          <Stop offset="0%" stopColor="#e9b850" stopOpacity={0.03} />
          <Stop offset="100%" stopColor="#000000" stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="g3" cx="10%" cy="90%" r="36%">
          <Stop offset="0%" stopColor="#ffd278" stopOpacity={0.025} />
          <Stop offset="100%" stopColor="#000000" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {!transparent && <Rect width="390" height="844" fill={theme.bgDeep} />}
      <Rect width="390" height="844" fill="url(#g1)" />
      <Rect width="390" height="844" fill="url(#g2)" />
      <Rect width="390" height="844" fill="url(#g3)" />
      {stars.map(([cx, cy, opacity], index) => (
        <Circle key={index} cx={cx} cy={cy} r={1} fill={index % 2 ? '#ffffff' : '#fff0c8'} opacity={opacity} />
      ))}
    </Svg>
  );
});
