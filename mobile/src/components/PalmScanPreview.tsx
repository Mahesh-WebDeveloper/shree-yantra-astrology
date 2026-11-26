import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

const Trace = Animated.createAnimatedComponent(Path);
export type ScanPhoto = { uri: string; width: number; height: number };
type Size = { width: number; height: number };
export function PalmScanPreview({ photo, frame, hand, scanning, reduceMotion, label }: {
  photo: ScanPhoto;
  frame: Size;
  hand?: 'left'|'right';
  scanning?: boolean;
  reduceMotion: boolean;
  label: string;
}) {
  const arrival = useRef(new Animated.Value(1)).current;
  const scan = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    arrival.setValue(reduceMotion ? 1 : 0);
    if (reduceMotion) return;
    const reveal = Animated.timing(arrival, {
      toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false,
    });
    reveal.start();
    return () => reveal.stop();
  }, [photo.uri, arrival, reduceMotion]);
  useEffect(() => {
    scan.setValue(0);
    if (!scanning || reduceMotion) return;
    const sweep = Animated.loop(Animated.timing(scan, {
      toValue: 1, duration: 2050, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false,
    }));
    sweep.start();
    return () => sweep.stop();
  }, [scan, scanning, reduceMotion]);

  const trace = useRef(new Animated.Value(145)).current;
  useEffect(() => {
    if (!scanning || reduceMotion) return;
    trace.setValue(145);
    const draw = Animated.loop(Animated.timing(trace, { toValue: 0, duration: 2600, useNativeDriver: false, isInteraction: false }));
    draw.start();
    return () => draw.stop();
  }, [scanning, reduceMotion, trace]);
  const scale = Math.min(Math.max(0, frame.width - 8) / photo.width, Math.max(0, frame.height - 8) / photo.height);
  const width = photo.width * scale;
  const height = photo.height * scale;
  if (!width || !height) return null;

  return (
    <Animated.View style={[styles.canvas, {
      width, height,
      opacity: arrival.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
      transform: [{ scale: arrival.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }],
    }]}>
      <Image source={{ uri: photo.uri }} style={styles.image} resizeMode="contain" accessibilityLabel={label} />
      {scanning && hand && !reduceMotion && <Svg width={width} height={height} viewBox="0 0 180 240" style={StyleSheet.absoluteFill} pointerEvents="none">
        <G transform={hand === 'right' ? 'translate(180 0) scale(-1 1)' : undefined}>
        {['M50 125 Q90 136 102 204', 'M52 119 Q94 120 137 154', 'M64 103 Q103 119 143 111'].map(d =>
          <Trace key={d} d={d} fill="none" stroke="#ffdc82" strokeOpacity={0.7} strokeWidth={1.4} strokeDasharray="145 145" strokeDashoffset={trace} />)}
        </G>
      </Svg>}
      {scanning && !reduceMotion && (
        <Animated.View pointerEvents="none" style={[styles.sweep, {
          opacity: scan.interpolate({ inputRange: [0, 0.14, 0.82, 1], outputRange: [0, 0.9, 0.9, 0] }),
          transform: [{ translateY: scan.interpolate({ inputRange: [0, 1], outputRange: [-34, height] }) }],
        }]}>
          <Svg width={width} height={37}>
            <Defs>
              <LinearGradient id="sweep" x1="0" y1="0" x2="0" y2="100%">
                <Stop offset="0" stopColor="#f6ce6b" stopOpacity={0} />
                <Stop offset="0.97" stopColor="#ffd68a" stopOpacity={0.4} />
              </LinearGradient>
            </Defs>
            <Rect width={width} height={35} fill="url(#sweep)" />
            <Rect width={width} height={2} y={35} fill="#fff1bd" />
          </Svg>
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  canvas: { borderRadius: 7, overflow: 'hidden', backgroundColor: '#160e14' },
  image: { position: 'absolute', width: '100%', height: '100%' },
  sweep: { position: 'absolute', left: 0, top: 0 },
});
