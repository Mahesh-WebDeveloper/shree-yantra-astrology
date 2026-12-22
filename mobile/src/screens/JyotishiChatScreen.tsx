import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Image, Modal, Share, ScrollView, FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View,
  useWindowDimensions, type ListRenderItem, type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAvoidingView, useKeyboardController } from 'react-native-keyboard-controller';
import Animated, { cancelAnimation, Easing, FadeIn, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { PressableScale } from '../components/PressableScale';
import { Page } from '../components/Page';
import { AnswerView } from '../components/AnswerView';
import * as Speech from 'expo-speech';
import { chatContext } from '../lib/jyotishiMemory';
import { Dictate, MemoryEditor } from '../components/JyotishiTools';
import { SpeakButton } from '../components/SpeakButton';
import { GlassReflection } from '../components/GlassReflection';
import { ChatHistoryModal, HistoryIcon } from '../components/ChatHistoryModal';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';
import { askAiAstrologer, AiAstrologerResponse, getChatPage, ChatTurnDto } from '../lib/api';
import { clearCachedChat, loadCachedChat, saveCachedChatTurn } from '../lib/chatCache';
import { getStoredUser } from '../lib/auth';
import { birthFromProfile } from '../lib/birth';
import { hTap } from '../lib/haptics';
import { track } from '../lib/analytics';
import { aAstroText } from '../i18n/astro';
import { useLang } from '../i18n/LanguageProvider';

const REPLY_APPEAR = FadeIn.duration(180).reduceMotion(ReduceMotion.System);
const newConversationId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);

type ChatTurn = {
  id: string;
  question: string;
  response?: AiAstrologerResponse;
  loading?: boolean;
  animateReply?: boolean;
  error?: string;
  createdAt: string;
  previous?: { question: string; answer: string }[];
};

const RETRYABLE_ERROR = /timed out|Network request failed|Failed to fetch|NetworkError|temporarily unavailable|timeout|504|503|502|429|408|समय सीमा|नेटवर्क अनुरोध/i;

function StarIcon({ color, size = 19 }: { color: string; size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <Path d="m12 2 2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2L12 2Z" />
  </Svg>;
}

function SendIcon({ color }: { color: string }) {
  return <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M4 12h16m-7-7 7 7-7 7" />
  </Svg>;
}

function timeOf(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hour = date.getHours();
  return `${hour % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

const fromDto = (turn: ChatTurnDto): ChatTurn => ({
  id: turn.id,
  question: turn.question,
  response: turn.response || undefined,
  createdAt: turn.createdAt,
});

function mergeHistory(current: ChatTurn[], remote: ChatTurn[]): ChatTurn[] {
  const matches = (local: ChatTurn, saved: ChatTurn) => saved.id === local.id ||
    (!/^[a-f0-9]{24}$/i.test(local.id) && saved.question === local.question &&
      Math.abs(new Date(saved.createdAt).getTime() - new Date(local.createdAt).getTime()) < 120000);
  const localOnly = current.filter((local) => !remote.some((saved) => matches(local, saved)));
  const mergedRemote = remote.map((saved) => {
    const local = current.find((turn) => matches(turn, saved));
    return local && (local.loading || local.error || (local.response && (!saved.response || local.id === saved.id))) ? local : saved;
  });
  return [...localOnly, ...mergedRemote].sort((a, b) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function AiAstrologerScreen({ navigation, route }: any) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [memory,setMemory]=useState(false);
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<ChatTurn[]>([]);
  const [sending, setSending] = useState(false);
  const [needsBirth, setNeedsBirth] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(newConversationId);
  const [opening, setOpening] = useState(false);
  const isFocused = useIsFocused();
  const initialSentRef = useRef(false);
  const autoFocused = useRef(false);
  const sendingRef = useRef(false);
  const listRef = useRef<FlatList<ChatTurn>>(null);
  const inputRef = useRef<TextInput>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const pageBusy = useRef(false);
  const historyRevision = useRef(0);
  const cacheRevision = useRef(0);
  const historyRef = useRef(history);
  const { setEnabled: setKeyboardEnabled } = useKeyboardController();

  useLayoutEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    // Keep receiving the keyboard close event when a child screen covers chat.
    setKeyboardEnabled(true);
    return () => setKeyboardEnabled(false);
  }, [setKeyboardEnabled]);

  useFocusEffect(useCallback(() => {
    if (autoFocused.current || !route.params?.focusComposer || route.params?.question) return;
    const focusComposer = () => {
      if (autoFocused.current || !navigation.isFocused() || !inputRef.current) return;
      autoFocused.current = true;
      inputRef.current.focus();
    };
    const unsubscribe = navigation.addListener('transitionEnd', (event: { data: { closing: boolean } }) => {
      if (!event.data.closing) focusComposer();
    });
    // Also allow entry points with no stack transition.
    const fallback = setTimeout(focusComposer, 400);
    return () => {
      unsubscribe();
      clearTimeout(fallback);
    };
  }, [navigation, route.params?.focusComposer, route.params?.question]));

  useFocusEffect(useCallback(() => {
    let active = true;
    birthFromProfile().then((birth) => { if (active) setNeedsBirth(!birth); })
      .catch(() => { if (active) setNeedsBirth(true); });
    return () => { active = false; };
  }, []));

  const sendQuestion = useCallback(async (raw: string, retryId?: string) => {
    const text = raw.trim();
    if (!text || sendingRef.current) return;
    void Speech.stop();
    if (/(?:15|१५|पंद्रह|पन्द्रह|fifteen|pandrah)\s*(?:दिन|days?|din)/i.test(text) && /गाड़ी|गाडी|वाहन|कार |बाइक|\bcar\b|bike|vehicle|gaadi|gadi|vahan/i.test(text) && /मुहूर्त|मुहुरत|मुहूर्त्त|खरीद|कब|शुभ|muh[ua]r|kharid|khare+d|buy|purchase|auspicious/i.test(text)) {
      Keyboard.dismiss();
      navigation.navigate('MuhuratFinder',{categoryKey:'vehicle',days:15});
      return;
    }
    sendingRef.current = true;
    setSending(true);
    const revision = historyRevision.current;
    const cacheVersion = cacheRevision.current;
    try {
      const [birth, user] = await Promise.all([birthFromProfile().catch(() => null), getStoredUser().catch(() => null)]);
      if (revision !== historyRevision.current) return;
      if (!birth) {
        setNeedsBirth(true);
        setQuestion(text);
        return;
      }
      setNeedsBirth(false);
      hTap();
      Keyboard.dismiss();
      setQuestion(draft => draft.trim() === text ? '' : draft);
      const id = retryId || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const recentTurns = historyRef.current;
      const retryTurn = retryId ? recentTurns.find(turn => turn.id === retryId) : undefined;
      const createdAt = retryTurn?.createdAt || new Date().toISOString();
      const previous = retryTurn?.previous ?? recentTurns.filter(turn => turn.response?.answer && turn.createdAt < createdAt)
        .slice(0, 8).reverse().map(turn => ({ question: turn.question, answer: turn.response!.answer.slice(0, 1800) }));
      const pending = { id, question: text, loading: true, createdAt, previous };
      setHistory(turns => retryId ? turns.map(turn => turn.id === retryId ? pending : turn) : [pending, ...turns]);
      if (!retryId) listRef.current?.scrollToOffset({ offset: 0, animated: false });
      try {
        const context = await chatContext(user?.id,birth,text).catch(()=>({}));
        if (revision !== historyRevision.current) return;
        const response = await askAiAstrologer({ ...birth, question: text, previous, ...context, conversationId, appLanguage: hi ? 'hi' : 'en' });
        track('ai_ask', undefined, { length: text.length });
        const savedId = response.messageId || id;
        if (cacheVersion === cacheRevision.current) {
          void saveCachedChatTurn(user?.id, { id: savedId, conversationId, question: text, response, createdAt });
        }
        if (revision !== historyRevision.current) return;
        setHistory((turns) => turns.map((turn) => turn.id === id
          ? { ...turn, id: savedId, response, loading: false, animateReply: true, error: undefined } : turn));
      } catch (error: any) {
        if (revision !== historyRevision.current) return;
        const message = String(error?.message || '');
        const friendly = RETRYABLE_ERROR.test(message)
          ? (hi ? 'उत्तर आने में समय लग रहा है। कृपया फिर कोशिश करें।' : 'This is taking longer than expected. Please try again.')
          : (message || (hi ? 'अभी उत्तर नहीं मिल पाया। फिर कोशिश करें।' : 'Could not get an answer. Please try again.'));
        track('ai_error', 'AiAstrologer', { code: error?.code || 'unknown' });
        setHistory((turns) => turns.map((turn) => turn.id === id
          ? { ...turn, loading: false, error: friendly } : turn));
      }
    } finally {
      if (revision === historyRevision.current) {
        sendingRef.current = false;
        setSending(false);
      }
    }
  }, [hi, conversationId, navigation]);

  const switchChat = (nextId: string | null, draft = '') => {
    historyRevision.current++;
    sendingRef.current = false;
    pageBusy.current = false;
    historyRef.current = [];
    Keyboard.dismiss();
    setConversationId(nextId);
    setHistoryOpen(false);
    setQuestion(draft);
    setHistory([]);
    setCursor(null);
    setLoadingOlder(false);
    setOpening(false);
    setSending(false);
  };

  const continueChat = async (turn: ChatTurnDto) => {
    const nextId = turn.conversationId ?? null;
    if (nextId === conversationId && historyRef.current.length) {
      setHistoryOpen(false);
      return;
    }
    switchChat(nextId);
    const revision = historyRevision.current;
    setOpening(true);
    try {
      const page = await getChatPage(nextId);
      if (revision !== historyRevision.current) return;
      setHistory(page.turns.length ? page.turns.map(fromDto) : [fromDto(turn)]);
      setCursor(page.nextCursor);
    } catch {
      const user = await getStoredUser().catch(() => null);
      const cached = (await loadCachedChat(user?.id)).filter(item => (item.conversationId ?? null) === nextId);
      if (revision !== historyRevision.current) return;
      setHistory(mergeHistory([fromDto(turn)], cached.map(item => fromDto({ ...item, response: item.response ?? null }))));
    } finally {
      if (revision === historyRevision.current) setOpening(false);
    }
  };

  useEffect(() => {
    if (initialSentRef.current) return;
    initialSentRef.current = true;
    const initial = String(route?.params?.question || '').trim();
    if (initial) void sendQuestion(initial);
  }, [route?.params?.question, sendQuestion]);

  const loadOlder = useCallback(async () => {
    if (!cursor || pageBusy.current) return;
    const revision = historyRevision.current;
    pageBusy.current = true;
    setLoadingOlder(true);
    try {
      const page = await getChatPage(conversationId, cursor);
      if (revision !== historyRevision.current) return;
      setHistory(turns => mergeHistory(turns, page.turns.map(fromDto)));
      setCursor(page.nextCursor);
    } catch { /* The older-page button retries this cursor. */ }
    finally {
      if (revision === historyRevision.current) {
        pageBusy.current = false;
        setLoadingOlder(false);
      }
    }
  }, [conversationId, cursor]);
  const canSend = !!question.trim() && !sending && !opening;
  const addBirthDetails = useCallback(() => navigation.navigate('EditProfile'), [navigation]);
  const focus = useSharedValue(0);
  const focusRing = useAnimatedStyle(() => ({ opacity: focus.value }));

  const glassSurface = theme.isDark ? 'rgba(36,28,23,0.82)' : 'rgba(255,252,246,0.87)';
  const title = hi ? (width < 380 ? 'ज्योतिषी चैट' : 'ज्योतिषी से बातचीत') : 'Astrology Chat';
  return <Page surfaceColor={theme.bgDeep} title={title} onBack={() => navigation.goBack()} scroll={false}
    headerActions={<View style={styles.headerActions}>
      <Pressable accessibilityRole="button" accessibilityLabel={hi?'ज्योतिषी की यादें':'Memory settings'} onPress={()=>{Keyboard.dismiss();setMemory(true)}} style={[styles.headerButton,{borderColor:theme.cardBorder,backgroundColor:glassSurface}]}>
        <Feather name="bookmark" size={18} color={theme.goldText}/>
      </Pressable>
      <PressableScale accessibilityRole="button" accessibilityLabel={hi ? 'पुरानी बातचीत देखें' : 'Open chat history'}
        onPress={() => { Keyboard.dismiss(); setHistoryOpen(true); }} ripple={null}
        style={[styles.headerButton, { borderColor: theme.cardBorder, backgroundColor: glassSurface }]}>
        <HistoryIcon color={theme.goldText} size={18} />
      </PressableScale>
    </View>}
    contentStyle={{ paddingHorizontal: 0, paddingTop: 0, paddingBottom: insets.bottom, overflow: 'hidden' }}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding"
        enabled={isFocused && !historyOpen} keyboardVerticalOffset={insets.top + 57}>
        <ChatThread key={conversationId ?? 'legacy'} turns={history} loadOlder={cursor ? loadOlder : undefined} loadingOlder={loadingOlder} opening={opening} needsBirth={needsBirth} sending={sending}
          listRef={listRef} onSend={sendQuestion} addBirthDetails={addBirthDetails} />

        <View style={styles.composer}>
          <View style={[styles.inputShell, { borderColor: theme.cardBorder, backgroundColor: glassSurface }]}>
            <GlassReflection accent={theme.gold1} dark={theme.isDark} />
            <Animated.View pointerEvents="none" style={[styles.focusRing, { borderColor: theme.gold2 }, focusRing]} />
            <Dictate hi={hi} insert={words=>setQuestion(old=>(old+' '+words).trim().slice(0,900))}/>
            <TextInput ref={inputRef} onFocus={() => { autoFocused.current = true; focus.value = withTiming(1, { duration: 150 }); }}
              onBlur={() => { focus.value = withTiming(0, { duration: 120 }); }} selectionColor={theme.gold2} value={question} onChangeText={setQuestion} multiline maxLength={900}
              placeholder={hi ? 'अपना सवाल लिखें…' : 'Write your question…'} placeholderTextColor={theme.textMuted}
              accessibilityLabel={hi ? 'अपना सवाल लिखें' : 'Write your question'}
              style={[styles.input, { color: theme.text }]} textAlignVertical="center" />
            <PressableScale accessibilityRole="button" accessibilityLabel={hi ? 'सवाल भेजें' : 'Send question'}
              disabled={!canSend} onPress={() => void sendQuestion(question)} haptic="none" ripple={null}
              style={[styles.sendButton, { backgroundColor: canSend ? theme.gold1 : theme.cardBorder }]}>
              <SendIcon color={canSend ? theme.goldInk : theme.textMuted} />
            </PressableScale>
          </View>
        </View>
      </KeyboardAvoidingView>

    {memory && <MemoryEditor hi={hi} last={history.find(t=>t.response?.answer)} close={()=>setMemory(false)}/>}
    <ChatHistoryModal visible={historyOpen} onClose={() => setHistoryOpen(false)}
      onContinue={turn => void continueChat(turn)}
      onCleared={() => {
        cacheRevision.current++;
        switchChat(newConversationId());
        void getStoredUser().catch(() => null).then(user => clearCachedChat(user?.id));
      }} />
  </Page>;
}

type SendQuestion = (text: string, retryId?: string) => Promise<void>;
const turnKey = (turn: ChatTurn) => turn.id;
const keepVisible = { minIndexForVisible: 0, autoscrollToTopThreshold: 40 };

const ChatThread = memo(function ChatThread({ turns, loadOlder, loadingOlder, opening, needsBirth, sending, listRef, onSend, addBirthDetails }: {
  turns: ChatTurn[];
  loadOlder?: () => Promise<void>;
  loadingOlder: boolean;
  opening: boolean;
  needsBirth: boolean;
  sending: boolean;
  listRef: React.RefObject<FlatList<ChatTurn> | null>;
  onSend: SendQuestion;
  addBirthDetails: () => void;
}) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const [reading, setReading] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [awayFromLatest, setAwayFromLatest] = useState(false);
  const away = useRef(false);
  const toggleDetails = useCallback((id: string) => {
    hTap();
    setExpandedId(current => current === id ? null : id);
  }, []);
  const handleScroll = useCallback(({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = nativeEvent.contentOffset.y > nativeEvent.layoutMeasurement.height * 0.7;
    if (next === away.current) return;
    away.current = next;
    setAwayFromLatest(next);
  }, []);

  const renderTurn = useCallback<ListRenderItem<ChatTurn>>(({ item }) => (
    <ChatMessage turn={item} expanded={item.id === expandedId}
      sending={sending} onSend={onSend} onRead={setReading} onToggle={toggleDetails} />
  ), [expandedId, onSend, sending, toggleDetails]);

  const birthNotice = needsBirth ? (
    <View style={[styles.birthNotice, { borderColor: theme.gold3, backgroundColor: theme.cardBg2 }]}>
      <Text style={[styles.birthTitle, { color: theme.goldText }]}>{hi ? 'पहले जन्म जानकारी भरें' : 'Add your birth details first'}</Text>
      <Text style={[styles.birthBody, { color: theme.textSoft }]}>
        {hi ? 'सही कुंडली के आधार पर उत्तर देने के लिए जन्म तारीख, समय और स्थान चाहिए।' : 'Your birth date, time, and place help ground the answer in your chart.'}
      </Text>
      <Pressable accessibilityRole="button" onPress={addBirthDetails} style={[styles.birthButton, { backgroundColor: theme.gold1 }]}>
        <Text style={[styles.birthButtonText, { color: theme.goldInk }]}>{hi ? 'जानकारी भरें' : 'Add details'}</Text>
      </Pressable>
    </View>
  ) : null;

  if (opening) return <View style={styles.opening}><ActivityIndicator color={theme.goldText} /></View>;

  if (!turns.length) return <ScrollView style={styles.fill} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.welcome}>
    <View style={styles.intro}>
      <Image source={require('../../assets/images/shree-yantra-logo.png')} resizeMode="contain" style={styles.emblem} />
      <Text accessibilityRole="header" style={[styles.welcomeTitle, { color: theme.text }]}>{hi ? 'आज क्या जानना चाहेंगे?' : 'What’s on your mind?'}</Text>
    </View>
    {needsBirth ? birthNotice : <StarterTopics hi={hi} onSend={onSend} />}
  </ScrollView>;

  return <View style={styles.fill}>
    <FlatList ref={listRef} style={styles.fill} data={turns} renderItem={renderTurn} keyExtractor={turnKey}
      inverted maintainVisibleContentPosition={keepVisible}
      initialNumToRender={4} maxToRenderPerBatch={4} windowSize={5}
      removeClippedSubviews={false} keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag" showsVerticalScrollIndicator
      contentContainerStyle={styles.messages} ItemSeparatorComponent={MessageSeparator}
      onEndReached={loadOlder} onEndReachedThreshold={0.35}
      ListFooterComponent={<>{birthNotice}{loadOlder && <Pressable accessibilityRole="button" onPress={loadOlder} disabled={loadingOlder} style={styles.followUp}>
        {loadingOlder && <ActivityIndicator color={theme.goldText} />}
        <Text style={{ color: theme.goldText }}>{loadingOlder ? (hi ? 'पुराने संदेश लोड हो रहे हैं…' : 'Loading earlier messages…') : (hi ? 'पुराने संदेश देखें' : 'See earlier messages')}</Text>
      </Pressable>}</>} ListFooterComponentStyle={styles.footer}
      onScroll={handleScroll} scrollEventThrottle={80} />
    {!!reading && <ReplyReader answer={reading} close={() => setReading('')} hi={hi} />}
    {awayFromLatest && <Animated.View entering={REPLY_APPEAR} style={styles.jumpWrap} pointerEvents="box-none">
      <Pressable accessibilityRole="button" onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
        style={[styles.jump, { borderColor: theme.cardBorder, backgroundColor: theme.cardBg2 }]}>
        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={theme.goldText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M12 4v16m-6-6 6 6 6-6" />
        </Svg>
        <Text style={[styles.actionText, { color: theme.goldText }]}>{hi ? 'नए संदेश' : 'Latest messages'}</Text>
      </Pressable>
    </Animated.View>}
  </View>;
});

const topics = [
  { icon: 'briefcase', hi: 'करियर', en: 'Career', questionHi: 'करियर में मेरा अगला कदम क्या हो?', questionEn: 'What should my next career move be?' },
  { icon: 'heart', hi: 'रिश्ते', en: 'Relationships', questionHi: 'मेरे लिए कैसा जीवनसाथी अनुकूल रहेगा?', questionEn: 'What kind of partner would suit me?' },
  { icon: 'trending-up', hi: 'व्यापार', en: 'Business', questionHi: 'मेरे लिए कौन सा व्यापार अच्छा रहेगा?', questionEn: 'What kind of business suits me?' },
  { icon: 'calendar', hi: 'आने वाला समय', en: 'Looking ahead', questionHi: 'आने वाले महीनों में मुझे किन अवसरों पर ध्यान देना चाहिए?', questionEn: 'Which opportunities should I look for in the months ahead?' },
] as const;

function StarterTopics({ hi, onSend }: { hi: boolean; onSend: SendQuestion }) {
  const { theme } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  return <View style={styles.topicGrid}>{topics.map(topic => {
    const question = hi ? topic.questionHi : topic.questionEn;
    return <View key={topic.icon} style={{ width: width < 320 || fontScale > 1.4 ? '100%' : '48%' }}><PressableScale accessibilityRole="button" accessibilityLabel={question}
      onPress={() => void onSend(question)} style={[styles.topicCard, { borderColor: theme.cardBorder, backgroundColor: theme.cardBg }]}>
      <View style={styles.topicTop}><Feather name={topic.icon} size={20} color={theme.goldText} /><Feather name="arrow-up-right" size={14} color={theme.textMuted} /></View>
      <Text style={[styles.topicLabel, { color: theme.text }]}>{hi ? topic.hi : topic.en}</Text>
    </PressableScale></View>;
  })}</View>;
}

function ReplyReader({ answer, close, hi }: { answer: string; close: () => void; hi: boolean }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [large, setLarge] = useState(false);
  return <Modal visible animationType="slide" onRequestClose={close} statusBarTranslucent>
    <View style={[styles.reader, { paddingTop: insets.top + 4, paddingBottom: insets.bottom + 8, backgroundColor: theme.bgDeep }]}>
      <View style={[styles.readerBar, { borderBottomColor: theme.cardBorder }]}>
        <PressableScale accessibilityRole="button" accessibilityLabel={hi ? 'वापस जाएँ' : 'Go back'} onPress={close} style={styles.tool}><Feather name="arrow-left" size={22} color={theme.text} /></PressableScale>
        <Text style={[styles.readerTitle, { color: theme.text }]}>{hi ? 'आपका उत्तर' : 'Your reading'}</Text>
        <PressableScale accessibilityRole="switch" accessibilityState={{ checked: large }} accessibilityLabel={hi ? 'बड़े अक्षर' : 'Large text'} onPress={() => setLarge(value => !value)} style={styles.tool}><Feather name="type" size={20} color={large ? theme.goldText : theme.textMuted} /></PressableScale>
        <PressableScale accessibilityRole="button" accessibilityLabel={hi ? 'उत्तर साझा करें' : 'Share reply'} onPress={() => { void Share.share({ message: answer }).catch(() => {}); }} style={styles.tool}><Feather name="share-2" size={19} color={theme.goldText} /></PressableScale>
      </View>
      <ScrollView contentContainerStyle={styles.readingPage}><Text selectable style={{ color: theme.text, fontSize: large ? 23 : 18, lineHeight: large ? 37 : 30 }}>{answer}</Text></ScrollView>
    </View>
  </Modal>;
}

function TypingIndicator({ color, label }: { color: string; label: string }) {
  const animate = !useReducedMotion();
  const phase = useSharedValue(0);
  useEffect(() => {
    if (!animate) return;
    phase.value = withRepeat(withTiming(1, { duration: 1050, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(phase);
  }, [animate, phase]);
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label}
    accessibilityLiveRegion="polite" style={styles.typingRow}>
    {[0, 1, 2].map(position => <TypingDot key={position} color={color} position={position} phase={animate ? phase : undefined} />)}
  </View>;
}

function TypingDot({ color, position, phase }: { color: string; position: number; phase?: SharedValue<number> }) {
  const pulse = useAnimatedStyle(() => {
    const wave = phase ? Math.max(0, Math.cos((phase.value - position * 0.16) * Math.PI * 2)) : 0;
    return { opacity: phase ? 0.38 + wave * 0.62 : 0.8, transform: [{ translateY: -wave * 2 }] };
  });
  return <Animated.View style={[styles.typingDot, { backgroundColor: color }, pulse]} />;
}

function MessageSeparator() {
  return <View style={styles.messageSeparator} />;
}

const ChatMessage = memo(function ChatMessage({ turn, expanded, sending, onSend, onToggle, onRead }: {
  turn: ChatTurn;
  expanded: boolean;
  sending: boolean;
  onSend: SendQuestion;
  onRead: (answer: string) => void;
  onToggle: (id: string) => void;
}) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const response = turn.response;
  const answerText = response?.answer || '';
  const speechText = useMemo(() => [answerText, ...(response?.sections || []).map(part =>
    `${aAstroText(part.title, lang)}. ${aAstroText(part.text, lang)}`)].map(text => text.replace(/[*#_]/g, '')), [answerText, response, lang]);
  return <View style={styles.turn}>
    <View style={styles.userRow}>
      <LinearGradient colors={theme.buttonGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.userBubble}>
        <Text style={[styles.userText, { color: theme.buttonInk }]}>{turn.question}</Text>
        <Text style={[styles.timeText, { color: theme.buttonInk }]}>{timeOf(turn.createdAt)}</Text>
      </LinearGradient>
    </View>
    <View style={styles.assistantRow}>
      <View style={[styles.smallAvatar, { borderColor: theme.gold2, backgroundColor: theme.cardBg2 }]}><StarIcon color={theme.gold1} size={15} /></View>
      <View style={[styles.assistantBubble, { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(36,28,23,0.82)' : 'rgba(255,252,246,0.87)' }]}>
        <GlassReflection accent={theme.gold1} dark={theme.isDark} />
        {turn.loading && <TypingIndicator color={theme.goldText} label={hi ? 'उत्तर तैयार हो रहा है' : 'Preparing your reply'} />}
        {!!turn.error && <>
          <Text style={[styles.assistantText, { color: theme.red }]}>{turn.error}</Text>
          <Pressable accessibilityRole="button" disabled={sending} onPress={() => void onSend(turn.question, turn.id)} style={styles.retryAction}>
            <Text style={[styles.actionText, { color: theme.goldText }]}>{hi ? 'फिर कोशिश करें' : 'Try again'}</Text>
          </Pressable>
        </>}
        {!!turn.response && <Animated.View entering={turn.animateReply ? REPLY_APPEAR : undefined}>
          <Text selectable style={[styles.assistantText, { color: theme.text }]}>{answerText}</Text>
          {turn.response.sections?.filter(s=>s.title==='जन्म समय'||s.title==='Birth time').map(s=>
            <Text key={s.title} style={{color:theme.goldText,fontSize:14,lineHeight:21,marginTop:9}}>{s.title} · {s.text}</Text> )}
          <View style={styles.answerActions}>
            <SpeakButton text={speechText} speedControl />
            <PressableScale accessibilityRole="button" onPress={() => { Keyboard.dismiss(); onRead(answerText); }} style={styles.readAction}>
              <Feather name="book-open" size={16} color={theme.goldText} style={{includeFontPadding: false}} /><Text style={[styles.actionText, { color: theme.goldText }]}>{hi ? 'खोलकर पढ़ें' : 'Read in full'}</Text>
            </PressableScale>
            {!!(turn.response.vedastroBasis?.length || (turn.response.sections || []).length || (turn.response.remedies || []).length) &&
              <Pressable accessibilityRole="button" onPress={() => onToggle(turn.id)} style={styles.detailAction}>
                <Text style={[styles.actionText, { color: theme.goldText }]}>{expanded ? (hi ? 'विवरण बंद करें' : 'Hide details') : (hi ? 'उत्तर का आधार देखें' : 'View chart references')}</Text>
              </Pressable>}
          </View>
          {expanded && <AnswerView response={turn.response} detailsOnly />}
          {!!turn.response.followUpQuestions?.length &&
            <View style={styles.followUps}>{turn.response.followUpQuestions.slice(0, 3).map((item, index) => (
              <Pressable key={index} accessibilityRole="button" disabled={sending} onPress={() => void onSend(item)}
                style={({pressed}) => [styles.followUp, { borderColor: theme.gold3, backgroundColor: theme.bgDeep, opacity: pressed ? 0.75 : 1 }]}>
                <Text style={[styles.followText, { color: theme.goldText }]}>{item}</Text>
                <SendIcon color={theme.goldText} />
              </Pressable>
            ))}</View>}
          <Text style={[styles.assistantTime, { color: theme.textMuted }]}>{timeOf(turn.createdAt)}</Text>
        </Animated.View>}
      </View>
    </View>
  </View>;
});

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0 },
  opening: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerButton: { minWidth: 48, height: 48, paddingHorizontal: 9, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  messages: { paddingHorizontal: 14, paddingVertical: 16 },
  messageSeparator: { height: 14 },
  footer: { marginTop: 12 },
  welcome: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 18, gap: 18 },
  intro: { alignItems: 'center', gap: 9 },
  emblem: { width: 62, height: 62 },
  welcomeTitle: { fontSize: 23, lineHeight: 34, textAlign: 'center', fontFamily: fonts.interSemi },
  topicGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 9, width: '100%', maxWidth: 540, alignSelf: 'center' },
  topicCard: { borderWidth: 1, borderRadius: 17, paddingVertical: 12, paddingHorizontal: 15, gap: 7 },
  topicTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  topicLabel: { fontSize: 15, lineHeight: 23, fontFamily: fonts.interSemi },
  reader: { flex: 1 },
  readerBar: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 8 },
  readerTitle: { flex: 1, fontSize: 18, fontFamily: fonts.interSemi },
  tool: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  readingPage: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 24 },
  readAction: { minHeight: 48, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  jumpWrap: { position: 'absolute', bottom: 8, left: 0, right: 0, alignItems: 'center' },
  jump: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, paddingHorizontal: 14, borderWidth: 1, borderRadius: 22 },
  turn: { gap: 12 },
  userRow: { alignItems: 'flex-end', paddingLeft: 44 },
  userBubble: { maxWidth: '100%', borderRadius: 19, borderBottomRightRadius: 5, paddingHorizontal: 15, paddingVertical: 11 },
  userText: { fontFamily: fonts.interSemi, fontSize: 14, lineHeight: 21 },
  timeText: { fontFamily: fonts.inter, fontSize: 10, opacity: 0.65, alignSelf: 'flex-end', marginTop: 5 },
  assistantRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingRight: 2 },
  smallAvatar: { width: 29, height: 29, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  assistantBubble: { flexShrink: 1, borderRadius: 19, borderBottomLeftRadius: 5, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 11, overflow: 'hidden' },
  assistantText: { fontFamily: fonts.inter, fontSize: 16, lineHeight: 26 },
  followUps: { gap: 7, marginTop: 10 },
  followUp: { minHeight: 48, borderWidth: 1, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  followText: { flex: 1, fontFamily: fonts.interSemi, fontSize: 14, lineHeight: 22 },
  typingRow: { minHeight: 16, flexDirection: 'row', alignItems: 'center', gap: 6 },
  typingDot: { width: 7, height: 7, borderRadius: 4 },
  answerActions: { flexDirection: 'row', alignItems: 'center', columnGap: 6, rowGap: 2, marginTop: 10, flexWrap: 'wrap' },
  detailAction: { paddingVertical: 9, paddingHorizontal: 4 },
  retryAction: { paddingVertical: 10, alignSelf: 'flex-start' },
  actionText: { fontFamily: fonts.interSemi, fontSize: 12, lineHeight: 20, includeFontPadding: false },
  assistantTime: { fontFamily: fonts.inter, fontSize: 10, marginTop: 7, alignSelf: 'flex-end' },
  birthNotice: { borderWidth: 1, borderRadius: 17, padding: 15, marginLeft: 37 },
  birthTitle: { fontFamily: fonts.interBold, fontSize: 14 },
  birthBody: { fontFamily: fonts.inter, fontSize: 12, lineHeight: 18, marginTop: 5 },
  birthButton: { alignSelf: 'flex-start', borderRadius: 11, paddingHorizontal: 16, paddingVertical: 10, marginTop: 12 },
  birthButtonText: { fontFamily: fonts.interBold, fontSize: 12 },
  composer: { paddingHorizontal: 12, paddingTop: 7, paddingBottom: 17 },
  inputShell: { minHeight: 52, borderRadius: 26, borderWidth: 1, paddingLeft: 16, paddingRight: 5, paddingVertical: 5, flexDirection: 'row', alignItems: 'flex-end', gap: 8, overflow: 'hidden' },
  focusRing: { ...StyleSheet.absoluteFillObject, borderWidth: 1.5, borderRadius: 26 },
  input: { flex: 1, minHeight: 38, maxHeight: 112, fontFamily: fonts.inter, fontSize: 16, lineHeight: 23, paddingVertical: 8 },
  sendButton: { width: 48, height: 48, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
