import React, { useCallback, useState } from 'react';
import { BackHandler, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Page } from '../components/Page';
import { GoldButton } from '../components/GoldButton';
import { TextField } from '../components/TextField';
import { VastuCompass } from '../components/VastuCompass';
import { useLang } from '../i18n/LanguageProvider';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';
import { hSelect } from '../lib/haptics';
import { bearings, generatePlans, minWidth, validate } from '../lib/homePlanner';
import type { Brief, Result, Stairs } from '../lib/homePlanner';
import { directions, fmt, safety, stairsNames } from '../lib/homePlanDrawing';
import { HomePlanResults } from '../components/HomePlanResults';
import { ExistingPlan } from '../components/ExistingPlan';

type Field = 'width' | 'depth' | 'left' | 'right' | 'front' | 'rear';
const parseFeet = (s: string) => (/^\d+(\.\d{0,2})?$/.test(s.trim()) ? Number(s) : NaN);

function Choice({
  title,
  hint,
  selected,
  onPress,
}: {
  title: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { theme: t } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => {
        hSelect();
        onPress();
      }}
      style={[
        styles.option,
        { backgroundColor: selected ? t.gold1 : t.cardBg, borderColor: selected ? t.gold1 : t.cardBorder },
      ]}
    >
      <Text
        style={{
          color: selected ? t.goldInk : t.text,
          fontWeight: '700',
          fontSize: 15,
          textAlign: hint ? 'left' : 'center',
        }}
      >
        {hint && selected ? '✓  ' : ''}
        {title}
      </Text>
      {hint && (
        <Text style={{ marginTop: 4, lineHeight: 20, color: selected ? t.goldInk : t.textSoft }}>{hint}</Text>
      )}
    </Pressable>
  );
}

export function VastuHomePlannerScreen({ navigation, route }: any) {
  const { theme: t } = useTheme();
  const hi = useLang().lang === 'hi';
  const l = (en: string, hindi: string) => (hi ? hindi : en);
  const initial = route.params;
  const [values, setValues] = useState<Record<Field, string>>({
    width: initial?.width ?? '30',
    depth: initial?.depth ?? '45',
    left: '0',
    right: '0',
    front: '0',
    rear: '0',
  });
  const [prefs, setPrefs] = useState<Omit<Brief, Field>>({
    beds: initial?.beds ?? 2,
    baths: 1,
    upstairsBeds: 1,
    use: 'ground',
    parking: false,
    puja: true,
    study: false,
    stairs: 'none',
    stairSide: 'auto',
    road: bearings.includes(initial?.facing) ? initial.facing : 'E',
  });
  const [step, setStep] = useState(0);
  const [compass, setCompass] = useState(false);
  const [result, setResult] = useState<Result>();
  const patch = (p: Partial<typeof prefs>) => {
    setPrefs((prev) => ({ ...prev, ...p }));
    setResult(undefined);
  };
  const b: Brief = {
    ...prefs,
    width: parseFeet(values.width),
    depth: parseFeet(values.depth),
    front: parseFeet(values.front),
    rear: parseFeet(values.rear),
    left: parseFeet(values.left),
    right: parseFeet(values.right),
  };
  const changeStep = useCallback((next: number) => {
    Keyboard.dismiss();
    setResult(undefined);
    setStep(next);
  }, []);
  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        if (step === 0) return false;
        changeStep(step - 1);
        return true;
      });
      return () => listener.remove();
    }, [step, changeStep]),
  );
  const back = () => (step === 0 ? navigation.goBack() : changeStep(step - 1));

  function next() {
    if (step !== 2) {
      changeStep(step + 1);
      return;
    }
    const res = generatePlans(b);
    setResult(res);
    if (res.plans.length) setStep(3);
  }
  function chooseFloors(use: Brief['use']) {
    const needsStairs = use !== 'ground' && (b.stairs === 'none' || b.stairs === 'future');
    const needsSeparate = use === 'rental' && b.stairs === 'inside';
    patch({ use, stairs: needsStairs || needsSeparate ? (use === 'rental' ? 'covered' : 'inside') : b.stairs });
  }
  const label = (text: string) => <Text style={[styles.label, { color: t.text }]}>{text}</Text>;
  const note = (text: string) => <Text style={[styles.note, { color: t.textSoft }]}>{text}</Text>;
  const card = [styles.card, { backgroundColor: t.cardBg, borderColor: t.cardBorder }];
  const field = (key: Field, title: string) => (
    <View style={{ flex: 1 }}>
      <TextField
        icon={null}
        label={title}
        keyboardType="decimal-pad"
        maxLength={6}
        value={values[key]}
        onChangeText={(v) => setValues((old) => ({ ...old, [key]: v.replace(',', '.') }))}
      />
    </View>
  );
  const counter = (key: 'beds' | 'baths' | 'upstairsBeds', title: string, max: number) => (
    <View style={styles.block}>
      {label(title)}
      <View style={[styles.row, { flexWrap: 'wrap' }]}>
        {Array.from({ length: max }, (_, i) => (
          <Choice
            key={i}
            title={String(i + 1)}
            selected={b[key] === i + 1}
            onPress={() => patch({ [key]: i + 1 })}
          />
        ))}
      </View>
    </View>
  );
  const toggle = (key: 'parking' | 'puja' | 'study', title: string) => (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: b[key] }}
      onPress={() => {
        hSelect();
        patch({ [key]: !b[key] });
      }}
      style={[styles.toggle, { borderColor: t.cardBorder }]}
    >
      <Text style={{ flex: 1, color: t.text, fontSize: 15 }}>{title}</Text>
      <View
        style={[styles.check, { borderColor: t.goldText, backgroundColor: b[key] ? t.gold1 : 'transparent' }]}
      >
        <Text style={{ color: t.goldInk, fontWeight: '700' }}>{b[key] ? '✓' : ''}</Text>
      </View>
    </Pressable>
  );
  const hint: Record<Stairs, string> = {
    none: l('Ground floor only, no stair space.', 'केवल भूतल, सीढ़ी की जगह नहीं।'),
    inside: l('Use the passage inside your home.', 'घर के अंदर के रास्ते से ऊपर जाएँ।'),
    outside: l('Open stair zone with direct street access.', 'सड़क से खुली सीढ़ी पर अलग प्रवेश।'),
    covered: l('Enter from the street without crossing the home.', 'घर में आए बिना सड़क से ढकी सीढ़ी पर जाएँ।'),
    future: l('Reserve a front bay for possible expansion.', 'बाद में विस्तार के लिए सामने जगह छोड़ें।'),
  };
  const stepTitles = [
    l('Your plot', 'आपका प्लॉट'),
    l('Rooms & floors', 'कमरे और मंज़िलें'),
    l('Stairs & parking', 'सीढ़ियाँ और पार्किंग'),
    l('Your layouts', 'आपके नक्शे'),
  ];
  const problem = validate(b);
  const areaOK = !problem;
  const remaining = b.width - b.left - b.right;
  const narrow = areaOK && remaining < minWidth;
  const issue = narrow ? 'width' : result?.issue;
  const depth = b.depth - b.front - b.rear;
  const info =
    issue === 'width'
      ? l(
          `This two-sided layout needs ${minWidth} ft of usable width. You have ${fmt(remaining)} ft. Check your plot measurements or ask an architect for a narrow layout.`,
          `इस दोतरफ़ा नक्शे को ${minWidth} फीट चौड़ाई चाहिए। उपलब्ध चौड़ाई ${fmt(remaining)} फीट है। माप जाँचें या आर्किटेक्ट से संकरे प्लॉट का डिज़ाइन लें।`,
        )
      : l(
          `The ${issue === 'upper' ? 'upper' : 'ground'} floor needs ${result?.need} ft of usable depth in this layout. You have ${fmt(depth)} ft. Try fewer rooms${issue !== 'upper' && b.parking ? ' or remove parking' : ''}.`,
          `इस नक्शे में ${issue === 'upper' ? 'पहली मंज़िल' : 'भूतल'} के लिए ${result?.need} फीट गहराई चाहिए। उपलब्ध जगह ${fmt(depth)} फीट है। कमरे कम करें${issue !== 'upper' && b.parking ? ' या पार्किंग हटाकर देखें' : ''}।`,
        );
  return (
    <Page
      key={step}
      title={l('Vastu Home Planner', 'वास्तु गृह योजना')}
      onBack={back}
      contentStyle={{ gap: 14 }}
    >
      <View style={styles.row}>
        {stepTitles.map((item, i) => (
          <View
            key={item}
            style={{ flex: 1, height: 4, borderRadius: 4, backgroundColor: i <= step ? t.gold2 : t.cardBorder }}
          />
        ))}
      </View>
      <View style={[styles.row, { alignItems: 'center', justifyContent: 'space-between' }]}>
        <Text
          style={[styles.head, { color: t.text, fontFamily: hi ? fonts.devanagariBold : fonts.playfairBold }]}
        >
          {stepTitles[step]}
        </Text>
        <Text style={{ color: t.goldText, fontFamily: fonts.interBold }}>0{step + 1} / 04</Text>
      </View>

      {step === 0 && (
        <>
          <ExistingPlan />
          {note(
            l(
              'Rectangular plots • All lengths in feet. Check the prefilled measurements before continuing.',
              'आयताकार प्लॉट • सभी माप फीट में। पहले से भरी जानकारी जाँच लें।',
            ),
          )}
          <View style={card}>
            {label(l('Plot size', 'प्लॉट का माप'))}
            <View style={styles.row}>
              {field('width', l('Front width', 'चौड़ाई'))}
              {field('depth', l('Depth', 'गहराई'))}
            </View>
            {label(
              l(
                'Which way do you face looking out to the road?',
                'प्लॉट से सड़क की ओर देखते समय दिशा क्या है?',
              ),
            )}
            <View style={[styles.row, { flexWrap: 'wrap' }]}>
              {bearings.map((d) => (
                <Choice
                  key={d}
                  title={hi ? directions[d] : d}
                  selected={b.road === d}
                  onPress={() => patch({ road: d })}
                />
              ))}
            </View>
            <Pressable style={styles.link} accessibilityRole="button" onPress={() => setCompass(true)}>
              <Text style={{ color: t.goldText, fontWeight: '700' }}>
                ✥ {l('Use compass', 'कंपास से दिशा देखें')}
              </Text>
            </Pressable>
          </View>
          <View style={card}>
            {label(l('Keep clear around the house', 'घर के चारों ओर खाली जगह'))}
            {note(
              l(
                'Enter required clearances. Left and right are as seen from the road. Zero is a placeholder. Local rules are not checked.',
                'ज़रूरी खाली जगह भरें। दायाँ और बायाँ सड़क से घर की ओर देखकर तय करें। शून्य केवल शुरुआती मान है। स्थानीय नियमों की जाँच शामिल नहीं है।',
              ),
            )}
            <View style={styles.row}>
              {field('front', l('Front', 'सामने'))}
              {field('rear', l('Rear', 'पीछे'))}
            </View>
            <View style={styles.row}>
              {field('left', l('Left', 'बायाँ'))}
              {field('right', l('Right', 'दायाँ'))}
            </View>
            {narrow ? (
              <Text style={{ color: t.red, lineHeight: 22 }} accessibilityLiveRegion="polite">
                {info}
              </Text>
            ) : areaOK ? (
              label(
                l(
                  `${fmt(b.width * b.depth)} ft² plot · ${fmt(remaining)} × ${fmt(depth)} ft available`,
                  `${fmt(b.width * b.depth)} वर्ग फीट · उपलब्ध ${fmt(remaining)} × ${fmt(depth)} फीट`,
                ),
              )
            ) : (
              <Text accessibilityLiveRegion="polite" style={{ color: t.red }}>
                {problem === 'size'
                  ? l('Enter positive dimensions up to 150 ft.', 'सही माप भरें, अधिकतम 150 फीट।')
                  : l(
                      'Fill all four clearances and leave space for the house.',
                      'चारों माप भरें और घर के लिए जगह छोड़ें।',
                    )}
              </Text>
            )}
            {note(
              l(
                'This layout places rooms along a central passage. It uses 24–36 ft of clear width and leaves extra space open.',
                'इस नक्शे में बीच के रास्ते के दोनों ओर कमरे होते हैं। इसमें 24–36 फीट चौड़ाई इस्तेमाल होती है और अतिरिक्त जगह खाली रहती है।',
              ),
            )}
          </View>
          <VastuCompass
            visible={compass}
            title={l('Road direction', 'सड़क की दिशा')}
            instruction={l('Face the road from inside your plot.', 'प्लॉट के अंदर से सड़क की ओर मुँह करें।')}
            onPick={(road) => {
              patch({ road });
              setCompass(false);
            }}
            onClose={() => setCompass(false)}
          />
        </>
      )}

      {step === 1 && (
        <>
          <View style={card}>
            {label(l('Who will use the upper floor?', 'ऊपर की मंज़िल किसके लिए होगी?'))}
            <Choice
              selected={b.use === 'ground'}
              onPress={() => chooseFloors('ground')}
              title={l('Ground floor only', 'अभी केवल भूतल')}
            />
            <Choice
              selected={b.use === 'family'}
              onPress={() => chooseFloors('family')}
              title={l('Family · G + 1', 'परिवार · दो मंज़िलें')}
            />
            <Choice
              selected={b.use === 'rental'}
              onPress={() => chooseFloors('rental')}
              title={l('Tenant · G + 1', 'किरायेदार · दो मंज़िलें')}
            />
          </View>
          <View style={card}>
            {label(l('Ground floor', 'भूतल'))}
            {note(
              l('Includes a living room, kitchen and passage.', 'बैठक, रसोई और आने-जाने का रास्ता शामिल है।'),
            )}
            {counter('beds', l('Bedrooms', 'बेडरूम'), 5)}
            {counter('baths', l('Common bathrooms', 'साझा बाथरूम'), 2)}
            {toggle('puja', l('Separate puja room', 'अलग पूजा कक्ष'))}
            {toggle('study', l('Study or home office', 'पढ़ाई या ऑफिस का कमरा'))}
          </View>
          {b.use !== 'ground' && (
            <View style={card}>
              {counter('upstairsBeds', l('First floor bedrooms', 'पहली मंज़िल के बेडरूम'), 3)}
              {note(
                l(
                  'Includes a living room, kitchen and one common bathroom. Both floors share the same stair position.',
                  'बैठक, रसोई और एक साझा बाथरूम शामिल हैं। दोनों मंज़िलों पर सीढ़ी एक ही जगह होगी।',
                ),
              )}
            </View>
          )}
        </>
      )}

      {step === 2 && (
        <>
          <View style={card}>
            {label(l('How should people reach the stairs?', 'सीढ़ियों पर कैसे पहुँचना है?'))}
            {b.use === 'rental' &&
              note(
                l(
                  'A tenant needs an entrance separate from the ground floor home.',
                  'किरायेदार के लिए भूतल के घर से अलग प्रवेश रखा है।',
                ),
              )}
            {(['none', 'inside', 'outside', 'covered', 'future'] as const)
              .filter(
                (s) =>
                  !((s === 'future' || s === 'none') && b.use !== 'ground') &&
                  !(s === 'inside' && b.use === 'rental'),
              )
              .map((s) => (
                <Choice
                  key={s}
                  title={stairsNames[s][hi ? 1 : 0]}
                  hint={hint[s]}
                  selected={b.stairs === s}
                  onPress={() => patch({ stairs: s })}
                />
              ))}
            {b.stairs !== 'none' && (
              <>
                {label(l('Stair position as seen from the road', 'सड़क से घर देखते समय सीढ़ी किस ओर हो?'))}
                <View style={[styles.row, { flexWrap: 'wrap' }]}>
                  {(['left', 'auto', 'right'] as const).map((side, j) => (
                    <Choice
                      key={side}
                      title={[l('Left', 'बाएँ'), l('Suggest', 'सुझाएँ'), l('Right', 'दाएँ')][j]}
                      selected={b.stairSide === side}
                      onPress={() => patch({ stairSide: side })}
                    />
                  ))}
                </View>
              </>
            )}
            {toggle('parking', l('Space for one car', 'एक कार की पार्किंग'))}
          </View>
          {b.stairs !== 'none' &&
            note(
              l(
                'The sketch marks a stair zone only. Its shape, steps and landing need detailed design.',
                'नक्शे में केवल सीढ़ी की जगह दिखती है। आकार, पायदान और लैंडिंग का डिज़ाइन अलग से तय होगा।',
              ),
            )}
          {note(safety[hi ? 1 : 0])}
          {issue && (
            <View style={card}>
              <Text accessibilityLiveRegion="polite" style={{ color: t.red, lineHeight: 22 }}>
                {info}
              </Text>
              <GoldButton
                variant="ghost"
                compact
                label={l('Change rooms', 'कमरे बदलें')}
                onPress={() => changeStep(1)}
              />
            </View>
          )}
        </>
      )}
      {step < 3 && areaOK && !narrow && (
        <GoldButton
          compact
          label={step === 2 ? l('Create layouts', 'नक्शे बनाएं') : l('Continue', 'आगे बढ़ें')}
          onPress={next}
        />
      )}
      {step === 3 && result && (
        <HomePlanResults
          brief={b}
          plans={result.plans}
          edit={() => changeStep(0)}
          muhurat={(categoryKey) => navigation.navigate('MuhuratFinder', { categoryKey })}
        />
      )}
    </Page>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  head: { fontSize: 23, flexShrink: 1 },
  block: { gap: 8 },
  label: { fontSize: 16, lineHeight: 23, fontWeight: '700' },
  note: { fontSize: 14, lineHeight: 21 },
  card: { padding: 14, borderRadius: 20, borderWidth: 1, gap: 12 },
  option: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
    justifyContent: 'center',
    flexGrow: 1,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
  },
  check: {
    width: 25,
    height: 25,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
