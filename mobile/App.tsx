import { LaunchFlight } from './src/components/LaunchFlight';
import React, { useEffect, useRef, useState } from 'react';
import { View, Alert, AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { useAppFonts } from './src/theme/fonts';
import { RootNavigator } from './src/navigation/RootNavigator';
import { AppDrawerHost } from './src/navigation/AppDrawerHost';
import { navigationRef, resetTo, currentRouteName } from './src/navigation/navigationRef';
import { PlayerProvider } from './src/audio/PlayerProvider';
import { PlayerSheet } from './src/audio/FullPlayer';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { DialogProvider } from './src/components/DialogProvider';
import { CosmicLoadingOverlay } from './src/components/CosmicLoadingOverlay';
import { markActivityStale } from './src/lib/networkActivity';
import { AppConfigProvider } from './src/context/AppConfigProvider';
import { LanguageProvider } from './src/i18n/LanguageProvider';
import { initAnalytics, trackScreen } from './src/lib/analytics';
import { addTapListener, addReceivedListener, registerForPush, syncDeliveredDailyReminders } from './src/lib/notifications';
import { checkSession, getAuthToken, getMe, setSessionRevokedHandler, setSubscriptionRequiredHandler } from './src/lib/api';
import { clearAuth, getStoredUser, hasPremiumAccess, routeAfterSignIn, updateStoredUser } from './src/lib/auth';
import { refreshUnread, bumpUnread } from './src/lib/notificationStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

const TAB_ROUTE_NAMES = new Set(['Home', 'Choghadiya', 'Kundli', 'Library', 'Profile', 'Main']);

const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: 'transparent' },
};

function Root() {
  const { theme, ready } = useTheme();
  const [fontsLoaded, fontError] = useAppFonts();
  const [routeName, setRouteName] = useState<string | undefined>();
  const lastRouteRef = useRef<string | undefined>(undefined);
  const pendingDailyReminder = useRef<{ dailyReminderId: string } | null>(null);

  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 4000);
    return () => clearTimeout(t);
  }, []);

  const showApp = ready && (fontsLoaded || !!fontError || waited);

  useEffect(() => {
    if (showApp) SplashScreen.hideAsync().catch(() => {});
  }, [showApp]);

  // SINGLE-DEVICE SESSION: if the backend revokes this session (account signed in on
  // another device), force-logout to the login screen with a clear message. Debounced
  // so a burst of concurrent 401s only triggers one logout.
  useEffect(() => {
    let firing = false;
    setSessionRevokedHandler(() => {
      if (firing) return;
      firing = true;
      clearAuth().catch(() => {}).finally(() => {
        resetTo('PhoneAuth');
        Alert.alert(
          'सत्र समाप्त · Session ended',
          'आपका अकाउंट किसी दूसरे डिवाइस पर लॉगिन हुआ है। सुरक्षा के लिए इस डिवाइस से लॉगआउट कर दिया गया है।\n\nYour account was signed in on another device, so you have been logged out here for security.',
        );
        setTimeout(() => { firing = false; }, 3000);
      });
    });
    return () => setSessionRevokedHandler(null);
  }, []);

  useEffect(() => {
    let pending = false;
    const check = async () => {
      if (pending || AppState.currentState !== 'active' || !getAuthToken()) return;
      pending = true;
      try { await checkSession(); } catch { /* Auth errors go through the shared session handler. */ }
      finally { pending = false; }
    };
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void check(); });
    const timer = setInterval(check, 60000);
    return () => { listener.remove(); clearInterval(timer); };
  }, []);

  // A stale in-flight request can return 402 after a mandate or admin grant became
  // active. Confirm current access before changing the navigation stack.
  useEffect(() => {
    let firing = false;
    setSubscriptionRequiredHandler(() => {
      if (firing || ['Splash', 'PhoneAuth', 'BirthDetails', 'Subscribe', 'Payment'].includes(currentRouteName() || '')) return;
      firing = true;
      getMe().then(async ({ user }) => {
        await updateStoredUser(user);
        if (!hasPremiumAccess(user) && !['Subscribe', 'Payment', 'PhoneAuth', 'BirthDetails'].includes(currentRouteName() || '')) {
          resetTo('Subscribe');
        }
      }).catch(() => { /* Keep the current screen when status cannot be verified. */ })
        .finally(() => { firing = false; });
    });
    return () => setSubscriptionRequiredHandler(null);
  }, []);

  // Notifications: deep-link when the user taps one, and (if already logged in) register the
  // push token with the backend. Fresh logins register from PhoneAuth after saveAuth.
  useEffect(() => {
    const unsub = addTapListener(async (screen, params) => {
      if (screen === 'DailyPrediction' && typeof params?.dailyReminderId === 'string') {
        const route = currentRouteName();
        if (!route || route === 'Splash') {
          pendingDailyReminder.current = params;
        } else {
          const token = getAuthToken();
          const user = token ? await getStoredUser() : null;
          if (token && token === getAuthToken() && routeAfterSignIn(user) === 'Main' && navigationRef.isReady()) {
            navigationRef.navigate('DailyPrediction', params);
          }
        }
        return;
      }
      const token = getAuthToken();
      if (!navigationRef.isReady() || currentRouteName() === 'Splash') return;
      if (!token) { resetTo('PhoneAuth'); return; }
      try {
        const { user } = await getMe();
        if (token !== getAuthToken()) return;
        const destination = routeAfterSignIn(user);
        if (destination !== 'Main') { resetTo(destination); return; }
        (navigationRef as any).navigate(screen, params);
        refreshUnread();
      } catch { /* A notification cannot grant access when the session check fails. */ }
    });
    // a push arriving while the app is open bumps the live badge instantly
    const unsubRecv = addReceivedListener(source => { if (source === 'push') bumpUnread(1); });
    const syncLocal = () => void syncDeliveredDailyReminders().catch(() => {});
    syncLocal();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') syncLocal(); });
    return () => { unsub(); unsubRecv(); subscription.remove(); };
  }, []);

  useEffect(() => {
    if (!routeName || routeName === 'Splash' || !pendingDailyReminder.current) return;
    const params = pendingDailyReminder.current;
    pendingDailyReminder.current = null;
    if (TAB_ROUTE_NAMES.has(routeName) && getAuthToken()) navigationRef.navigate('DailyPrediction', params);
  }, [routeName]);

  useEffect(() => {
    if (routeName !== 'Home' && routeName !== 'Main') return;
    const sync = () => {
      if (getAuthToken()) { void registerForPush(); void refreshUnread(); }
    };
    sync();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') sync();
    });
    return () => subscription.remove();
  }, [routeName]);

  if (!showApp) {
    return <View style={{ flex: 1, backgroundColor: theme.bgDeep }} />;
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      theme={navTheme}
      onReady={() => {
        initAnalytics();
        const r = navigationRef.getCurrentRoute();
        setRouteName(r?.name);
        if (r) trackScreen(r.name);
      }}
      onStateChange={() => {
        const r = navigationRef.getCurrentRoute();
        // moved to a different screen → clear any loader still in flight from the previous
        // screen, so e.g. the "Calculating Kundli" loader never shows on the Choghadiya page.
        if (r?.name && r.name !== lastRouteRef.current) {
          lastRouteRef.current = r.name;
          markActivityStale();
        }
        setRouteName(r?.name);
        if (r) trackScreen(r.name);
      }}
    >
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <LanguageProvider>
      <AppConfigProvider>
        <DialogProvider>
          <PlayerProvider>
            <LaunchFlight routeName={routeName}><RootNavigator /></LaunchFlight>
            <PlayerSheet hasBottomNav={TAB_ROUTE_NAMES.has(routeName || '')} hideDock={routeName === 'AiAstrologer'} />
            {/* custom side drawer — overlays everything, opened via openAppDrawer() */}
            <AppDrawerHost />
            {routeName && routeName !== 'Splash' && <CosmicLoadingOverlay />}
          </PlayerProvider>
        </DialogProvider>
      </AppConfigProvider>
      </LanguageProvider>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <ThemeProvider>
            <KeyboardProvider enabled={false} preserveEdgeToEdge>
              <Root />
            </KeyboardProvider>
          </ThemeProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
