import { useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { cancelAnimation, runOnJS, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { usePlayer } from './PlayerProvider';

export function usePlayerSheetGesture(fromDock: boolean, scrollOffset?: SharedValue<number>, scrollTop?: SharedValue<number>) {
  const { sheetProgress, sheetTravel, settleSheet, showSheet } = usePlayer();
  const startProgress = useSharedValue(0);
  const startY = useSharedValue(0);
  const dragging = useSharedValue(false);

  return useMemo(() => Gesture.Pan()
    .maxPointers(1)
    .activeOffsetY(fromDock ? -8 : 8)
    .failOffsetY(fromDock ? 8 : -8)
    .failOffsetX([-12, 12])
    .onTouchesDown(({ changedTouches }, state) => {
      // When the content has been scrolled, let the user return to the top first.
      if (scrollOffset && scrollTop && scrollOffset.value > 1 && changedTouches[0]?.y >= scrollTop.value) state.fail();
    })
    .onStart(({ absoluteY }) => {
      cancelAnimation(sheetProgress);
      startProgress.value = sheetProgress.value;
      startY.value = absoluteY;
      dragging.value = true;
      if (fromDock) runOnJS(showSheet)();
    })
    .onUpdate(({ absoluteY }) => {
      const moved = (absoluteY - startY.value) / sheetTravel.value;
      sheetProgress.value = Math.max(0, Math.min(1, startProgress.value - moved));
    })
    .onEnd(({ velocityY }, success) => {
      if (!success) return;
      dragging.value = false;
      const velocity = -velocityY / sheetTravel.value;
      const projected = sheetProgress.value + velocity * 0.15;
      const threshold = Math.min(0.18, 112 / sheetTravel.value);
      settleSheet(fromDock ? projected >= threshold : projected > 1 - threshold, velocity);
    })
    .onFinalize(() => {
      if (!dragging.value) return;
      dragging.value = false;
      settleSheet(!fromDock);
    }), [dragging, fromDock, scrollOffset, scrollTop, settleSheet, sheetProgress, sheetTravel, showSheet, startProgress, startY]);
}
