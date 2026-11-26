import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Keyboard, Platform, KeyboardAvoidingView, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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

type ChatTurn = {
  id: string;
  question: string;
  response?: AiAstrologerResponse;
  loading?: boolean;
  error?: string;
  createdAt: string;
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
    return local && (local.loading || local.error || (local.response && !saved.response)) ? local : saved;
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
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const initialSentRef = useRef(false);
  const sendingRef = useRef(false);
  const scrollRef = useRef<ScrollView>(null);
  const stickToBottom = useRef(true);

  const inputRef = useRef<TextInput>(null);
  const viewport = useRef<View>(null);
  const [androidLift, setAndroidLift] = useState(0);
  const measureVersion = useRef(0);
  const keyboardTop = useRef<number | null>(null);
  const updateAndroidLift = useCallback(() => {
    if (Platform.OS !== 'android') return;
    const version = ++measureVersion.current;
    const top = keyboardTop.current;
    if (top === null) { setAndroidLift(0); return; }
    // Measure the fixed outer viewport, not the composer we are moving.
    // adjustResize may already have consumed part or all of the IME inset.
    viewport.current?.measureInWindow((_x, y, _width, height) => {
      if (version !== measureVersion.current || height <= 0) return;
      setAndroidLift(Math.max(0, Math.ceil(y + insets.top + height - top)));
    });
  }, [insets.top]);
  const [focused, setFocused] = useState(false);
  const userScrolling = useRef(false);
  const frame = useRef<number | null>(null);
  const followLatest = useCallback(() => {
    if (!stickToBottom.current || frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      if (stickToBottom.current) scrollRef.current?.scrollToEnd({ animated: false });
    });
  }, []);
  const scrollToLatest = useCallback(() => {
    userScrolling.current = false;
    stickToBottom.current = true;
    followLatest();
  }, [followLatest]);

  useFocusEffect(useCallback(() => {
    let active = true;
    let attempted = false;
    let showed = Keyboard.isVisible();
    let retry: ReturnType<typeof setTimeout> | undefined;
    let refocusFrame: number | undefined;
    keyboardTop.current = Keyboard.metrics()?.screenY ?? null;
    updateAndroidLift();
    const shown = Keyboard.addListener('keyboardDidShow', event => {
      showed = true;
      keyboardTop.current = event.endCoordinates.screenY;
      updateAndroidLift();
      followLatest();
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      keyboardTop.current = null;
      updateAndroidLift();
    });
    const openComposer = () => {
      if (attempted || !active || !navigation.isFocused() || !route.params?.focusComposer || route.params?.question) return;
      attempted = true;
      inputRef.current?.focus();
      scrollToLatest();
      // Android can retain native focus even when the IME ignored the first request.
      if (Platform.OS === 'android') retry = setTimeout(() => {
        if (!active || showed || Keyboard.isVisible() || !navigation.isFocused()) return;
        inputRef.current?.blur();
        refocusFrame = requestAnimationFrame(() => { if (active) inputRef.current?.focus(); });
      }, 500);
    };
    const unsubscribe = navigation.addListener('transitionEnd', (e: { data: { closing: boolean } }) => {
      if (!e.data.closing) openComposer();
    });
    // Handles an already-mounted route or a navigation with no transition.
    const fallback = setTimeout(openComposer, 450);
    return () => {
      active = false;
      unsubscribe();
      clearTimeout(fallback);
      clearTimeout(retry);
      if (refocusFrame !== undefined) cancelAnimationFrame(refocusFrame);
      shown.remove();
      hidden.remove();
      ++measureVersion.current;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [navigation, route.params?.focusComposer, route.params?.question, followLatest, scrollToLatest, updateAndroidLift]));

  useFocusEffect(useCallback(() => {
    let active = true;
    birthFromProfile().then((birth) => { if (active) setNeedsBirth(!birth); })
      .catch(() => { if (active) setNeedsBirth(true); });
    return () => { active = false; };
  }, []));

  const sendQuestion = async (raw: string, retryId?: string) => {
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
      setQuestion('');
      const id = retryId || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const createdAt = new Date().toISOString();
      setExpandedId(null);
      setHistory((turns) => retryId
        ? [{ id, question: text, loading: true, createdAt }, ...turns.filter((turn) => turn.id !== retryId)]
        : [{ id, question: text, loading: true, createdAt }, ...turns]);
      scrollToLatest();
      try {
        const response = await askAiAstrologer({ ...birth, name: birth.name, question: text });
        track('ai_ask', undefined, { length: text.length });
        setHistory((turns) => turns.map((turn) => turn.id === id
          ? { ...turn, response, loading: false, error: undefined } : turn));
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
  };

  useEffect(() => {
    let active = true;
    (async () => {
      const user = await getStoredUser().catch(() => null);
      if (!active) return;
      const id = user?.id ? String(user.id) : null;
      setUserId(id);
      const cached = await loadCachedChat(id);
      if (!active) return;
      if (cached.length) setHistory((turns) => mergeHistory(turns, cached.map((turn) => ({
        id: turn.id, question: turn.question, response: turn.response || undefined,
        createdAt: turn.createdAt,
      }))));
      setHistoryLoaded(true);
      if (!id) return;
      try {
        const result = await getChatHistory();
        if (active) setHistory((turns) => mergeHistory(turns, result.turns.map(fromDto)));
      } catch { /* Keep the local conversation available offline. */ }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!historyLoaded) return;
    const turns: CachedTurn[] = history.filter((turn) => turn.response).map((turn) => ({
      id: turn.id, question: turn.question, response: turn.response, createdAt: turn.createdAt,
    }));
    void saveCachedChat(userId, turns);
  }, [history, historyLoaded, userId]);

  useEffect(() => {
    if (!historyLoaded || initialSentRef.current) return;
    initialSentRef.current = true;
    const initial = String(route?.params?.question || '').trim();
    if (initial) void sendQuestion(initial);
    // A route question is sent once, after local history is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyLoaded]);

  const visibleTurns = history.slice(0, 12).reverse();
  const canSend = !!question.trim() && !sending;

  return <Page title={hi ? 'ज्योतिषी से बातचीत' : 'Astrology Chat'} onBack={() => navigation.goBack()} scroll={false}
    contentStyle={{ paddingHorizontal: 0, paddingTop: 0, paddingBottom: insets.bottom }}>
    <View ref={viewport} collapsable={false} onLayout={updateAndroidLift} style={styles.fill}>
    <KeyboardAvoidingView
      style={[styles.fill, { marginBottom: androidLift }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top + 57}
    >
      <View style={[styles.chatHeader, { borderBottomColor: theme.cardBorder, backgroundColor: theme.cardBg2 }]}>
        <View style={[styles.avatar, { borderColor: theme.gold2, backgroundColor: theme.bgDeep }]}><StarIcon color={theme.gold1} /></View>
        <View style={styles.headerText}>
          <Text style={[styles.headerName, { color: theme.text }]}>{hi ? 'श्री यंत्र ज्योतिष' : 'Shree Yantra Jyotish'}</Text>
          <Text style={[styles.headerSub, { color: theme.textSoft }]}>{t('chat.guide', 'Astrology guidance')}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={hi ? 'पुरानी चैट खोलें' : 'Open chat history'}
          onPress={() => setHistoryOpen(true)} hitSlop={8} style={styles.historyAction}>
          <HistoryIcon color={theme.goldText} size={20} />
        </Pressable>
      </View>

      <ScrollView ref={scrollRef} style={styles.fill} contentContainerStyle={styles.messages}
        keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        onLayout={followLatest} onContentSizeChange={followLatest}
        onScrollBeginDrag={() => { userScrolling.current = true; stickToBottom.current = false; }}
        onScroll={(event) => {
          if (!userScrolling.current) return;
          const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
          stickToBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 48;
        }} scrollEventThrottle={80}>
        {visibleTurns.length === 0 && <View style={styles.assistantRow}>
          <View style={[styles.smallAvatar, { borderColor: theme.gold2, backgroundColor: theme.cardBg2 }]}><StarIcon color={theme.gold1} size={15} /></View>
          <View style={[styles.assistantBubble, { borderColor: theme.cardBorder, backgroundColor: theme.cardBg2 }]}>
            <Text style={[styles.assistantText, { color: theme.text }]}>
              {hi ? 'नमस्ते! अपनी कुंडली, आज के दिन या शुभ समय से जुड़ा सवाल यहाँ लिखें।' : 'Namaste! Ask me about your birth chart, today, or a good time for something important.'}
            </Text>
          </View>
        </View>}

        {needsBirth && <View style={[styles.birthNotice, { borderColor: theme.gold3, backgroundColor: theme.cardBg2 }]}>
          <Text style={[styles.birthTitle, { color: theme.goldText }]}>{hi ? 'पहले जन्म जानकारी भरें' : 'Add your birth details first'}</Text>
          <Text style={[styles.birthBody, { color: theme.textSoft }]}>
            {hi ? 'सही कुंडली के आधार पर उत्तर देने के लिए जन्म तारीख, समय और स्थान चाहिए।' : 'Your birth date, time, and place help ground the answer in your chart.'}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => navigation.navigate('EditProfile')} style={[styles.birthButton, { backgroundColor: theme.gold1 }]}>
            <Text style={[styles.birthButtonText, { color: theme.buttonInk }]}>{hi ? 'जानकारी भरें' : 'Add details'}</Text>
          </Pressable>
        </View>}

        {visibleTurns.map((turn) => <View key={turn.id} style={styles.turn}>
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
                <Pressable accessibilityRole="button" disabled={sending} onPress={() => void sendQuestion(turn.question, turn.id)} style={styles.retryAction}>
                  <Text style={[styles.actionText, { color: theme.goldText }]}>{hi ? 'फिर कोशिश करें' : 'Try again'}</Text>
                </Pressable>
              </>}
              {!!turn.response && <>
                <Text style={[styles.assistantText, { color: theme.text }]}>{aAstroText(turn.response.answer, lang)}</Text>
                <View style={styles.answerActions}>
                  <SpeakButton text={[aAstroText(turn.response.answer, lang), ...(turn.response.sections || []).map((part) => `${aAstroText(part.title, lang)}. ${aAstroText(part.text, lang)}`)]} />
                  {!!((turn.response.sections || []).length || (turn.response.remedies || []).length || (turn.response.vedastroBasis || []).length) &&
                    <Pressable accessibilityRole="button" onPress={() => { hTap(); stickToBottom.current = false; setExpandedId(expandedId === turn.id ? null : turn.id); }} style={styles.detailAction}>
                      <Text style={[styles.actionText, { color: theme.goldText }]}>{expandedId === turn.id ? (hi ? 'कम देखें' : 'Show less') : (hi ? 'विस्तार देखें' : 'Read more')}</Text>
                    </Pressable>}
                </View>
                {expandedId === turn.id && <AnswerView response={turn.response} detailsOnly />}
                <Text style={[styles.assistantTime, { color: theme.textMuted }]}>{timeOf(turn.createdAt)}</Text>
              </>}
            </View>
          </View>
        </View>)}
      </ScrollView>

      <View style={[styles.composer, { borderTopColor: theme.cardBorder, backgroundColor: theme.bgDeep }]}>
        <View style={[styles.inputShell, { borderColor: focused ? theme.gold1 : theme.cardBorder, backgroundColor: theme.cardBg2 }]}>
          <TextInput ref={inputRef} onFocus={() => { setFocused(true); scrollToLatest(); }} onPressIn={scrollToLatest}
            onBlur={() => setFocused(false)} selectionColor={theme.gold2} value={question} onChangeText={setQuestion} multiline maxLength={900}
            placeholder={hi ? 'अपना सवाल लिखें…' : 'Write your question…'} placeholderTextColor={theme.textMuted}
            accessibilityLabel={hi ? 'अपना सवाल लिखें' : 'Write your question'}
            style={[styles.input, { color: theme.text }]} textAlignVertical="center" />
          <Pressable accessibilityRole="button" accessibilityLabel={hi ? 'सवाल भेजें' : 'Send question'}
            disabled={!canSend} onPress={() => void sendQuestion(question)}
            style={[styles.sendButton, { backgroundColor: canSend ? theme.gold1 : theme.cardBorder }]}>
            {sending ? <ActivityIndicator size="small" color={theme.buttonInk} /> : <SendIcon color={canSend ? theme.buttonInk : theme.textMuted} />}
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
    </View>

    <ChatHistoryModal visible={historyOpen} onClose={() => setHistoryOpen(false)}
      onAskAgain={(text) => { setHistoryOpen(false); setQuestion(text); }}
      onCleared={() => { setHistory([]); setExpandedId(null); }} />
  </Page>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  chatHeader: { minHeight: 64, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: 1 },
  avatar: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headerText: { flex: 1 },
  headerName: { fontFamily: fonts.playfairBold, fontSize: 16 },
  headerSub: { fontFamily: fonts.inter, fontSize: 11, marginTop: 2 },
  historyAction: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  messages: { flexGrow: 1, paddingHorizontal: 14, paddingTop: 18, paddingBottom: 20, gap: 14 },
  turn: { gap: 12 },
  userRow: { alignItems: 'flex-end', paddingLeft: 44 },
  userBubble: { maxWidth: '100%', borderRadius: 19, borderBottomRightRadius: 5, paddingHorizontal: 15, paddingVertical: 11 },
  userText: { fontFamily: fonts.interSemi, fontSize: 14, lineHeight: 21 },
  timeText: { fontFamily: fonts.inter, fontSize: 10, opacity: 0.65, alignSelf: 'flex-end', marginTop: 5 },
  assistantRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingRight: 28 },
  smallAvatar: { width: 29, height: 29, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  assistantBubble: { flexShrink: 1, borderRadius: 19, borderBottomLeftRadius: 5, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 11 },
  assistantText: { fontFamily: fonts.inter, fontSize: 14, lineHeight: 22 },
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
  input: { flex: 1, minHeight: 38, maxHeight: 112, fontFamily: fonts.inter, fontSize: 16, lineHeight: 23, paddingVertical: 8 },
  sendButton: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
