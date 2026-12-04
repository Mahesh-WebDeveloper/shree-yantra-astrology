import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Image, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAvoidingView, useKeyboardController } from 'react-native-keyboard-controller';
import { Feather } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { io } from 'socket.io-client';
import { Page } from '../components/Page';
import { useLang } from '../i18n/LanguageProvider';
import { API_BASE, getAuthToken, getSupportMessages, sendSupportMessage, type SupportMessage, type SupportUpload } from '../lib/api';
import { useTheme } from '../theme/ThemeProvider';

type OutgoingMessage = SupportMessage & { requestId: string; upload?: SupportUpload; state: 'sending' | 'failed' };
const attachmentTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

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
  const [attachment, setAttachment] = useState<SupportUpload | undefined>();
  const [attachmentError, setAttachmentError] = useState(false);
  const [outgoing, setOutgoing] = useState<OutgoingMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [before, setBefore] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const live = useRef<ReturnType<typeof io> | undefined>(undefined);
  const [typing, setTyping] = useState(false);
  const [dotCount, setDotCount] = useState(1);
  useEffect(() => {
    if (!typing) return;
    const animation = setInterval(() => setDotCount(count => count % 3 + 1), 350);
    return () => clearInterval(animation);
  }, [typing]);
  const oldestPageLoaded = useRef(false);
  const loadLock = useRef(false);
  const refreshQueued = useRef(false);
  const picking = useRef(false);
  const submitting = useRef(false);
  const sendingIds = useRef(new Set<string>());
  const list = useRef<FlatList<SupportMessage>>(null);
  const { setEnabled: setKeyboardEnabled } = useKeyboardController();
  const token = getAuthToken();

  const refresh = useCallback(async (queued = false): Promise<void> => {
    if (AppState.currentState !== 'active') return;
    if (loadLock.current) {
      refreshQueued.current ||= queued;
      return;
    }
    loadLock.current = true;
    try {
      const page = await getSupportMessages();
      setRows(current => mergeMessages(current, page.messages));
      const received = new Set(page.messages.filter(message => message.senderRole === 'user').map(message => message.requestId));
      setOutgoing(current => current.filter(message => !received.has(message.requestId)));
      if (!oldestPageLoaded.current) setBefore(page.next);
      setLoaded(true);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      loadLock.current = false;
      if (refreshQueued.current) {
        refreshQueued.current = false;
        void refresh();
      }
    }
  }, []);

  useFocusEffect(useCallback(() => {
    setKeyboardEnabled(true);
    return () => { Keyboard.dismiss(); setKeyboardEnabled(false); };
  }, [setKeyboardEnabled]));

  useFocusEffect(useCallback(() => {
    void refresh();
    const socket = token ? io(API_BASE || undefined, { autoConnect: AppState.currentState === 'active', auth: { token }, transports: ['websocket', 'polling'], tryAllTransports: true }) : undefined;
    live.current = socket;
    let expiry: ReturnType<typeof setTimeout>;
    socket?.on('support:typing', () => {
      setTyping(true);
      clearTimeout(expiry);
      expiry = setTimeout(() => setTyping(false), 2000);
    });
    const refreshOnEvent = () => { setTyping(false); void refresh(true); };
    socket?.on('connect', refreshOnEvent);
    socket?.on('support:message', refreshOnEvent);
    const timer = setInterval(() => void refresh(), 10_000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') { socket?.connect(); void refresh(); }
      else if (state === 'background') socket?.disconnect();
    });
    return () => { live.current = undefined; clearTimeout(expiry); setTyping(false); clearInterval(timer); subscription.remove(); socket?.disconnect(); };
  }, [refresh, token]));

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

  const pickAttachment = async () => {
    if (picking.current) return;
    picking.current = true;
    setAttachmentError(false);
    Keyboard.dismiss();
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: attachmentTypes, copyToCacheDirectory: true });
      if (result.canceled) return;
      const file = result.assets[0];
      if ((file.size ?? 0) > 5 * 1024 * 1024) { setAttachmentError(true); return; }
      setAttachment({ uri: file.uri, name: file.name, mimeType: file.mimeType || 'application/octet-stream' });
    } catch {
      setAttachmentError(true);
    } finally {
      picking.current = false;
    }
  };

  const deliver = async (item: OutgoingMessage) => {
    if (sendingIds.current.has(item.requestId)) return;
    sendingIds.current.add(item.requestId);
    setOutgoing(current => [...current.filter(message => message.id !== item.id), { ...item, state: 'sending' }]);
    try {
      const { message } = await sendSupportMessage(item.body, item.requestId, item.upload);
      setRows(current => mergeMessages(current, [message]));
      setOutgoing(current => current.filter(message => message.id !== item.id));
      setLoaded(true);
    } catch {
      setOutgoing(current => current.map(message => message.id === item.id ? { ...message, state: 'failed' } : message));
    } finally {
      sendingIds.current.delete(item.requestId);
    }
  };

  const send = () => {
    const body = draft.trim();
    if (submitting.current || (!body && !attachment)) return;
    submitting.current = true;
    const requestId = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    const pdf = attachment && (attachment.mimeType === 'application/pdf' || /\.pdf$/i.test(attachment.name));
    void deliver({
      id: requestId, requestId, body, senderRole: 'user', createdAt: new Date().toISOString(), state: 'sending',
      upload: attachment, hasImage: !!attachment && !pdf,
      attachment: attachment ? { type: pdf ? 'pdf' : 'image', name: attachment.name } : undefined,
    });
    setDraft('');
    setAttachment(undefined);
    setAttachmentError(false);
    requestAnimationFrame(() => {
      submitting.current = false;
      list.current?.scrollToOffset({ offset: 0, animated: true });
    });
  };

  const visibleRows = useMemo<(SupportMessage | OutgoingMessage)[]>(() => [...rows, ...outgoing].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
  ), [rows, outgoing]);
  const disabled = !draft.trim() && !attachment;
  return (
    <Page title={hi ? 'सहायता चैट' : 'Support chat'} onBack={() => navigation.goBack()} scroll={false}
      surfaceColor={theme.bgDeep} contentStyle={{ paddingTop: 0, paddingHorizontal: 0, paddingBottom: insets.bottom }}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding" keyboardVerticalOffset={insets.top + 57}>
        <FlatList
          ref={list}
          data={visibleRows}
          style={styles.fill}
          inverted
          keyboardShouldPersistTaps="handled"
          keyExtractor={item => item.id}
          contentContainerStyle={styles.messages}
          ListEmptyComponent={<View style={styles.empty}>
            {!loaded && !loadFailed ? <ActivityIndicator color={theme.goldText} /> :
              <View style={[styles.welcome, { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}>
                <Feather name="message-circle" size={25} color={theme.goldText} />
                <Text style={[styles.center, { color: theme.textSoft }]}>{hi ? 'हम आपकी कैसे मदद करें?' : 'How can we help?'}</Text>
              </View>}
          </View>}
          ListFooterComponent={before ? <Pressable accessibilityRole="button" disabled={loadingOlder} onPress={() => void loadOlder()} style={styles.older}>
            {loadingOlder ? <ActivityIndicator color={theme.goldText} /> :
              <Text style={{ color: theme.goldText }}>{hi ? 'पुराने संदेश देखें' : 'Load earlier messages'}</Text>}
          </Pressable> : null}
          renderItem={({ item }) => {
            const mine = item.senderRole === 'user';
            const pending = 'state' in item ? item : null;
            return <View style={[styles.bubble, {
              alignSelf: mine ? 'flex-end' : 'flex-start',
              backgroundColor: mine ? theme.gold2 + '22' : theme.cardBg,
              borderColor: theme.cardBorder,
            }]}>
              {!mine && <Text style={{ color: theme.goldText }}>{hi ? 'सहायता टीम' : 'Support team'}</Text>}
              {!!item.body && <Text selectable style={[styles.body, { color: theme.text }]}>{item.body}</Text>}
              {pending?.upload ? (
                item.hasImage ? <Image source={{ uri: pending.upload.uri }} resizeMode="cover" style={styles.image} /> :
                  <Text style={{ color: theme.textSoft }}>{pending.upload.name}</Text>
              ) : token && (item.hasImage || item.attachment) ? <SupportAttachment message={item} token={token} /> : null}
              <View style={styles.receipt}>
                <Text style={[styles.time, { color: theme.textMuted }]}>
                  {new Date(item.createdAt).toLocaleString(hi ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                </Text>
                {mine && pending?.state !== 'failed' && <Feather name={pending ? 'clock' : 'check'} size={13} color={theme.textMuted} />}
                {pending?.state === 'failed' && <Pressable accessibilityRole="button" hitSlop={7} onPress={() => void deliver(pending)}>
                  <Text style={{ color: theme.red, fontSize: 12 }}>{hi ? 'दोबारा भेजें' : 'Retry'}</Text>
                </Pressable>}
              </View>
            </View>;
          }}
        />
        {loadFailed && <Pressable onPress={() => void refresh()} accessibilityRole="button" style={styles.older}>
          <Text accessibilityRole="alert" style={{ color: theme.textSoft }}>{hi ? 'संदेश नहीं खुले। फिर कोशिश करें।' : 'Messages could not load. Tap to retry.'}</Text>
        </Pressable>}
        <View style={[styles.composerShell, { borderColor: theme.cardBorder, backgroundColor: theme.bgDeep }]}>
          {typing && <Text style={{ color: theme.goldText }}>{hi ? 'सहायता टीम लिख रही है' : 'Support is typing'}{'.'.repeat(dotCount)}</Text>}
          {attachmentError && <Text accessibilityRole="alert" style={[styles.error, { color: theme.red }]}>
            {hi ? '5 MB तक की तस्वीर या PDF चुनें।' : 'Choose an image or PDF up to 5 MB.'}
          </Text>}
          {attachment && <View style={[styles.attachment, { backgroundColor: theme.cardBg }]}>
            <Feather name="paperclip" size={16} color={theme.goldText} />
            <Text style={[styles.fill, { color: theme.text }]} numberOfLines={1}>{attachment.name}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={hi ? 'फ़ाइल हटाएँ' : 'Remove attachment'}
              hitSlop={9} onPress={() => setAttachment(undefined)}>
              <Feather name="x" size={18} color={theme.textSoft} />
            </Pressable>
          </View>}
          <View style={styles.composer}>
            <Pressable style={[styles.attachButton, { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}
              accessibilityRole="button" accessibilityLabel={hi ? 'फ़ाइल जोड़ें' : 'Attach file'} onPress={() => void pickAttachment()}>
              <Feather name="paperclip" size={21} color={theme.goldText} />
            </Pressable>
            <TextInput
              accessibilityLabel={hi ? 'अपना संदेश' : 'Your message'}
              placeholder={hi ? 'अपना संदेश लिखें' : 'Write a message'}
              placeholderTextColor={theme.textMuted}
              multiline maxLength={4000} value={draft}
              onChangeText={value => { setDraft(value); if (value.trim()) live.current?.volatile.emit('support:typing'); }}
              onFocus={() => list.current?.scrollToOffset({ offset: 0, animated: false })}
              style={[styles.input, { color: theme.text, backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}
            />
            <Pressable accessibilityRole="button" accessibilityLabel={hi ? 'संदेश भेजें' : 'Send message'}
              disabled={disabled} onPress={send}
              style={[styles.send, { backgroundColor: theme.gold2, opacity: disabled ? 0.5 : 1 }]}>
              <Feather name="send" size={20} color={theme.buttonInk} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Page>
  );
}

function SupportAttachment({ message, token }: { message: SupportMessage; token: string }) {
  const [failed, setFailed] = useState(false);
  const [opening, setOpening] = useState(false);
  const hi = useLang().lang === 'hi';
  const { theme } = useTheme();
  const uri = `${API_BASE}/api/support/messages/${message.id}/attachment`;
  const headers = { Authorization: `Bearer ${token}` };
  if (message.hasImage) return failed ? (
    <Text style={{ color: theme.textMuted }}>{hi ? 'तस्वीर नहीं खुली।' : 'Image unavailable.'}</Text>
  ) : <Image source={{ uri, headers }} accessibilityLabel={hi ? 'भेजी गई तस्वीर' : 'Attached image'}
    resizeMode="contain" style={styles.image} onError={() => setFailed(true)} />;

  const openPdf = async () => {
    setOpening(true);
    setFailed(false);
    try {
      const file = await File.downloadFileAsync(uri, new File(Paths.cache, `support-${message.id}.pdf`), { headers, idempotent: true });
      await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
    } catch { setFailed(true); }
    finally { setOpening(false); }
  };
  return <Pressable style={styles.attachment} disabled={opening} accessibilityRole="button" onPress={() => void openPdf()}>
    <Feather name="download" size={18} color={theme.goldText} />
    <Text style={[styles.fill, { color: theme.goldText }]} numberOfLines={2}>
      {opening ? (hi ? 'खोल रहे हैं…' : 'Opening…') : failed ? (hi ? 'PDF फिर खोलें' : 'Retry opening PDF') : message.attachment?.name}
    </Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  messages: { padding: 16, gap: 12 },
  center: { textAlign: 'center', lineHeight: 22 },
  empty: { padding: 16, alignItems: 'center' },
  welcome: { alignItems: 'center', borderWidth: 1, padding: 20, borderRadius: 20, gap: 10 },
  older: { padding: 12, alignItems: 'center' },
  bubble: { maxWidth: '88%', padding: 12, borderWidth: 1, borderRadius: 16, gap: 5 },
  body: { fontSize: 15, lineHeight: 23 },
  time: { fontSize: 11 },
  receipt: { flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  image: { width: 200, maxWidth: '100%', height: 145 },
  composerShell: { borderTopWidth: StyleSheet.hairlineWidth, padding: 10, gap: 8 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  attachment: { flexDirection: 'row', alignItems: 'center', padding: 9, borderRadius: 12, gap: 8 },
  attachButton: { width: 44, height: 46, borderWidth: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 46, maxHeight: 125, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9, fontSize: 16 },
  send: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  error: { paddingHorizontal: 12, paddingVertical: 4 },
});
