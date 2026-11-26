import { useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { cancelAnimation, runOnJS, useSharedValue } from 'react-native-reanimated';
import { usePlayer } from './PlayerProvider';

export function usePlayerSheetGesture(fromDock: boolean) {
  const { sheetProgress, sheetTravel, settleSheet, showSheet } = usePlayer();
  const startProgress = useSharedValue(0);
  const startTranslation = useSharedValue(0);
  const dragging = useSharedValue(false);

  return useMemo(() => Gesture.Pan()
    .activeOffsetY(fromDock ? -8 : 8)
    .failOffsetX([-24, 24])
    .onStart(({ translationY }) => {
      cancelAnimation(sheetProgress);
      startProgress.value = sheetProgress.value;
      startTranslation.value = translationY;
      dragging.value = true;
      if (fromDock) runOnJS(showSheet)();
    })
    .onUpdate(({ translationY }) => {
      const moved = (translationY - startTranslation.value) / sheetTravel.value;
      sheetProgress.value = Math.max(0, Math.min(1, startProgress.value - moved));
    })
    .onEnd(({ velocityY }, success) => {
      if (!success) return;
      dragging.value = false;
      const velocity = -velocityY / sheetTravel.value;
      const projected = sheetProgress.value + velocity * 0.13;
      settleSheet(fromDock ? projected >= 0.24 : projected > 0.76, velocity);
    })
    .onFinalize(() => {
      if (!dragging.value) return;
      dragging.value = false;
      settleSheet(!fromDock);
    }), [dragging, fromDock, settleSheet, sheetProgress, sheetTravel, showSheet, startProgress, startTranslation]);
}
