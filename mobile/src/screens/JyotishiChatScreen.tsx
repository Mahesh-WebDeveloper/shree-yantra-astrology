import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View,
  type ListRenderItem, type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAvoidingView, useKeyboardController } from 'react-native-keyboard-controller';
import Animated, { FadeIn, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { PressableScale } from '../components/PressableScale';
import { Page } from '../components/Page';
import { AnswerView } from '../components/AnswerView';
import { SpeakButton } from '../components/SpeakButton';
import { ChatHistoryModal, HistoryIcon } from '../components/ChatHistoryModal';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';
import { askAiAstrologer, AiAstrologerResponse, getChatHistory, ChatTurnDto } from '../lib/api';
import { loadCachedChat, saveCachedChat, CachedTurn } from '../lib/chatCache';
import { getStoredUser } from '../lib/auth';
import { birthFromProfile } from '../lib/birth';
import { hTap } from '../lib/haptics';
import { track } from '../lib/analytics';
import { aAstroText } from '../i18n/astro';
import { useLang, useT } from '../i18n/LanguageProvider';

const THREAD_LIMIT = 12;
const REPLY_APPEAR = FadeIn.duration(180).reduceMotion(ReduceMotion.System);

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
    (saved.question === local.question &&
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
  const t = useT();
  const hi = lang === 'hi';
  const insets = useSafeAreaInsets();
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<ChatTurn[]>([]);
  const [sending, setSending] = useState(false);
  const [needsBirth, setNeedsBirth] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const isFocused = useIsFocused();
  const initialSentRef = useRef(false);
  const autoFocused = useRef(false);
  const sendingRef = useRef(false);
  const listRef = useRef<FlatList<ChatTurn>>(null);
  const inputRef = useRef<TextInput>(null);
  const historyRevision = useRef(0);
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
    sendingRef.current = true;
    setSending(true);
    try {
      const birth = await birthFromProfile().catch(() => null);
      if (!birth) {
        setNeedsBirth(true);
        setQuestion(text);
        return;
      }
      setNeedsBirth(false);
      hTap();
      setQuestion(draft => draft.trim() === text ? '' : draft);
      const id = retryId || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const recentTurns = historyRef.current;
      const retryTurn = retryId ? recentTurns.find(turn => turn.id === retryId) : undefined;
      const createdAt = retryTurn?.createdAt || new Date().toISOString();
      const previous = retryTurn?.previous ?? recentTurns.filter(turn => turn.response?.answer && turn.createdAt < createdAt
        && Date.parse(createdAt) - Date.parse(turn.createdAt) < 2 * 86400000)
        .slice(0, 3).reverse().map(turn => ({ question: turn.question, answer: turn.response!.answer.slice(0, 600) }));
      const pending = { id, question: text, loading: true, createdAt, previous };
      setHistory(turns => retryId ? turns.map(turn => turn.id === retryId ? pending : turn) : [pending, ...turns]);
      if (!retryId) listRef.current?.scrollToOffset({ offset: 0, animated: false });
      try {
        const response = await askAiAstrologer({ ...birth, question: text, previous });
        track('ai_ask', undefined, { length: text.length });
        setHistory((turns) => turns.map((turn) => turn.id === id
          ? { ...turn, response, loading: false, animateReply: true, error: undefined } : turn));
      } catch (error: any) {
        const message = String(error?.message || '');
        const friendly = RETRYABLE_ERROR.test(message)
          ? (hi ? 'उत्तर आने में समय लग रहा है। कृपया फिर कोशिश करें।' : 'This is taking longer than expected. Please try again.')
          : (message || (hi ? 'अभी उत्तर नहीं मिल पाया। फिर कोशिश करें।' : 'Could not get an answer. Please try again.'));
        track('ai_error', 'AiAstrologer', { code: error?.code || 'unknown' });
        setHistory((turns) => turns.map((turn) => turn.id === id
          ? { ...turn, loading: false, error: friendly } : turn));
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }, [hi]);

  useEffect(() => {
    let active = true;
    const revision = historyRevision.current;
    const canApply = () => active && revision === historyRevision.current;
    const task = requestIdleCallback(async () => {
      const user = await getStoredUser().catch(() => null);
      if (!active) return;
      const id = user?.id ? String(user.id) : null;
      setUserId(id);
      const cached = await loadCachedChat(id);
      if (!active) return;
      if (canApply() && cached.length) setHistory((turns) => mergeHistory(turns, cached.map((turn) => ({
        id: turn.id, question: turn.question, response: turn.response || undefined,
        createdAt: turn.createdAt,
      }))));
      setHistoryLoaded(true);
      if (!id || !canApply()) return;
      try {
        const result = await getChatHistory(undefined, THREAD_LIMIT);
        if (canApply()) setHistory((turns) => mergeHistory(turns, result.turns.map(fromDto)));
      } catch { /* Keep the local conversation available offline. */ }
    }, { timeout: 300 });
    return () => { active = false; cancelIdleCallback(task); };
  }, []);

  useEffect(() => {
    if (!historyLoaded) return;
    const task = requestIdleCallback(() => {
      const turns: CachedTurn[] = history.filter((turn) => turn.response).map((turn) => ({
        id: turn.id, question: turn.question, response: turn.response, createdAt: turn.createdAt,
      }));
      void saveCachedChat(userId, turns);
    }, { timeout: 800 });
    return () => cancelIdleCallback(task);
  }, [history, historyLoaded, userId]);

  useEffect(() => {
    if (!historyLoaded || initialSentRef.current) return;
    initialSentRef.current = true;
    const initial = String(route?.params?.question || '').trim();
    if (initial) void sendQuestion(initial);
    // A route question is sent once, after local history is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyLoaded]);

  const visibleTurns = useMemo(() => history.slice(0, THREAD_LIMIT), [history]);
  const canSend = !!question.trim() && !sending;
  const addBirthDetails = useCallback(() => navigation.navigate('EditProfile'), [navigation]);
  const focus = useSharedValue(0);
  const focusRing = useAnimatedStyle(() => ({ opacity: focus.value }));

  return <Page title={hi ? 'ज्योतिषी से बातचीत' : 'Astrology Chat'} onBack={() => navigation.goBack()} scroll={false}
    contentStyle={{ paddingHorizontal: 0, paddingTop: 0, paddingBottom: insets.bottom, overflow: 'hidden' }}>
      <View style={[styles.chatHeader, { borderBottomColor: theme.cardBorder, backgroundColor: theme.cardBg2 }]}>
        <LinearGradient colors={theme.buttonGradient} style={[styles.avatar, { borderColor: theme.gold2 }]}><StarIcon color={theme.buttonInk} size={24} /></LinearGradient>
        <View style={styles.headerText}>
          <Text style={[styles.headerName, { color: theme.text }]}>{hi ? 'श्री यंत्र ज्योतिष' : 'Shree Yantra Jyotish'}</Text>
          <Text style={[styles.headerSub, { color: theme.textSoft }]}>{t('chat.guide', 'Astrology guidance')}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={hi ? 'पुरानी चैट खोलें' : 'Open chat history'}
          onPress={() => { Keyboard.dismiss(); setHistoryOpen(true); }} hitSlop={8} style={styles.historyAction}>
          <HistoryIcon color={theme.goldText} size={20} />
        </Pressable>
      </View>

      <KeyboardAvoidingView style={styles.fill} behavior="translate-with-padding"
        enabled={isFocused && !historyOpen} keyboardVerticalOffset={insets.top + 57}>
        <ChatThread turns={visibleTurns} ready={historyLoaded} needsBirth={needsBirth} sending={sending}
          listRef={listRef} onSend={sendQuestion} addBirthDetails={addBirthDetails} />

        <View style={[styles.composer, { borderTopColor: theme.cardBorder, backgroundColor: theme.bgDeep }]}>
          <View style={[styles.inputShell, { borderColor: theme.cardBorder, backgroundColor: theme.cardBg2 }]}>
            <Animated.View pointerEvents="none" style={[styles.focusRing, { borderColor: theme.gold2 }, focusRing]} />
            <TextInput ref={inputRef} onFocus={() => { autoFocused.current = true; focus.value = withTiming(1, { duration: 150 }); }}
              onBlur={() => { focus.value = withTiming(0, { duration: 120 }); }} selectionColor={theme.gold2} value={question} onChangeText={setQuestion} multiline maxLength={900}
              placeholder={hi ? 'अपना सवाल लिखें…' : 'Write your question…'} placeholderTextColor={theme.textMuted}
              accessibilityLabel={hi ? 'अपना सवाल लिखें' : 'Write your question'}
              style={[styles.input, { color: theme.text }]} textAlignVertical="center" />
            <PressableScale accessibilityRole="button" accessibilityLabel={hi ? 'सवाल भेजें' : 'Send question'}
              disabled={!canSend} onPress={() => void sendQuestion(question)} haptic="none" ripple={null}
              style={[styles.sendButton, { backgroundColor: canSend ? theme.gold1 : theme.cardBorder }]}>
              {sending ? <ActivityIndicator size="small" color={theme.buttonInk} /> : <SendIcon color={canSend ? theme.buttonInk : theme.textMuted} />}
            </PressableScale>
          </View>
        </View>
      </KeyboardAvoidingView>

    <ChatHistoryModal visible={historyOpen} onClose={() => setHistoryOpen(false)}
      onAskAgain={(text) => { setHistoryOpen(false); setQuestion(text); }}
      onCleared={() => { historyRevision.current++; setHistory([]); }} />
  </Page>;
}

type SendQuestion = (text: string, retryId?: string) => Promise<void>;
const turnKey = (turn: ChatTurn) => turn.id;
const keepVisible = { minIndexForVisible: 0, autoscrollToTopThreshold: 40 };

const ChatThread = memo(function ChatThread({ turns, ready, needsBirth, sending, listRef, onSend, addBirthDetails }: {
  turns: ChatTurn[];
  ready: boolean;
  needsBirth: boolean;
  sending: boolean;
  listRef: React.RefObject<FlatList<ChatTurn> | null>;
  onSend: SendQuestion;
  addBirthDetails: () => void;
}) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [awayFromLatest, setAwayFromLatest] = useState(false);
  const away = useRef(false);
  const toggleDetails = useCallback((id: string) => {
    hTap();
    setExpandedId(current => current === id ? null : id);
  }, []);
  const handleScroll = useCallback(({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = nativeEvent.contentOffset.y > 100;
    if (next === away.current) return;
    away.current = next;
    setAwayFromLatest(next);
  }, []);

  const renderTurn = useCallback<ListRenderItem<ChatTurn>>(({ item, index }) => (
    <ChatMessage turn={item} latest={index === 0} expanded={item.id === expandedId}
      sending={(!!item.error || index === 0) && sending} onSend={onSend} onToggle={toggleDetails} />
  ), [expandedId, onSend, sending, toggleDetails]);

  const birthNotice = needsBirth ? (
    <View style={[styles.birthNotice, { borderColor: theme.gold3, backgroundColor: theme.cardBg2 }]}>
      <Text style={[styles.birthTitle, { color: theme.goldText }]}>{hi ? 'पहले जन्म जानकारी भरें' : 'Add your birth details first'}</Text>
      <Text style={[styles.birthBody, { color: theme.textSoft }]}>
        {hi ? 'सही कुंडली के आधार पर उत्तर देने के लिए जन्म तारीख, समय और स्थान चाहिए।' : 'Your birth date, time, and place help ground the answer in your chart.'}
      </Text>
      <Pressable accessibilityRole="button" onPress={addBirthDetails} style={[styles.birthButton, { backgroundColor: theme.gold1 }]}>
        <Text style={[styles.birthButtonText, { color: theme.buttonInk }]}>{hi ? 'जानकारी भरें' : 'Add details'}</Text>
      </Pressable>
    </View>
  ) : null;

  if (!turns.length) return <View style={[styles.fill, styles.messages, styles.empty]}>
    {ready && <View style={styles.assistantRow}>
      <View style={[styles.smallAvatar, { borderColor: theme.gold2, backgroundColor: theme.cardBg2 }]}>
        <StarIcon color={theme.gold1} size={15} />
      </View>
      <View style={[styles.assistantBubble, { borderColor: theme.cardBorder, backgroundColor: theme.cardBg2 }]}>
        <Text style={[styles.assistantText, { color: theme.text }]}>
          {hi ? 'नमस्ते! अपनी कुंडली, आज के दिन या शुभ समय से जुड़ा सवाल यहाँ लिखें।' : 'Namaste! Ask me about your birth chart, today, or a good time for something important.'}
        </Text>
      </View>
    </View>}
    {birthNotice}
  </View>;

  return <View style={styles.fill}>
    <FlatList ref={listRef} data={turns} renderItem={renderTurn} keyExtractor={turnKey}
      inverted maintainVisibleContentPosition={keepVisible}
      initialNumToRender={4} maxToRenderPerBatch={4} windowSize={5}
      removeClippedSubviews={false} keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.messages} ItemSeparatorComponent={MessageSeparator}
      ListFooterComponent={birthNotice} ListFooterComponentStyle={styles.footer}
      onScroll={handleScroll} scrollEventThrottle={80} />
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

function MessageSeparator() {
  return <View style={styles.messageSeparator} />;
}

const ChatMessage = memo(function ChatMessage({ turn, expanded, latest, sending, onSend, onToggle }: {
  turn: ChatTurn;
  expanded: boolean;
  latest: boolean;
  sending: boolean;
  onSend: SendQuestion;
  onToggle: (id: string) => void;
}) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const response = turn.response;
  const answerText = useMemo(() => response ? aAstroText(response.answer, lang) : '', [response, lang]);
  const speechText = useMemo(() => [answerText, ...(response?.sections || []).map(part =>
    `${aAstroText(part.title, lang)}. ${aAstroText(part.text, lang)}`)], [answerText, response, lang]);
  return <View style={styles.turn}>
    <View style={styles.userRow}>
      <LinearGradient colors={theme.buttonGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.userBubble}>
        <Text style={[styles.userText, { color: theme.buttonInk }]}>{turn.question}</Text>
        <Text style={[styles.timeText, { color: theme.buttonInk }]}>{timeOf(turn.createdAt)}</Text>
      </LinearGradient>
    </View>
    <View style={styles.assistantRow}>
      <View style={[styles.smallAvatar, { borderColor: theme.gold2, backgroundColor: theme.cardBg2 }]}><StarIcon color={theme.gold1} size={15} /></View>
      <View style={[styles.assistantBubble, { borderColor: theme.cardBorder, backgroundColor: theme.cardBg2 }]}>
        {turn.loading && <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={theme.gold1} />
          <Text style={[styles.loadingText, { color: theme.textSoft }]}>{hi ? 'उत्तर तैयार हो रहा है…' : 'Preparing your answer…'}</Text>
        </View>}
        {!!turn.error && <>
          <Text style={[styles.assistantText, { color: theme.red }]}>{turn.error}</Text>
          <Pressable accessibilityRole="button" disabled={sending} onPress={() => void onSend(turn.question, turn.id)} style={styles.retryAction}>
            <Text style={[styles.actionText, { color: theme.goldText }]}>{hi ? 'फिर कोशिश करें' : 'Try again'}</Text>
          </Pressable>
        </>}
        {!!turn.response && <Animated.View entering={turn.animateReply ? REPLY_APPEAR : undefined}>
          <Text style={[styles.assistantText, { color: theme.text }]}>{answerText}</Text>
          <View style={styles.answerActions}>
            <SpeakButton text={speechText} />
            {!!((turn.response.sections || []).length || (turn.response.remedies || []).length || (turn.response.vedastroBasis || []).length) &&
              <Pressable accessibilityRole="button" onPress={() => onToggle(turn.id)} style={styles.detailAction}>
                <Text style={[styles.actionText, { color: theme.goldText }]}>{expanded ? (hi ? 'विवरण बंद करें' : 'Hide details') : (hi ? 'उत्तर का आधार देखें' : 'View reading details')}</Text>
              </Pressable>}
          </View>
          {expanded && <AnswerView response={turn.response} detailsOnly />}
          {latest && !!turn.response.followUpQuestions?.length &&
            <View style={styles.followUps}>{turn.response.followUpQuestions.slice(0, 2).map((item, index) => (
              <Pressable key={index} accessibilityRole="button" disabled={sending} onPress={() => void onSend(item)}
                style={({pressed}) => [styles.followUp, { borderColor: theme.cardBorder, backgroundColor: theme.bgDeep, opacity: pressed ? 0.75 : 1 }]}>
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
  fill: { flex: 1 },
  chatHeader: { zIndex: 1, minHeight: 64, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: 1 },
  avatar: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headerText: { flex: 1 },
  headerName: { fontFamily: fonts.playfairBold, fontSize: 16 },
  headerSub: { fontFamily: fonts.inter, fontSize: 11, marginTop: 2 },
  historyAction: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  messages: { paddingHorizontal: 14, paddingVertical: 16 },
  messageSeparator: { height: 14 },
  footer: { marginTop: 12 },
  empty: { gap: 12 },
  jumpWrap: { position: 'absolute', bottom: 8, left: 0, right: 0, alignItems: 'center' },
  jump: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, paddingHorizontal: 14, borderWidth: 1, borderRadius: 22 },
  turn: { gap: 12 },
  userRow: { alignItems: 'flex-end', paddingLeft: 44 },
  userBubble: { maxWidth: '100%', borderRadius: 19, borderBottomRightRadius: 5, paddingHorizontal: 15, paddingVertical: 11 },
  userText: { fontFamily: fonts.interSemi, fontSize: 14, lineHeight: 21 },
  timeText: { fontFamily: fonts.inter, fontSize: 10, opacity: 0.65, alignSelf: 'flex-end', marginTop: 5 },
  assistantRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingRight: 28 },
  smallAvatar: { width: 29, height: 29, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  assistantBubble: { flexShrink: 1, borderRadius: 19, borderBottomLeftRadius: 5, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 11 },
  assistantText: { fontFamily: fonts.inter, fontSize: 15, lineHeight: 24 },
  followUps: { gap: 7, marginTop: 10 },
  followUp: { minHeight: 44, borderWidth: 1, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  followText: { flex: 1, fontFamily: fonts.interSemi, fontSize: 13, lineHeight: 20 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  loadingText: { fontFamily: fonts.inter, fontSize: 12 },
  answerActions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' },
  detailAction: { paddingVertical: 9, paddingHorizontal: 4 },
  retryAction: { paddingVertical: 10, alignSelf: 'flex-start' },
  actionText: { fontFamily: fonts.interSemi, fontSize: 12 },
  assistantTime: { fontFamily: fonts.inter, fontSize: 10, marginTop: 7, alignSelf: 'flex-end' },
  birthNotice: { borderWidth: 1, borderRadius: 17, padding: 15, marginLeft: 37 },
  birthTitle: { fontFamily: fonts.interBold, fontSize: 14 },
  birthBody: { fontFamily: fonts.inter, fontSize: 12, lineHeight: 18, marginTop: 5 },
  birthButton: { alignSelf: 'flex-start', borderRadius: 11, paddingHorizontal: 16, paddingVertical: 10, marginTop: 12 },
  birthButtonText: { fontFamily: fonts.interBold, fontSize: 12 },
  composer: { borderTopWidth: 1, paddingHorizontal: 12, paddingTop: 9, paddingBottom: 7 },
  inputShell: { minHeight: 52, borderRadius: 26, borderWidth: 1, paddingLeft: 16, paddingRight: 5, paddingVertical: 5, flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  focusRing: { ...StyleSheet.absoluteFillObject, borderWidth: 1.5, borderRadius: 26 },
  input: { flex: 1, minHeight: 38, maxHeight: 112, fontFamily: fonts.inter, fontSize: 16, lineHeight: 23, paddingVertical: 8 },
  sendButton: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
