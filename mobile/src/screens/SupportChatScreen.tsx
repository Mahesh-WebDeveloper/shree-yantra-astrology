import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Feather } from '@expo/vector-icons';
import { Page } from '../components/Page';
import { useLang } from '../i18n/LanguageProvider';
import { API_BASE, getAuthToken, getSupportMessages, sendSupportMessage, type SupportMessage } from '../lib/api';
import { useTheme } from '../theme/ThemeProvider';

function mergeMessages(current: SupportMessage[], incoming: SupportMessage[]) {
  const byId = new Map(current.map(message => [message.id, message]));
  incoming.forEach(message => byId.set(message.id, message));
  return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
}

export function SupportChatScreen({ navigation }: any) {
  const { theme } = useTheme();
  const hi = useLang().lang === 'hi';
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<SupportMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [before, setBefore] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const oldestPageLoaded = useRef(false);
  const pending = useRef<{ body: string; requestId: string } | null>(null);
  const loadLock = useRef(false);
  const sendLock = useRef(false);
  const list = useRef<FlatList<SupportMessage>>(null);
  const token = getAuthToken();

  const refresh = useCallback(async () => {
    if (loadLock.current || AppState.currentState !== 'active') return;
    loadLock.current = true;
    try {
      const page = await getSupportMessages();
      setRows(current => mergeMessages(current, page.messages));
      if (!oldestPageLoaded.current) setBefore(page.next);
      setLoaded(true);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      loadLock.current = false;
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 12_000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh();
    });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [refresh]));

  const loadOlder = async () => {
    if (!before || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await getSupportMessages(before);
      oldestPageLoaded.current = true;
      setRows(current => mergeMessages(current, page.messages));
      setBefore(page.next);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoadingOlder(false);
    }
  };

  const send = async () => {
    const body = draft.trim();
    if (!body || sendLock.current) return;
    if (pending.current?.body !== body) {
      pending.current = { body, requestId: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) };
    }
    sendLock.current = true;
    setSending(true);
    setSendFailed(false);
    try {
      const { message } = await sendSupportMessage(body, pending.current.requestId);
      setRows(current => mergeMessages(current, [message]));
      setDraft('');
      pending.current = null;
      setLoaded(true);
      list.current?.scrollToOffset({ offset: 0, animated: true });
    } catch {
      setSendFailed(true);
    } finally {
      sendLock.current = false;
      setSending(false);
    }
  };

  const disabled = sending || !draft.trim();
  return (
    <Page title={hi ? 'सहायता चैट' : 'Support chat'} onBack={() => navigation.goBack()} scroll={false}
      surfaceColor={theme.bgDeep} contentStyle={{ paddingTop: 0, paddingHorizontal: 0, paddingBottom: insets.bottom }}>
      <KeyboardAvoidingView style={styles.fill} behavior="translate-with-padding" keyboardVerticalOffset={insets.top + 57}>
        <FlatList
          ref={list}
          data={rows}
          style={styles.fill}
          inverted
          keyboardShouldPersistTaps="handled"
          keyExtractor={item => item.id}
          contentContainerStyle={styles.messages}
          ListEmptyComponent={<View style={styles.empty}>
            {!loaded && !loadFailed ? <ActivityIndicator color={theme.goldText} /> :
              <Text style={[styles.center, { color: theme.textSoft }]}>{hi ? 'अपना सवाल लिखकर सहायता टीम को भेजें।' : 'Send a question to the support team.'}</Text>}
          </View>}
          ListFooterComponent={before ? <Pressable accessibilityRole="button" disabled={loadingOlder} onPress={() => void loadOlder()} style={styles.older}>
            {loadingOlder ? <ActivityIndicator color={theme.goldText} /> :
              <Text style={{ color: theme.goldText }}>{hi ? 'पुराने संदेश देखें' : 'Load earlier messages'}</Text>}
          </Pressable> : null}
          renderItem={({ item }) => {
            const mine = item.senderRole === 'user';
            return <View style={[styles.bubble, {
              alignSelf: mine ? 'flex-end' : 'flex-start',
              backgroundColor: mine ? theme.gold2 + '22' : theme.cardBg,
              borderColor: theme.cardBorder,
            }]}>
              <Text style={{ color: theme.goldText }}>{mine ? (hi ? 'आप' : 'You') : (hi ? 'सहायता टीम' : 'Support')}</Text>
              {!!item.body && <Text selectable style={[styles.body, { color: theme.text }]}>{item.body}</Text>}
              {item.hasImage && !!token && <SupportImage id={item.id} token={token} />}
              <Text style={[styles.time, { color: theme.textMuted }]}>
                {new Date(item.createdAt).toLocaleString(hi ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
              </Text>
            </View>;
          }}
        />
        {loadFailed && <Pressable onPress={() => void refresh()} accessibilityRole="button" style={styles.older}>
          <Text accessibilityRole="alert" style={{ color: theme.textSoft }}>{hi ? 'संदेश नहीं खुले। फिर कोशिश करें।' : 'Messages could not load. Tap to retry.'}</Text>
        </Pressable>}
        {sendFailed && <Text accessibilityRole="alert" style={[styles.error, { color: theme.red }]}>
          {hi ? 'संदेश नहीं जा सका। फिर से भेजें।' : 'Message could not be sent. Try again.'}
        </Text>}
        <View style={[styles.composer, { borderColor: theme.cardBorder, backgroundColor: theme.bgDeep }]}>
          <TextInput
            accessibilityLabel={hi ? 'अपना संदेश' : 'Your message'}
            placeholder={hi ? 'अपना संदेश लिखें' : 'Write a message'}
            placeholderTextColor={theme.textMuted}
            multiline editable={!sending} maxLength={4000} value={draft}
            onChangeText={value => { setDraft(value); setSendFailed(false); }}
            style={[styles.input, { color: theme.text, backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}
          />
          <Pressable accessibilityRole="button" accessibilityLabel={hi ? 'संदेश भेजें' : 'Send message'}
            disabled={disabled} onPress={() => void send()}
            style={[styles.send, { backgroundColor: theme.gold2, opacity: disabled ? 0.5 : 1 }]}>
            {sending ? <ActivityIndicator color={theme.buttonInk} /> : <Feather name="send" size={20} color={theme.buttonInk} />}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Page>
  );
}

function SupportImage({ id, token }: { id: string; token: string }) {
  const [failed, setFailed] = useState(false);
  const hi = useLang().lang === 'hi';
  const { theme } = useTheme();
  return failed ? <Text style={{ color: theme.textMuted }}>{hi ? 'पुरानी तस्वीर उपलब्ध नहीं है।' : 'This older image is unavailable.'}</Text> :
    <Image source={{ uri: `${API_BASE}/api/support/messages/${id}/image`, headers: { Authorization: `Bearer ${token}` } }}
      accessibilityLabel={hi ? 'भेजी गई तस्वीर' : 'Attached image'} resizeMode="contain" style={styles.image} onError={() => setFailed(true)} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  messages: { padding: 16, gap: 12 },
  center: { textAlign: 'center', lineHeight: 22 },
  empty: { padding: 16 },
  older: { padding: 12, alignItems: 'center' },
  bubble: { maxWidth: '88%', padding: 12, borderWidth: 1, borderRadius: 16, gap: 5 },
  body: { fontSize: 15, lineHeight: 23 },
  time: { fontSize: 11, alignSelf: 'flex-end' },
  image: { width: 200, maxWidth: '100%', height: 145 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', borderTopWidth: 1, padding: 10, gap: 8 },
  input: { flex: 1, minHeight: 46, maxHeight: 125, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9, fontSize: 16 },
  send: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  error: { paddingHorizontal: 12, paddingVertical: 4 },
});
