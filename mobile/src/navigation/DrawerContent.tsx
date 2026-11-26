import { BrandLogo } from '../components/BrandLogo';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { GestureDetector, type NativeGesture } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { useDialog } from '../components/DialogProvider';
import { GradientText } from '../components/GradientText';
import {
  BellIcon, ChoghadiyaIcon, HomeIcon, KundliIcon, LibraryIcon, ProfileIcon, StarIcon,
} from '../components/icons/NavIcons';
import { ServiceIcon, type ServiceIconName } from '../components/icons/ServiceIcons';
import { useBranding } from '../context/AppConfigProvider';
import { useLang } from '../i18n/LanguageProvider';
import { logoutServer, type AuthUser } from '../lib/api';
import { clearAuth, getStoredUser, hasPremiumAccess } from '../lib/auth';
import { hSelect, hTap } from '../lib/haptics';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radii, type ThemeName } from '../theme/tokens';
import { currentRouteName, navTo, resetTo } from './navigationRef';

const TAB_ICONS = {
  home: HomeIcon, clock: ChoghadiyaIcon, chart: KundliIcon, library: LibraryIcon,
  profile: ProfileIcon, bell: BellIcon, star: StarIcon,
};

const GLYPHS = {
  close: 'm6 6 12 12M18 6 6 18',
  next: 'm10 7 5 5-5 5',
  sun: 'M12 4V2m0 20v-2M4 12H2m20 0h-2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  moon: 'M20.5 13.2A8.2 8.2 0 1 1 10.8 3.5a6.4 6.4 0 0 0 9.7 9.7Z',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z M9 9a3 3 0 1 1 4.2 2.7c-.8.4-1.2 1-1.2 2.3m0 3h.01',
  logout: 'M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4m-1-8h11m-4-4 4 4-4 4',
} as const;

function Glyph({ name, color, size = 18 }: { name: keyof typeof GLYPHS; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d={GLYPHS[name]} stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

type NavEntry = { key: string; route: string; icon: keyof typeof TAB_ICONS | ServiceIconName | 'help' | 'logout'; tab?: boolean; english?: string };
type NavGroup = { heading: string; items: NavEntry[] };

const GROUPS: NavGroup[] = [
  {
    heading: 'drawer.explore',
    items: [
      { key: 'nav.home', route: 'Home', icon: 'home', tab: true },
      { key: 'nav.dailyPrediction', route: 'DailyPrediction', icon: 'star' },
      { key: 'nav.panchang', route: 'Panchang', icon: 'calendar' },
      { key: 'nav.choghadiya', route: 'Choghadiya', icon: 'clock', tab: true },
      { key: 'nav.aiAstrologer', route: 'AiAstrologer', icon: 'orbit' },
      { key: 'nav.library', route: 'Library', icon: 'library', tab: true, english: 'Divine Library' },
      { key: 'nav.predictions', route: 'Predictions', icon: 'zodiac' },
    ],
  },
  {
    heading: 'drawer.tools',
    items: [
      { key: 'nav.kundli', route: 'Kundli', icon: 'chart', tab: true, english: 'Kundli / Birth Chart' },
      { key: 'nav.janamPatri', route: 'JanamPatri', icon: 'scroll', english: 'Janam Patri + Naamkaran' },
      { key: 'brihat.title', route: 'BrihatKundli', icon: 'book' },
      { key: 'nav.babyNames', route: 'BabyNames', icon: 'name' },
      { key: 'nav.numerology', route: 'Numerology', icon: 'gem', english: 'Numerology · Ank Jyotish' },
      { key: 'nav.palmReading', route: 'PalmReading', icon: 'palm' },
      { key: 'nav.vastu', route: 'Vastu', icon: 'vastu' },
    ],
  },
  {
    heading: 'profile.account',
    items: [
      { key: 'nav.profile', route: 'Profile', icon: 'profile', tab: true },
      { key: 'nav.notifications', route: 'Notifications', icon: 'bell' },
      { key: 'nav.help', route: 'Help', icon: 'help' },
      { key: 'common.logout', route: 'PhoneAuth', icon: 'logout' },
    ],
  },
];

const DARK = {
  surface: '#171016', panel: '#211720', accent: '#edc98b', line: '#674832',
  icon: '#2d2029', selected: '#f0cb8e', selectedInk: '#382316', quiet: '#b9a7a5', danger: '#f6a6aa',
};
const LIGHT = {
  surface: '#fff9f1', panel: '#fffdf8', accent: '#805020', line: '#e8d4bb',
  icon: '#f9edde', selected: '#f4d9ae', selectedInk: '#603612', quiet: '#6a5549', danger: '#a12e43',
};

type Palette = typeof DARK;
type Language = 'en' | 'hi';


function SectionReveal({ progress, index, reducedMotion, children }: {
  progress: SharedValue<number>; index: number; reducedMotion: boolean; children: React.ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    const start = 0.12 + index * 0.08;
    const reveal = interpolate(progress.value, [start, start + 0.55], [0, 1], Extrapolation.CLAMP);
    return { opacity: 0.35 + reveal * 0.65, transform: [{ translateX: -12 * (1 - reveal) }] };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
}

function DrawerIcon({ name, color }: { name: NavEntry['icon']; color: string }) {
  const Icon = TAB_ICONS[name as keyof typeof TAB_ICONS];
  if (Icon) return <Icon color={color} size={20} fillOpacity={0} />;
  if (name === 'help' || name === 'logout') return <Glyph name={name} color={color} size={20} />;
  return <ServiceIcon name={name as ServiceIconName} color={color} size={20} />;
}

const NavRow = React.memo(function NavRow({ item, label, active, palette, textColor, fontFamily, onGo, reducedMotion }: {
  item: NavEntry; label: string; active: boolean; palette: Palette; textColor: string; fontFamily: string;
  onGo: (item: NavEntry) => void; reducedMotion: boolean;
}) {
  const press = useSharedValue(0);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 - press.value * 0.1 }] }));
  const iconColor = item.icon === 'logout' ? palette.danger : active ? palette.selectedInk : palette.accent;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} aria-selected={active}
      onPress={() => onGo(item)}
      onPressIn={() => { if (!reducedMotion) press.value = withTiming(1, { duration: 80 }); }}
      onPressOut={() => { press.value = reducedMotion ? 0 : withSpring(0, { damping: 16, stiffness: 255 }); }}
      style={styles.navRow}>
      <View style={[styles.activeEdge, { backgroundColor: active ? palette.accent : 'transparent' }]} />
      <Animated.View style={[
        styles.navIcon, { backgroundColor: active ? palette.selected : palette.icon }, iconStyle,
      ]} importantForAccessibility="no-hide-descendants">
        <DrawerIcon name={item.icon} color={iconColor} />
      </Animated.View>
      <Text style={[styles.navLabel, { color: item.icon === 'logout' ? palette.danger : textColor, fontFamily }]}>
        {label}
      </Text>
      <Glyph name="next" color={palette.quiet} size={15} />
    </Pressable>
  );
});

function PreferenceOption({ label, icon, fontFamily, selected, palette, ripple, onPress }: {
  label: string; icon?: 'sun' | 'moon'; fontFamily: string; selected: boolean; palette: Palette;
  ripple: string; onPress: () => void;
}) {
  const color = selected ? palette.selectedInk : palette.quiet;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} aria-selected={selected}
      android_ripple={{ color: ripple, foreground: true }} onPress={onPress}
      style={[styles.option, { backgroundColor: selected ? palette.selected : palette.icon }]}>
      {icon && <Glyph name={icon} color={color} size={15} />}
      <Text style={[styles.optionLabel, { color, fontFamily }]}>{label}</Text>
    </Pressable>
  );
}

export function DrawerContent({ close, progress, scrollGesture, reducedMotion }: {
  close: (after?: () => void) => void; progress: SharedValue<number>;
  scrollGesture: NativeGesture; reducedMotion: boolean;
}) {
  const { theme, name, setTheme } = useTheme();
  const { lang, setLang, t } = useLang();
  const dialog = useDialog();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const brand = useBranding();
  const [user, setUser] = useState<AuthUser | null>(null);
  useEffect(() => {
    let active = true;
    getStoredUser().then((value) => { if (active) setUser(value); }).catch(() => {});
    return () => { active = false; };
  }, []);

  const [pendingLang, setPendingLang] = useState<Language | null>(null);
  const [pendingTheme, setPendingTheme] = useState<ThemeName | null>(null);
  useEffect(() => { if (pendingLang === lang) setPendingLang(null); }, [lang, pendingLang]);
  useEffect(() => { if (pendingTheme === name) setPendingTheme(null); }, [name, pendingTheme]);

  // Paint the chip before the app-wide context changes.
  const chooseLang = (choice: Language) => {
    hSelect();
    setPendingLang(choice);
    requestAnimationFrame(() => requestAnimationFrame(() => setLang(choice)));
  };
  const chooseTheme = (choice: ThemeName) => {
    hSelect();
    setPendingTheme(choice);
    requestAnimationFrame(() => requestAnimationFrame(() => setTheme(choice)));
  };

  const goRef = useRef<(item: NavEntry) => void>(() => {});
  goRef.current = (item) => {
    hTap();
    if (item.icon === 'logout') {
      close(() => dialog(t('drawer.logoutTitle'), t('drawer.logoutMessage'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.logout'), style: 'destructive', onPress: () => {
          logoutServer().catch(() => {});
          clearAuth();
          resetTo('PhoneAuth');
        } },
      ]));
      return;
    }
    close(() => {
      if (item.tab) navTo('Main', { screen: item.route });
      else navTo(item.route);
    });
  };
  const onGo = useCallback((item: NavEntry) => goRef.current(item), []);

  const palette = theme.isDark ? DARK : LIGHT;
  const hi = lang === 'hi';
  const fontFamily = hi ? fonts.devanagari : fonts.interSemi;
  const current = currentRouteName() ?? 'Home';
  const firstName = user?.name?.trim().split(/\s+/)[0] || '';
  const stacked = width < 300 || fontScale > 1.25;
  const preferenceRow = [styles.preferenceRow, stacked && styles.preferenceStacked];
  const settingLabel = [styles.settingLabel, !stacked && styles.settingLabelInline, { color: palette.quiet, fontFamily }];

  return (
    <View style={[styles.panel, { backgroundColor: palette.surface, borderRightColor: palette.line }]}>
      <View style={[styles.hero, { paddingTop: insets.top + 13, paddingLeft: insets.left + 15 }]}>
        <LinearGradient colors={theme.isDark ? ['#35211e', '#23151e', palette.surface] : ['#f6e1c5', '#fdf1e4', palette.surface]}
          start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <View pointerEvents="none" style={styles.orbit} importantForAccessibility="no-hide-descendants">
          <Svg width={170} height={170} viewBox="0 0 170 170" fill="none">
            <Circle cx={85} cy={85} r={83} stroke={palette.accent} strokeOpacity={0.23} />
            <Circle cx={85} cy={85} r={68} stroke={palette.accent} strokeOpacity={0.19} strokeDasharray="2 5" />
            <Circle cx={85} cy={85} r={53} stroke={palette.accent} strokeOpacity={0.15} />
            <Circle cx={125} cy={142} r={2.5} fill={palette.accent} opacity={0.62} />
          </Svg>
        </View>
        <View style={styles.brandRow}>
          <BrandLogo size={48} />
          <View style={styles.brandCopy} accessibilityRole="header">
            <GradientText style={styles.title} numberOfLines={2}
              colors={theme.isDark ? ['#fff2c6', '#f2cc89', '#dfaa60'] : ['#46291a', '#654127', '#805020']}>
              {(brand.appName || 'Shree Yantra').toUpperCase()}
            </GradientText>
            <Text numberOfLines={2} style={[styles.tagline, { color: palette.accent }]}>{(brand.tagline || 'Astrology').toUpperCase()}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('drawer.close')} hitSlop={3}
            onPress={() => { hTap(); close(); }} android_ripple={{ color: theme.ripple, foreground: true }}
            style={[styles.close, { backgroundColor: palette.panel, borderColor: palette.line }]}>
            <Glyph name="close" color={palette.accent} size={21} />
          </Pressable>
        </View>
        <View style={styles.greetingRow}>
          <Text style={[styles.greeting, { color: theme.text, fontFamily: hi ? fonts.devanagariBold : fonts.playfairBold }]}>
            {t('drawer.namaste')}{firstName ? ', ' + firstName : ''}
          </Text>
          {hasPremiumAccess(user) && (
            <View style={[styles.member, { borderColor: palette.line, backgroundColor: palette.icon }]}>
              <Text style={[styles.memberText, { color: palette.accent, fontFamily }]}>{t('drawer.member')}</Text>
            </View>
          )}
        </View>
      </View>

      <GestureDetector gesture={scrollGesture}>
        <ScrollView showsVerticalScrollIndicator={false} overScrollMode="never" style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, { paddingLeft: insets.left + 15, paddingBottom: insets.bottom + 16 }]}>
          <SectionReveal progress={progress} index={0} reducedMotion={reducedMotion}>
            <View style={[styles.preferences, { borderColor: palette.line, backgroundColor: palette.panel }]}>
              <View style={preferenceRow}>
                <Text style={settingLabel}>{t('drawer.language')}</Text>
                <View style={styles.options}>
                  <PreferenceOption label="English" fontFamily={fonts.interSemi} selected={(pendingLang ?? lang) === 'en'}
                    palette={palette} ripple={theme.ripple} onPress={() => chooseLang('en')} />
                  <PreferenceOption label="हिंदी" fontFamily={fonts.devanagariBold} selected={(pendingLang ?? lang) === 'hi'}
                    palette={palette} ripple={theme.ripple} onPress={() => chooseLang('hi')} />
                </View>
              </View>
              <View style={preferenceRow}>
                <Text style={settingLabel}>{t('drawer.theme')}</Text>
                <View style={styles.options}>
                  <PreferenceOption label={t('drawer.light')} icon="sun" fontFamily={fontFamily} selected={(pendingTheme ?? name) === 'light'}
                    palette={palette} ripple={theme.ripple} onPress={() => chooseTheme('light')} />
                  <PreferenceOption label={t('drawer.dark')} icon="moon" fontFamily={fontFamily} selected={(pendingTheme ?? name) === 'dark'}
                    palette={palette} ripple={theme.ripple} onPress={() => chooseTheme('dark')} />
                </View>
              </View>
            </View>
          </SectionReveal>

          {GROUPS.map((group, index) => (
            <SectionReveal key={group.heading} progress={progress} index={index + 1} reducedMotion={reducedMotion}>
              <View style={styles.groupHeading}>
                <Text accessibilityRole="header" style={[styles.groupLabel, { color: palette.accent, fontFamily }]}>
                  {t(group.heading)}
                </Text>
                <View style={[styles.rule, { backgroundColor: palette.line }]} />
              </View>
              <View style={[styles.group, { borderColor: palette.line, backgroundColor: palette.panel }]}>
                {group.items.map((item) => (
                  <NavRow key={item.route} item={item} label={(!hi && item.english) || t(item.key)}
                    active={current === item.route} palette={palette} textColor={theme.text} fontFamily={fontFamily}
                    onGo={onGo} reducedMotion={reducedMotion} />
                ))}
              </View>
            </SectionReveal>
          ))}
        </ScrollView>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, borderTopRightRadius: 26, borderBottomRightRadius: 26, borderRightWidth: 1, overflow: 'hidden' },
  hero: { paddingHorizontal: 15, paddingBottom: 12, gap: 13, overflow: 'hidden' },
  orbit: { position: 'absolute', top: -86, right: -30 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandCopy: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, lineHeight: 19, letterSpacing: 1.1, fontFamily: fonts.cinzel },
  tagline: { fontSize: 9, lineHeight: 13, letterSpacing: 2.2, fontFamily: fonts.interSemi, marginTop: 2 },
  close: { width: 44, height: 44, borderRadius: 15, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  greetingRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  greeting: { fontSize: 22, lineHeight: 28, flexShrink: 1 },
  member: { borderWidth: 1, borderRadius: radii.pill, paddingHorizontal: 8, paddingVertical: 2 },
  memberText: { fontSize: 10, lineHeight: 15 },
  scroll: { flex: 1 },
  scrollContent: { paddingTop: 4, paddingRight: 15 },
  preferences: { borderRadius: 16, borderWidth: 1, padding: 8, gap: 7 },
  preferenceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  preferenceStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 5 },
  settingLabel: { fontSize: 11.5, lineHeight: 17, paddingLeft: 3 },
  settingLabelInline: { width: 62 },
  options: { flex: 1, flexDirection: 'row', gap: 6 },
  option: {
    flex: 1, minWidth: 0, minHeight: 44, borderRadius: 11, overflow: 'hidden',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4, paddingVertical: 4,
  },
  optionLabel: { flexShrink: 1, textAlign: 'center', fontSize: 12, lineHeight: 17 },
  groupHeading: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 16, marginBottom: 7, paddingHorizontal: 3 },
  groupLabel: { fontSize: 12, lineHeight: 18 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  group: { borderRadius: 17, borderWidth: 1, paddingVertical: 4 },
  navRow: { minHeight: 50, paddingVertical: 6, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 9 },
  activeEdge: { width: 3, height: 21, borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  navIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  navLabel: { flex: 1, minWidth: 0, fontSize: 13.5, lineHeight: 19 },
});
