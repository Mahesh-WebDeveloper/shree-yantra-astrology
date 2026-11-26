import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, Easing, runOnJS, runOnUI, useAnimatedStyle, useReducedMotion, useSharedValue,
  withSpring, withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeProvider';
import { DrawerContent } from './DrawerContent';

const OPEN_SPRING = { damping: 25, stiffness: 265, mass: 0.85, overshootClamping: true } as const;

let openFn: (() => void) | null = null;
export function openAppDrawer() { openFn?.(); }

export function AppDrawerHost() {
  const { width } = useWindowDimensions();
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const drawerWidth = Math.min(356, width - 28);
  const [mounted, setMounted] = useState(false);
  const visible = useRef(false);
  const closeRequest = useRef<{ after?: () => void } | null>(null);
  const progress = useSharedValue(0);
  const closing = useSharedValue(false);
  const dragging = useSharedValue(false);
  const startProgress = useSharedValue(0);
  const startX = useSharedValue(0);
  const scrollGesture = useMemo(() => Gesture.Native(), []);

  const finishClose = useCallback(() => {
    if (!visible.current) return;
    visible.current = false;
    const after = closeRequest.current?.after;
    closeRequest.current = null;
    setMounted(false);
    if (after) requestAnimationFrame(after);
  }, []);

  const closeOnUI = useCallback(() => {
    'worklet';
    if (closing.value) return;
    closing.value = true;
    dragging.value = false;
    if (reducedMotion) {
      progress.value = 0;
      runOnJS(finishClose)();
    } else {
      progress.value = withTiming(0, { duration: 210, easing: Easing.out(Easing.cubic) }, (finished) => {
        if (finished) runOnJS(finishClose)();
      });
    }
  }, [closing, dragging, finishClose, progress, reducedMotion]);

  const close = useCallback((after?: () => void) => {
    if (!visible.current || closeRequest.current) return;
    closeRequest.current = { after };
    runOnUI(closeOnUI)();
  }, [closeOnUI]);

  const open = useCallback(() => {
    if (visible.current) return;
    visible.current = true;
    closing.value = false;
    progress.value = reducedMotion ? 1 : 0;
    setMounted(true);
  }, [closing, progress, reducedMotion]);

  useEffect(() => {
    openFn = open;
    return () => { if (openFn === open) openFn = null; };
  }, [open]);

  const revealOnUI = useCallback(() => {
    'worklet';
    if (closing.value) return;
    progress.value = reducedMotion ? 1 : withSpring(1, OPEN_SPRING);
  }, [closing, progress, reducedMotion]);
  const reveal = useCallback(() => runOnUI(revealOnUI)(), [revealOnUI]);

  const pan = useMemo(() => Gesture.Pan()
    .activeOffsetX(-11)
    .failOffsetY([-13, 13])
    .simultaneousWithExternalGesture(scrollGesture)
    .onStart(({ translationX }) => {
      if (closing.value) return;
      cancelAnimation(progress);
      startProgress.value = progress.value;
      startX.value = translationX;
      dragging.value = true;
    })
    .onUpdate(({ translationX }) => {
      if (!dragging.value) return;
      progress.value = Math.max(0, Math.min(1, startProgress.value + (translationX - startX.value) / drawerWidth));
    })
    .onEnd(({ velocityX }, success) => {
      if (!success || !dragging.value) return;
      dragging.value = false;
      if (progress.value + (velocityX * 0.12) / drawerWidth < 0.68) closeOnUI();
      else revealOnUI();
    })
    .onFinalize(() => {
      if (!dragging.value) return;
      dragging.value = false;
      revealOnUI();
    }), [closeOnUI, closing, dragging, drawerWidth, progress, revealOnUI, scrollGesture, startProgress, startX]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (progress.value - 1) * drawerWidth }],
  }));

  if (!mounted) return null;

  return (
    <Modal visible transparent hardwareAccelerated statusBarTranslucent navigationBarTranslucent
      animationType="none" onShow={reveal} onRequestClose={() => close()}>
      <GestureHandlerRootView style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, {
          backgroundColor: theme.isDark ? '#0c0611a8' : '#37201883',
        }, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => close()}
            accessible={false} importantForAccessibility="no-hide-descendants" />
        </Animated.View>
        <GestureDetector gesture={pan}>
          <Animated.View collapsable={false} accessibilityViewIsModal onAccessibilityEscape={() => close()}
            style={[styles.panel, {
              width: drawerWidth, backgroundColor: theme.isDark ? '#171016' : '#fff9f1',
            }, panelStyle]}>
            <DrawerContent close={close} progress={progress} scrollGesture={scrollGesture} reducedMotion={reducedMotion} />
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  panel: {
    position: 'absolute', top: 0, bottom: 0, left: 0,
    borderTopRightRadius: 26, borderBottomRightRadius: 26,
    shadowColor: '#190c14', shadowOpacity: 0.45, shadowRadius: 16,
    shadowOffset: { width: 5, height: 0 }, elevation: 16,
  },
});
