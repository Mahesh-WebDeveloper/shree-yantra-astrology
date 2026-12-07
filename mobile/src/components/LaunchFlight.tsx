import React, { createContext, useContext, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LaunchArtwork } from './LaunchArtwork';

const Flight = createContext({
  inkReady: true,
  prepare: (_isHome: boolean) => {},
  homeLaidOut: () => {},
});
export const useLaunchFlight = () => useContext(Flight);

export function LaunchFlight({ children, routeName }: { children: React.ReactNode; routeName?: string }) {
  const [active, setActive] = useState(true);
  const [inkReady, setInkReady] = useState(false);
  const inkComplete = React.useCallback(() => setInkReady(true), []);
  const [home, prepare] = useState<boolean>();
  const [homeReady, setHomeReady] = useState(false);
  const homeLaidOut = React.useCallback(() => setHomeReady(true), []);
  const finish = React.useCallback(() => setActive(false), []);
  const onSplash = !routeName || routeName === 'Splash';
  const enteringHome = home === true && (routeName === 'Home' || routeName === 'Main');
  // A session reset or direct entry can reach auth without mounting SplashScreen.
  // Only the splash route and its explicit transition into Home own this overlay.
  React.useEffect(() => {
    if (!active || onSplash) return;
    if (!enteringHome) { finish(); return; }
    const timer = setTimeout(finish, 1500);
    return () => clearTimeout(timer);
  }, [active, enteringHome, onSplash, finish]);
  return <Flight.Provider value={{ inkReady, prepare, homeLaidOut }}>
    <View style={{ flex: 1 }}>
      {children}
      {active && (onSplash || enteringHome) && <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
        <LaunchArtwork inkReady={inkReady} inkComplete={inkComplete} home={home} homeReady={homeReady} finish={finish} />
      </View>}
    </View>
  </Flight.Provider>;
}
