import React, { useRef, useState } from 'react';
import { View, StyleSheet, GestureResponderEvent, StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../theme/ThemeProvider';
import { useT } from '../i18n/LanguageProvider';

interface Props {
  /** 0..1 */
  progress: number;
  onSeek?: (fraction: number) => void;
  height?: number;
  showThumb?: boolean;
  style?: StyleProp<ViewStyle>;
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));

export function Seekbar({ progress, onSeek, height = 6, showThumb = true, style }: Props) {
  const { theme } = useTheme();
  const t = useT();
  const [w, setW] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const origin = useRef(0);
  const dragging = preview !== null;
  const p = clamp(preview ?? (progress || 0));
  const enabled = !!onSeek && w > 0;
  const fractionAt = (e: GestureResponderEvent) => clamp((e.nativeEvent.pageX - origin.current) / w);

  // enlarged + gold-glowing thumb while the finger is down
  const thumbSize = dragging ? 18 : 12;
  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => enabled}
      onResponderGrant={(e) => {
        origin.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
        setPreview(fractionAt(e));
      }}
      onResponderMove={(e) => { if (enabled) setPreview(fractionAt(e)); }}
      onResponderRelease={(e) => {
        if (enabled) onSeek(fractionAt(e));
        setPreview(null);
      }}
      onResponderTerminate={() => setPreview(null)}
      accessible={enabled}
      accessibilityRole={enabled ? 'adjustable' : 'progressbar'}
      accessibilityLabel={t('player.position', 'Playback position')}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(p * 100) }}
      accessibilityActions={enabled ? [{ name: 'increment' }, { name: 'decrement' }] : undefined}
      onAccessibilityAction={(e) => { if (onSeek) onSeek(clamp(p + (e.nativeEvent.actionName === 'increment' ? 0.05 : -0.05))); }}
      style={[styles.hit, enabled && styles.interactive, style]}
    >
      <View pointerEvents="none" style={[styles.track, { height, backgroundColor: theme.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(176,115,22,0.20)' }]}>
        <LinearGradient
          colors={theme.buttonGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.fill, { width: `${p * 100}%` }]}
        />
        {showThumb && w > 0 && (
          <View
            style={[
              styles.thumb,
              {
                width: thumbSize,
                height: thumbSize,
                borderRadius: thumbSize / 2,
                marginTop: -thumbSize / 2,
                left: Math.max(0, p * w - thumbSize / 2),
                borderColor: theme.gold1,
                borderWidth: dragging ? 2 : 1,
                backgroundColor: theme.goldSoft,
              },
              dragging && { shadowColor: theme.gold1, shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 }, elevation: 6 },
            ]}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hit: { paddingVertical: 8, justifyContent: 'center' },
  interactive: { minHeight: 40 },
  track: { borderRadius: 999, justifyContent: 'center' },
  fill: { height: '100%', borderRadius: 999 },
  thumb: { position: 'absolute', top: '50%' },
});
