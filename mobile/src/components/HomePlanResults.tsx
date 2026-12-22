import React, { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { SvgXml } from 'react-native-svg';
import { GoldButton } from './GoldButton';
import { PlanTools } from './PlanTools';
import { useTheme } from '../theme/ThemeProvider';
import { useLang } from '../i18n/LanguageProvider';
import { hSelect } from '../lib/haptics';
import type { Brief, Plan } from '../lib/homePlanner';
import { rating } from '../lib/homePlanner';
import {
  drawing,
  directions,
  entryDescription,
  describe,
  fmt,
  planHtml,
  priorities,
  roomLabel,
  safety,
  sizeText,
  stairsNames,
} from '../lib/homePlanDrawing';

type Props = { brief: Brief; plans: Plan[]; edit: () => void; muhurat: (key: string) => void };

export function HomePlanResults({ brief: b, plans: initial, edit, muhurat }: Props) {
  const [plans, setPlans] = useState(initial);
  const { theme: t } = useTheme();
  const hi = useLang().lang === 'hi';
  const i = hi ? 1 : 0;
  const l = (en: string, hindi: string) => (hi ? hindi : en);
  const [choice, setChoice] = useState(0);
  const [upper, setUpper] = useState(false);
  const [selected, setSelected] = useState(-1);
  const [sharing, setSharing] = useState(false);
  const [furnished, setFurnished] = useState(true);
  const [zoom, setZoom] = useState(0);
  const { width: windowWidth } = useWindowDimensions();
  const plan = plans[choice];
  const floor = upper && plan.upper ? plan.upper : plan.ground;
  const sheet = useMemo(() => drawing(b, floor, hi, selected, furnished), [b, floor, hi, selected, furnished]);
  const pick = (index: number) => {
    hSelect();
    setSelected((prev) => (prev === index ? -1 : index));
  };
  async function share() {
    if (sharing) return;
    setSharing(true);
    try {
      const html = planHtml(b, plan, hi, furnished);
      if (await Sharing.isAvailableAsync()) {
        const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: l('Home plan', 'घर का नक्शा'),
          UTI: 'com.adobe.pdf',
        });
      } else await Print.printAsync({ html });
    } catch {
      Alert.alert(l('Unable to export', 'PDF नहीं बनी'), l('Please try again.', 'कृपया दोबारा कोशिश करें।'));
    } finally {
      setSharing(false);
    }
  }
  function tab(key: string, title: string, active: boolean, action: () => void) {
    return (
      <Pressable
        key={key}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={() => {
          hSelect();
          setSelected(-1);
          action();
        }}
        style={[
          s.tab,
          { backgroundColor: active ? t.gold1 : t.cardBg, borderColor: active ? t.gold1 : t.cardBorder },
        ]}
      >
        <Text style={{ fontWeight: '700', color: active ? t.goldInk : t.text, textAlign: 'center' }}>
          {title}
        </Text>
      </Pressable>
    );
  }
  const highlighted = selected >= 0 ? floor.rooms[selected] : undefined;
  const entryIndex = upper ? floor.rooms.findIndex((r) => r.kind === 'staircase') : sheet.hallIndex;
  const entryTitle = upper
    ? l('Via stairs', 'सीढ़ी से प्रवेश')
    : l('Main gate', 'मुख्य गेट') + ' · ' + (hi ? directions[b.road] : b.road);
  const entryLabel = entryDescription(b, floor, hi);
  const detail = highlighted && selected !== entryIndex ? describe(b, highlighted, hi) : entryLabel;
  const title = highlighted
    ? `${selected === entryIndex ? entryTitle + '  ·  ' : ''}${roomLabel(b, highlighted, hi)}  ·  ${sizeText(highlighted)} ft`
    : entryTitle;
  function blueprint(width: number | '100%') {
    return (
      <View style={{ aspectRatio: 400 / sheet.height, width }}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <SvgXml width="100%" height="100%" xml={sheet.xml} />
        </View>
        {sheet.coords.map((r, j) => (
          <Pressable
            key={j}
            accessible={false}
            onPress={() => pick(j)}
            style={{
              position: 'absolute',
              left: `${r.x / 4}%`,
              top: `${(r.y / sheet.height) * 100}%`,
              width: `${r.w / 4}%`,
              height: `${(r.h / sheet.height) * 100}%`,
            }}
          />
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={entryTitle + ' ' + entryLabel}
          onPress={() => pick(entryIndex)}
          style={{
            position: 'absolute',
            bottom: 0,
            height: `${((upper ? 51 : 87) * 100) / sheet.height}%`,
            left: '35%',
            width: '30%',
          }}
        />
      </View>
    );
  }
  function tool(label: string, action: () => void, active = false) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        onPress={action}
        style={[s.control, active && { backgroundColor: '#f3dfb7' }]}
      >
        <Text style={{ fontWeight: '700', fontSize: 14, color: active ? '#382813' : '#ffedc6' }}>{label}</Text>
      </Pressable>
    );
  }
  const cardInfo = (
    <View style={{ paddingHorizontal: 14, paddingVertical: 10, gap: 3, backgroundColor: '#fcfaf3' }}>
      <Text
        accessibilityLiveRegion="polite"
        style={{
          fontWeight: '700',
          color: selected === entryIndex || !highlighted ? '#993817' : '#153b40',
          fontSize: 16,
        }}
      >
        {title}
      </Text>
      <Text style={{ color: '#384f52', lineHeight: 20 }}>{detail}</Text>
    </View>
  );
  return (
    <>
      <View style={s.row}>
        {plans.map((p, j) => tab(p.priority, priorities[p.priority][i], choice === j, () => setChoice(j)))}
      </View>
      <Text style={[s.body, { color: t.textSoft }]}>
        {
          {
            vastu: l(
              'Priority given to traditional room directions.',
              'पारंपरिक दिशाओं को प्राथमिकता दी गई है।',
            ),
            living: l(
              'Priority given to space and access for the living room.',
              'बैठक की जगह और आसान पहुँच को प्राथमिकता दी गई है।',
            ),
            privacy: l(
              'Preference for bedrooms away from the road.',
              'सड़क से दूर बेडरूम रखने को प्राथमिकता दी गई है।',
            ),
          }[plan.priority]
        }
      </Text>
      {plan.upper && (
        <View style={s.row}>
          {tab('ground', l('Ground floor', 'भूतल'), !upper, () => setUpper(false))}
          {tab('upper', l('First floor', 'पहली मंज़िल'), upper, () => setUpper(true))}
        </View>
      )}
      <PlanTools
        b={b}
        plan={plan}
        upper={upper}
        furnished={furnished}
        apply={(changed) => {
          setPlans((prev) => prev.map((p, j) => (j === choice ? changed : p)));
          setSelected(-1);
        }}
      />
      <View style={s.paper}>
        <View style={s.ribbon}>
          {tool(entryTitle, () => pick(entryIndex), selected === entryIndex)}
          {tool(furnished ? l('Walls only', 'सिर्फ़ दीवारें') : l('Furnish', 'फर्नीचर'), () =>
            setFurnished((v) => !v),
          )}
          {tool(l('Zoom +', 'बड़ा देखें +'), () => setZoom(1.5))}
        </View>
        {blueprint('100%')}
        {cardInfo}
      </View>
      {zoom > 0 && (
        <Modal visible animationType="fade" onRequestClose={() => setZoom(0)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: '#113e40' }}>
            <View style={s.ribbon}>
              {tool('1×', () => setZoom(1), zoom === 1)}
              {tool('1.5×', () => setZoom(1.5), zoom === 1.5)}
              {tool('2×', () => setZoom(2), zoom === 2)}
              {tool('3×', () => setZoom(3), zoom === 3)}
              {tool(l('Close', 'बंद करें'), () => setZoom(0))}
            </View>
            <ScrollView horizontal nestedScrollEnabled style={{ flex: 1, backgroundColor: '#fcfaf3' }}>
              <ScrollView nestedScrollEnabled style={{ width: windowWidth * zoom }}>
                {blueprint(windowWidth * zoom)}
              </ScrollView>
            </ScrollView>
            {cardInfo}
          </SafeAreaView>
        </Modal>
      )}
      <Text style={[s.body, { color: t.textSoft }]}>
        {l(
          'Tap any room for details. Furniture, openings and stairs are illustrative.',
          'कमरे पर टैप करके माप और दिशा देखें। फर्नीचर, दरवाज़े, खिड़कियाँ और सीढ़ियाँ सांकेतिक हैं।',
        )}
      </Text>
      <Text style={[s.body, { color: t.textSoft }]}>
        {stairsNames[b.stairs][i]} · {fmt(floor.area)} ft² {l('in covered zones', 'ढके हुए क्षेत्र')}
        {'\n'}
        {safety[i]}
      </Text>
      <GoldButton
        compact
        label={sharing ? l('Preparing PDF…', 'PDF बन रही है…') : l('Share plan PDF', 'नक्शा PDF में शेयर करें')}
        onPress={share}
      />
      <GoldButton variant="ghost" compact label={l('Edit requirements', 'जानकारी बदलें')} onPress={edit} />
      {plans.length > 1 && (
        <View style={[s.list, { borderColor: t.cardBorder, backgroundColor: t.cardBg }]}>
          <Text style={{ fontWeight: '700', fontSize: 17, color: t.goldText }}>
            {l('Compare this floor', 'इस मंज़िल की तुलना')}
          </Text>
          <Text style={[s.body, { color: t.textSoft, marginVertical: 8 }]}>
            {l(
              'Living room area, nearest bedroom distance from the road edge, and traditional direction matches.',
              'बैठक का क्षेत्रफल, सड़क वाली सीमा से सबसे नज़दीकी बेडरूम की दूरी और पारंपरिक दिशाओं से मेल।',
            )}
          </Text>
          {plans.map((p, j) => {
            const level = upper && p.upper ? p.upper : p.ground;
            const living = level.rooms.find((r) => r.kind === 'livingRoom')!;
            const nearest = Math.min(
              ...level.rooms
                .filter((r) => r.kind === 'bedroom' || r.kind === 'masterBedroom')
                .map((r) => b.depth - r.y - r.h),
            );
            return (
              <View
                key={p.priority}
                style={[
                  s.item,
                  s.row,
                  { alignItems: 'center', justifyContent: 'space-between', borderColor: t.cardBorder },
                ]}
              >
                <Text style={{ color: j === choice ? t.goldText : t.text, fontWeight: '700' }}>
                  {j === choice ? '✓ ' : ''}
                  {priorities[p.priority][i]}
                </Text>
                <Text style={{ color: t.text }}>
                  {fmt(living.w * living.h)} ft² · {fmt(nearest)} ft · {level.match}/{level.count}
                </Text>
              </View>
            );
          })}
        </View>
      )}
      <View style={[s.list, { borderColor: t.cardBorder, backgroundColor: t.cardBg }]}>
        <Text style={{ fontWeight: '700', fontSize: 17, color: t.goldText }}>
          {l('Traditional Vastu', 'पारंपरिक वास्तु')} · {floor.match}/{floor.count}
        </Text>
        <Text style={[s.body, { color: t.textSoft, marginVertical: 8 }]}>
          {l(
            'Rooms in preferred or alternative directions, based on their centres relative to the plot.',
            'प्लॉट के केंद्र से कमरे के बीच की दिशा के अनुसार अनुकूल या वैकल्पिक दिशा में रखे गए कमरों की गिनती।',
          )}
        </Text>
        {floor.rooms.map((r, j) => (
          <Pressable
            key={j}
            accessibilityRole="button"
            accessibilityState={{ selected: j === selected }}
            onPress={() => pick(j)}
            style={[
              s.item,
              { borderColor: t.cardBorder, backgroundColor: j === selected ? t.cardBg2 : 'transparent' },
            ]}
          >
            <View style={[s.row, { justifyContent: 'space-between' }]}>
              <Text style={{ color: t.text, fontSize: 15, fontWeight: '700' }}>
                {j + 1}. {roomLabel(b, r, hi)}
              </Text>
              <Text style={{ color: t.text }}>{sizeText(r)} ft</Text>
            </View>
            <Text style={{ color: rating(b, r) === 'avoid' ? t.red : t.textSoft, lineHeight: 20 }}>
              {describe(b, r, hi)}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={{ color: t.goldText, fontSize: 17, fontWeight: '700' }}>
        {l('Find a muhurat', 'मुहूर्त देखें')}
      </Text>
      <View style={s.row}>
        <GoldButton
          compact
          style={{ flex: 1 }}
          variant="ghost"
          label={l('Bhoomi Pujan', 'भूमि पूजन')}
          onPress={() => muhurat('bhoomi-pujan')}
        />
        <GoldButton
          compact
          style={{ flex: 1 }}
          variant="ghost"
          label={l('Griha Pravesh', 'गृह प्रवेश')}
          onPress={() => muhurat('griha-pravesh')}
        />
      </View>
    </>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  tab: {
    minHeight: 45,
    paddingVertical: 10,
    paddingHorizontal: 9,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    flexGrow: 1,
  },
  body: { fontSize: 14, lineHeight: 21 },
  paper: {
    backgroundColor: '#fffdf7',
    overflow: 'hidden',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#617d74',
  },
  ribbon: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, padding: 6, backgroundColor: '#113e40' },
  control: {
    flexGrow: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 7,
    borderRadius: 10,
    backgroundColor: '#205251',
  },
  list: { padding: 14, borderWidth: 1, borderRadius: 18 },
  item: { paddingHorizontal: 4, paddingVertical: 12, gap: 6, borderTopWidth: StyleSheet.hairlineWidth },
});
