import React from 'react';
import { CardStyleInterpolators, createStackNavigator } from '@react-navigation/stack';
import { useReducedMotion } from 'react-native-reanimated';
import { stackSpec, forSharedAxisX, forFadeThrough, forChatExpansion } from './transitions';

const Stack = createStackNavigator();

export function RootNavigator() {
  const reducedMotion = useReducedMotion();
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        // PERF: freeze covered/blurred stack screens — a theme toggle or state change
        // only re-renders the screen on top, not every screen underneath.
        freezeOnBlur: true,
        // MUST stay false. With transparent cards + freezeOnBlur, letting the stack detach
        // the previous screen after the push transition (the default) blanks the TOP screen
        // on Android — content vanishes to a black screen and touches freeze right as the
        // transition settles (regression seen app-wide in v42). Frozen screens don't
        // re-render anyway, so the memory cost of staying attached is acceptable.
        detachPreviousScreen: false,
        transitionSpec: stackSpec,
        // Material "shared axis X" — buttery Google-style list→detail motion,
        // with edge-swipe back enabled (gesture-handler driven).
        cardStyleInterpolator: forSharedAxisX,
        gestureEnabled: true,
        gestureDirection: 'horizontal',
        cardStyle: { backgroundColor: 'transparent' },
        // we draw our own cosmic backgrounds; skip the default dark card overlay
        cardOverlayEnabled: false,
      }}
    >
      {/* Entry flow (splash → auth → app): calmer Material "fade through".
          No back-swipe — these are root destinations, not a drill-down. */}
      <Stack.Group
        screenOptions={{ cardStyleInterpolator: forFadeThrough, gestureEnabled: false }}
      >
        <Stack.Screen name="Splash" getComponent={() => require('../screens/SplashScreen').SplashScreen} />
        <Stack.Screen name="PhoneAuth" getComponent={() => require('../screens/PhoneAuthScreen').PhoneAuthScreen} />
        <Stack.Screen name="LanguageSelect" getComponent={() => require('../screens/LanguageSelectScreen').LanguageSelectScreen} />
        <Stack.Screen name="BirthDetails" getComponent={() => require('../screens/BirthDetailsScreen').BirthDetailsScreen} />
        <Stack.Screen name="SignIn" getComponent={() => require('../screens/SignInScreen').SignInScreen} />
        <Stack.Screen name="Register" getComponent={() => require('../screens/RegisterScreen').RegisterScreen} />
        {/* Main = the bottom-tab navigator. The side drawer is a custom Animated
            overlay (AppDrawerHost) rendered above everything in App.tsx. */}
        <Stack.Screen name="Main" options={({ route }) => (route.params as { launchFlight?: boolean } | undefined)?.launchFlight ? { animation: 'none' } : {}} getComponent={() => require('./Tabs').Tabs} />
      </Stack.Group>

      {/* Detail / content screens — shared-axis X (inherited from defaults). */}
      <Stack.Screen name="DailyPrediction" getComponent={() => require('../screens/DailyPredictionScreen').DailyPredictionScreen} />
      <Stack.Screen name="AiAstrologer" options={({ route }) => {
        const fromBubble = (route.params as { fromHomeBubble?: boolean } | undefined)?.fromHomeBubble;
        if (!fromBubble) return {};
        return {
          presentation: 'transparentModal',
          animation: reducedMotion ? 'none' : 'default',
          gestureEnabled: false,
          cardOverlayEnabled: true,
          cardStyleInterpolator: forChatExpansion,
        };
      }} getComponent={() => require('../screens/JyotishiChatScreen').AiAstrologerScreen} />
      <Stack.Screen name="Predictions" getComponent={() => require('../screens/PredictionsScreen').PredictionsScreen} />
      <Stack.Screen name="LibraryReader" getComponent={() => require('../screens/LibraryReaderScreen').LibraryReaderScreen} />
      <Stack.Screen name="ContentBook" getComponent={() => require('../screens/ContentBookScreen').ContentBookScreen} />
      <Stack.Screen name="ContentBookChapter" getComponent={() => require('../screens/ContentBookChapterScreen').ContentBookChapterScreen} />
      <Stack.Screen name="MediaPlayer" getComponent={() => require('../screens/MediaPlayerScreen').MediaPlayerScreen} />
      <Stack.Screen name="LibraryChapter" getComponent={() => require('../screens/LibraryChapterScreen').LibraryChapterScreen} />
      <Stack.Screen name="Gita" getComponent={() => require('../screens/GitaScreen').GitaScreen} />
      <Stack.Screen name="GitaChapter" getComponent={() => require('../screens/GitaChapterScreen').GitaChapterScreen} />
      <Stack.Screen name="Ramayan" getComponent={() => require('../screens/RamayanScreen').RamayanScreen} />
      <Stack.Screen name="RamayanKanda" getComponent={() => require('../screens/RamayanKandaScreen').RamayanKandaScreen} />
      <Stack.Screen name="RamayanSarga" getComponent={() => require('../screens/RamayanSargaScreen').RamayanSargaScreen} />
      <Stack.Screen name="AudioPlaylist" getComponent={() => require('../screens/AudioPlaylistScreen').AudioPlaylistScreen} />
      <Stack.Screen name="Ramcharitmanas" getComponent={() => require('../screens/RamcharitmanasScreen').RamcharitmanasScreen} />
      <Stack.Screen name="RamcharitmanasKanda" getComponent={() => require('../screens/RamcharitmanasKandaScreen').RamcharitmanasKandaScreen} />
      <Stack.Screen name="Rigveda" getComponent={() => require('../screens/RigvedaScreen').RigvedaScreen} />
      <Stack.Screen name="RigvedaMandala" getComponent={() => require('../screens/RigvedaMandalaScreen').RigvedaMandalaScreen} />
      <Stack.Screen name="RigvedaSukta" getComponent={() => require('../screens/RigvedaSuktaScreen').RigvedaSuktaScreen} />
      <Stack.Screen name="Veda" getComponent={() => require('../screens/VedaScreen').VedaScreen} />
      <Stack.Screen name="VedaBook" getComponent={() => require('../screens/VedaBookScreen').VedaBookScreen} />
      <Stack.Screen name="VedaVerse" getComponent={() => require('../screens/VedaVerseScreen').VedaVerseScreen} />
      <Stack.Screen name="HanumanChalisa" getComponent={() => require('../screens/HanumanChalisaScreen').HanumanChalisaScreen} />
      <Stack.Screen name="Occasion" getComponent={() => require('../screens/OccasionScreen').OccasionScreen} />
      <Stack.Screen name="AartiSangrah" getComponent={() => require('../screens/AartiSangrahScreen').AartiSangrahScreen} />
      <Stack.Screen name="MantraSangrah" getComponent={() => require('../screens/MantraSangrahScreen').MantraSangrahScreen} />
      <Stack.Screen name="StotraSangrah" getComponent={() => require('../screens/StotraSangrahScreen').StotraSangrahScreen} />
      <Stack.Screen name="DevReader" getComponent={() => require('../screens/DevReaderScreen').DevReaderScreen} />
      <Stack.Screen name="DailyShloka" getComponent={() => require('../screens/DailyShlokaScreen').DailyShlokaScreen} />
      <Stack.Screen name="KundliMatch" getComponent={() => require('../screens/MatchScreen').MatchScreen} />
      <Stack.Screen name="Gochar" getComponent={() => require('../screens/GocharScreen').GocharScreen} />
      <Stack.Screen name="Remedies" getComponent={() => require('../screens/RemediesScreen').RemediesScreen} />
      <Stack.Screen name="Panchang" getComponent={() => require('../screens/PanchangScreen').PanchangScreen} />
      <Stack.Screen name="VedicReading" getComponent={() => require('../screens/VedicReadingScreen').VedicReadingScreen} />
      <Stack.Screen name="LifeTimeline" getComponent={() => require('../screens/LifeTimelineScreen').LifeTimelineScreen} />
      <Stack.Screen name="JanamPatri" getComponent={() => require('../screens/JanamPatriScreen').JanamPatriScreen} />
      <Stack.Screen name="BrihatKundli" options={{ gestureResponseDistance: 18 }} getComponent={() => require('../screens/BrihatKundliScreen').BrihatKundliScreen} />
      <Stack.Screen name="KundliLearn" getComponent={() => require('../screens/KundliLearnScreen').KundliLearnScreen} />
      <Stack.Screen name="KundliExplore" getComponent={() => require('../screens/KundliExploreScreen').KundliExploreScreen} />
      <Stack.Screen name="ExampleKundli" getComponent={() => require('../screens/ExampleKundliScreen').ExampleKundliScreen} />
      <Stack.Screen name="Muhurat" getComponent={() => require('../screens/MuhuratScreen').MuhuratScreen} />
      <Stack.Screen name="MuhuratFinder" getComponent={() => require('../screens/MuhuratFinderScreen').MuhuratFinderScreen} />
      <Stack.Screen name="TransitForecast" getComponent={() => require('../screens/TransitForecastScreen').TransitForecastScreen} />
      <Stack.Screen name="BabyNames" getComponent={() => require('../screens/BabyNamesScreen').BabyNamesScreen} />
      <Stack.Screen name="Numerology" getComponent={() => require('../screens/NumerologyScreen').NumerologyScreen} />
      <Stack.Screen name="Vastu" getComponent={() => require('../screens/VastuScreen').VastuScreen} />
      <Stack.Screen name="VastuHomePlanner" getComponent={() => require('../screens/VastuHomePlannerScreen').VastuHomePlannerScreen} />
      <Stack.Screen name="VastuLearn" getComponent={() => require('../screens/VastuLearnScreen').VastuLearnScreen} />
      <Stack.Screen name="PalmReading" getComponent={() => require('../screens/PalmReadingScreen').PalmReadingScreen} />
      <Stack.Screen name="EditProfile" getComponent={() => require('../screens/EditProfileScreen').EditProfileScreen} />
      <Stack.Screen name="PrivacySecurity" getComponent={() => require('../screens/PrivacySecurityScreen').PrivacySecurityScreen} />
      <Stack.Screen name="Legal" getComponent={() => require('../screens/LegalScreen').LegalScreen} />
      <Stack.Screen name="SetPassword" getComponent={() => require('../screens/SetPasswordScreen').SetPasswordScreen} />
      <Stack.Screen name="Notifications" options={{
        animation: reducedMotion ? 'none' : 'default',
        cardStyleInterpolator: CardStyleInterpolators.forVerticalIOS,
        gestureDirection: 'vertical',
      }} getComponent={() => require('../screens/NotificationsScreen').NotificationsScreen} />
      <Stack.Screen name="ManageSubscription" getComponent={() => require('../screens/ManageSubscriptionScreen').ManageSubscriptionScreen} />
      <Stack.Screen name="BillingOptions" getComponent={() => require('../screens/BillingOptionsScreen').BillingOptionsScreen} />
      <Stack.Screen name="Help" getComponent={() => require('../screens/HelpScreen').HelpScreen} />
      <Stack.Screen name="SupportChat" getComponent={() => require('../screens/SupportChatScreen').SupportChatScreen} />
      <Stack.Screen name="Subscribe" options={{ gestureEnabled: false }} getComponent={() => require('../screens/SubscribeNowScreen').SubscribeNowScreen} />
      <Stack.Screen name="Payment" getComponent={() => require('../screens/PaymentScreen').PaymentScreen} />
      {/* Activation is a celebratory landing → fade through, no back-swipe. */}
      <Stack.Screen
        name="SubscriptionActivated"
        getComponent={() => require('../screens/SubscriptionActivatedScreen').SubscriptionActivatedScreen}
        options={{ cardStyleInterpolator: forFadeThrough, gestureEnabled: false }}
      />
    </Stack.Navigator>
  );
}
