import { Alert, AppState } from 'react-native';
import { widget, syncWidget } from '../lib/panchangWidget';
import { useLaunchFlight } from '../components/LaunchFlight';
import { BrandLogo } from '../components/BrandLogo';
import { serviceSurfaces } from '../theme/serviceSurfaces';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, Pressable, Animated, Easing, Image, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Circle, Line, Polyline, Defs, RadialGradient, Stop, LinearGradient as SvgGrad, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';
import { Theme, fonts, radii } from '../theme/tokens';
import { Screen } from '../components/Screen';
import { HomeChatBubble } from '../components/HomeChatBubble';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NAV_CONTENT_HEIGHT } from '../navigation/CustomTabBar';
import { usePlayer } from '../audio/PlayerProvider';
import { BrandHeader } from '../components/BrandHeader';
import { HomePremiumServices } from '../components/HomePremiumServices';
import { GradientText } from '../components/GradientText';
import { HomePanchangCard, HomeRashifalCard } from '../components/HomeDailyCards';
import { hTap } from '../lib/haptics';
import { useCurrentUser } from '../lib/auth';
import { getPersonalRashifal, getPanchang, DailyPrediction, PanchangResponse, avatarUrl } from '../lib/api';
import { birthFromProfile } from '../lib/birth';
import { locationForPanchang } from '../lib/deviceLocation';
import { useAppConfig, useScreen, useBranding } from '../context/AppConfigProvider';
import { useT, useLang } from '../i18n/LanguageProvider';

const MON_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
const PANCHANG_MONTH_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
import { openAppDrawer } from '../navigation/AppDrawerHost';

const WELCOME_DEFAULT_BIRTH = { dob: '01-01-2000', tob: '06:42', tz: '+05:30', place: 'Jaipur' };
const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
import {
  Ornament,
} from '../components/icons/WelcomeArt';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { rashiImage } from '../components/icons/rashiImages';
import { naamRashi } from '../lib/naamRashi';
import { aSign } from '../i18n/astro';

const GoldGlow = React.memo(function GoldGlow({ size, style, dark }: { size: number; style?: StyleProp<ViewStyle>; dark: boolean }) {
  const tint = dark ? '#c58943' : '#d5a367';
  return (
    <Svg width={size} height={size} style={[{ position: 'absolute' }, style]} pointerEvents="none">
      <Defs>
        <RadialGradient id="gg" cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor={tint} stopOpacity={dark ? 0.21 : 0.16} />
          <Stop offset="48%" stopColor={tint} stopOpacity={dark ? 0.11 : 0.08} />
          <Stop offset="100%" stopColor={tint} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#gg)" />
    </Svg>
  );
});

/* fixed star positions from the web script.js */
const STARS = [
  { top: '8%', left: '32%' }, { top: '12%', left: '62%' }, { top: '18%', left: '82%' },
  { top: '26%', left: '48%' }, { top: '44%', left: '92%' }, { top: '52%', left: '6%' },
  { top: '62%', left: '70%' }, { top: '72%', left: '22%' },
] as const;

/* One twinkling star — a gentle opacity-only loop (native driver, no layout work).
   Each star gets its own phase so the sky shimmers instead of blinking in unison. */
const TwinkleStar = React.memo(function TwinkleStar({ top, left, delay }: { top: string; left: string; delay: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(delay),
      Animated.timing(a, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(a, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [a, delay]);
  const opacity = a.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] });
  return <Animated.View style={[styles.twinkle, { top: top as any, left: left as any, opacity }]} />;
});

const ZODIAC = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];

/** Decorative zodiac wheel. Rotation runs on the native driver. */
const BgZodiac = React.memo(function BgZodiac({ size, dark = true }: { size: number; dark?: boolean }) {
  const spin = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 22000, easing: Easing.linear, useNativeDriver: true, isInteraction: false })
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const spokes = ZODIAC.map((_, i) => {
    const a = (i * Math.PI) / 6;
    return (
      <Line
        key={`s${i}`}
        x1={100 + Math.cos(a) * 54} y1={100 + Math.sin(a) * 54}
        x2={100 + Math.cos(a) * 96} y2={100 + Math.sin(a) * 96}
        stroke="url(#bgz)" strokeWidth={dark ? 1.1 : 1.8}
      />
    );
  });
  const glyphs = ZODIAC.map((g, i) => {
    const a = (i * Math.PI) / 6 + Math.PI / 12;
    return (
      <SvgText
        key={`g${i}`}
        x={100 + Math.cos(a) * 86} y={100 + Math.sin(a) * 86}
        textAnchor="middle" alignmentBaseline="central"
        fontSize={11} fontWeight="bold" fill={dark ? '#e7bd73' : '#916334'}
      >
        {g + '\uFE0E'}
      </SvgText>
    );
  });

  return (
    <Animated.View style={{ transform: [{ rotate }] }}>
      <Svg width={size} height={size} viewBox="0 0 200 200">
        <Defs>
          <SvgGrad id="bgz" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={dark ? '#dab16b' : '#a87643'} />
            <Stop offset="100%" stopColor={dark ? '#82542c' : '#b99669'} />
          </SvgGrad>
        </Defs>
        <Circle cx={100} cy={100} r={96} fill="none" stroke="url(#bgz)" strokeWidth={1.4} />
        <Circle cx={100} cy={100} r={74} fill="none" stroke="url(#bgz)" strokeWidth={1.15} />
        <Circle cx={100} cy={100} r={54} fill="none" stroke="url(#bgz)" strokeWidth={1.15} />
        {spokes}
        {glyphs}
      </Svg>
    </Animated.View>
  );
});

// Existing Jyotishi illustration used in the dedicated home card.
const JYOTHISHI_IMG = require('../../assets/jyothishi.png');

type SvcTint = readonly [string, string, string];
const SERVICES: { key: string; en: string; hi: string; subEn: string; subHi: string; icon: React.ComponentProps<typeof MaterialCommunityIcons>['name']; accent: string; route: string; tint: SvcTint; lightTint: SvcTint }[] = [
  { key: 'horoscope', en: 'Rashifal · 12 Signs', hi: '12 राशियाँ', subEn: "Today's horoscope for every zodiac sign", subHi: 'हर राशि का आज का राशिफल', icon: 'sun-compass', accent: '#e3b6f7', route: 'Predictions', tint: ['#6d3b8f', '#3a1f5e', '#1d0f38'], lightTint: ['#efdcff', '#f6ecff', '#fdf8ff'] },
  { key: 'milan', en: 'Kundli Milan', hi: 'कुंडली मिलान', subEn: 'Match two kundlis for marriage (36 guna)', subHi: 'शादी के लिए 36 गुण मिलान और दोष जांच', icon: 'handshake-outline', accent: '#f5a3ba', route: 'KundliMatch', tint: ['#9c2f54', '#5e1c38', '#2c0e1f'], lightTint: ['#fbe1ec', '#fdeef4', '#fff8fb'] },
  { key: 'chog', en: 'Choghadiya', hi: 'चौघड़िया', subEn: 'Find the good time for any work', subHi: 'किसी भी काम का शुभ समय', icon: 'sun-clock-outline', accent: '#84e8b4', route: 'Choghadiya', tint: ['#1e7a54', '#11543a', '#0a2c20'], lightTint: ['#daf2e4', '#ebfaf1', '#f5fdf9'] },
  { key: 'muhurat', en: 'Shubh Muhurat', hi: 'शुभ मुहूर्त', subEn: 'Best day & time for griha pravesh, vivah…', subHi: 'शादी, गृह प्रवेश और नए काम के शुभ दिन', icon: 'calendar-star-outline', accent: '#f3cd7e', route: 'Muhurat', tint: ['#9a6418', '#5c3a10', '#2e1d08'], lightTint: ['#fbeccf', '#fef5e2', '#fffbf2'] },
  { key: 'baby', en: 'Child Name Finder', hi: 'शिशु के शुभ नाम', subEn: 'Lucky names with meaning for your child', subHi: 'अर्थ सहित बच्चे के सुंदर और शुभ नाम', icon: 'baby-face-outline', accent: '#8ce0e0', route: 'BabyNames', ...serviceSurfaces.baby },
  { key: 'numerology', en: 'Numerology', hi: 'अंकशास्त्र', subEn: 'Mulank, Bhagyank, Lo Shu grid & lucky numbers', subHi: 'मूलांक, भाग्यांक और आपका शुभ अंक', icon: 'numeric', accent: '#cbb1f2', route: 'Numerology', ...serviceSurfaces.numerology },
  { key: 'vastu', en: 'Vastu Shastra', hi: 'वास्तु शास्त्र', subEn: 'Home audit, corrections and Vastu map', subHi: 'घर और दुकान के लिए सही वास्तु उपाय', icon: 'compass-rose', accent: '#f0c65e', route: 'Vastu', ...serviceSurfaces.vastu },
];

const SERVICE_LIGHT_ACCENT: Record<string, string> = {
  horoscope: '#6b3192',
  milan: '#9b244b',
  chog: '#146b43',
  muhurat: '#70420a',
  baby: '#176c70',
  numerology: '#5b2f92',
  vastu: '#70420a',
};

const Chevron = ({ c, size = 16 }: { c: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Polyline points="9 18 15 12 9 6" /></Svg>
);

function AskJyotishiCard({ title, invitation, onPress }: { title: string; invitation: string; onPress: () => void }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const t = useT();
  const hi = lang === 'hi';
  const guide = t('chat.guide', 'Astrology guidance');
  const action = t('home.jyotishi.chat', 'Start chat');
  const titleFont = hi ? fonts.devanagariBold : fonts.playfairBold;
  const labelFont = hi ? fonts.devanagari : fonts.interSemi;
  const accent = theme.isDark ? theme.gold1 : '#7c341e';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${guide}. ${action}`}
      onPress={onPress}
      style={({ pressed }) => [styles.jyotishiPress, pressed && { transform: [{ scale: 0.985 }] }]}
    >
      <LinearGradient
        colors={theme.isDark ? ['#321827', '#25101d', '#160d15'] : ['#fffaf2', '#fff0e5', '#fae5de']}
        start={{ x: 1, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={[styles.jyotishiCard, { borderColor: theme.isDark ? '#94634b' : '#e0bda7' }]}
      >
        <View style={styles.jyotishiTop}>
          <View style={styles.jyotishiText}>
            <Text style={[styles.jyotishiGuide, { color: accent, fontFamily: labelFont }]}>{guide}</Text>
            <Text style={[styles.jyotishiTitle, { color: theme.text, fontFamily: titleFont }]}>{title}</Text>
          </View>
          <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.jyotishiArt}>
            <View style={[styles.jyotishiHalo, { borderColor: theme.isDark ? '#744936' : '#e9bf9c' }]} />
            <Image source={JYOTHISHI_IMG} resizeMode="contain" style={styles.jyotishiImage} />
          </View>
        </View>
        <View style={[styles.jyotishiBubble, {
          backgroundColor: theme.isDark ? '#3a2430' : '#fff9f3',
          borderColor: theme.isDark ? '#624437' : '#ebcbb9',
        }]}>
          <Text style={[styles.jyotishiInvitation, { color: theme.textSoft, fontFamily: hi ? fonts.devanagari : fonts.inter }]}>
            {hi ? invitation : `${t('home.jyotishi.hello', 'Namaste!')} ${invitation}`}
          </Text>
        </View>
        <LinearGradient colors={theme.buttonGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.jyotishiAction}>
          <View style={styles.jyotishiActionSpace} />
          <Text style={[styles.jyotishiActionLabel, { color: theme.buttonInk, fontFamily: labelFont }]}>{action}</Text>
          <Chevron c={theme.buttonInk} size={18} />
        </LinearGradient>
      </LinearGradient>
    </Pressable>
  );
}

/* Small sun/moon glyph next to the time-of-day greeting. */
function GreetGlyph({ kind, color, size = 15 }: { kind: 'sun' | 'moon'; color: string; size?: number }) {
  if (kind === 'moon') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <Circle cx={12} cy={12} r={4.4} />
      <Line x1={12} y1={2} x2={12} y2={4.4} /><Line x1={12} y1={19.6} x2={12} y2={22} />
      <Line x1={2} y1={12} x2={4.4} y2={12} /><Line x1={19.6} y1={12} x2={22} y2={12} />
      <Line x1={4.9} y1={4.9} x2={6.6} y2={6.6} /><Line x1={17.4} y1={17.4} x2={19.1} y2={19.1} />
      <Line x1={4.9} y1={19.1} x2={6.6} y2={17.4} /><Line x1={17.4} y1={6.6} x2={19.1} y2={4.9} />
    </Svg>
  );
}

/* Defers mounting of below-the-fold sections so the first paint is instant.
   Children stay unmounted until `delay` ms after this component appears. */
function Deferred({ delay = 60, children }: { delay?: number; children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  if (!ready) return null;
  return <>{children}</>;
}

/* Consistent gold section header between blocks — label + thin gradient divider
   (same treatment as the Kundli screen's SectionTitle). */
function SectionTitle({ label }: { label: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.secTitleWrap}>
      <GradientText style={styles.secTitleText}>{label}</GradientText>
      <LinearGradient
        colors={theme.isDark ? ['rgba(233,184,80,0.55)', 'rgba(233,184,80,0.14)', 'rgba(0,0,0,0)'] : ['rgba(176,115,22,0.45)', 'rgba(176,115,22,0.12)', 'rgba(255,255,255,0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.secTitleRule}
        pointerEvents="none"
      />
    </View>
  );
}

const ServiceTile = React.memo(function ServiceTile({ service, fullWidth, theme, lang, onNavigate }: {
  service: typeof SERVICES[number];
  fullWidth: boolean;
  theme: Theme;
  lang: 'en' | 'hi';
  onNavigate: (route: string) => void;
}) {
  const hi = lang === 'hi';
  const title = hi ? service.hi : service.en;
  const description = hi ? service.subHi : service.subEn;
  const accent = theme.isDark ? service.accent : (SERVICE_LIGHT_ACCENT[service.key] || theme.gold1);
  const tint = theme.isDark ? service.tint : service.lightTint;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={description}
      onPress={() => onNavigate(service.route)}
      style={({ pressed }) => [fullWidth ? styles.serviceWide : styles.serviceHalf, pressed && styles.servicePressed]}>
      <LinearGradient colors={[tint[1], tint[2]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={[styles.serviceTile, fullWidth && styles.serviceTileWide, { borderColor: accent + '61' }]}>
        <View style={[styles.serviceIcon, { backgroundColor: accent + '19', borderColor: accent + '52' }]}>
          <MaterialCommunityIcons name={service.icon} color={accent} size={26} accessible={false} />
        </View>
        <View style={[styles.serviceCopy, fullWidth && styles.serviceCopyWide]}>
          <Text style={[styles.serviceTitle, { color: theme.text, fontFamily: hi ? fonts.devanagariBold : fonts.interSemi }]}>{title}</Text>
          <Text style={[styles.serviceDescription, { color: theme.textSoft }]}>{description}</Text>
        </View>
        <View style={[styles.serviceArrow, !fullWidth && styles.serviceArrowTop]} importantForAccessibility="no-hide-descendants">
          <Chevron c={accent} size={15} />
        </View>
      </LinearGradient>
    </Pressable>
  );
});

const AllServices = React.memo(function AllServices({ onNavigate }: { onNavigate: (route: string) => void }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const { width, fontScale } = useWindowDimensions();
  const singleColumn = width < 345 || fontScale > 1.25;

  return (
    <>
      <SectionTitle label={lang === 'hi' ? 'सभी सेवाएँ' : 'All Services'} />
      <View style={styles.serviceGrid}>
        {SERVICES.map((service, index) => (
          <ServiceTile key={service.key} service={service} theme={theme} lang={lang}
            fullWidth={singleColumn || (SERVICES.length % 2 === 1 && index === SERVICES.length - 1)}
            onNavigate={onNavigate} />
        ))}
      </View>
    </>
  );
});

export function WelcomeScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const { track: playingTrack } = usePlayer();
  const chatBubbleBottom = insets.bottom + NAV_CONTENT_HEIGHT + (playingTrack ? 76 : 12);
  const { theme } = useTheme();
  const { homeLaidOut } = useLaunchFlight();
  const openMenu = () => openAppDrawer();
  const user = useCurrentUser();
  const firstName = (user?.name || 'Guest').trim().split(/\s+/)[0];
  const { config } = useAppConfig();
  // Admin-controlled hero zodiac wheel: show/hide + vertical position (App Config → Welcome screen)
  const wheelFlags = (config.featureFlags || {}) as Record<string, any>;
  const showWheel = wheelFlags.showZodiacWheel !== false; // default ON
  const wheelOffsetY = Math.max(-120, Math.min(120, Number(wheelFlags.zodiacWheelOffsetY) || 0));
  const home = useScreen('home');        // admin-managed home content (override)
  const brand = useBranding();           // logo / app name / tagline
  const t = useT();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const activeHomeBanner = [...(config.homeBanners || [])]
    .filter((banner) => banner.isActive !== false && banner.imageUrl)
    .sort((a, b) => (a.order || 0) - (b.order || 0))[0];
  const bannerImage = home.img('bannerImage') || activeHomeBanner?.imageUrl || '';

  // Daily prediction + today's panchang — fetched IN PARALLEL so each card
  // renders the moment its own data lands.
  const [pred, setPred] = useState<DailyPrediction | null>(null);
  const [predLoading, setPredLoading] = useState(true);
  const [panch, setPanch] = useState<PanchangResponse | null>(null);
  const [panchLoading, setPanchLoading] = useState(true);
  const widgetUpdate = useRef<((force:boolean)=>void) | null>(null);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state=>{
      if (state==='active') widgetUpdate.current?.(false);
    });
    return () => listener.remove();
  }, []);
  const chooseWidget = () => {
    const pin = (large:boolean) => {
      widgetUpdate.current?.(true);
      if (!widget?.pin(large)) Alert.alert('Shree Yantra',hi?
        'होम स्क्रीन पर खाली जगह दबाकर रखें। विजेट में Shree Yantra चुनें।':
        'Long press an empty area of your home screen, open Widgets and select Shree Yantra.');
    };
    Alert.alert(hi?'होम स्क्रीन विजेट':'Home screen widgets',hi?
      'बड़े विजेट में तिथि, नक्षत्र, मंत्र और पर्व भी देखें। समय भारतीय मानक समय में है।':
      'The large widget also shows tithi, nakshatra, mantra and festivals. Times are in IST.',[
        {text:hi?'रद्द करें':'Cancel',style:'cancel'},
        {text:hi?'चौघड़िया':'Choghadiya',onPress:()=>pin(false)},
        {text:hi?'पंचांग':'Panchang',onPress:()=>pin(true)}
      ]);
  };
  const [panchCity, setPanchCity] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    setPred(null);
    setPredLoading(true);
    setPanchLoading(true);
    (async () => {
      const b = await birthFromProfile().catch(() => null);
      const birth = b || WELCOME_DEFAULT_BIRTH;
      // both requests fire together — neither waits for the other
      const predTask = (b ? getPersonalRashifal('daily').then(r => ({ headline: r.headline, overall: r.top_hook, luckyNumber: r.lucky_strip.number, luckyColour: r.lucky_strip.color, luckyTime: r.lucky_strip.best_time, basis: { moonSign: r.moonSign } } as DailyPrediction)) : Promise.resolve(null))
        .then((p) => { if (on) setPred(p); })
        .catch(() => { /* offline → static dikhega */ })
        .finally(() => { if (on) setPredLoading(false); });
      const panchTask = (async () => {
        // GPS city + coords (exactly like the Panchang screen) —
        // silent fallback to the profile place when permission is missing.
        const loc = await locationForPanchang((b as any)?.place || birth.place || 'Jaipur');
        if (!on) return;
        setPanchCity(loc.city);
        const where = loc.fromGps && loc.lat != null && loc.lng != null
          ? { lat: loc.lat, lng: loc.lng }
          : { place: loc.place || loc.city };
        const pc = await getPanchang({ ...where, tz: '+05:30' }, { background: true });
        if (on) {
          setPanch(pc);
          widgetUpdate.current = force => {
            void syncWidget({where,city:loc.city,hi,today:pc},force).catch(()=>{});
          };
          widgetUpdate.current(false);
        }
      })()
        .catch(() => { /* card stays compact */ })
        .finally(() => { if (on) setPanchLoading(false); });
      await Promise.allSettled([predTask, panchTask]);
    })();
    return () => { on = false; };
    // refetch when language switches so the rashifal text re-renders in the new language
  }, [lang]);

  const d = new Date();
  const todayLabel = `${t('home.today', 'Today')}, ${d.getDate()} ${(hi ? MON_HI : MON3)[d.getMonth()]} ${d.getFullYear()}`;
  const dateShort = `${d.getDate()} ${(hi ? PANCHANG_MONTH_HI : MON3)[d.getMonth()]}`;

  // Keep the time-of-day glyph in both languages.
  const hour = d.getHours();
  const greeting = hour < 5 ? 'Good night'
    : hour < 12 ? 'Good morning'
      : hour < 17 ? 'Good afternoon'
        : hour < 21 ? 'Good evening'
          : 'Good night';
  const greetKind: 'sun' | 'moon' = hour >= 5 && hour < 17 ? 'sun' : 'moon';

  // hasPred = real rashifal loaded. _fallback / null → show honest state, NOT fabricated lucky numbers.
  const hasPred = !!(pred && !pred._fallback);
  // user's moon-sign (rashi) → dynamic rashi PNG icon used across the home cards
  // Match the sign on a personalized reading to its natal Moon basis. A name-based
  // sign is only a labelled placeholder when no chart reading is available.
  const rashiSign = hasPred ? pred?.basis?.moonSign || null : naamRashi(user?.name);
  const rashiImg = rashiImage(rashiSign);
  const rashiLabel = rashiSign
    ? hi
      ? (hasPred ? `${aSign(rashiSign, lang)} राशि` : `नाम: ${aSign(rashiSign, lang)}`)
      : `${hasPred ? 'Birth' : 'Name'}: ${rashiSign.toUpperCase()}`
    : '';
  const welcomeAccent = theme.isDark ? '#edc485' : '#854b24';
  const heroColors: [string, string, string] = theme.isDark
    ? ['#fff0c1', '#f5d797', '#d4a45b']
    : ['#3e281b', '#674325', '#845323'];
  // entrance — light fade+rise on the hero only (logo + welcome);
  // everything below mounts staggered via <Deferred> so first paint stays instant.
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 620, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [enter]);
  const rise = (start: number) => ({
    opacity: enter.interpolate({ inputRange: [start, Math.min(1, start + 0.45)], outputRange: [0, 1], extrapolate: 'clamp' as const }),
    transform: [{ translateY: enter.interpolate({ inputRange: [start, Math.min(1, start + 0.45)], outputRange: [18, 0], extrapolate: 'clamp' as const }) }],
  });

  const goNav = useCallback((route: string) => { hTap(); navigation.navigate(route); }, [navigation]);

  const openPanchang = useCallback(() => goNav('Panchang'), [goNav]);
  const openRashifal = useCallback(() => goNav('DailyPrediction'), [goNav]);
  const openBubbleChat = useCallback(() => {
    navigation.navigate('AiAstrologer', { focusComposer: true, fromHomeBubble: true });
  }, [navigation]);

  return (
    <Screen
      header={<BrandHeader showEmblem={false} onMenu={openMenu} onBell={() => navigation.navigate('Notifications')} />}
      overlay={<HomeChatBubble bottom={chatBubbleBottom} onPress={openBubbleChat} />}
      contentStyle={{ paddingBottom: chatBubbleBottom + 62 }}
    >

      {/* Subtle stars over the black backdrop. */}
      {theme.isDark && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {STARS.map((s, i) => (
            <TwinkleStar key={i} top={s.top} left={s.left} delay={(i % 4) * 420} />
          ))}
        </View>
      )}

      {/* gold glow + spinning zodiac-wheel watermark behind the brand (web .bg-zodiac-left).
          Admin can hide it and shift it up/down via App Config → Welcome screen. */}
      {showWheel && (
        <View style={[styles.watermark, { transform: [{ translateY: wheelOffsetY }] }]}
          pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <GoldGlow size={320} style={{ top: -20 }} dark={theme.isDark} />
          <View style={{ opacity: theme.isDark ? 0.56 : 0.46 }}>
            <BgZodiac size={217} dark={theme.isDark} />
          </View>
        </View>
      )}

      {/* Logo block */}
      <View style={styles.logoBlock} onLayout={homeLaidOut}>
        <BrandLogo size={61} />
        <GradientText style={styles.brandTitle} colors={heroColors}>{(brand.appName || 'Shree Yantra').toUpperCase()}</GradientText>
        <View style={styles.brandSubRow}>
          <Ornament dark={theme.isDark} />
          <View style={styles.taglineCopy}>
            <GradientText style={styles.astrology} colors={heroColors}>{(brand.tagline || 'Astrology').toUpperCase()}</GradientText>
          </View>
          <Ornament flip dark={theme.isDark} />
        </View>
      </View>

      <Animated.View style={[styles.welcomeBlock, {
        backgroundColor: theme.isDark ? '#100d0e' : '#fffaf5',
        borderColor: theme.isDark ? '#59402b' : '#e5d3bc',
      }, rise(0.14)]}>
        <LinearGradient pointerEvents="none" style={StyleSheet.absoluteFill}
          colors={theme.bgGradient}
          start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.greetRow}>
            <GreetGlyph kind={greetKind} color={welcomeAccent} />
            <Text style={[styles.greetText, { color: welcomeAccent, fontFamily: hi ? fonts.devanagari : fonts.interSemi }]}>
              {hi ? `नमस्ते, ${firstName} 🙏` : `${greeting}, ${firstName}`}
            </Text>
          </View>
          <View style={styles.welcomeTitleRow}>
            <View style={styles.welcomeTitleCopy}>
              <GradientText colors={heroColors} style={[styles.welcomeTitle, { fontFamily: hi ? fonts.devanagariBold : fonts.playfairBold }]}>
                {home.t('greeting', t('home.greeting', 'Welcome'))}{hi ? '' : `, ${firstName}`}
              </GradientText>
            </View>
            <Text style={{ fontSize: 19 }} accessible={false} importantForAccessibility="no">{hi ? '' : '🙏'}</Text>
          </View>
          <Text style={[styles.welcomeSub, { color: theme.textSoft, fontFamily: hi ? fonts.devanagari : fonts.inter }]}>
            {home.t('subtitle', t('home.dailyHoroscope', 'Your Daily Horoscope'))}
          </Text>
        </View>
        <View style={styles.zodiacBadge}>
          <View style={[styles.wzIcon, { borderColor: theme.isDark ? '#765437' : '#d9b689', backgroundColor: theme.isDark ? '#271a11' : '#fff3df' }]}>
            {rashiImg
              ? <Image source={rashiImg} style={{ width: 30, height: 30 }} resizeMode="contain" />
              : <Text style={{ fontSize: 26, color: welcomeAccent, lineHeight: 30 }}>✦</Text>}
          </View>
          {!!rashiLabel && <Text style={[styles.wzLabel, { color: welcomeAccent, fontFamily: hi ? fonts.devanagari : fonts.interSemi }]}>{rashiLabel}</Text>}
        </View>
      </Animated.View>

      <View style={styles.dailyCards}>
        <HomePanchangCard panchang={panch} city={panchCity} date={dateShort}
          loading={panchLoading} onOpen={openPanchang} />
        {!!widget && !!panch && <Pressable onPress={chooseWidget} accessibilityRole="button"
          style={({pressed})=>({backgroundColor:theme.cardBg,opacity:pressed?0.7:1,borderRadius:16,paddingHorizontal:16,paddingVertical:12,flexDirection:'row',alignItems:'center'})}>
          <Text style={{color:theme.goldText,fontSize:16,fontWeight:'600',flex:1}}>{hi?'✦  होम स्क्रीन पर विजेट जोड़ें':'✦  Add a home screen widget'}</Text>
          <Text style={{color:theme.goldText,fontSize:20}}>＋</Text>
        </Pressable>}
        <HomeRashifalCard prediction={pred} loading={predLoading} date={todayLabel}
          title={home.t('featurePredTitle', t('home.feat.pred.title', 'My Rashifal'))}
          sign={rashiSign} artwork={rashiImg} onOpen={openRashifal} />
      </View>

      {/* admin-managed home banner */}
      {bannerImage ? (
        <Image source={{ uri: avatarUrl(bannerImage) || undefined }} style={styles.banner} resizeMode="cover" />
      ) : null}

      <Deferred delay={80}>
        <AskJyotishiCard
          title={home.t('featureAiTitle', t('home.feat.ai.title', 'Ask the Astrologer'))}
          invitation={home.t('featureAiDesc', t('home.feat.ai.desc', 'Ask about your kundli, work, relationships or a good time to start something.'))}
          onPress={() => { hTap(); navigation.navigate('AiAstrologer', { focusComposer: true }); }}
        />
      </Deferred>

      <Deferred delay={160}>
        <SectionTitle label={home.t('sectionTitle', t('home.exploreFeatures', 'Explore Premium Features'))} />
        <HomePremiumServices onNavigate={goNav} />
      </Deferred>

      <Deferred delay={240}>
        <AllServices onNavigate={goNav} />
      </Deferred>
    </Screen>
  );
}

const styles = StyleSheet.create({
  watermark: { position: 'absolute', top: 13, left: 0, right: 0, alignItems: 'center', zIndex: -1 },
  twinkle: { position: 'absolute', width: 2, height: 2, borderRadius: 1, backgroundColor: '#ffe9b5', shadowColor: '#ffe9b5', shadowOpacity: 0.8, shadowRadius: 3, elevation: 2 },

  logoBlock: { alignItems: 'center', gap: 9, marginTop: 14, paddingVertical: 4 },
  banner: { width: '100%', height: 150, borderRadius: 16, marginTop: 14 },
  brandTitle: { fontFamily: fonts.cinzelXBold, fontSize: 23, letterSpacing: 2, lineHeight: 31, textAlign: 'center' },
  brandSubRow: { flexDirection: 'row', alignItems: 'center', gap: 9, maxWidth: '100%' },
  taglineCopy: { flexShrink: 1 },
  astrology: { fontFamily: fonts.cinzelSemi, fontSize: 11.5, letterSpacing: 3.8, textAlign: 'center' },

  welcomeBlock: { marginTop: 20, padding: 16, borderRadius: 18, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, overflow: 'hidden' },
  greetRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  greetText: { flexShrink: 1, fontSize: 14, lineHeight: 21 },
  welcomeTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  welcomeTitleCopy: { flexShrink: 1, minWidth: 0 },
  welcomeTitle: { fontSize: 20, lineHeight: 26 },
  welcomeSub: { fontSize: 13, lineHeight: 19, marginTop: 3 },
  zodiacBadge: { alignItems: 'center', gap: 5, maxWidth: '36%' },
  wzIcon: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  wzLabel: { fontSize: 13, lineHeight: 18, textAlign: 'center' },

  dailyCards: { marginTop: 14, gap: 10 },

  jyotishiPress: { marginTop: 14, borderRadius: radii.xl },
  jyotishiCard: { borderWidth: 1, borderRadius: radii.xl, padding: 16, gap: 12, overflow: 'hidden' },
  jyotishiTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  jyotishiText: { flex: 1, minWidth: 0, gap: 4 },
  jyotishiGuide: { fontSize: 14, lineHeight: 21 },
  jyotishiTitle: { fontSize: 23, lineHeight: 29 },
  jyotishiArt: { width: '41%', maxWidth: 154, aspectRatio: 1.32, alignItems: 'center', justifyContent: 'center' },
  jyotishiHalo: { position: 'absolute', height: '100%', aspectRatio: 1, borderRadius: radii.pill, borderWidth: 1 },
  jyotishiImage: { width: '100%', height: '100%' },
  jyotishiBubble: { borderWidth: 1, borderRadius: radii.md, borderTopLeftRadius: 4, paddingHorizontal: 12, paddingVertical: 9 },
  jyotishiInvitation: { fontSize: 13, lineHeight: 20 },
  jyotishiAction: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: radii.pill, paddingHorizontal: 14, paddingVertical: 9, gap: 8 },
  jyotishiActionSpace: { width: 18 },
  jyotishiActionLabel: { flex: 1, textAlign: 'center', fontSize: 14, lineHeight: 21 },

  // gold section header — label + thin gradient divider (Kundli SectionTitle treatment)
  secTitleWrap: { marginTop: 26, marginBottom: 14 },
  secTitleText: { fontFamily: fonts.cinzel, fontSize: 13, letterSpacing: 1.8, textTransform: 'uppercase' },
  secTitleRule: { height: 1, marginTop: 7 },

  serviceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  serviceHalf: { flexBasis: '46%', flexGrow: 1 },
  serviceWide: { flexBasis: '100%' },
  servicePressed: { opacity: 0.8 },
  serviceTile: { flex: 1, minHeight: 107, borderRadius: radii.lg, borderWidth: 1, padding: 12, gap: 7 },
  serviceTileWide: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 68 },
  serviceIcon: { width: 36, height: 36, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  serviceCopy: { gap: 2, minWidth: 0 },
  serviceCopyWide: { flex: 1 },
  serviceTitle: { fontSize: 15, lineHeight: 20 },
  serviceDescription: { fontSize: 14, lineHeight: 21 },
  serviceArrow: { justifyContent: 'center', alignItems: 'center' },
  serviceArrowTop: { position: 'absolute', top: 19, right: 14 },


  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1 },
  listLeft: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  listIc: { width: 40, height: 40, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  listLabel: { fontFamily: fonts.interMed, fontSize: 14.5 },
});
