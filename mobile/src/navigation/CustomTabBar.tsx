import React, { useEffect } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue, useAnimatedStyle, useReducedMotion, withSpring, withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useTheme } from '../theme/ThemeProvider';
import { useLang, useT } from '../i18n/LanguageProvider';
import { fonts } from '../theme/tokens';
import { hTap } from '../lib/haptics';
import { usePlayer } from '../audio/PlayerProvider';
import {
  HomeIcon, ChoghadiyaIcon, KundliIcon, LibraryIcon, ProfileIcon, type IconProps,
} from '../components/icons/NavIcons';

// The mini-player uses these same dimensions to dock flush above the tabs.
export const NAV_CONTENT_HEIGHT = 74;
export const NAV_TOP_RADIUS = 20;

const ICONS: Record<string, (p: IconProps) => React.ReactElement> = {
  Home: HomeIcon,
  Choghadiya: ChoghadiyaIcon,
  Kundli: KundliIcon,
  Library: LibraryIcon,
  Profile: ProfileIcon,
};

const DARK = {
  surface: '#171116', dockSurface: '#1c131c', highlight: '#f0c98b',
  selectedInk: '#362115', selectedLabel: '#f7d99e', inactive: '#d3c4c0',
  line: '#e3b372', ripple: '#f3ce9029',
};
const LIGHT = {
  surface: '#fffbf6', dockSurface: '#fff8ed', highlight: '#f5dfbd',
  selectedInk: '#603613', selectedLabel: '#633715', inactive: '#69584e',
  line: '#9d6338', ripple: '#82552f20',
};

function TabItem({
  focused, label, accessibilityLabel, testID, Icon, onPress, onLongPress, palette, hindi, reducedMotion,
}: {
  focused: boolean; label: string; accessibilityLabel: string; testID?: string;
  Icon: (p: IconProps) => React.ReactElement; onPress: () => void; onLongPress: () => void;
  palette: typeof DARK; hindi: boolean; reducedMotion: boolean;
}) {
  const focus = useSharedValue(focused ? 1 : 0);
  const press = useSharedValue(0);

  useEffect(() => {
    const next = focused ? 1 : 0;
    focus.value = reducedMotion ? next : withTiming(next, { duration: 185 });
  }, [focus, focused, reducedMotion]);

  const indicator = useAnimatedStyle(() => ({
    opacity: focus.value,
    transform: [{ scaleX: 0.72 + 0.28 * focus.value }],
  }));
  const iconMotion = useAnimatedStyle(() => ({
    transform: [
      { translateY: -2 * focus.value },
      { scale: (1 + 0.045 * focus.value) * (1 - 0.12 * press.value) },
    ],
  }));
  const iconColor = focused ? palette.selectedInk : palette.inactive;
  const labelColor = focused ? palette.selectedLabel : palette.inactive;
  const fontFamily = hindi
    ? (focused ? fonts.devanagariBold : fonts.devanagari)
    : (focused ? fonts.interBold : fonts.interSemi);

  return (
    <Pressable onPress={onPress} onLongPress={onLongPress}
      onPressIn={() => { if (!reducedMotion) press.value = withTiming(1, { duration: 75 }); }}
      onPressOut={() => { press.value = reducedMotion ? 0 : withSpring(0, { stiffness: 265, damping: 19 }); }}
      android_ripple={{ color: palette.ripple, foreground: true }}
      accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={accessibilityLabel}
      testID={testID} style={styles.item}>
      <View style={styles.iconZone} importantForAccessibility="no-hide-descendants">
        <Animated.View pointerEvents="none"
          style={[styles.indicator, { backgroundColor: palette.highlight }, indicator]}>
          <LinearGradient colors={['#ffffff55', '#ffffff12', '#ffffff00']}
            start={{ x: 0.2, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View style={iconMotion}>
          <Icon color={iconColor} size={24} fillOpacity={focused ? 0.19 : 0} />
        </Animated.View>
      </View>
      <Text numberOfLines={2} maxFontSizeMultiplier={1.35} style={[styles.label, { color: labelColor, fontFamily }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function CustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { lang } = useLang();
  const t = useT();
  const reducedMotion = useReducedMotion();
  const { track } = usePlayer();
  const docked = !!track;
  const palette = theme.isDark ? DARK : LIGHT;
  const dock = useSharedValue(docked ? 1 : 0);

  useEffect(() => {
    const next = docked ? 1 : 0;
    dock.value = reducedMotion ? next : withTiming(next, { duration: 160 });
  }, [dock, docked, reducedMotion]);

  const cornerStyle = useAnimatedStyle(() => ({
    borderTopLeftRadius: NAV_TOP_RADIUS * (1 - dock.value),
    borderTopRightRadius: NAV_TOP_RADIUS * (1 - dock.value),
  }));
  const edgeStyle = useAnimatedStyle(() => ({ opacity: 1 - dock.value }));

  return (
    <Animated.View style={[
      styles.host, {
        backgroundColor: docked ? palette.dockSurface : palette.surface,
        paddingBottom: insets.bottom,
      }, cornerStyle,
    ]}>
      <Animated.View style={[styles.edge, edgeStyle]} pointerEvents="none">
        <LinearGradient colors={[palette.line + '00', palette.line + 'A6', palette.line + '00']}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.edgeLine} />
      </Animated.View>
      <View style={[styles.row, { paddingLeft: 5 + insets.left, paddingRight: 5 + insets.right }]} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const { options } = descriptors[route.key];
          const label = typeof options.tabBarLabel === 'string'
            ? options.tabBarLabel : t(`tab.${route.name.toLowerCase()}`, options.title || route.name);

          return (
            <TabItem key={route.key} focused={focused} label={label}
              accessibilityLabel={options.tabBarAccessibilityLabel || label} testID={options.tabBarButtonTestID}
              Icon={ICONS[route.name] ?? HomeIcon} palette={palette} hindi={lang === 'hi'} reducedMotion={reducedMotion}
              onPress={() => {
                hTap();
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
              }}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    shadowColor: '#2b1817', shadowOpacity: 0.24, shadowRadius: 13,
    shadowOffset: { width: 0, height: -4 }, elevation: 9,
  },
  row: { flexDirection: 'row', height: NAV_CONTENT_HEIGHT, paddingTop: 3, paddingBottom: 2 },
  edge: { position: 'absolute', top: 0, left: 14, right: 14 },
  edgeLine: { height: 1.2 },
  item: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 14, overflow: 'hidden' },
  iconZone: { width: 46, height: 31, alignItems: 'center', justifyContent: 'center' },
  indicator: { position: 'absolute', width: 46, height: 29, borderRadius: 15, top: 0, overflow: 'hidden' },
  label: { fontSize: 10, lineHeight: 13, textAlign: 'center', paddingHorizontal: 2, alignSelf: 'stretch' },
});
