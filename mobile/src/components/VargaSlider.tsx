import React, { useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, useWindowDimensions, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, scrollTo, useAnimatedRef, useDerivedValue, useSharedValue, withDecay, withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { aPlanet, aSign, aNakshatra } from '../i18n/astro';
import { Choice, Copy, Row } from './InsightPanel';
import { FadeIn } from 'react-native-reanimated';
import type { GocharResponse, VargaChart } from '../lib/api';
import { useTheme } from '../theme/ThemeProvider';
import { VedicChart } from './VedicChart';

type Props = {
  gochar?: GocharResponse | null;
  charts: VargaChart[];
  code: string;
  onSelect: (code: string) => void;
  lang: 'hi' | 'en';
};

function nakshatraLabel(n: unknown, lang: 'en' | 'hi') {
  const obj = n as { name?: string; Name?: string; pada?: number } | null;
  const name = typeof n === 'string' ? n : obj?.name || obj?.Name;
  if (!name || typeof name !== 'string') return '';
  return aNakshatra(name, lang) + (obj?.pada ? ' (' + obj.pada + ')' : '');
}

export function VargaSlider({ charts, code, onSelect, lang, gochar }: Props) {
  const { theme } = useTheme();
  const [full,setFull]=useState(false),[compare,setCompare]=useState(false);
  const screen=useWindowDimensions();
  const hi=lang==='hi';
  const natal=charts.find(c=>c.code==='D1');
  const strip = useAnimatedRef<Animated.ScrollView>();
  const [width, setWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const limit = Math.max(0, contentWidth - width);
  const offset = useSharedValue(0);
  const origin = useSharedValue(0);
  const centres = useRef(new Map<string, number>());
  const index = Math.max(0, charts.findIndex(item => item.code === code));
  const chart = charts[index];

  useEffect(() => {
    const centre = centres.current.get(chart?.code);
    if (width && centre != null) {
      offset.value = withTiming(Math.min(limit, Math.max(0, centre - width / 2)), { duration: 200 });
    }
  }, [width, limit, chart?.code, offset]);

  // Drive the strip on the UI thread so the enclosing report cannot steal horizontal drags.
  useDerivedValue(() => {
    scrollTo(strip, offset.value, 0, false);
  });
  const dragTitles = Gesture.Pan().enabled(limit > 0)
    .activeOffsetX([-8, 8]).failOffsetY([-10, 10])
    .onStart(() => {
      cancelAnimation(offset);
      origin.value = offset.value;
    })
    .onUpdate(({ translationX }) => {
      offset.value = Math.min(limit, Math.max(0, origin.value - translationX));
    })
    .onEnd(({ velocityX }) => {
      offset.value = withDecay({ velocity: -velocityX, clamp: [0, limit], deceleration: 0.994 });
    });

  // Let vertical drags scroll the report and taps reach the chart explanations.
  const swipe = Gesture.Pan().enabled(charts.length > 1).runOnJS(true)
    .activeOffsetX([-14, 14]).failOffsetY([-12, 12])
    .onEnd(({ translationX, velocityX }, success) => {
      if (!success || (Math.abs(translationX) < 36 && Math.abs(velocityX) < 500)) return;
      const next = charts[index + (translationX < 0 ? 1 : -1)];
      if (next) onSelect(next.code);
    });

  if (!chart) return null;
  return (
    <View onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      <GestureDetector gesture={dragTitles}>
        <View collapsable={false} style={styles.strip}>
          <Animated.ScrollView ref={strip} horizontal scrollEnabled={false}
            onContentSizeChange={w => setContentWidth(w)}
            showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {charts.map(item => {
              const selected = item.code === chart.code;
              const name = lang === 'hi' ? item.nameHi || item.name : item.name;
              return (
                <Pressable key={item.code} accessibilityRole="tab" accessibilityState={{ selected }}
                  onLayout={e => {
                    const box = e.nativeEvent.layout;
                    centres.current.set(item.code, box.x + box.width / 2);
                  }}
                  onPress={() => onSelect(item.code)}
                  style={[styles.chip, { borderColor: selected ? theme.gold2 : theme.cardBorder,
                    backgroundColor: selected ? theme.gold2 + '23' : theme.cardBg }]}>
                  <Text style={{ color: selected ? theme.goldText : theme.textSoft }}>
                    {item.code === 'MOON' ? name : item.code + ' · ' + name}
                  </Text>
                </Pressable>
              );
            })}
          </Animated.ScrollView>
        </View>
      </GestureDetector>
      {width > 0 && <GestureDetector gesture={swipe}>
        <View collapsable={false} style={styles.chart}>
          <Animated.View key={chart.code} entering={FadeIn.duration(180)}>
          <VedicChart planets={chart.planets} ascendant={chart.ascendantSign}
            lang={lang} style="north" size={Math.min(width, 360)} />
          </Animated.View>
        </View>
      </GestureDetector>}
      <Row>
        <Choice label={hi?'पूरा चक्र ↗':'Full screen ↗'} onPress={()=>setFull(true)}/>
        {natal && !!gochar?.transits?.length && <Choice label={hi?'जन्म और गोचर':'Birth vs transit'} active={compare} onPress={()=>setCompare(!compare)}/>}
      </Row>
      {compare && natal && gochar && <View style={{gap:9,marginTop:14}}>
        <Copy>{hi?'जन्म राशि (D1) → गोचर':'Natal sign (D1) → transit'} · {gochar.date}</Copy>
        {gochar.transits.map(t=>{
          const sign=natal.planets.find(p=>p.planet===t.planet)?.sign;
          return <Copy key={t.planet}>{aPlanet(t.planet,lang)}   ·   {sign?aSign(sign,lang):'—'} → {aSign(t.sign,lang)}</Copy>;
        })}
      </View>}
      {full && <Modal animationType="fade" onRequestClose={()=>setFull(false)}>
        <GestureHandlerRootView style={{flex:1,backgroundColor:theme.bgDeep}}>
          <SafeAreaView style={{flex:1}}>
            <ScrollView contentContainerStyle={{padding:12,gap:16}}>
              <Row>
                <Choice label={hi?'‹ पिछला':'‹ Prev'} disabled={!index} onPress={()=>onSelect(charts[index-1].code)}/>
                <Choice label={hi?'अगला ›':'Next ›'} disabled={index===charts.length-1} onPress={()=>onSelect(charts[index+1].code)}/>
                <Choice label={hi?'बंद करें':'Close'} onPress={()=>setFull(false)}/>
              </Row>
              <Copy>{chart.code} · {hi?chart.nameHi||chart.name:chart.name}</Copy>
              <VedicChart key={chart.code} planets={chart.planets} ascendant={chart.ascendantSign} lang={lang} style="north" size={screen.width-24}/>
              <Copy>{hi?chart.whyHi||chart.why:chart.why}</Copy>
              {chart.planets.map(p=><Copy key={p.planet}>{[aPlanet(p.planet,lang),p.sign&&aSign(p.sign,lang),p.degreeInSign,nakshatraLabel(p.nakshatra,lang)].filter(Boolean).join(' · ')}</Copy>)}
            </ScrollView>
          </SafeAreaView>
        </GestureHandlerRootView>
      </Modal>}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { marginVertical: 10, flexGrow: 0 },
  row: { gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, minHeight: 44, justifyContent: 'center' },
  chart: { alignItems: 'center' },
});
