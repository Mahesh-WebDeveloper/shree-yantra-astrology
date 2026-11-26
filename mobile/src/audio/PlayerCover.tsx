import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

export function PlayerCover({ uri, size, compact = false, fallback }: {
  uri?: string;
  size: number;
  compact?: boolean;
  fallback: React.ReactNode;
}) {
  const { theme } = useTheme();
  const [failedUri, setFailedUri] = useState<string>();
  if (!uri || failedUri === uri) return <>{fallback}</>;

  return (
    <View accessible={false}
      style={[styles.frame, {
        width: size,
        height: size,
        borderRadius: compact ? 10 : 26,
        borderColor: theme.cardBorder,
        backgroundColor: theme.cardBg2,
      }]}>
      <Image key={uri} source={{ uri }} resizeMode="cover" resizeMethod="resize" fadeDuration={0}
        style={StyleSheet.absoluteFillObject} onError={() => setFailedUri(uri)} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderWidth: 1, overflow: 'hidden' },
});
