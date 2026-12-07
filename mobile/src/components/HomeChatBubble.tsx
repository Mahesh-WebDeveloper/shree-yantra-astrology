import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useLang } from '../i18n/LanguageProvider';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';
import { PressableScale } from './PressableScale';

const gold = ['#ffedbf', '#e7b34d', '#c58426'] as const;

export function HomeChatBubble({ bottom, onPress }: { bottom: number; onPress: () => void }) {
  const { lang } = useLang();
  const { theme } = useTheme();
  const hi = lang === 'hi';

  return (
    <View style={[styles.position, { bottom }]}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={hi ? 'ज्योतिषी से पूछें' : 'Ask the astrologer'}
        testID="home-chat-bubble"
        ripple={null}
        scaleTo={0.96}
        style={[styles.shadow, { shadowColor: theme.isDark ? '#ab701c' : '#573619' }]}
        onPress={onPress}
      >
        <LinearGradient colors={gold} start={{ x: 0.1, y: 0 }} end={{ x: 1, y: 1 }} style={styles.pill}>
          <View style={styles.icon}>
            <MaterialCommunityIcons name="chat-processing-outline" size={19} color="#ffe8af" importantForAccessibility="no" />
          </View>
          <Text style={[styles.label, { fontFamily: hi ? fonts.devanagariBold : fonts.interSemi }]}>
            {hi ? 'पूछें' : 'Ask'}
          </Text>
        </LinearGradient>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  position: { position: 'absolute', right: 16, zIndex: 10 },
  shadow: {
    borderRadius: 28, backgroundColor: '#ddaa4f',
    elevation: 7, shadowOpacity: 0.28, shadowRadius: 11, shadowOffset: { width: 0, height: 4 },
  },
  pill: {
    minHeight: 49, borderRadius: 28, flexDirection: 'row', alignItems: 'center',
    gap: 8, paddingStart: 7, paddingEnd: 15, paddingVertical: 6,
    borderWidth: StyleSheet.hairlineWidth, borderColor: '#fff0c7',
  },
  icon: {
    width: 33, height: 33, borderRadius: 17, backgroundColor: '#3e2915',
    alignItems: 'center', justifyContent: 'center',
  },
  label: { fontSize: 14, color: '#2c1c0c' },
});
