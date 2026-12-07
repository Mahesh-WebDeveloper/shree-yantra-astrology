import React, { useCallback, useRef } from 'react';
import { View, StyleSheet, StyleProp, ViewStyle, ScrollView } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { TopBar } from './TopBar';
import { CosmicBackground } from './CosmicBackground';
import { KeyboardAwareScroll } from './KeyboardAwareScroll';

interface Props {
  title: string;
  onBack?: () => void;
  right?: React.ReactNode;
  headerActions?: React.ReactNode;
  rightLabel?: string;
  surfaceColor?: string;
  onRight?: () => void;
  children: React.ReactNode;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  /** ref to the scroll view (e.g. to auto-scroll to a new chat answer) */
  scrollRef?: any;
  onScroll?: () => void;
}

/** Stack-screen scaffold: nebula backdrop + TopBar + scrollable body. */
export function Page({ title, onBack, right, rightLabel, headerActions, surfaceColor, onRight, children, scroll = true, contentStyle, scrollRef, onScroll }: Props) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const padded = [styles.content, { paddingBottom: insets.bottom + 28 }, contentStyle];

  // Har screen focus par top se dikhe (user niyam — poore app me). Caller ka apna
  // scrollRef ho to wahi use hota hai, warna hamara.
  const innerRef = useRef<ScrollView>(null);
  const ref = scrollRef ?? innerRef;
  useFocusEffect(
    useCallback(() => {
      ref.current?.scrollTo?.({ y: 0, animated: false });
    }, [ref])
  );

  return (
    <View style={[styles.fill, { backgroundColor: surfaceColor ?? theme.bgDeep }]}>
      {!surfaceColor && <CosmicBackground />}
      <TopBar title={title} onBack={onBack} right={right} rightLabel={rightLabel} onRight={onRight} actions={headerActions} />
      {scroll ? (
        <KeyboardAwareScroll ref={ref} onScroll={onScroll} scrollEventThrottle={onScroll ? 80 : undefined} contentContainerStyle={padded} showsVerticalScrollIndicator={false}>
          {children}
        </KeyboardAwareScroll>
      ) : (
        <View style={[styles.fill, padded]}>{children}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 16 },
});
