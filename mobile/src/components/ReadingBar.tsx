import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Theme, fonts } from '../theme/tokens';
import { ReadingScale, READING_SCALES } from '../hooks/useReadingPrefs';
import { hSelect } from '../lib/haptics';

export function ReadingBar({ scale, stepScale, theme, lang }: {
  scale: ReadingScale;
  stepScale: (direction: 1 | -1) => void;
  theme: Theme;
  lang: string;
}) {
  const hi = lang === 'hi';
  const index = READING_SCALES.indexOf(scale);
  return (
    <View style={styles.bar}>
      <Text style={[styles.label, { color: theme.textMuted }]}>{hi ? 'अक्षरों का आकार' : 'Text size'}</Text>
      {([-1, 1] as const).map(direction => {
        const disabled = READING_SCALES[index + direction] === undefined;
        const description = direction < 0
          ? (hi ? 'अक्षर छोटे करें' : 'Decrease text size')
          : (hi ? 'अक्षर बड़े करें' : 'Increase text size');
        return (
          <Pressable key={direction} disabled={disabled} accessibilityRole="button"
            accessibilityLabel={description} accessibilityState={{ disabled }}
            onPress={() => { hSelect(); stepScale(direction); }} style={[styles.button, {
              borderColor: theme.cardBorder, backgroundColor: theme.cardBg,
              opacity: disabled ? 0.4 : 1,
            }]}>
            <Text style={[styles.control, { color: theme.goldText }]}>{direction < 0 ? 'A−' : 'A+'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 6 },
  label: { fontFamily: fonts.interSemi, fontSize: 12, marginEnd: 2, flexShrink: 1 },
  button: { minWidth: 44, minHeight: 44, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  control: { fontFamily: fonts.interSemi, fontSize: 13 },
});
