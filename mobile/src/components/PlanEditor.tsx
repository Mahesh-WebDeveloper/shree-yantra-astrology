import React, { useState, useRef, useMemo } from 'react';
import { Alert, Keyboard, Modal, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { Choice, Copy, Row } from './InsightPanel';
import { Dictate } from './JyotishiTools';
import { useLang } from '../i18n/LanguageProvider';
import { useTheme } from '../theme/ThemeProvider';
import { drawing, roomLabel, sizeText } from '../lib/homePlanDrawing';
import { editLevel, movable, sector } from '../lib/homePlanner';
import type { Brief, Level, Edit } from '../lib/homePlanner';
import { interpret, suggestions } from '../lib/planCommands';
import { askVastu } from '../lib/api';
import type { VastuAnalyzeInput } from '../lib/api';

export function PlanEditor({
  brief: b,
  floor,
  close,
  apply,
  startChat,
}: {
  brief: Brief;
  floor: Level;
  close: () => void;
  apply: (f: Level) => void;
  startChat: boolean;
}) {
  const hi = useLang().lang === 'hi',
    { theme: t } = useTheme(),
    { width, height } = useWindowDimensions();
  const l = (e: string, h: string) => (hi ? h : e);
  const [history, setHistory] = useState<Level[]>([floor]);
  const [redo, setRedo] = useState<Level[]>([]);
  const [selected, select] = useState(-1);
  const [chat, setChat] = useState(startChat);
  const [query, setQuery] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const current = history[history.length - 1];
  const sheet = useMemo(() => drawing(b, current, hi, selected), [b, current, hi, selected]);
  const [target, setTarget] = useState(-1);
  const first = useRef(-1);
  const w = Math.min(width - 22, (400 * height * 0.515) / sheet.height);
  const hit = (x: number, y: number) =>
    sheet.coords.findIndex(
      (c) =>
        x >= (c.x * w) / 400 &&
        x <= ((c.x + c.w) * w) / 400 &&
        y >= (c.y * w) / 400 &&
        y <= ((c.y + c.h) * w) / 400,
    );
  const changed = (f: Level) => {
    setHistory((h) => [...h.slice(-30), f]);
    setRedo([]);
  };
  const name = (j: number) => roomLabel(b, current.rooms[j], hi);
  function tryEdit(edit: Edit) {
    const next = editLevel(b, current, edit);
    if (!next) {
      Alert.alert(
        l('This edit does not fit', 'यह बदलाव संभव नहीं'),
        l(
          'Keep room sizes within the layout limits. Stairs, parking and passage are fixed.',
          'कमरों के लिए पर्याप्त जगह रखें। सीढ़ी, पार्किंग और रास्ता तय हैं।',
        ),
      );
      return;
    }
    changed(next);
    select('to' in edit ? edit.to : edit.from);
  }
  const toggleChat = () => {
    Keyboard.dismiss();
    setChat(!chat);
    setReply('');
  };
  function command() {
    Keyboard.dismiss();
    const edit = interpret(query, current, selected);
    if (!edit) {
      setReply(
        l(
          'Name the room, or select it on the drawing. Try “enlarge kitchen by 1 ft” or “swap living and kitchen”.',
          'नक्शे पर कमरा चुनें या नाम दें। जैसे “रसोई 1 फीट बढ़ाओ” या “बैठक और रसोई बदलें”।',
        ),
      );
      return;
    }
    const before = editLevel(b, current, edit);
    tryEdit(edit);
    setReply(
      before
        ? l('Draft updated. Check the drawing before saving.', 'प्रारूप बदला। सहेजने से पहले नक्शा देखें।')
        : '',
    );
  }
  async function advise() {
    Keyboard.dismiss();
    if (busy || !query.trim()) return;
    setBusy(true);
    setReply('');
    const options = suggestions(b, current);
    const rooms: VastuAnalyzeInput['rooms'] = {};
    for (const r of current.rooms)
      if (r.kind !== 'hall' && r.kind !== 'parking') rooms[r.kind] ??= sector(b, r);
    try {
      const response = await askVastu({
        propertyType: 'home',
        rooms,
        facing: b.road,
        plot: { width: b.width, length: b.depth, unit: 'ft' },
        question:
          query.trim() +
          '\nIf one listed edit matches, begin your answer with its ID in square brackets like [E2], then briefly explain the tradeoff. Otherwise give advice only. ' +
          options.map((op, j) => '[E' + j + '] ' + op.label).join(', '),
      });
      const id = response.aiAssisted ? response.answer.match(/^\s*\[E(\d+)\]/)?.[1] : undefined;
      // Always preview an explicit, valid dimensional request as entered, even
      // when the service replies with prose or suggests a different amount.
      const local = interpret(query, current, selected);
      const preview = local
        ? editLevel(b, current, local)
        : id === undefined
          ? null
          : options[Number(id)]?.floor;
      const answer = response.answer.replace(/^\s*\[E\d+\]\s*/, '');
      setReply((response.aiAssisted ? '' : l('Rule-based guidance · ', 'नियम आधारित सुझाव · ')) + answer);
      if (preview) {
        const diff = current.rooms.flatMap((r, j) => {
          const after = preview.rooms[j];
          return after.kind !== r.kind || Math.abs(r.h - after.h) > 0.01
            ? [`${j + 1}. ${name(j)} ${sizeText(r)} → ${roomLabel(b, after, hi)} ${sizeText(after)} ft`]
            : [];
        });
        if (diff.length)
          Alert.alert(
            local ? l('Preview your edit', 'अपना बदलाव जाँचें') : l('Preview suggestion', 'सुझाव जाँचें'),
            diff.join('\n'),
            [
              { text: l('Keep current', 'अभी नहीं'), style: 'cancel' },
              { text: l('Try edit', 'लागू करें'), onPress: () => changed(preview) },
            ],
          );
      }
    } catch {
      setReply(
        l(
          'Online guidance is unavailable. You can still edit locally.',
          'ऑनलाइन सुझाव उपलब्ध नहीं है। नक्शा फ़ोन पर बदल सकते हैं।',
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal visible onRequestClose={close} animationType="slide">
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bgDeep }}>
        <View style={{ paddingHorizontal: 10, paddingVertical: 6 }}>
          <Row>
            <Choice label={l('Cancel', 'रद्द करें')} onPress={close} />
            <Choice
              label={chat ? l('Drag rooms', 'कमरे खिसकाएँ') : l('Voice / AI', 'आवाज़ / AI')}
              disabled={busy}
              onPress={toggleChat}
            />
            <Choice label={l('Apply', 'लागू करें')} active disabled={busy} onPress={() => apply(current)} />
          </Row>
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 10, padding: 10, paddingBottom: 60 }}
        >
          {!chat && (
            <Copy>
              {l(
                'Drag one room onto another to swap. Tap a room to shift a shared wall.',
                'दो कमरों की जगह बदलने के लिए एक को दूसरे पर खींचें। माप बदलने के लिए कमरे पर टैप करें।',
              )}
            </Copy>
          )}
          {chat && (
            <>
              <Copy>
                {l(
                  'Try “make kitchen bigger” or “swap kitchen and living”. Small changes use the adjacent room.',
                  'जैसे “रसोई बड़ी करो” या “बैठक और रसोई बदलें”। माप पास वाले कमरे से समायोजित होगा।',
                )}
              </Copy>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={l('Ask or describe your edit', 'बदलाव लिखें या पूछें')}
                  maxLength={350}
                  multiline
                  editable={!busy}
                  placeholderTextColor={t.textMuted}
                  style={{
                    flex: 1,
                    borderWidth: 1,
                    borderColor: t.cardBorder,
                    borderRadius: 14,
                    color: t.text,
                    padding: 12,
                    fontSize: 16,
                  }}
                />
                <Dictate hi={hi} insert={setQuery} />
              </View>
              <Row>
                <Choice label={l('Try locally', 'फ़ोन पर बदलें')} active disabled={busy} onPress={command} />
                <Choice
                  label={busy ? '…' : l('Ask AI', 'AI से पूछें')}
                  disabled={!query.trim() || busy}
                  onPress={advise}
                />
              </Row>
              <Copy>
                {l(
                  'Ask AI sends the question, plot measurements and room directions to the online Vastu service.',
                  'AI से पूछने पर सवाल, प्लॉट के माप और कमरों की दिशाएँ ऑनलाइन वास्तु सेवा को जाएँगे।',
                )}
              </Copy>
              {!!reply && <Copy>{reply}</Copy>}
            </>
          )}
          <View
            style={{
              alignSelf: 'center',
              width: w,
              height: (w * sheet.height) / 400,
              backgroundColor: '#fcfaf3',
            }}
          >
            <View pointerEvents="none">
              <SvgXml xml={sheet.xml} width={w} height={(w * sheet.height) / 400} />
            </View>
            <View
              style={{ position: 'absolute', inset: 0 }}
              onStartShouldSetResponder={() => !busy}
              onResponderTerminationRequest={() => false}
              onResponderGrant={(e) => {
                const j = hit(e.nativeEvent.locationX, e.nativeEvent.locationY);
                first.current = j;
                select(j);
              }}
              onResponderMove={(e) => setTarget(hit(e.nativeEvent.locationX, e.nativeEvent.locationY))}
              onResponderTerminate={() => setTarget(-1)}
              onResponderRelease={(e) => {
                const from = first.current,
                  to = hit(e.nativeEvent.locationX, e.nativeEvent.locationY);
                setTarget(-1);
                if (from >= 0 && to >= 0 && from !== to) tryEdit({ from, to });
              }}
            />
            {target >= 0 && (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: (sheet.coords[target].x * w) / 400,
                  top: (sheet.coords[target].y * w) / 400,
                  width: (sheet.coords[target].w * w) / 400,
                  height: (sheet.coords[target].h * w) / 400,
                  borderColor: '#0b826b',
                  borderWidth: 3,
                }}
              />
            )}
          </View>
          {selected >= 0 && (
            <Copy>
              {name(selected)} · {sizeText(current.rooms[selected])} ft
            </Copy>
          )}
          <Row>
            {[-1, 1].map((delta) => (
              <Choice
                key={delta}
                label={(delta > 0 ? '+' : '') + delta + ' ft'}
                disabled={busy || selected < 0 || !movable(current.rooms[selected])}
                onPress={() => tryEdit({ from: selected, delta })}
              />
            ))}
            <Choice
              label={l('Undo', 'पूर्ववत')}
              disabled={busy || history.length < 2}
              onPress={() => {
                setRedo([...redo, current]);
                setHistory(history.slice(0, -1));
              }}
            />
            <Choice
              label={l('Redo', 'दोहराएँ')}
              disabled={busy || !redo.length}
              onPress={() => {
                setHistory([...history, redo[redo.length - 1]]);
                setRedo(redo.slice(0, -1));
              }}
            />
          </Row>
          <Copy>
            {l(
              'Applies to this layout during this session. Export your PDF before changing requirements.',
              'बदलाव इस सत्र के इसी नक्शे में रहेंगे। ज़रूरतें बदलने से पहले PDF लें।',
            )}
          </Copy>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
