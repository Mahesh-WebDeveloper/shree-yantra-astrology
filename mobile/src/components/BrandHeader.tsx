import { BrandLogo } from './BrandLogo';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBranding } from '../context/AppConfigProvider';
import { useT } from '../i18n/LanguageProvider';
import { useUnreadCount } from '../lib/notificationStore';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';
import { GradientText } from './GradientText';
import { PressableScale } from './PressableScale';
import { MenuIcon, BellIcon } from './icons/NavIcons';

interface Props {
  onMenu?: () => void;
  onBell?: () => void;
  badge?: number;
  showEmblem?: boolean;
}

function HeaderAction({ onPress, label, accent, ripple, reducedMotion, children }: {
  onPress?: () => void; label: string; accent: string; ripple: string; reducedMotion: boolean; children: React.ReactNode;
}) {
  if (!onPress) return <View style={styles.action} />;

  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      hitSlop={3} ripple={ripple} rippleBorderless scaleTo={reducedMotion ? 1 : 0.92} style={styles.action}>
      <View style={[styles.actionFace, { backgroundColor: accent + '13', borderColor: accent + '38' }]}
        importantForAccessibility="no-hide-descendants">
        {children}
      </View>
    </PressableScale>
  );
}

export function BrandHeader({ onMenu, onBell, badge, showEmblem = true }: Props) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const t = useT();
  const brand = useBranding();
  const liveUnread = useUnreadCount();
  const count = badge ?? liveUnread;
  const dark = theme.isDark;
  const base = dark ? '#110d12' : '#fffdf9';
  const accent = dark ? '#f1cd8f' : '#784420';
  const surface: [string, string] = dark ? [base, '#1b1316'] : [base, '#fcf2e6'];
  const wordmark: [string, string, string] = dark
    ? ['#fff2c5', '#f1d08d', '#dca763'] : ['#4a2b1b', '#653c25', '#794b2a'];
  const name = brand.appName || 'Shree Yantra';
  const tagline = brand.tagline || 'Astrology';
  const notifications = t('nav.notifications', 'Notifications');
  const bellLabel = count > 0 ? `${notifications}, ${count} ${t('notif.unread', 'unread')}` : notifications;

  return (
    <View style={[styles.bar, { paddingTop: insets.top, backgroundColor: base, shadowColor: '#2b1716' }]}>
      <LinearGradient colors={surface} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
        style={[styles.row, {
          paddingLeft: 13 + insets.left, paddingRight: 13 + insets.right,
          borderBottomColor: accent + '30',
        }]}>
        <HeaderAction onPress={onMenu} label={t('nav.openMenu', 'Open menu')} accent={accent} ripple={theme.ripple}
          reducedMotion={reducedMotion}>
          <MenuIcon color={accent} size={22} />
        </HeaderAction>
        <View style={styles.brand} accessible accessibilityLabel={`${name}, ${tagline}`}>
          {showEmblem && (
            <View style={styles.emblem} importantForAccessibility="no-hide-descendants">
              <BrandLogo size={32} />
            </View>
          )}
          <View style={styles.brandCopy}>
            <GradientText colors={wordmark} numberOfLines={1} style={styles.word}>{name.toUpperCase()}</GradientText>
            <Text numberOfLines={1} style={[styles.tagline, { color: accent }]}>{tagline.toUpperCase()}</Text>
          </View>
        </View>
        <HeaderAction onPress={onBell} label={bellLabel} accent={accent} ripple={theme.ripple} reducedMotion={reducedMotion}>
          <BellIcon color={accent} size={21} />
          {count > 0 && (
            <View style={[styles.badge, { borderColor: surface[1], backgroundColor: dark ? '#9e3b49' : '#a12943' }]}>
              <Text allowFontScaling={false} style={styles.badgeText}>{count > 99 ? '99+' : count}</Text>
            </View>
          )}
        </HeaderAction>
        <LinearGradient colors={[accent + '00', accent + '8A', accent + '00']}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} pointerEvents="none" style={styles.hairline} />
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderBottomLeftRadius: 19, borderBottomRightRadius: 19,
    elevation: 6, shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 4 },
  },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4, paddingBottom: 8, borderBottomWidth: 1,
    borderBottomLeftRadius: 19, borderBottomRightRadius: 19,
  },
  action: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  actionFace: { width: 42, height: 42, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  brand: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  emblem: { flexShrink: 0 },
  brandCopy: { flexShrink: 1, minWidth: 0, alignItems: 'stretch' },
  word: { fontFamily: fonts.cinzel, fontSize: 16, letterSpacing: 1.6, textAlign: 'center' },
  tagline: { fontFamily: fonts.interSemi, fontSize: 8.5, letterSpacing: 2.5, textAlign: 'center', marginTop: 1 },
  hairline: { position: 'absolute', bottom: 0, left: '21%', right: '21%', height: 1 },
  badge: {
    position: 'absolute', top: -4, right: -5, minWidth: 18, minHeight: 18, borderRadius: 9,
    borderWidth: 1.5, paddingHorizontal: 3, justifyContent: 'center', alignItems: 'center',
  },
  badgeText: { color: '#fff', fontFamily: fonts.interBold, fontSize: 9, lineHeight: 13 },
});
