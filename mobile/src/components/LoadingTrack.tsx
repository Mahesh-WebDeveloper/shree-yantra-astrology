import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

export function LoadingTrack({ color, trackColor, reduced }: {
  color: string; trackColor: string; reduced: boolean;
}) {
  const [width, setWidth] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;
  const segment = Math.min(112, width * 0.32);

  useEffect(() => {
    if (reduced || width === 0) return;
    progress.setValue(0);
    const animation = Animated.loop(Animated.timing(progress, {
      toValue: 1, duration: 1250, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false,
    }));
    animation.start();
    return () => animation.stop();
  }, [progress, reduced, width]);

  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants"
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: trackColor }]}>
      {reduced ? (
        <View style={[styles.rest, { backgroundColor: color }]} />
      ) : width > 0 && (
        <Animated.View style={[styles.segment, {
          width: segment, backgroundColor: color,
          transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-segment, width] }) }],
        }]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 3, overflow: 'hidden', borderRadius: 3, justifyContent: 'center' },
  segment: { height: 3, borderRadius: 3 },
  rest: { height: 3, borderRadius: 3, width: '32%', maxWidth: 112, alignSelf: 'center' },
});
