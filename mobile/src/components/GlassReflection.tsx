import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';

export const GlassReflection = React.memo(function GlassReflection({ accent, dark }: {
  accent: string; dark: boolean;
}) {
  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={styles.reflection}>
      <Svg width="100%" height="100%" viewBox="0 0 360 58" preserveAspectRatio="none">
        <Defs>
          <SvgGradient id="reflection" x1="0%" y1="0%" x2="85%" y2="100%">
            <Stop offset="0" stopColor={accent} stopOpacity={dark ? 0.16 : 0.09} />
            <Stop offset="0.6" stopColor={accent} stopOpacity={0.04} />
            <Stop offset="1" stopColor={accent} stopOpacity={0} />
          </SvgGradient>
        </Defs>
        <Path d="M0 0H360V7C267 3 174 8 92 31C52 42 21 49 0 50Z" fill="url(#reflection)" />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  reflection: { position: 'absolute', top: 0, left: 0, right: 0, height: 58 },
});
