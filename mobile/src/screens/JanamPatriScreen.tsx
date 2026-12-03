import Feather from '@expo/vector-icons/Feather';
import { PatrikaResult } from '../components/PatrikaResult';
import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Modal, ScrollView, Alert, Pressable, ActivityIndicator } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Directory, File, Paths } from 'expo-file-system';
import { Page } from '../components/Page';
import { GradientText } from '../components/GradientText';
import { GoldButton } from '../components/GoldButton';
import { TextField } from '../components/TextField';
import { BirthPlaceField } from '../components/BirthPlaceField';
import { GoldDatePicker } from '../components/GoldDatePicker';
import { GoldTimePicker } from '../components/GoldTimePicker';
import { UserLine, CalendarIcon, ClockIcon } from '../components/icons/ProfileIcons';
import { useTheme } from '../theme/ThemeProvider';
import { Theme, fonts, radii } from '../theme/tokens';
import { hTap, hSelect, hSuccess, hError } from '../lib/haptics';
import { useT, useLang } from '../i18n/LanguageProvider';
import { useDialog } from '../components/DialogProvider';
import { getVedicReading, getNameSuggestions, getKundli, getLifeTimeline, getRemedies, getGochar, getVargaCharts, getTransitForecast, VedicReadingResponse, NameSuggestionsResponse, KundliResponse, LifeTimelineResponse, RemediesResponse, GocharResponse, VargaResponse, TransitForecastResponse, LocationSuggestion, resolveLocation } from '../lib/api';
import { buildJanamPatriHtml } from '../lib/janamPatriPdf';
import type { ChartStyle } from '../components/VedicChart';

const pad = (n: number) => (n < 10 ? '0' : '') + n;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDob = (d: Date) => `${pad(d.getDate())} ${MON[d.getMonth()]} ${d.getFullYear()}`;
const toDDMM = (d: Date) => `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
const to24h = (t: string) => { const m = t.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i); if (!m) return t; let h = Number(m[1]); const ap = (m[3] || '').toUpperCase(); if (ap === 'PM' && h < 12) h += 12; if (ap === 'AM' && h === 12) h = 0; return `${pad(h)}:${m[2]}`; };
const GENDERS = ['Male', 'Female'] as const;
const CHART_STYLES: ChartStyle[] = ['north', 'south', 'east'];

function chartStyleLabel(style: ChartStyle, lang: 'en' | 'hi') {
  if (lang === 'hi') return style === 'north' ? 'उत्तर भारतीय' : style === 'south' ? 'दक्षिण भारतीय' : 'पूर्व भारतीय';
  return style === 'north' ? 'North Indian' : style === 'south' ? 'South Indian' : 'East Indian';
}

function PickerRow({ icon, label, value, onPress, theme }: any) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.pf, { backgroundColor: theme.cardBg2, borderColor: pressed ? theme.gold1 : theme.cardBorder }]}>
      <View style={styles.pfIcon}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.pfLabel, { color: theme.goldText }]}>{label}</Text>
        <Text style={[styles.pfValue, { color: value ? theme.text : theme.textMuted }]}>{value || '—'}</Text>
      </View>
    </Pressable>
  );
}
function ChartStyleSelector({ value, onChange, theme, lang }: { value: ChartStyle; onChange: (s: ChartStyle) => void; theme: Theme; lang: 'en' | 'hi' }) {
  return (
    <View style={styles.styleBlock}>
      <Text style={[styles.styleLabel, { color: theme.goldText }]}>{lang === 'hi' ? 'कुंडली चार्ट शैली' : 'KUNDLI CHART STYLE'}</Text>
      <View style={styles.styleRow}>
        {CHART_STYLES.map((style) => {
          const on = value === style;
          const label = chartStyleLabel(style, lang).replace(lang === 'hi' ? ' भारतीय' : ' Indian', '');
          return (
            <Pressable key={style} onPress={() => { hSelect(); onChange(style); }} style={{ flex: 1 }}>
              <View style={[styles.stylePill, on ? { backgroundColor: theme.gold1 } : { borderWidth: 1, borderColor: theme.cardBorder, backgroundColor: theme.cardBg }]}>
                <Text style={[styles.styleTxt, { color: on ? theme.goldInk : theme.gold2 }]} numberOfLines={1}>{label}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.styleHint, { color: theme.textMuted }]}>
        {lang === 'hi' ? 'यही शैली स्क्रीन और PDF दोनों में इस्तेमाल होगी।' : 'This style will be used on screen and in the PDF.'}
      </Text>
    </View>
  );
}

function ReportScopeChips({ theme, lang }: { theme: Theme; lang: 'en' | 'hi' }) {
  const items = lang === 'hi'
    ? ['मुख्य कुंडली', 'D9 नवांश', '16 वर्ग', 'दशा-काल', 'गोचर', 'साल-दर-साल', 'उपाय', 'फलादेश', 'नामकरण']
    : ['Main chart', 'D9 Navamsa', '16 Varga', 'Dasha', 'Gochar', 'Year forecast', 'Remedies', 'Reading', 'Names'];
  return (
    <View style={styles.scopeBlock}>
      <Text style={[styles.styleLabel, { color: theme.goldText }]}>{lang === 'hi' ? 'रिपोर्ट में शामिल' : 'REPORT INCLUDES'}</Text>
      <View style={styles.scopeRow}>
        {items.map((item) => (
          <View key={item} style={[styles.scopeChip, { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(255,255,255,0.035)' : '#fffaf0' }]}>
            <Text style={[styles.scopeTxt, { color: theme.textSoft }]} numberOfLines={1}>{item}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function JanamPatriScreen({ navigation }: any) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const t = useT();
  const dialog = useDialog();
  const [name, setName] = useState('');
  const [gender, setGender] = useState<typeof GENDERS[number]>('Male');
  const [dob, setDob] = useState<Date | null>(null);
  const [preview, setPreview] = useState(false);
  const [person, setPerson] = useState<{name:string; gender:string; dob:string; tob:string; place:string; timezone:string} | null>(null);
  const [tob, setTob] = useState('');
  const [place, setPlace] = useState('');
  const [birthLocation, setBirthLocation] = useState<LocationSuggestion | null>(null);
  const [candidate, setCandidate] = useState('');
  const [showDate, setShowDate] = useState(false);
  const [showTime, setShowTime] = useState(false);
  const [chartStyle, setChartStyle] = useState<ChartStyle>('north');
  const [busy, setBusy] = useState(false);
  const exportLock = useRef(false);
  const reportScroll = useRef<ScrollView>(null);
  const [exporting, setExporting] = useState(false);

  const [kundli, setKundli] = useState<KundliResponse | null>(null);
  const [reading, setReading] = useState<VedicReadingResponse | null>(null);
  const [names, setNames] = useState<NameSuggestionsResponse | null>(null);
  const [timeline, setTimeline] = useState<LifeTimelineResponse | null>(null);
  const [remedies, setRemedies] = useState<RemediesResponse | null>(null);
  const [gochar, setGochar] = useState<GocharResponse | null>(null);
  const [varga, setVarga] = useState<VargaResponse | null>(null);
  const [transitForecast, setTransitForecast] = useState<TransitForecastResponse | null>(null);


  const generate = async () => {
    if (!dob || !tob.trim() || !place.trim()) { hError(); dialog(lang === 'hi' ? 'विवरण अधूरा' : 'Details incomplete', lang === 'hi' ? 'जन्म तिथि, समय और स्थान भरें।' : 'Fill date, time & place of birth.'); return; }
    if (busy) return;
    setBusy(true); setReading(null); setNames(null); setKundli(null); setTimeline(null); setRemedies(null); setGochar(null); setVarga(null); setTransitForecast(null);
    try {
      const resolved = birthLocation || await resolveLocation({ query: place.trim(), country: 'in', lang }).then((r) => r.item).catch(() => null);
      const finalPlace = resolved?.description || place.trim();
      if (!resolved || !Number.isFinite(resolved.lat) || !Number.isFinite(resolved.lng)) throw new Error(lang === 'hi' ? 'सूची से सही जन्म स्थान चुनकर फिर प्रयास करें।' : 'Choose a matching birthplace and try again.');
      const coords = { lat: resolved.lat!, lng: resolved.lng! };
      if (resolved?.description && resolved.description !== place) setPlace(resolved.description);
      const birth = { report:true, dob: toDDMM(dob), tob: to24h(tob), tz: '+05:30', place: finalPlace, ...coords };
      // pehle kundli (cache warm) — taaki baaki endpoints isi cached chart se chalein (rate-limit safe)
      const k = await getKundli(birth);
      if (!k?.data?.planets?.length) throw new Error(lang === 'hi' ? 'ग्रहों की गणना उपलब्ध नहीं हुई। फिर प्रयास करें।' : 'Planetary positions are unavailable. Please retry.');
      setPerson({name:name.trim(), gender, dob:dob.toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN",{day:"numeric",month:"long",year:"numeric"}), tob:birth.tob, place:finalPlace, timezone:birth.tz});
      setKundli(k);
      const [rd, nm, tl, rm, gc, vg, tf] = await Promise.all([
        getVedicReading(birth).catch(() => null),
        getNameSuggestions({ ...birth, gender, scope:'patrika', candidate: candidate.trim() || undefined }).catch(() => null),
        getLifeTimeline(birth).catch(() => null),
        getRemedies(birth).catch(() => null),
        getGochar(birth).catch(() => null),
        getVargaCharts(birth).catch(() => null),
        getTransitForecast(birth).catch(() => null),
      ]);
      if (!rd || !nm || !Array.isArray(nm.otherNames) || !vg?.data.charts.some(c=>c.code==='D9' && c.ascendantSign && c.planets.length) || !tl || !tf?.years.length || !rm || !gc) throw new Error('Incomplete report');
      setReading(rd); setNames(nm); setTimeline(tl); setRemedies(rm); setGochar(gc); setVarga(vg);
      setTransitForecast(tf);
      hSuccess();
      setPreview(true);
    } catch (e: any) {
      hError(); dialog(lang === 'hi' ? 'त्रुटि' : 'Error', lang === 'hi' ? 'जन्म स्थान और समय जाँचें और कुछ देर बाद फिर प्रयास करें।' : 'Check the birthplace and time, then try again.');
    } finally { setBusy(false); }
  };

  const report = useMemo(() => person && kundli ? ({
    person: {...person, lang, chartStyle}, kundli, reading, names, timeline, remedies, gochar, varga, transitForecast,
  }) : null, [person, lang, chartStyle, kundli, reading, names, timeline, remedies, gochar, varga, transitForecast]);
  const exportPdf = async () => {
    if (exportLock.current || !report || !person) return;
    exportLock.current = true;
    setExporting(true);
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing unavailable");
      const html = buildJanamPatriHtml(report);
      const { uri } = await Print.printToFileAsync({
        html,
        width: 595,
        height: 842,
        margins: { top: 36, right: 32, bottom: 40, left: 32 },
        textZoom: 100,
      });
      {
        const temporaryPdf = new File(uri);
        if (!temporaryPdf.exists || !temporaryPdf.size) throw new Error("Empty report");
        const exportFolder = new Directory(Paths.cache, 'janam-patri', temporaryPdf.name.replace(/\.pdf$/i, ''));
        exportFolder.create({ intermediates: true, idempotent:true });
        const safeName = Array.from(person.name.trim().normalize('NFC'))
          .slice(0, 48).join('').replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
        const filename = ['Shree-Yantra', 'Janam-Patri-Naamkaran', safeName].filter(Boolean).join('-');
        const namedPdf = new File(exportFolder, `${filename}.pdf`);
        temporaryPdf.move(namedPdf);
        await Sharing.shareAsync(namedPdf.uri, { mimeType: 'application/pdf', dialogTitle: 'Janam Patri', UTI: 'com.adobe.pdf' });
      }
    } catch (e: any) {
      console.warn('Patrika export failed', e?.name);
      hError();
      Alert.alert(lang==='hi'?'जन्म पत्रिका':'Birth report',lang==='hi'?'रिपोर्ट तैयार करने में अस्थायी समस्या आई है। कृपया कुछ सेकंड बाद पुनः प्रयास करें।':'The report could not be prepared. Please try again.',[
        {text:lang==='hi'?'बंद करें':'Close',style:'cancel'}, {text:lang==='hi'?'पुनः प्रयास करें':'Retry',onPress:()=>void exportPdf()}
      ]);
    } finally { exportLock.current = false; setExporting(false); }
  };

  return (
    <Page title={t('patri.title', 'Janam Patri')} onBack={() => { hTap(); navigation.goBack(); }}>
      {/* ── input ── */}
      <View style={[styles.card, { borderColor: theme.cardBorder, backgroundColor: theme.cardBg }]}>
        <View style={styles.intro}>
          <GradientText style={styles.introTitle}>{t('patri.heading', lang === 'hi' ? 'जन्म पत्रिका बनाएँ' : 'Create Janam Patri')}</GradientText>
          <Text style={[styles.introSub, { color: theme.textMuted }]}>{lang === 'hi' ? 'बच्चे/किसी के भी जन्म विवरण से पूरी कुंडली, शुभ नाम और PDF' : "Full kundli, lucky names & PDF from anyone's birth details"}</Text>
        </View>
        <View style={{ gap: 11, marginTop: 6 }}>
          <TextField icon={<UserLine color={theme.gold2} size={19} />} label={lang === 'hi' ? 'नाम (वैकल्पिक)' : 'Name (optional)'} value={name} onChangeText={setName} placeholder={lang === 'hi' ? 'बच्चे का नाम' : "Child's name"} autoCapitalize="words" />
          <View>
            <Text style={[styles.gLabel, { color: theme.goldText }]}>{lang === 'hi' ? 'लिंग' : 'GENDER'}</Text>
            <View style={styles.gRow}>
              {GENDERS.map((g) => {
                const on = g === gender;
                return (<Pressable key={g} onPress={() => { hSelect(); setGender(g); }} style={{ flex: 1 }}>
                  <View style={[styles.gChip, on ? { backgroundColor: theme.gold1, borderColor: theme.gold1 } : { borderWidth: 1, borderColor: theme.cardBorder }]}>
                    <Text style={[styles.gTxt, { color: on ? theme.goldInk : theme.gold1 }]}>{lang === 'hi' ? (g === 'Male' ? 'लड़का' : 'लड़की') : (g === 'Male' ? 'Boy' : 'Girl')}</Text>
                  </View></Pressable>);
              })}
            </View>
          </View>
          <PickerRow icon={<CalendarIcon color={theme.gold2} size={19} />} label={lang === 'hi' ? 'जन्म तिथि' : 'DATE OF BIRTH'} value={dob ? (lang==='hi' ? dob.toLocaleDateString('hi-IN',{day:'numeric',month:'long',year:'numeric'}) : fmtDob(dob)) : ''} onPress={() => { hTap(); setShowDate(true); }} theme={theme} />
          <PickerRow icon={<ClockIcon color={theme.gold2} size={19} />} label={lang === 'hi' ? 'जन्म समय' : 'TIME OF BIRTH'} value={tob} onPress={() => { hTap(); setShowTime(true); }} theme={theme} />
          <BirthPlaceField label={lang === 'hi' ? 'जन्म स्थान' : 'Place of Birth'} value={place} onChangeText={setPlace} onSelect={setBirthLocation} placeholder={lang === 'hi' ? 'जैसे: आगोलाई, जोधपुर, राजस्थान' : 'Eg. Agolai, Jodhpur, Rajasthan'} />
          <TextField icon={<UserLine color={theme.gold2} size={19} />} label={lang === 'hi' ? 'कोई नाम सोचा है? (जाँचें)' : 'A name in mind? (check)'} value={candidate} onChangeText={setCandidate} placeholder={lang === 'hi' ? 'वैकल्पिक' : 'optional'} autoCapitalize="words" />
          <ChartStyleSelector value={chartStyle} onChange={setChartStyle} theme={theme} lang={lang} />
          <ReportScopeChips theme={theme} lang={lang} />
        </View>
        <View style={{ marginTop: 16 }}>
          <GoldButton label={busy ? (lang === 'hi' ? 'बन रही है…' : 'Generating…') : t('patri.cta', lang === 'hi' ? 'जन्म पत्रिका बनाएँ' : 'Generate Janam Patri')} onPress={generate} />
        </View>
        <Text style={[styles.trust, { color: theme.textMuted, marginTop: 10 }]}>
          {lang === 'hi'
            ? 'यह जन्म पत्रिका लाहिड़ी अयनांश एवं शुद्ध खगोलीय पंचांग गणना पर आधारित है।'
            : 'Planet, dasha and transit calculations use real planetary positions (Lahiri ayanamsa); explanations are written in plain language.'}
        </Text>
        {busy && <ActivityIndicator color={theme.gold1} style={{ marginTop: 14 }} />}
      </View>

      <GoldDatePicker visible={showDate} initialDate={dob || new Date()} maximumDate={new Date()} onConfirm={(d) => { setDob(d); setShowDate(false); hSelect(); }} onCancel={() => setShowDate(false)} lang={lang} />
      <GoldTimePicker visible={showTime} value={tob || '08:00'} onConfirm={(tm) => { setTob(tm); setShowTime(false); hSelect(); }} onCancel={() => setShowTime(false)} lang={lang} />
      <Modal visible={preview} animationType="slide" onShow={() => reportScroll.current?.scrollTo({y:0,animated:false})} onRequestClose={()=>{if (!exportLock.current) setPreview(false);}}>
        <SafeAreaView style={{flex:1,backgroundColor:theme.bgDeep}}>
          <View style={styles.reportBar}>
            <Pressable style={styles.reportAction} accessibilityRole="button" accessibilityLabel={lang==='hi'?'वापस':'Back'}
              disabled={exporting} onPress={() => { if (!exportLock.current) setPreview(false); }}>
              <Feather name="arrow-left" size={19} color="#F3C860" />
            </Pressable>
            <Text numberOfLines={1} style={styles.reportTitle}>{lang==='hi'?'वैदिक जन्म पत्रिका':'Vedic Birth Report'}</Text>
            <Pressable style={styles.reportAction} accessibilityRole="button" accessibilityLabel={lang==='hi'?'वैदिक पत्रिका साझा करें':'Share birth report'}
              disabled={exporting} onPress={exportPdf}>
              {exporting ? <ActivityIndicator size="small" color="#F3C860" /> : <Feather name="share-2" size={18} color="#F3C860" />}
            </Pressable>
          </View>
          {exporting && <Text accessibilityLiveRegion="polite" style={styles.exportStatus}>
            {lang==='hi'?'आपकी वैदिक जन्म पत्रिका तैयार हो रही है…':'Preparing your report…'}
          </Text>}
          {preview && report && <PatrikaResult data={report} scroll={reportScroll} />}
        </SafeAreaView>
      </Modal>
    </Page>
  );
}

const styles = StyleSheet.create({
  reportBar: { flexDirection:'row', alignItems:'center', paddingHorizontal:12, gap:8, backgroundColor:'#16120E', borderBottomWidth:StyleSheet.hairlineWidth, borderColor:'#58432B' },
  reportAction: { width:44, height:44, alignItems:'center', justifyContent:'center' },
  reportTitle: { flex:1, textAlign:'center', color:'#F3C860', fontFamily:fonts.devanagariBold, fontSize:16 },
  exportStatus: { color:'#F3C860', textAlign:'center', padding:6, backgroundColor:'#16120E' },
  card: { borderWidth: 1, borderRadius: 16, padding: 16 },
  intro: { alignItems: 'center' },
  introTitle: { fontFamily: fonts.cinzel, fontSize: 20, letterSpacing: 0.6 },
  introSub: { fontFamily: fonts.inter, fontSize: 12, textAlign: 'center', marginTop: 6, lineHeight: 17 },
  gLabel: { fontFamily: fonts.interSemi, fontSize: 10.5, letterSpacing: 1.5, marginBottom: 7, marginLeft: 2 },
  gRow: { flexDirection: 'row', gap: 8 },
  gChip: { minHeight: 42, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  gTxt: { fontFamily: fonts.interSemi, fontSize: 13 },
  pf: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 13, paddingVertical: 11, borderRadius: radii.md, borderWidth: 1 },
  pfIcon: { width: 19, alignItems: 'center' },
  pfLabel: { fontFamily: fonts.interSemi, fontSize: 10, letterSpacing: 1.4, textTransform: 'uppercase' },
  pfValue: { fontFamily: fonts.inter, fontSize: 14.5, marginTop: 2 },

  styleBlock: { marginTop: 2 },
  styleLabel: { fontFamily: fonts.interSemi, fontSize: 9.5, letterSpacing: 1.4, textAlign: 'center', marginTop: 10 },
  styleRow: { flexDirection: 'row', gap: 7, marginTop: 8 },
  stylePill: { paddingVertical: 9, borderRadius: 999, alignItems: 'center' },
  styleTxt: { fontFamily: fonts.interSemi, fontSize: 12 },
  styleHint: { fontFamily: fonts.inter, fontSize: 10.5, textAlign: 'center', marginTop: 7, lineHeight: 15 },
  scopeBlock: { marginTop: 2 },
  scopeRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 7, marginTop: 8 },
  scopeChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5, maxWidth: '48%' },
  scopeTxt: { fontFamily: fonts.interSemi, fontSize: 10.5 },
  chartHint: { fontFamily: fonts.inter, fontSize: 10.5, textAlign: 'center', marginTop: 8 },
  trust: { fontFamily: fonts.inter, fontSize: 11, textAlign: 'center', lineHeight: 16, marginTop: 2 },
});
