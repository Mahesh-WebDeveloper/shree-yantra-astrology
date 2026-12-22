import React, { useState, useMemo } from 'react';
import { Alert, Modal, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import * as Files from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Choice, Copy, InsightPanel, Row } from './InsightPanel';
import { PlanEditor } from './PlanEditor';
import { PlanPacket } from './PlanPacket';
import { useLang } from '../i18n/LanguageProvider';
import { useTheme } from '../theme/ThemeProvider';
import { walkHtml } from '../lib/walkthrough';
import { cad, climate, cities, estimate, handoff } from '../lib/planReview';
import type { City } from '../lib/planReview';
import type { Brief, Plan } from '../lib/homePlanner';
import { fmt } from '../lib/homePlanDrawing';

export function PlanTools({
  b,
  plan,
  upper,
  furnished,
  apply,
}: {
  b: Brief;
  plan: Plan;
  upper: boolean;
  furnished: boolean;
  apply: (p: Plan) => void;
}) {
  const hi = useLang().lang === 'hi',
    { theme: t } = useTheme();
  const l = (e: string, h: string) => (hi ? h : e);
  const [mode, open] = useState<'edit' | 'chat' | 'walk' | 'review' | null>(null);
  const [city, setCity] = useState<City | null>(null);
  const [rate, setRate] = useState(''),
    [extra, setExtra] = useState('0');
  const [busy, setBusy] = useState(false);
  const price = estimate(plan, rate, extra);
  const source = useMemo(
    () => (mode === 'walk' ? { html: walkHtml(b, plan, hi, upper) } : undefined),
    [b, plan, hi, upper, mode],
  );
  const floor = upper && plan.upper ? plan.upper : plan.ground;
  async function exportFile(dxf: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      let uri: string;
      if (dxf) {
        uri = Files.cacheDirectory + 'Shree-Yantra-Concept-' + Date.now() + '.dxf';
        await Files.writeAsStringAsync(uri, cad(b, plan));
      } else {
        const out = await Print.printToFileAsync({
          html: handoff(b, plan, hi, city, rate, extra, furnished),
          width: 595,
          height: 842,
        });
        uri = out.uri;
      }
      await Sharing.shareAsync(uri, { mimeType: dxf ? 'application/dxf' : 'application/pdf' });
    } catch {
      Alert.alert(l('Could not export this file', 'फ़ाइल शेयर नहीं हो सकी'));
    } finally {
      setBusy(false);
    }
  }
  const field = (label: string, value: string, onChangeText: (s: string) => void) => (
    <View style={{ flex: 1 }}>
      <Copy>{label}</Copy>
      <TextInput
        accessibilityLabel={label}
        style={{
          fontSize: 16,
          padding: 10,
          borderWidth: 1,
          color: t.text,
          borderColor: t.cardBorder,
          borderRadius: 12,
        }}
        placeholder="0"
        placeholderTextColor={t.textMuted}
        value={value}
        keyboardType="decimal-pad"
        maxLength={9}
        onChangeText={onChangeText}
      />
    </View>
  );
  return (
    <>
      <Row>
        <Choice label={l('Edit rooms', 'कमरे बदलें')} onPress={() => open('edit')} />
        <Choice label={l('Voice / AI', 'आवाज़ / AI')} onPress={() => open('chat')} />
        <Choice active label={l('3D view', '3D देखें')} onPress={() => open('walk')} />
        <Choice
          label={l('Cost, climate & review', 'खर्च, मौसम और समीक्षा')}
          active={mode === 'review'}
          onPress={() => open(mode === 'review' ? null : 'review')}
        />
      </Row>
      {(mode === 'edit' || mode === 'chat') && (
        <PlanEditor
          brief={b}
          floor={floor}
          startChat={mode === 'chat'}
          close={() => open(null)}
          apply={(level) => {
            apply({ ...plan, [upper ? 'upper' : 'ground']: level });
            open(null);
          }}
        />
      )}
      {source && (
        <Modal visible onRequestClose={() => open(null)} animationType="slide">
          <SafeAreaView style={{ flex: 1, backgroundColor: '#113c3d' }}>
            <View style={{ padding: 6 }}>
              <Choice label={l('Close 3D', '3D बंद करें')} onPress={() => open(null)} />
            </View>
            <WebView
              source={source}
              originWhitelist={['*']}
              onShouldStartLoadWithRequest={(r) =>
                r.url === 'about:blank' || r.url.startsWith('data:text/html')
              }
              allowFileAccess={false}
              domStorageEnabled={false}
              scrollEnabled={false}
              style={{ flex: 1 }}
            />
          </SafeAreaView>
        </Modal>
      )}
      {mode === 'review' && (
        <>
          <InsightPanel title={l('Budget estimate', 'निर्माण खर्च का अनुमान')}>
            <Copy>
              {l('Covered area', 'ढका क्षेत्र')} · {fmt(plan.ground.area + (plan.upper?.area ?? 0))} ft²
            </Copy>
            <Row>
              {field(l('Quote ₹/ft²', 'दर ₹/वर्ग फीट'), rate, setRate)}
              {field(l('Extra %', 'अतिरिक्त %'), extra, setExtra)}
            </Row>
            {price ? (
              <Copy>
                ₹{price.base.toLocaleString('en-IN')} + {extra}% ≈ ₹{price.total.toLocaleString('en-IN')}
              </Copy>
            ) : (
              <Copy>
                {l(
                  'Enter your local construction quote and an allowance of 0–100%.',
                  'अपने ठेकेदार की दर और 0–100% अतिरिक्त खर्च दर्ज करें।',
                )}
              </Copy>
            )}
            <Copy>
              {l(
                'Excludes land, approvals, parking, open stairs and items outside your quote.',
                'जमीन, स्वीकृति, पार्किंग, खुली सीढ़ी और कोटेशन के बाहर की मदें शामिल नहीं हैं।',
              )}
            </Copy>
          </InsightPanel>
          <InsightPanel title={l('Local climate', 'शहर का मौसम')}>
            <Row>
              {cities.map((c) => (
                <Choice key={c} label={c} active={city === c} onPress={() => setCity(c === city ? null : c)} />
              ))}
            </Row>
            {city && climate(city, b, hi).map((s) => <Copy key={s}>{s}</Copy>)}
            <Copy>
              NASA POWER · MERRA-2 · 2001–2025 ·{' '}
              {l(
                'Monthly averages near the city centre. Site shade and wind require a survey.',
                'शहर के पास मासिक औसत। प्लॉट की छाया और हवा के लिए सर्वे ज़रूरी है।',
              )}
            </Copy>
          </InsightPanel>
          <InsightPanel title={l('Architect review pending', 'आर्किटेक्ट समीक्षा बाकी')}>
            <Copy>
              {l(
                'Export drawings, estimates and a review checklist. The DXF contains schematic wall lines and labels in feet. Do not build from these files.',
                'नक्शा, अनुमान और समीक्षा सूची साथ लें। DXF में फीट में दीवारों का रेखाचित्र और नाम हैं। इन फ़ाइलों से निर्माण न करें।',
              )}
            </Copy>
            <Row>
              <Choice
                label={l('Review PDF', 'समीक्षा PDF')}
                active
                disabled={busy || !!(rate && !price)}
                onPress={() => exportFile(false)}
              />
              <Choice
                label={l('CAD sketch · DXF', 'CAD नक्शा · DXF')}
                disabled={busy}
                onPress={() => exportFile(true)}
              />
            </Row>
            <PlanPacket
              key={JSON.stringify(plan)}
              hi={hi}
              disabled={busy || !!(rate && !price)}
              html={() => handoff(b, plan, hi, city, rate, extra, furnished)}
              dxf={() => cad(b, plan)}
            />
          </InsightPanel>
        </>
      )}
    </>
  );
}
