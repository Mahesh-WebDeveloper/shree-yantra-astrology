import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, AppState, Linking, Pressable, ScrollView, SectionList, StyleSheet, Switch, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { FadeIn, FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Page } from '../components/Page';
import { TopBar } from '../components/TopBar';
import { Chevron } from '../components/icons/CommonIcons';
import { SunArt } from '../components/icons/WelcomeArt';
import { useLang } from '../i18n/LanguageProvider';
import { addReceivedListener, getDailyReminder, needsAlertSettings, setDailyReminder, syncDeliveredDailyReminders } from '../lib/notifications';
import { isDailyReminderItem, updateDailyReminderItems, useDailyReminderItems } from '../lib/dailyReminderInbox';
import { bumpUnread, getUnread, setUnread } from '../lib/notificationStore';
import { hSelect, hSuccess, hTap } from '../lib/haptics';
import {
  clearAllNotifications, deleteNotification, getNotifications, markAllNotificationsRead, markNotificationRead,
  type AppNotification,
} from '../lib/api';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';

const PALETTES = {
  dark: {
    hero: ['#392614', '#21170e', '#17110c'], card: '#181513', unread: '#241b14', controls: '#161311',
    line: '#57412c', unreadLine: '#836035', gold: '#f5cd83', text: '#fff0db', muted: '#d1bea6',
    goldTint: '#3c2c1a', plumTint: '#302538', plum: '#e2c7ed', quietTint: '#2b241f', switchOff: '#685746',
    danger: '#f2b9a5', dangerPanel: '#572b29', ripple: 'rgba(245,205,131,0.17)',
  },
  light: {
    hero: ['#fff0da', '#fff7e9', '#fffaf5'], card: '#fffaf1', unread: '#fff0d5', controls: '#f9f1e6',
    line: '#d8c3a6', unreadLine: '#c0914b', gold: '#764511', text: '#2f2219', muted: '#64503f',
    goldTint: '#f8e2b8', plumTint: '#eee4f2', plum: '#644675', quietTint: '#efe6da', switchOff: '#ad9275',
    danger: '#8a352a', dangerPanel: '#f6dbd2', ripple: 'rgba(118,69,17,0.16)',
  },
} as const;
type Palette = typeof PALETTES[keyof typeof PALETTES];
const ACTIVE = ['#fce6af', '#edc179'] as const;
const ACTIVE_INK = '#38250f';
const ENTER = FadeInDown.duration(360).reduceMotion(ReduceMotion.System);
const CONTENT_IN = FadeIn.duration(185).reduceMotion(ReduceMotion.System);
const REMINDER_HOUR = 6;

const COPY = {
  en: {
    title: 'Notifications', all: 'All', predictions: 'Predictions', offers: 'Offers', account: 'Account',
    reminder: 'Daily Rashifal reminder',
    reminderError: 'Check notification permissions in Settings, then try again.',
    today: 'Today', yesterday: 'Yesterday', earlier: 'Earlier', now: 'Just now', min: 'min ago',
    open: 'Open', more: 'Read more', detail: 'Notification',
    delete: 'Delete notification', clear: 'Clear all', clearTitle: 'Clear all notifications?',
    clearMessage: 'This will remove every notification from your inbox.', cancel: 'Cancel',
    empty: 'No new notifications. Have a lovely day.', emptyFilter: 'No notifications in this category',
    loading: 'Loading notifications…', loadError: 'Couldn’t load notifications.', retry: 'Try again',
    saveError: 'Couldn’t update notifications. Try again.',
  },
  hi: {
    title: 'सूचनाएँ', all: 'सभी', predictions: 'राशिफल', offers: 'ऑफ़र', account: 'प्रोफ़ाइल',
    reminder: 'दैनिक राशिफल अलर्ट',
    reminderError: 'सेटिंग में सूचनाओं की अनुमति जाँचें और फिर कोशिश करें।',
    today: 'आज', yesterday: 'कल', earlier: 'पहले', now: 'अभी', min: 'मिनट पहले',
    open: 'खोलें', more: 'पूरा पढ़ें', detail: 'सूचना',
    delete: 'सूचना हटाएँ', clear: 'सब साफ़ करें', clearTitle: 'सभी सूचनाएँ साफ़ करें?',
    clearMessage: 'क्या आप वाकई सभी सूचनाएँ हटाना चाहते हैं?', cancel: 'रद्द करें',
    empty: 'अभी कोई नई सूचना नहीं है। आपका दिन शुभ हो।', emptyFilter: 'इस श्रेणी में कोई सूचना नहीं है',
    loading: 'सूचनाएँ आ रही हैं…', loadError: 'अभी सूचनाएँ नहीं खुल पाईं।', retry: 'फिर कोशिश करें',
    saveError: 'बदलाव सहेजे नहीं जा सके। फिर कोशिश करें।',
  },
};
type Copy = typeof COPY.en;
type Category = 'predictions' | 'offers' | 'account';
type Filter = 'all' | Category;
const FILTERS: Filter[] = ['all', 'predictions', 'offers', 'account'];
type Day = 'today' | 'yesterday' | 'earlier';
const DAYS: Day[] = ['today', 'yesterday', 'earlier'];
const GLYPHS = {
  all: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9m-4.3 4a2 2 0 0 1-3.4 0',
  predictions: 'M12 2c1 6 4 9 10 10-6 1-9 4-10 10-1-6-4-9-10-10 6-1 9-4 10-10Z',
  offers: 'M3 8h18v4H3zm2 4v9h14v-9M12 8v13m0-13H8a2.5 2.5 0 1 1 2.2-3.5L12 8Zm0 0h4a2.5 2.5 0 1 0-2.2-3.5L12 8Z',
  account: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2',
  trash: 'M4 6h16M9 6V4h6v2m3 0-1 14H7L6 6m4 4v6m4-6v6',
  check: 'm3 12 4 4 8-9m-3 9 9-9',
  sun: 'M2 18h20M6 16a6 6 0 1 1 12 0M12 2v2m-8 2 2 2m14-2-2 2',
} as const;
function Glyph({ name, color, size = 20 }: { name: keyof typeof GLYPHS; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d={GLYPHS[name]} stroke={color} strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
const DATE_FORMAT = {
  en: new Intl.DateTimeFormat('en-IN', { month: 'short', day: 'numeric' }),
  hi: new Intl.DateTimeFormat('hi-IN-u-nu-latn', { month: 'long', day: 'numeric' }),
};
const TIMES = {
  en: new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }),
  hi: new Intl.DateTimeFormat('hi-IN-u-nu-latn', { hour: 'numeric', minute: '2-digit' }),
};
const categoryFor = (type: string): Category => type === 'account' ? 'account' : type === 'promo' ? 'offers' : 'predictions';
const routeFor = (type: string) => type === 'account' ? 'ManageSubscription' : type === 'prediction' ? 'DailyPrediction' : undefined;

function dateLabel(value: string, now: Date, lang: keyof typeof COPY): { day: Day; time: string } {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return { day: 'earlier', time: '' };
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const day = date.toDateString() === now.toDateString() ? 'today' : date.toDateString() === yesterday.toDateString() ? 'yesterday' : 'earlier';
  const minutes = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 60000));
  const time = day === 'today' && minutes < 60
    ? (minutes < 1 ? COPY[lang].now : minutes + ' ' + COPY[lang].min)
    : day === 'earlier' ? DATE_FORMAT[lang].format(date) : TIMES[lang].format(date);
  return { day, time };
}

function DailyReminderCard({ palette, dark, words, hi }: { palette: Palette; dark: boolean; words: Copy; hi: boolean }) {
  const [picking, setPicking] = useState(false);
  const [time, setTime] = useState({hour:REMINDER_HOUR, minute:0});
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const saved = await getDailyReminder();
        if (!active) return;
        setOn(saved.on);
        setTime({hour:saved.hour, minute:saved.minute});
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const toggle = async (next: boolean, hour = time.hour, minute = time.minute) => {
    if (busy) return;
    hSelect();
    setBusy(true);
    setFailed(false);
    try {
      const saved = await setDailyReminder(next, hour, minute, hi);
      if (saved) { setOn(next); setTime({hour, minute}); setPicking(false); if (next) hSuccess(); }
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Animated.View entering={ENTER}>
      <LinearGradient colors={palette.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={[styles.hero, { borderColor: palette.line }]}>
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={styles.sunArt}>
          <SunArt size={158} dark={dark} />
        </View>
        <View style={styles.reminderRow}>
          <View style={styles.grow}>
            <Text accessibilityRole="header" style={[styles.reminderTitle, hi && styles.hindiBold, { color: palette.text }]}>
              {words.reminder}
            </Text>
            <Pressable accessibilityRole="button" accessibilityState={{expanded:picking}} disabled={busy} onPress={() => setPicking(!picking)} style={[styles.timeTag, { backgroundColor: palette.goldTint }]}>
              <Glyph name="sun" size={17} color={palette.gold} />
              <Text style={[styles.small, hi && styles.hindi, { color: palette.gold }]}>{hi
                ? `हर ${time.hour < 12 ? 'सुबह' : time.hour < 17 ? 'दोपहर' : 'शाम'} ${time.hour % 12 || 12}${time.minute ? ':'+String(time.minute).padStart(2,'0') : ''} बजे`
                : `Daily at ${time.hour % 12 || 12}:${String(time.minute).padStart(2,'0')} ${time.hour < 12 ? 'AM' : 'PM'}`}</Text>
              <Chevron dir={picking ? 'up' : 'down'} color={palette.gold} size={13}/>
            </Pressable>
          </View>
            <Switch accessibilityLabel={words.reminder} value={on} disabled={busy} onValueChange={(next) => void toggle(next)}
              trackColor={{ true: '#c58e46', false: palette.switchOff }} thumbColor={on ? '#ffe7b3' : '#fff7ec'} />
        </View>
        {picking && <View style={styles.hours}>{[6,7,8,9].map(hour =>
          <Pressable key={hour} accessibilityRole="button" accessibilityState={{selected:hour===time.hour && !time.minute}}
            disabled={busy} onPress={() => void toggle(on,hour,0)} style={[styles.bulkButton,{backgroundColor:hour===time.hour ? palette.goldTint : palette.controls}]}>
            <Text style={{color:palette.gold}}>{hour}{hi ? ' बजे' : ' AM'}</Text>
          </Pressable>)}</View>}
        {failed && <Text accessibilityRole="alert" style={[styles.small, { color: palette.danger }]}>{words.reminderError}</Text>}
      </LinearGradient>
    </Animated.View>
  );
}

function NotificationRow({ note, group, time, busy, palette, words, hi, onOpen, onDelete }: {
  note: AppNotification; group: Category; time: string; busy: boolean; palette: Palette; words: Copy; hi: boolean;
  onOpen: () => void; onDelete: () => void;
}) {
  const unread = !note.read;
  const long = (note.body?.length || 0) > 90 || note.body?.includes('\n');
  const tint = group === 'account' ? palette.plumTint : group === 'offers' ? palette.goldTint : palette.quietTint;
  const accent = group === 'account' ? palette.plum : palette.gold;
  return (
    <ReanimatedSwipeable containerStyle={styles.rowSpacing} enabled={!busy} dragOffsetFromLeftEdge={28} dragOffsetFromRightEdge={24} friction={1.8} rightThreshold={60} overshootRight={false}
        onSwipeableOpen={() => { if (!busy) onDelete(); }}
        renderRightActions={() => (
          <Pressable accessibilityRole="button" accessibilityLabel={words.delete} onPress={onDelete}
            disabled={busy} style={[styles.swipeDel, { backgroundColor: palette.dangerPanel }]}>
            <Glyph name="trash" size={20} color={palette.danger} />
            <Text style={[styles.actionText, hi && styles.hindi, { color: palette.danger }]}>{hi ? 'हटाएँ' : 'Delete'}</Text>
          </Pressable>
        )}>
        <View style={[styles.row, {
          borderColor: unread ? palette.unreadLine : palette.line,
          backgroundColor: unread ? palette.unread : palette.card,
        }]}>
          <Pressable accessibilityRole="button"
            accessibilityLabel={[note.title, unread && (hi ? 'नई' : 'New'), time].filter(Boolean).join('. ')}
            accessibilityHint={note.body ? words.more : undefined}
            accessibilityActions={[{name:"delete",label:words.delete}]} onAccessibilityAction={e => { if (e.nativeEvent.actionName==="delete" && !busy) onDelete(); }}
            onPress={onOpen} android_ripple={{ color: palette.ripple }} style={styles.rowMain}>
            <View style={[styles.rowIcon, { backgroundColor: tint }]}><Glyph name={group} color={accent} /></View>
            <View style={styles.grow}>
              <View style={styles.meta}>
                <Text style={[styles.small, hi && styles.hindi, { color: accent }]}>{words[group]}</Text>
                {!!time && <Text style={[styles.small, { color: palette.muted }]}>• {time}</Text>}
              </View>
              <Text style={[styles.rowTitle, hi && styles.hindiBold, { color: palette.text }]}>{note.title}</Text>
              <Text numberOfLines={2} style={[styles.message, hi && styles.hindi, { color: palette.muted }]}>{note.body}</Text>
              {long && <View style={styles.more}>
                <Text style={[styles.actionText, hi && styles.hindi, { color: palette.gold }]}>{words.more}</Text>
                <Chevron dir="right" color={palette.gold} size={14} />
              </View>}
            </View>
          </Pressable>
        </View>
    </ReanimatedSwipeable>
  );
}

export function NotificationsScreen({ navigation }: any) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const language = hi ? 'hi' : 'en';
  const words = COPY[language];
  const palette = PALETTES[theme.name];
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const compact = width < 355 || fontScale > 1.25;
  const [filter, setFilter] = useState<Filter>('all');
  const [notes, setNotes] = useState<AppNotification[] | null>(null);
  const localNotes = useDailyReminderItems(hi);
  const [detail, setDetail] = useState<{ note: AppNotification; group: Category; time: string } | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [quietAlerts, setQuietAlerts] = useState(false);
  const focused = useIsFocused();
  const [dialog,setDialog] = useState<'menu'|'confirm'|null>(null);
  const [readBatch,setReadBatch] = useState(0);
  const [foreground,setForeground] = useState(AppState.currentState === 'active');
  const completedBatch = useRef(0);
  const pendingRefresh = useRef(false);
  const mutation = useRef(false);
  const loadId = useRef(0);

  const load = useCallback(async () => {
    if (mutation.current) { pendingRefresh.current=true; return; }
    const id = ++loadId.current;
    setLoadError(false);
    try {
      const result = await getNotifications();
      if (id === loadId.current) {
        setNotes(result.notifications || []);
        if (result.unreadCount || result.notifications?.length === 100) setReadBatch(batch => batch + 1);
        setUnread(result.unreadCount || 0);
      }
    } catch {
      if (id === loadId.current) setLoadError(true);
    }
  }, []);
  useFocusEffect(useCallback(() => {
    setForeground(AppState.currentState === 'active');
    void load();
    let active = true;
    const checkAlerts = () => { void needsAlertSettings().then(value => { if (active) setQuietAlerts(value); }).catch(() => {}); };
    checkAlerts();
    void syncDeliveredDailyReminders().catch(() => {});
    const received = addReceivedListener(source => { if (source === 'push') void load(); });
    const resume = AppState.addEventListener('change', state => { setForeground(state === 'active'); if (state === 'active') { checkAlerts(); void load(); } });
    return () => { active = false; loadId.current++; received(); resume.remove(); };
  }, [load, language]));

  const sections = useMemo(() => {
    const now = new Date();
    const groups = { today: [], yesterday: [], earlier: [] } as Record<Day, { note: AppNotification; group: Category; time: string }[]>;
    const combined = [...localNotes, ...(notes ?? [])].sort((a, b) =>
      Date.parse(b.sentAt || b.createdAt) - Date.parse(a.sentAt || a.createdAt));
    for (const note of combined) {
      const group = categoryFor(note.type);
      if (filter !== 'all' && filter !== group) continue;
      const { day, time } = dateLabel(note.sentAt || note.createdAt, now, language);
      groups[day].push({ note, group, time });
    }
    return DAYS.map((day) => ({ key: day, day, data: groups[day] })).filter((section) => section.data.length > 0);
  }, [notes, localNotes, filter, language]);



  const update = useCallback(async (next: AppNotification[], delta: number | 'clear', send: () => Promise<number | undefined>) => {
    if (!notes || mutation.current) return;
    mutation.current = true;
    loadId.current++;
    setBusy(true);
    setSaveError(false);
    setNotes(next);
    const unreadBefore = getUnread();
    if (delta === 'clear') setUnread(0); else bumpUnread(delta);
    try {
      const count = await send();
      if (typeof count === 'number') setUnread(count);
    } catch {
      setNotes(notes);
      if (delta === 'clear') bumpUnread(unreadBefore); else bumpUnread(-delta);
      setSaveError(true);
    } finally {
      mutation.current = false;
      setBusy(false);
      if (pendingRefresh.current) { pendingRefresh.current=false; void load(); }
    }
  }, [notes, load]);

  const read = (note: AppNotification) => {
    if (!note.read && notes) {
      void update(notes.map((n) => n._id === note._id ? { ...n, read: true } : n), -1, async () => {
        await markNotificationRead(note._id);
        return undefined;
      });
    }
  };
  const open = (note: AppNotification, group: Category, time: string) => {
    hTap();
    if (isDailyReminderItem(note._id)) {
      void updateDailyReminderItems([note._id], 'read').catch(() => setSaveError(true));
      navigation.navigate('DailyPrediction', { dailyReminderId: note._id });
      return;
    }
    read(note);
    if (note.body) {
      setDetail({ note, group, time });
      return;
    }
    const route = routeFor(note.type);
    if (route) requestAnimationFrame(() => navigation.navigate(route));
  };
  const deleteOne = (note: AppNotification) => {
    if (mutation.current) return;
    hTap();
    if (isDailyReminderItem(note._id)) {
      void updateDailyReminderItems([note._id], 'delete').catch(() => setSaveError(true));
      return;
    }
    if (!notes) return;
    void update(notes.filter((n) => n._id !== note._id), note.read ? 0 : -1, async () => (await deleteNotification(note._id)).unreadCount);
  };
  useEffect(() => {
    const unreadLocal = localNotes.filter(note => !note.read).map(note => note._id);
    if (!focused || !foreground || !unreadLocal.length) return;
    const timer = setTimeout(() => {
      if (AppState.currentState === 'active') {
        void updateDailyReminderItems(unreadLocal, 'read').catch(() => setSaveError(true));
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [focused, foreground, localNotes]);
  useEffect(() => {
    if (!focused || !foreground || busy || !notes?.length || completedBatch.current === readBatch) return;
    const timer = setTimeout(() => {
      if (mutation.current || AppState.currentState !== 'active') return;
      completedBatch.current = readBatch;
      void update(notes.map(n => ({...n,read:true})), 'clear', async () => (await markAllNotificationsRead()).unreadCount);
    },1500);
    return () => clearTimeout(timer);
  },[focused,foreground,busy,notes,readBatch,update]);

  const clearAll = () => {
    setDialog(null);
    if (mutation.current) return;
    hTap();
    void updateDailyReminderItems(localNotes.map(note => note._id), 'delete').catch(() => setSaveError(true));
    if (notes?.length) void update([], 'clear', async () => (await clearAllNotifications()).unreadCount);
  };

  const surface = theme.isDark ? '#0F0D0A' : theme.bgDeep;
  const detailRoute = detail ? routeFor(detail.note.type) : undefined;

  return (
    <Page scroll={false} title={words.title} onBack={() => navigation.goBack()} contentStyle={styles.page}
      surfaceColor={surface}
      right={notes?.length || localNotes.length ? <Text style={{color:palette.gold,fontSize:23}}>⋮</Text> : undefined}
      rightLabel={hi ? 'सूचना विकल्प' : 'Notification options'} onRight={() => setDialog('menu')}>
      <Modal transparent visible={!!dialog} animationType="fade" onRequestClose={() => setDialog(null)}>
        <View style={[styles.overlay,dialog==='menu' && styles.topMenu]}>
          <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => setDialog(null)}/>
          <View accessibilityViewIsModal style={[styles.dialog,{backgroundColor:palette.card,borderColor:palette.line}]}>
            {dialog==='menu' ? <Pressable accessibilityRole="menuitem" onPress={() => setDialog('confirm')} style={styles.bulkButton}>
              <Glyph name="trash" color={palette.gold}/><Text style={{color:palette.gold}}>{words.clear}</Text>
            </Pressable> : <>
              <Text style={[styles.reminderTitle,{color:palette.text}]}>{words.clearTitle}</Text>
              <Text style={[styles.message,{color:palette.muted}]}>{words.clearMessage}</Text>
              <View style={styles.hours}>
                <Pressable accessibilityRole="button" onPress={() => setDialog(null)} style={styles.bulkButton}><Text style={{color:palette.text}}>{words.cancel}</Text></Pressable>
                <Pressable accessibilityRole="button" disabled={busy} onPress={clearAll} style={[styles.bulkButton,{backgroundColor:palette.goldTint}]}><Text style={{color:palette.gold}}>{hi ? 'साफ़ करें' : 'Clear'}</Text></Pressable>
              </View>
            </>}
          </View>
        </View>
      </Modal>
      {detail && <Modal animationType="fade" onRequestClose={() => setDetail(null)}>
        <SafeAreaProvider>
          <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.reader, { backgroundColor: surface }]}>
            <TopBar title={words.detail} onBack={() => setDetail(null)} />
            <ScrollView style={styles.reader} contentContainerStyle={styles.readerContent}>
              <Text style={[styles.small, hi && styles.hindi, { color: palette.gold }]}>
                {[words[detail.group], detail.time].filter(Boolean).join(' • ')}
              </Text>
              <Text accessibilityRole="header" style={[styles.readerTitle, hi && styles.hindiBold, { color: palette.text }]}>
                {detail.note.title}
              </Text>
              <Text selectable style={[styles.readerBody, hi && styles.hindi, { color: palette.text }]}>
                {detail.note.body}
              </Text>
              {detailRoute && <Pressable accessibilityRole="button" style={[styles.bulkButton, { backgroundColor: palette.goldTint }]}
                onPress={() => {
                  setDetail(null);
                  requestAnimationFrame(() => navigation.navigate(detailRoute));
                }}>
                <Text style={[styles.actionText, hi && styles.hindi, { color: palette.gold }]}>{words.open}</Text>
                <Chevron dir="right" color={palette.gold} size={16} />
              </Pressable>}
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>}
      <View accessibilityRole="tablist"
        style={[styles.filters, compact && styles.filtersWrap, { borderColor: palette.line, backgroundColor: palette.controls }]}>
        {FILTERS.map((key) => {
          const selected = key === filter;
          const color = selected ? ACTIVE_INK : palette.muted;
          return (
            <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected }}
              onPress={() => { if (!selected) { hSelect(); setFilter(key); } }}
              android_ripple={{ color: palette.ripple, foreground: true }}
              style={[styles.filter, compact && styles.filterHalf, selected && { backgroundColor: ACTIVE[1] }]}>
              {selected && <LinearGradient colors={ACTIVE} style={StyleSheet.absoluteFill} pointerEvents="none" />}
              <View style={styles.filterContent}>
                <Glyph name={key} color={color} size={17} />
                <Text style={[styles.filterText, hi && styles.hindi, { color }]}>{words[key]}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <SectionList
        key={filter}
        style={styles.list}
        contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 24 }]}
        sections={sections}
        keyExtractor={item => item.note._id}
        stickySectionHeadersEnabled={false}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={7}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <DailyReminderCard palette={palette} dark={theme.isDark} words={words} hi={hi} />

            {quietAlerts && (
              <Pressable accessibilityRole="button" onPress={() => {
                Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', [
                  { key: 'android.provider.extra.APP_PACKAGE', value: 'com.shreeyantra.astrology' },
                ]).catch(() => Linking.openSettings()).catch(() => {});
              }} style={[styles.bulkButton, { backgroundColor: palette.goldTint }]}>
                <Glyph name="all" size={16} color={palette.gold} />
                <Text style={[styles.actionText, styles.grow, hi && styles.hindi, { color: palette.gold }]}>
                  {hi ? 'आवाज़ और पॉप-अप की सेटिंग खोलें' : 'Open sound and pop-up settings'}
                </Text>
                <Chevron dir="right" color={palette.gold} size={14} />
              </Pressable>
            )}
            {saveError && <Text accessibilityRole="alert" style={[styles.alert, { backgroundColor: palette.dangerPanel, color: palette.danger }]}>{words.saveError}</Text>}
            {loadError && (
              <View style={[styles.loadError, { borderColor: palette.line, backgroundColor: palette.card }]}>
                <Text accessibilityRole="alert" style={[styles.message, styles.grow, { color: palette.text }]}>{words.loadError}</Text>
                <Pressable accessibilityRole="button" onPress={() => void load()} style={[styles.bulkButton, { backgroundColor: palette.goldTint }]}>
                  <Text style={[styles.actionText, hi && styles.hindi, { color: palette.gold }]}>{words.retry}</Text>
                </Pressable>
              </View>
            )}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.groupLabel}>
            <Text accessibilityRole="header" style={[styles.day, hi && styles.hindiBold, { color: palette.gold }]}>
              {words[section.day]}
            </Text>
            <View style={[styles.separator, { backgroundColor: palette.line }]} />
            <Text style={[styles.count, { backgroundColor: palette.quietTint, color: palette.muted }]}>
              {section.data.length}
            </Text>
          </View>
        )}
        renderItem={({ item: { note, group, time } }) => (
          <NotificationRow note={note} group={group} time={time}
            busy={busy} palette={palette} words={words} hi={hi}
            onOpen={() => open(note, group, time)} onDelete={() => deleteOne(note)} />
        )}
        ListEmptyComponent={loadError ? null : (
          <Animated.View key={notes === null ? 'loading' : filter} entering={CONTENT_IN}
            style={[styles.empty, { borderColor: palette.line, backgroundColor: palette.card }]}>
            {notes === null ? <ActivityIndicator color={palette.gold} /> : (
              <View style={[styles.emptyIcon, { backgroundColor: palette.goldTint }]}>
                <Glyph name={notes?.length ? filter : 'all'} size={25} color={palette.gold} />
              </View>
            )}
            <Text accessibilityLiveRegion="polite" style={[styles.emptyText, hi && styles.hindi, { color: palette.text }]}>
              {notes === null ? words.loading : !notes.length || filter === 'all' ? words.empty : words.emptyFilter}
            </Text>
          </Animated.View>
        )}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  overlay:{flex:1,backgroundColor:'#0008',padding:22,justifyContent:'center'},
  topMenu:{alignItems:'flex-end',justifyContent:'flex-start',paddingTop:55},
  dialog:{borderRadius:17,borderWidth:1,padding:16,gap:8},
  hours:{flexDirection:'row',flexWrap:'wrap',justifyContent:'flex-end',gap:8},
  page: { paddingTop: 12, paddingBottom: 0 },
  list: { flex: 1 },
  listContent: { flexGrow: 1, paddingTop: 12 },
  listHeader: { gap: 10, marginBottom: 10 },
  grow: { flex: 1, minWidth: 0 },
  hindi: { fontFamily: fonts.devanagari },
  hindiBold: { fontFamily: fonts.devanagariBold },
  hero: { borderWidth: 1, borderRadius: 23, overflow: 'hidden', paddingHorizontal: 15, paddingVertical: 10, gap: 6 },
  sunArt: { position: 'absolute', right: -22, top: -36, opacity: 0.24 },
  reminderRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  timeTag: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5 },
  reminderTitle: { fontFamily: fonts.playfairBold, fontSize: 18, marginBottom: 3 },
  small: { fontFamily: fonts.interSemi, fontSize: 11.5, flexShrink: 1 },
  filters: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 16, borderWidth: 1 },
  filtersWrap: { flexWrap: 'wrap' },
  filter: { flex: 1, minHeight: 49, borderRadius: 12, overflow: 'hidden' },
  filterHalf: { flexBasis: '46%' },
  filterContent: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, padding: 4 },
  filterText: { fontFamily: fonts.interSemi, fontSize: 11, textAlign: 'center' },
  bulkButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 44, paddingHorizontal: 9, borderRadius: 12, overflow: 'hidden' },
  count: { minWidth: 26, paddingHorizontal: 8, paddingVertical: 3, textAlign: 'center', borderRadius: 11, fontFamily: fonts.interSemi, fontSize: 12 },
  groupLabel: { marginTop: 4, marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  day: { fontFamily: fonts.interSemi, fontSize: 13 },
  separator: { flex: 1, height: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'flex-start', borderWidth: 1, borderRadius: 17, overflow: 'hidden' },
  unreadDot: { width: 7, height: 7, borderRadius: 4 },
  rowSpacing: { marginBottom: 10 },
  rowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 12, paddingVertical: 12, gap: 11 },
  rowIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 9, rowGap: 3 },
  rowTitle: { fontFamily: fonts.playfairBold, fontSize: 17, marginTop: 3 },
  message: { fontFamily: fonts.inter, fontSize: 14, lineHeight: 20, marginTop: 2 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  reader: { flex: 1 },
  readerContent: { padding: 20, paddingBottom: 28, gap: 14 },
  readerTitle: { fontFamily: fonts.playfairBold, fontSize: 23, lineHeight: 32 },
  readerBody: { fontFamily: fonts.inter, fontSize: 16, lineHeight: 26 },
  actionText: { fontFamily: fonts.interSemi, fontSize: 12 },
  swipeDel: { width: 80, marginLeft: 6, borderRadius: 17, gap: 5, justifyContent: 'center', alignItems: 'center' },
  empty: { flexGrow:1,minHeight: 155, padding: 18, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  emptyIcon: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontFamily: fonts.interSemi, fontSize: 14, textAlign: 'center' },
  loadError: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 15, borderWidth: 1, padding: 8 },
  alert: { fontFamily: fonts.interMed, fontSize: 13, borderRadius: 12, padding: 9 },
});
