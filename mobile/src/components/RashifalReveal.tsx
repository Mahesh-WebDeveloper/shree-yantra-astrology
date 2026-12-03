import React, { createContext, useContext, useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, View, useWindowDimensions } from 'react-native';

export const RevealChecks = createContext<Set<() => void> | null>(null);
export const RevealProgress = createContext<Animated.Value | null>(null);

export function RashifalReveal({children}: {children: React.ReactNode}) {
  const checks = useContext(RevealChecks);
  const ref = useRef<View>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const {height} = useWindowDimensions();
  const complete = useRef(false);
  const checkLayout = useRef<() => void>(() => {});
  useEffect(() => {
    if (!checks || complete.current) return;
    let active = true;
    let motionAllowed = false;
    const reveal = (immediate: boolean) => {
      if (!active || complete.current) return;
      complete.current = true;
      checks.delete(check);
      if (immediate) progress.setValue(1);
      else Animated.timing(progress,{toValue:1,duration:400,easing:Easing.out(Easing.cubic),useNativeDriver:true}).start();
    };
    const check = () => {
      if (!motionAllowed || complete.current) return;
      ref.current?.measureInWindow((_x,y,_w,h) => {
        if (h > 0 && y < height && y + h > 0) reveal(false);
      });
    };
    const configure = (reduced: boolean) => {
      if (!active) return;
      if (reduced) reveal(true);
      else { motionAllowed=true; check(); }
    };
    checks.add(check);
    checkLayout.current = check;
    AccessibilityInfo.isReduceMotionEnabled().then(configure).catch(() => reveal(true));
    const sub=AccessibilityInfo.addEventListener('reduceMotionChanged',configure);
    return () => { active=false; checks.delete(check); sub.remove(); };
  },[checks,height,progress]);
  return <View ref={ref} collapsable={false} onLayout={() => checkLayout.current()}>
    <Animated.View style={{opacity:progress,transform:[{translateY:progress.interpolate({inputRange:[0,1],outputRange:[18,0]})}]}}>
      <RevealProgress.Provider value={progress}>{children}</RevealProgress.Provider>
    </Animated.View>
  </View>;
}
