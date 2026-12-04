import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { buildBrihatHtml } from '../lib/brihatPdf';
import Svg, { Path } from 'react-native-svg';
import { Page } from '../components/Page';
import { GradientText } from '../components/GradientText';
import { GoldButton } from '../components/GoldButton';
import { GoldDatePicker } from '../components/GoldDatePicker';
import { GoldTimePicker } from '../components/GoldTimePicker';
import { VedicChart } from '../components/VedicChart';
import { Feather } from '@expo/vector-icons';
import { BirthPlaceField } from '../components/BirthPlaceField';
import { CalendarIcon, ClockIcon } from '../components/icons/ProfileIcons';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radii } from '../theme/tokens';
import { hError, hSelect, hSuccess } from '../lib/haptics';
import { track } from '../lib/analytics';
import { birthFromProfile } from '../lib/birth';
import { ApiDosha, ApiPlanet, BrihatAshtakavarga, BrihatAvakhada, BrihatDomain, BrihatJaimini, BrihatKp, BrihatKundliResponse, BrihatLalKitab, BrihatNumerology, BrihatShadbala, BrihatVarshphal, DashaResponse, getBrihatKundli, LifeTimelineResponse, LocationSuggestion, NumberCard, RemediesResponse, resolveLocation, YogaItem } from '../lib/api';
import { useAutoScroll } from '../lib/useAutoScroll';
import { useDialog } from '../components/DialogProvider';
import { useLang } from '../i18n/LanguageProvider';
import { aDosha, aNakshatra, aPlanet, aSign, aYoga, aYogaDetail } from '../i18n/astro';

function BookIcon({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H20v18H7.5A2.5 2.5 0 0 0 5 22V4.5z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
      <Path d="M5 4.5A2.5 2.5 0 0 1 7.5 7H20" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M9 11h7M9 15h5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

const pad = (n: number) => (n < 10 ? '0' : '') + n;
const calendarDate = (dob: string) => {
  const [day, month, year] = dob.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : undefined;
};
const timeLabel = (time: string, hi: boolean) => {
  const [hour, minute] = time.split(':').map(Number);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) return '';
  return hi ? `${hour < 12 ? 'सुबह' : hour < 17 ? 'दोपहर' : hour < 20 ? 'शाम' : 'रात'} ${hour % 12 || 12}:${pad(minute)}`
    : `${hour % 12 || 12}:${pad(minute)} ${hour < 12 ? 'AM' : 'PM'}`;
};
const tx = (text: { en: string; hi: string } | null | undefined, lang: 'en' | 'hi') => (text ? (lang === 'hi' ? text.hi : text.en) : '');
const safeSign = (sign: string | null | undefined, lang: 'en' | 'hi') => (sign ? aSign(sign, lang) : '-');

function ShellCard({ children, glow = false }: { children: React.ReactNode; glow?: boolean }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.card, { borderColor: glow ? theme.gold2 + '88' : theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(0,0,0,0.72)' : '#fffdf7' }]}>
      {children}
    </View>
  );
}

function Metric({ label, value }: { label: string; value?: string | number | null }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.metric, { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(233,184,80,0.06)' : 'rgba(176,115,22,0.07)' }]}>
      <Text style={[styles.metricLabel, { color: theme.textMuted }]}>{label}</Text>
      <Text style={[styles.metricValue, { color: theme.text }]} numberOfLines={1}>{value || '-'}</Text>
    </View>
  );
}

function DomainCard({ item }: { item: BrihatDomain }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const summary = tx(item.summary as any, lang);
  return (
    <View style={[styles.domain, { borderColor: theme.cardBorder, backgroundColor: theme.cardBg }]}>
      <Text style={[styles.domainTitle, { color: theme.goldText }]}>{tx(item.title, lang)}</Text>
      <Text style={[styles.domainText, { color: theme.textSoft }]}>{summary.replace(/\s*\((?:classical|BPHS|Phaldeepika|Mansagari)\)/gi, '')}</Text>
    </View>
  );
}

const PLANET_HI: Record<string, string> = { Sun: 'सूर्य', Moon: 'चंद्र', Mars: 'मंगल', Mercury: 'बुध', Jupiter: 'गुरु', Venus: 'शुक्र', Saturn: 'शनि', Rahu: 'राहु', Ketu: 'केतु' };
const nakName = (n: any, lang: 'en' | 'hi' = 'en'): string => {
  const raw = !n ? '-' : typeof n === 'string' ? n : n.Name || n.name || '-';
  return raw === '-' ? raw : aNakshatra(raw, lang);
};
const houseNum = (h: any): string => { const m = String(h ?? '').match(/\d+/); return m ? m[0] : '-'; };
const degShort = (d: any): string => { const n = String(d ?? '').match(/\d+/g); return n && n.length >= 2 ? `${n[0]}°${n[1]}'` : (n && n[0] ? `${n[0]}°` : '-'); };

function AvakhadaCard({ a }: { a: BrihatAvakhada }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const L = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const rows: [string, string][] = [
    [L('Varna', 'वर्ण'), tx(a.varna, lang)],
    [L('Vashya', 'वश्य'), tx(a.vashya, lang)],
    [L('Yoni', 'योनि'), tx(a.yoni, lang)],
    [L('Gana', 'गण'), tx(a.gana, lang)],
    [L('Nadi', 'नाड़ी'), tx(a.nadi, lang)],
    [L('Tatva', 'तत्व'), tx(a.tatva, lang)],
    [L('Paya', 'पाया'), a.paya ? tx(a.paya, lang) : '-'],
    [L('Nakshatra', 'नक्षत्र'), `${aNakshatra(a.nakshatra.name, lang)}${a.nakshatra.pada ? ' • ' + a.nakshatra.pada : ''}`],
    [L('Nakshatra Lord', 'नक्षत्र स्वामी'), tx(a.nakshatra.lord, lang)],
    [L('Rashi', 'राशि'), safeSign(a.rashi.name, lang)],
    [L('Rashi Lord', 'राशि स्वामी'), tx(a.rashi.lord, lang)],
    [L('Lagna', 'लग्न'), a.lagna ? safeSign(a.lagna.name, lang) : '-'],
    [L('Lagna Lord', 'लग्न स्वामी'), a.lagna ? tx(a.lagna.lord, lang) : '-'],
    [L('Dasha Balance', 'दशा शेष'), a.dashaBalance || '-'],
  ];
  return (
    <ShellCard>
      <Text style={[styles.blockTitle, { color: theme.text }]}>{L('Avakhada Chakra', 'अवकहड़ा चक्र')}</Text>
      <Text style={[styles.sourceNote, { color: theme.textMuted, marginTop: 1, marginBottom: 4 }]}>
        {L('Classical birth attributes derived from Moon & Lagna.', 'चंद्र और लग्न से शास्त्रीय जन्म-विशेषताएँ।')}
      </Text>
      <View style={styles.metrics}>
        {rows.map(([k, v]) => <Metric key={k} label={k} value={v} />)}
      </View>
    </ShellCard>
  );
}

function PlanetTable({ planets }: { planets: ApiPlanet[] }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const L = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const head = theme.goldText;
  return (
    <ShellCard>
      <Text style={[styles.blockTitle, { color: theme.text }]}>{L('Planetary Positions', 'ग्रह स्थिति')}</Text>
      <View style={[styles.trHead, { borderBottomColor: theme.gold2 + '55' }]}>
        <Text style={[styles.cP, styles.thTxt, { color: head }]}>{L('Planet', 'ग्रह')}</Text>
        <Text style={[styles.cS, styles.thTxt, { color: head }]}>{L('Sign', 'राशि')}</Text>
        <Text style={[styles.cD, styles.thTxt, { color: head }]}>{L('Deg', 'अंश')}</Text>
        <Text style={[styles.cN, styles.thTxt, { color: head }]}>{L('Nakshatra', 'नक्षत्र')}</Text>
        <Text style={[styles.cH, styles.thTxt, { color: head }]}>{L('Hse', 'भाव')}</Text>
      </View>
      {planets.map((p) => {
        const retro = !!p.isRetrograde && String(p.isRetrograde).toLowerCase() !== 'false';
        return (
          <View key={p.planet} style={[styles.tr, { borderBottomColor: theme.isDark ? 'rgba(201,150,46,0.12)' : 'rgba(176,115,22,0.12)' }]}>
            <Text style={[styles.cP, styles.tdTxt, { color: theme.text }]} numberOfLines={1}>{(lang === 'hi' ? PLANET_HI[p.planet] : null) || p.planet}{retro ? ' (R)' : ''}</Text>
            <Text style={[styles.cS, styles.tdTxt, { color: theme.textSoft }]} numberOfLines={1}>{p.sign ? safeSign(p.sign, lang) : '-'}</Text>
            <Text style={[styles.cD, styles.tdTxt, { color: theme.textSoft }]} numberOfLines={1}>{degShort(p.degreeInSign)}</Text>
            <Text style={[styles.cN, styles.tdTxt, { color: theme.textSoft }]} numberOfLines={1}>{nakName(p.nakshatra, lang)}</Text>
            <Text style={[styles.cH, styles.tdTxt, { color: theme.textSoft }]} numberOfLines={1}>{houseNum(p.house)}</Text>
          </View>
        );
      })}
    </ShellCard>
  );
}

function AshtakavargaCard({ av }: { av: BrihatAshtakavarga }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const L = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const abbr = (s: string) => s.slice(0, 3);
  const planets = Object.keys(av.bhinna);
  const cell = (v: number) => (v >= 30 ? '#3ec77a' : v <= 24 ? '#e0865a' : theme.textSoft);
  return (
    <ShellCard>
      <Text style={[styles.blockTitle, { color: theme.text }]}>{L('Ashtakavarga', 'अष्टकवर्ग')}</Text>
      <Text style={[styles.sourceNote, { color: theme.textMuted, marginTop: 1, marginBottom: 8 }]}>
        {L(`Sarvashtakavarga — bindus per sign (total ${av.sarvaTotal}). More bindus = stronger sign.`, `सर्वाष्टकवर्ग — प्रति राशि बिंदु (कुल ${av.sarvaTotal})। अधिक बिंदु = बलवान राशि।`)}
      </Text>
      <View style={styles.savGrid}>
        {av.sarva.map((v, i) => (
          <View key={i} style={[styles.savCell, { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(233,184,80,0.05)' : 'rgba(176,115,22,0.05)' }]}>
            <Text style={[styles.savSign, { color: theme.textMuted }]}>{abbr(av.signs[i])}</Text>
            <Text style={[styles.savNum, { color: cell(v) }]}>{v}</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.sourceNote, { color: theme.textMuted, marginTop: 13, marginBottom: 6 }]}>{L('Bhinnashtakavarga (per planet) — swipe →', 'भिन्नाष्टकवर्ग (प्रति ग्रह) — स्वाइप →')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          <View style={styles.bavRow}>
            <Text style={[styles.bavCell, styles.bavLabel, styles.bavHead, { color: theme.goldText }]}>{L('Planet', 'ग्रह')}</Text>
            {av.signs.map((s, i) => <Text key={i} style={[styles.bavCell, styles.bavHead, { color: theme.goldText }]}>{abbr(s)}</Text>)}
            <Text style={[styles.bavCell, styles.bavHead, { color: theme.goldText }]}>{L('Tot', 'कुल')}</Text>
          </View>
          {planets.map((p) => (
            <View key={p} style={[styles.bavRow, { borderTopColor: theme.isDark ? 'rgba(201,150,46,0.12)' : 'rgba(176,115,22,0.12)', borderTopWidth: StyleSheet.hairlineWidth }]}>
              <Text style={[styles.bavCell, styles.bavLabel, { color: theme.text }]}>{(lang === 'hi' ? PLANET_HI[p] : null) || p}</Text>
              {av.bhinna[p].bindus.map((v, i) => <Text key={i} style={[styles.bavCell, { color: theme.textSoft }]}>{v}</Text>)}
              <Text style={[styles.bavCell, { color: theme.gold1, fontFamily: fonts.interBold }]}>{av.bhinna[p].total}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </ShellCard>
  );
}

function NumCard({ label, c }: { label: string; c: NumberCard }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const tr = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  return (
    <View style={[styles.numCard, { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(233,184,80,0.05)' : 'rgba(176,115,22,0.05)' }]}>
      <View style={styles.numTop}>
        <View style={[styles.numCircle, { borderColor: theme.gold2 + 'aa' }]}><Text style={[styles.numBig, { color: theme.gold1 }]}>{c.number}</Text></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.numLabel, { color: theme.goldText }]}>{label}</Text>
          <Text style={[styles.numPlanet, { color: theme.text }]}>{lang === 'hi' ? c.planetHi : c.planet}</Text>
        </View>
      </View>
      <Text style={[styles.numAttrs, { color: theme.textMuted }]}>
        {tr('Day', 'दिन')}: {lang === 'hi' ? c.dayHi : c.day} · {tr('Color', 'रंग')}: {lang === 'hi' ? c.colorHi : c.color} · {tr('Stone', 'रत्न')}: {lang === 'hi' ? c.stoneHi : c.stone} · {tr('Metal', 'धातु')}: {lang === 'hi' ? c.metalHi : c.metal}
      </Text>
    </View>
  );
}

function NumerologyCard({ nu }: { nu: BrihatNumerology }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const L = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  return (
    <ShellCard>
      <Text style={[styles.blockTitle, { color: theme.text }]}>{L('Numerology', 'अंक ज्योतिष')}</Text>
      <Text style={[styles.sourceNote, { color: theme.textMuted, marginTop: 1, marginBottom: 10 }]}>
        {L('Moolank (from birth day) & Bhagyank (from full date) — Chaldean.', 'मूलांक (जन्म-दिन से) और भाग्यांक (पूर्ण तिथि से) — कैल्डियन।')}
      </Text>
      <NumCard label={L('Moolank (Psychic)', 'मूलांक')} c={nu.psychic} />
      <View style={{ height: 10 }} />
      <NumCard label={L('Bhagyank (Destiny)', 'भाग्यांक')} c={nu.destiny} />
      {!!nu.name && (<><View style={{ height: 10 }} /><NumCard label={L('Name Number', 'नाम अंक')} c={nu.name} /></>)}
    </ShellCard>
  );
}

const yearOf = (s?: string) => { const m = String(s ?? '').match(/(\d{4})/); return m ? m[1] : ''; };

function DashaCard({ timeline, dasha }: { timeline?: LifeTimelineResponse | null; dasha?: DashaResponse | null }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const L = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  let rows: { lord: string; range: string; current: boolean }[] = [];
  if (timeline?.periods?.length) {
    rows = timeline.periods.filter((p) => !p.past).slice(0, 10).map((p) => ({ lord: p.lord, range: `${p.fromYear} – ${p.toYear}`, current: !!p.current }));
  } else if (dasha?.dasha?.length) {
    rows = dasha.dasha.slice(0, 10).map((d) => ({ lord: d.lord, range: `${yearOf(d.start)} – ${yearOf(d.end)}`, current: false }));
  }
  if (!rows.length) return null;
  const bal = timeline?.balance;
  return (
    <ShellCard>
      <Text style={[styles.blockTitle, { color: theme.text }]}>{L('Vimshottari Dasha', 'विंशोत्तरी दशा')}</Text>
      {!!bal && <Text style={[styles.sourceNote, { color: theme.textMuted, marginTop: 1, marginBottom: 8 }]}>{L(`Balance at birth: ${bal.lord} ${bal.bhogyaYears}y`, `जन्म-शेष दशा: ${aPlanet(bal.lord, lang)} की दशा के ${bal.bhogyaYears} वर्ष शेष थे`)}</Text>}
      {rows.map((r, i) => (
        <View key={i} style={[styles.dashaRow, { borderBottomColor: theme.isDark ? 'rgba(201,150,46,0.12)' : 'rgba(176,115,22,0.12)' }, r.current && { backgroundColor: theme.gold2 + '1c', borderRadius: 8, paddingHorizontal: 8 }]}>
          <Text style={[styles.dashaLord, { color: r.current ? theme.gold1 : theme.text }]}>{(lang === 'hi' ? PLANET_HI[r.lord] : null) || r.lord}{r.current ? `  • ${L('Current', 'वर्तमान')}` : ''}</Text>
          <Text style={[styles.dashaRange, { color: theme.textMuted }]}>{r.range}</Text>
        </View>
      ))}
    </ShellCard>
  );
}

function YogaDoshaCard({ yogas, doshas }: { yogas?: YogaItem[]; doshas?: ApiDosha[] }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const L = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const yg = yogas || [];
  const ds = doshas || [];
  if (!yg.length && !ds.length) return null;
  return (
    <ShellCard>
      <Text style={[styles.blockTitle, { color: theme.text }]}>{L('Yogas & Doshas', 'योग और दोष')}</Text>
      {!!ds.length && (
        <View style={styles.doshaChips}>
          {ds.map((d, i) => (
            <View key={i} style={[styles.doshaChip, { borderColor: (d.present ? '#e0865a' : '#3ec77a') + '88', backgroundColor: (d.present ? '#e0865a' : '#3ec77a') + '14' }]}>
              <Text style={[styles.doshaChipTxt, { color: d.present ? '#e0865a' : '#3ec77a' }]}>{aDosha(d.name, lang)} · {d.present ? L('Present', 'है') : L('Clear', 'नहीं')}</Text>
            </View>
          ))}
        </View>
      )}
      {yg.slice(0, 12).map((y, i) => (
        <View key={i} style={[styles.yogaRow, { borderBottomColor: theme.isDark ? 'rgba(201,150,46,0.12)' : 'rgba(176,115,22,0.12)' }]}>
          <Text style={[styles.yogaName, { color: theme.gold1 }]}>{aYoga(y.name, lang)}</Text>
          {!!y.description && <Text style={[styles.yogaDesc, { color: theme.textSoft }]} >{aYogaDetail(y.description, lang)}</Text>}
        </View>
      ))}
      {!yg.length && <Text style={[styles.sourceNote, { color: theme.textMuted, marginTop: 8 }]}>{L('No special yogas in the primary set.', 'मुख्य सूची में कोई विशेष योग नहीं।')}</Text>}
    </ShellCard>
  );
}

function RemediesCard({ rem }: { rem: RemediesResponse }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const L = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const gem = rem.remedies?.lifeGem;
  const mantras = rem.remedies?.planetMantras || [];
  const sade = rem.sadeSati;
  return (
    <ShellCard>
      <Text style={[styles.blockTitle, { color: theme.text }]}>{L('Gemstone & Remedies', 'रत्न और उपाय')}</Text>
      {!!sade && (sade.active || sade.dhaiya) && (
        <View style={[styles.doshaChip, { alignSelf: 'flex-start', marginTop: 4, marginBottom: 4, borderColor: '#e0865a88', backgroundColor: '#e0865a14' }]}>
          <Text style={[styles.doshaChipTxt, { color: '#e0865a' }]}>{sade.active ? L('Sade Sati active', 'साढ़े साती सक्रिय') : L('Dhaiya active', 'ढैय्या सक्रिय')}{sade.phase ? ` — ${lang === 'hi' ? (sade.phaseHi || sade.phase) : sade.phase}` : ''}</Text>
        </View>
      )}
      {!!gem && (
        <View style={[styles.metrics, { marginTop: 8 }]}>
          <Metric label={L('Life Gem', 'जीवन रत्न')} value={lang === 'hi' ? (gem.gemstoneHi || gem.gemstone) : gem.gemstone} />
          <Metric label={L('Metal', 'धातु')} value={lang === 'hi' ? (gem.metalHi || gem.metal) : gem.metal} />
          <Metric label={L('Finger', 'उँगली')} value={lang === 'hi' ? (gem.fingerHi || gem.finger) : gem.finger} />
          <Metric label={L('Day', 'दिन')} value={lang === 'hi' ? (gem.dayHi || gem.day) : gem.day} />
        </View>
      )}
      {!!mantras.length && (
        <>
          <Text style={[styles.sourceNote, { color: theme.textMuted, marginTop: 12, marginBottom: 5 }]}>{L('Key planetary mantras', 'मुख्य ग्रह मंत्र')}</Text>
          {mantras.slice(0, 4).map((m, i) => (
            <Text key={i} style={[styles.mantraTxt, { color: theme.textSoft }]} numberOfLines={2}>•  {(lang === 'hi' ? m.planetHi : null) || m.planet}: {m.mantra}</Text>
          ))}
        </>
      )}
    </ShellCard>
  );
}

function JaiminiCard({ j }: { j: BrihatJaimini }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const L = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  return (
    <ShellCard>
      <Text style={[styles.blockTitle, { color: theme.text }]}>{L('Jaimini — Chara Karakas', 'जैमिनी — चर कारक')}</Text>
      <Text style={[styles.sourceNote, { color: theme.textMuted, marginTop: 1, marginBottom: 8 }]}>
        {L('Planets ranked by degree — each signifies a life area.', 'अंश अनुसार ग्रह क्रम — प्रत्येक एक जीवन-क्षेत्र दर्शाता है।')}
      </Text>
      {!!j.arudhaLagna && (
        <View style={[styles.alBox, { borderColor: theme.gold2 + '66', backgroundColor: theme.gold2 + '12' }]}>
          <Text style={[styles.alLabel, { color: theme.goldText }]}>{L('Arudha Lagna (AL)', 'आरूढ़ लग्न')}</Text>
          <Text style={[styles.alValue, { color: theme.gold1 }]}>{safeSign(j.arudhaLagna.sign, lang)}</Text>
        </View>
      )}
      {j.charaKarakas.map((k) => (
        <View key={k.key} style={[styles.karakaRow, { borderBottomColor: theme.isDark ? 'rgba(201,150,46,0.12)' : 'rgba(176,115,22,0.12)' }]}>
          <View style={[styles.karakaTag, { borderColor: theme.gold2 + '88' }]}><Text style={[styles.karakaTagTxt, { color: theme.gold1 }]}>{k.key}</Text></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.karakaName, { color: theme.text }]} numberOfLines={1}>{lang === 'hi' ? k.hi : k.en} · {(lang === 'hi' ? PLANET_HI[k.planet] : null) || k.planet}</Text>
            <Text style={[styles.karakaSig, { color: theme.textMuted }]} numberOfLines={1}>{k.sig} · {k.degree}° {safeSign(k.sign, lang)}</Text>
          </View>
        </View>
      ))}
    </ShellCard>
  );
}

function VarshphalCard({ v }: { v: BrihatVarshphal }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const L = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  if (!v.years?.length) return null;
  return (
    <ShellCard>
      <Text style={[styles.blockTitle, { color: theme.text }]}>{L('Muntha by birth anniversary', 'जन्मदिन से मुन्था के संकेत')}</Text>
      <Text style={[styles.sourceNote, { color: theme.textMuted, marginTop: 1, marginBottom: 8 }]}>
        {L('Muntha advances one sign per year and flags each year’s theme.', 'हर जन्मदिन से शुरू होने वाले साल के लिए मुन्था का विषय।')}
      </Text>
      {v.years.map((y) => {
        const good = y.kind === 'good';
        return (
          <View key={y.year} style={[styles.vYear, { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(255,255,255,0.025)' : 'rgba(176,115,22,0.04)' }]}>
            <View style={[styles.vYearBadge, { borderColor: (good ? '#3ec77a' : theme.gold2) + '88', backgroundColor: (good ? '#3ec77a' : theme.gold2) + '14' }]}>
              <Text style={[styles.vYearNum, { color: good ? '#3ec77a' : theme.gold1 }]}>{y.year}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.vYearSign, { color: theme.text }]} numberOfLines={1}>{safeSign(y.munthaSign, lang)} · {L('House', 'भाव')} {y.houseFromLagna}</Text>
              <Text style={[styles.vYearTheme, { color: theme.textMuted }]} numberOfLines={1}>{tx(y.theme, lang)}</Text>
            </View>
          </View>
        );
      })}
    </ShellCard>
  );
}

function KpCard({ kp }: { kp: BrihatKp }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const L = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const head = theme.goldText;
  const rows = [...(kp.ascendant ? [{ ...kp.ascendant, planet: 'Asc' }] : []), ...kp.planets];
  const pl = (p: string, hiName?: string) => (lang === 'hi' ? (PLANET_HI[p] || hiName || p) : p);
  return (
    <ShellCard>
      <Text style={[styles.blockTitle, { color: theme.text }]}>{L('KP Significators', 'KP कारक')}</Text>
      <Text style={[styles.sourceNote, { color: theme.textMuted, marginTop: 1, marginBottom: 8 }]}>
        {L('Krishnamurti Paddhati — Sign / Star / Sub lord of each planet.', 'कृष्णमूर्ति पद्धति — हर ग्रह का राशि / नक्षत्र / उप स्वामी।')}
      </Text>
      <View style={[styles.trHead, { borderBottomColor: theme.gold2 + '55' }]}>
        <Text style={[styles.kP, styles.thTxt, { color: head }]}>{L('Planet', 'ग्रह')}</Text>
        <Text style={[styles.kL, styles.thTxt, { color: head }]}>{L('Sign L', 'राशि')}</Text>
        <Text style={[styles.kL, styles.thTxt, { color: head }]}>{L('Star L', 'नक्षत्र')}</Text>
        <Text style={[styles.kL, styles.thTxt, { color: head }]}>{L('Sub L', 'उप')}</Text>
      </View>
      {rows.map((r, i) => (
        <View key={i} style={[styles.tr, { borderBottomColor: theme.isDark ? 'rgba(201,150,46,0.12)' : 'rgba(176,115,22,0.12)' }]}>
          <Text style={[styles.kP, styles.tdTxt, { color: r.planet === 'Asc' ? theme.gold1 : theme.text }]} numberOfLines={1}>{r.planet === 'Asc' ? L('Asc', 'लग्न') : pl(r.planet)}</Text>
          <Text style={[styles.kL, styles.tdTxt, { color: theme.textSoft }]} numberOfLines={1}>{pl(r.signLord, r.signLordHi)}</Text>
          <Text style={[styles.kL, styles.tdTxt, { color: theme.textSoft }]} numberOfLines={1}>{pl(r.starLord, r.starLordHi)}</Text>
          <Text style={[styles.kL, styles.tdTxt, { color: theme.gold1 }]} numberOfLines={1}>{pl(r.subLord, r.subLordHi)}</Text>
        </View>
      ))}
    </ShellCard>
  );
}

function ShadbalaCard({ sb }: { sb: BrihatShadbala }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const L = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const rows = Object.entries(sb.planets).sort((a, b) => a[1].rank - b[1].rank);
  const maxR = Math.max(...rows.map(([, v]) => v.rupas), 1);
  return (
    <ShellCard>
      <Text style={[styles.blockTitle, { color: theme.text }]}>{L('Shadbala — Planetary Strength', 'षड्बल — ग्रह बल')}</Text>
      <Text style={[styles.sourceNote, { color: theme.textMuted, marginTop: 1, marginBottom: 10 }]}>
        {L('Six-fold strength in Rupas (classical BPHS). Green = above required minimum.', 'षड्विध बल (रूप में, BPHS)। हरा = आवश्यक न्यूनतम से अधिक।')}
      </Text>
      {rows.map(([pl, v]) => (
        <View key={pl} style={styles.sbRow}>
          <Text style={[styles.sbName, { color: theme.text }]} numberOfLines={1}>{(lang === 'hi' ? PLANET_HI[pl] : null) || pl}</Text>
          <View style={[styles.sbTrack, { backgroundColor: theme.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}>
            <View style={[styles.sbFill, { width: `${Math.round((v.rupas / maxR) * 100)}%`, backgroundColor: v.strong ? '#3ec77a' : theme.gold2 }]} />
          </View>
          <Text style={[styles.sbVal, { color: v.strong ? '#3ec77a' : theme.textMuted }]}>{v.rupas}</Text>
        </View>
      ))}
      <Text style={[styles.sourceNote, { color: theme.textMuted, marginTop: 8, fontSize: 10.5 }]}>
        {L('Components per planet: Sthana · Dig · Kala · Cheshta · Naisargika · Drik (in the PDF).', 'प्रति ग्रह घटक: स्थान · दिग · काल · चेष्टा · नैसर्गिक · दृक् (PDF में)।')}
      </Text>
    </ShellCard>
  );
}

function LalKitabCard({ lk }: { lk: BrihatLalKitab }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const L = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  return (
    <ShellCard>
      <Text style={[styles.blockTitle, { color: theme.text }]}>{L('Lal Kitab Chart', 'लाल किताब कुंडली')}</Text>
      <Text style={[styles.sourceNote, { color: theme.textMuted, marginTop: 1, marginBottom: 10 }]}>
        {L('House-wise planet placement (Teva). Lagna: ', 'भाव अनुसार ग्रह स्थिति (टेवा)। लग्न: ')}{lk.lagna ? safeSign(lk.lagna, lang) : '-'}
      </Text>
      <View style={styles.lkGrid}>
        {lk.houses.map((h) => (
          <View key={h.house} style={[styles.lkCell, { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(233,184,80,0.05)' : 'rgba(176,115,22,0.05)' }]}>
            <Text style={[styles.lkHouse, { color: theme.goldText }]}>{h.house} · {safeSign(h.sign, lang).slice(0, 3)}</Text>
            <Text style={[styles.lkPlanets, { color: h.planets.length ? theme.text : theme.textMuted }]} numberOfLines={2}>
              {h.planets.length ? h.planets.map((p) => (lang === 'hi' ? p.hi : p.en)).join(', ') : '—'}
            </Text>
          </View>
        ))}
      </View>
    </ShellCard>
  );
}

type ReportTab = 'chart' | 'dasha' | 'reading' | 'details';

export function BrihatKundliScreen({ navigation }: any) {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const L = (en: string, hindi: string) => hi ? hindi : en;
  const dialog = useDialog();
  const { scrollRef, onResultsLayout, scrollToResults } = useAutoScroll();
  const [dob, setDob] = useState('');
  const [tob, setTob] = useState('');
  const [place, setPlace] = useState('');
  const [birthLocation, setBirthLocation] = useState<LocationSuggestion | null>(null);
  const [personName, setPersonName] = useState('');
  const [tz, setTz] = useState('+05:30');
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const generating = useRef(false);
  const printing = useRef(false);
  const [result, setResult] = useState<{ report: BrihatKundliResponse; person: { name: string; dob: string; tob: string; place: string; tz: string } } | null>(null);
  const [editing, setEditing] = useState(true);
  const [tab, setTab] = useState<ReportTab>('chart');
  const [chartCode, setChartCode] = useState('D1');

  useEffect(() => {
    let mounted = true;
    void birthFromProfile().then(birth => {
      if (!mounted || !birth) return;
      setDob(birth.dob);
      setTob(birth.tob);
      setPlace(birth.place || '');
      setPersonName(birth.name || '');
      setTz(birth.tz || '+05:30');
      if (birth.lat != null && birth.lng != null && birth.place) {
        setBirthLocation({ id: 'profile', provider: 'manual', mainText: birth.place, description: birth.place, lat: birth.lat, lng: birth.lng });
      }
    }).catch(() => {}).finally(() => { if (mounted) setProfileLoading(false); });
    return () => { mounted = false; };
  }, []);

  const generate = async () => {
    if (generating.current || profileLoading) return;
    if (!calendarDate(dob) || !tob || !place.trim()) {
      hError();
      dialog(L('Birth details', 'जन्म विवरण'), L('Choose your date, time and place of birth.', 'जन्म की तारीख, समय और स्थान चुनें।'));
      return;
    }
    generating.current = true;
    setBusy(true);
    try {
      const selected = birthLocation || (await resolveLocation({ query: place.trim(), lang, country: 'in' })).item;
      if (selected?.lat == null || selected?.lng == null) {
        dialog(L('Place of birth', 'जन्म स्थान'), L('Choose your birth place from the suggestions.', 'सुझावों में से अपना जन्म स्थान चुनें।'));
        return;
      }
      const offset = tz;
      const person = { name: personName.trim(), dob, tob, tz: offset, place: selected.description || place.trim() };
      const report = await getBrihatKundli({ dob, tob, tz: offset, place: person.place, lat: selected.lat, lng: selected.lng });
      setBirthLocation(selected);
      setTz(offset);
      setPlace(person.place);
      setTab('chart');
      setChartCode('D1');
      setResult({ report, person });
      setEditing(false);
      track('brihat_generate');
      hSuccess();
      scrollToResults();
    } catch {
      hError();
      dialog(L('Could not create the report', 'रिपोर्ट नहीं बन पाई'), L('Check your birth details and try again.', 'जन्म विवरण जाँचें और फिर कोशिश करें।'));
    } finally {
      generating.current = false;
      setBusy(false);
    }
  };

  const exportPdf = async () => {
    if (printing.current || !result) return;
    printing.current = true;
    setExporting(true);
    try {
      if (!await Sharing.isAvailableAsync()) throw new Error('Sharing unavailable');
      const html = buildBrihatHtml({ ...result.person, lang }, result.report);
      const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842, margins: { top: 36, right: 32, bottom: 40, left: 32 }, textZoom: 100 });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: L('Brihat Kundli', 'बृहत कुंडली'), UTI: 'com.adobe.pdf' });
      hSuccess();
    } catch {
      hError();
      dialog('PDF', L('Could not share the report. Please try again.', 'रिपोर्ट साझा नहीं हो पाई। फिर कोशिश करें।'));
    } finally {
      printing.current = false;
      setExporting(false);
    }
  };

  const report = result?.report;
  const s = report?.summary;
  const charts = report?.data.varga?.data.charts?.filter(item => item.ascendantSign && item.planets.length) || [];
  const chartOrder = ['D1', 'MOON', 'D9'];
  const orderedCharts = [...charts.filter(item => chartOrder.includes(item.code)).sort((a, b) => chartOrder.indexOf(a.code) - chartOrder.indexOf(b.code)),
    ...charts.filter(item => !chartOrder.includes(item.code))];
  const chart = charts.find(item => item.code === chartCode) || charts[0];
  const panchang = report?.data.reading?.birthPanchang;
  const birthDateLabel = (value: string) => calendarDate(value)?.toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const dasha = s?.activeDasha;
  const formatDay = (value: string) => {
    const offset = result?.person.tz || '+05:30';
    const [hour, minute] = offset.slice(1).split(':').map(Number);
    const local = Date.parse(value) + (offset.startsWith('-') ? -1 : 1) * (hour * 60 + minute) * 60000;
    return new Date(local).toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  };
  const tabs: { key: ReportTab; label: string; icon: React.ComponentProps<typeof Feather>['name'] }[] = [
    { key: 'chart', label: L('Birth chart', 'कुंडली'), icon: 'grid' },
    { key: 'dasha', label: L('Planetary periods', 'दशा और गोचर'), icon: 'clock' },
    { key: 'reading', label: L('Reading', 'फलादेश'), icon: 'book-open' },
    { key: 'details', label: L('More details', 'अन्य गणनाएँ'), icon: 'layers' },
  ];

  return (
    <Page title={L('Brihat Kundli', 'बृहत कुंडली')} onBack={() => navigation.goBack()} scrollRef={scrollRef}>
      {editing ? <>
        <LinearGradient colors={theme.isDark ? ['#332419', '#17120f', '#121019'] : ['#fff2ce', '#fffaf0']} style={[styles.hero, { borderColor: theme.cardBorder }]}>
          <View style={[styles.heroIcon, { borderColor: theme.cardBorder }]}><BookIcon color={theme.goldText} size={29} /></View>
          <View style={{ flex: 1 }}>
            <GradientText style={styles.heroTitle}>{L('Your birth chart, in depth', 'अपनी कुंडली समझें')}</GradientText>
            <Text style={[styles.heroText, { color: theme.textSoft }]}>{L('Explore your birth chart, planetary periods and traditional Vedic reading.', 'जन्म के समय ग्रह कहाँ थे, अभी कौन-सी दशा है और आपकी कुंडली को परंपरा कैसे पढ़ती है, जानें।')}</Text>
          </View>
        </LinearGradient>
        <ShellCard>
          <Text style={[styles.formTitle, { color: theme.text }]}>{L('Birth details', 'जन्म विवरण')}</Text>
          <Text style={[styles.formHint, { color: theme.textSoft }]}>{L('Choose the place where you were born and enter the local birth time.', 'जहाँ आपका जन्म हुआ, वह स्थान चुनें और वहाँ की घड़ी के अनुसार समय भरें।')}</Text>
          {profileLoading ? <ActivityIndicator color={theme.goldText} style={{ marginTop: 16 }} /> :
            <View pointerEvents={busy ? 'none' : 'auto'} style={[styles.form, { marginTop: 14 }]}>
              <View style={styles.formFields}>
                {([{ id: 'date', name: L('Birth date', 'जन्म तिथि'), value: birthDateLabel(dob), Icon: CalendarIcon }, { id: 'time', name: L('Birth time', 'जन्म समय'), value: timeLabel(tob, hi), Icon: ClockIcon }] as const).map(({ id, name, value, Icon }) =>
                  <Pressable key={id} accessibilityRole="button" onPress={() => setPicker(id)} style={[styles.formChoice, { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}>
                    <Icon color={theme.goldText} size={18} />
                    <Text style={[styles.metricLabel, { color: theme.textSoft }]}>{name}</Text>
                    <Text style={[styles.choiceValue, { color: theme.text }]}>{value || L('Choose', 'चुनें')}</Text>
                  </Pressable>)}
              </View>
              {birthLocation && place ? <Pressable accessibilityRole="button" accessibilityLabel={L('Change birth place', 'जन्म स्थान बदलें')}
                onPress={() => setBirthLocation(null)} style={[styles.selectedPlace, { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}>
                <Feather name="map-pin" size={19} color={theme.goldText} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.metricLabel, { color: theme.textSoft }]}>{L('Birth place', 'जन्म स्थान')}</Text>
                  <Text style={[styles.choiceValue, { color: theme.text, marginTop: 4 }]}>{place}</Text>
                </View>
                <Feather name="edit-2" size={17} color={theme.goldText} />
              </Pressable> : <BirthPlaceField label={L('Birth place', 'जन्म स्थान')} value={place}
                onChangeText={value => { setPlace(value); setBirthLocation(null); setTz('+05:30'); }}
                onSelect={setBirthLocation} placeholder={L('Search your village or city', 'अपना गाँव या शहर खोजें')} />}
            </View>}
          {!profileLoading && <GoldButton label={busy ? L('Preparing your report…', 'रिपोर्ट बन रही है…') : L('Create my report', 'मेरी कुंडली बनाएँ')} onPress={generate}
            icon={busy ? <ActivityIndicator size="small" color={theme.buttonInk} /> : <Feather name="arrow-right" size={17} color={theme.buttonInk} />} />}
          {result && !busy && <GoldButton variant="ghost" style={{ marginTop: 10 }} label={L('Back to report', 'रिपोर्ट पर लौटें')} onPress={() => setEditing(false)} />}
        </ShellCard>
      </> : result && report && <View onLayout={onResultsLayout}>
        <LinearGradient colors={theme.isDark ? ['#322419', '#17120f', '#19131d'] : ['#fff1cb', '#fffaf3']} style={[styles.resultHero, { borderColor: theme.cardBorder }]}>
          <View style={styles.heroActions}>
            <View style={{ flex: 1 }}><Text style={[styles.kicker, { color: theme.goldText }]}>{L('BIRTH REPORT', 'जन्म कुंडली')}</Text>
              <Text style={[styles.reportTitle, { color: theme.text }]}>{result.person.name || L('Brihat Kundli', 'बृहत कुंडली')}</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel={L('Share PDF', 'PDF साझा करें')} onPress={exportPdf} style={[styles.iconAction, { borderColor: theme.cardBorder }]}>
              {exporting ? <ActivityIndicator size="small" color={theme.goldText} /> : <Feather name="share-2" size={20} color={theme.goldText} />}
            </Pressable>
          </View>
          <Text style={[styles.heroText, { color: theme.textSoft }]}>{birthDateLabel(result.person.dob)} · {timeLabel(result.person.tob, hi)}</Text>
          <Text style={[styles.heroText, { color: theme.textSoft }]}>{result.person.place}</Text>
          <View style={styles.metrics}>
            <Metric label={L('Ascendant', 'लग्न')} value={safeSign(s?.ascendant, lang)} />
            <Metric label={L('Moon sign', 'चंद्र राशि')} value={safeSign(s?.moonSign, lang)} />
            <Metric label={L('Birth nakshatra', 'जन्म नक्षत्र')} value={nakName(s?.moonNakshatra, lang)} />
            <Metric label={L('Current Mahadasha', 'वर्तमान महादशा')} value={dasha?.lord ? aPlanet(dasha.lord, lang) : '—'} />
          </View>
          <Pressable accessibilityRole="button" onPress={() => { setEditing(true); scrollRef.current?.scrollTo({ y: 0, animated: true }); }} style={styles.editLink}>
            <Feather name="edit-2" size={14} color={theme.goldText} />
            <Text style={{ color: theme.goldText }}>{L('Edit birth details', 'जन्म विवरण बदलें')}</Text>
          </Pressable>
        </LinearGradient>
        <View style={styles.tabs}>
          {tabs.map(item => <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{ selected: tab === item.key }}
            onPress={() => { hSelect(); setTab(item.key); }} style={[styles.tab, { borderColor: tab === item.key ? theme.gold2 : theme.cardBorder, backgroundColor: tab === item.key ? theme.gold2 + '23' : theme.cardBg }]}>
            <Feather name={item.icon} size={17} color={theme.goldText} />
            <Text style={[styles.choiceValue, { color: theme.text }]}>{item.label}</Text>
          </Pressable>)}
        </View>
        {tab === 'chart' && <>
          {chart && <ShellCard>
            <Text style={[styles.blockTitle, { color: theme.text }]}>{L('Your charts', 'कुंडली चक्र')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 10 }} contentContainerStyle={{ gap: 8 }}>
              {orderedCharts.map(item => <Pressable key={item.code} accessibilityRole="tab" accessibilityState={{ selected: chart.code === item.code }}
                onPress={() => setChartCode(item.code)} style={[styles.smallChip, { borderColor: chart.code === item.code ? theme.gold2 : theme.cardBorder }]}>
                <Text style={{ color: chart.code === item.code ? theme.goldText : theme.textSoft }}>{L(item.name, item.nameHi || item.code)}</Text>
              </Pressable>)}
            </ScrollView>
            <View style={{ alignItems: 'center' }}><VedicChart key={chart.code} planets={chart.planets} ascendant={chart.ascendantSign} lang={lang} style="north" size={Math.min(width - 72, 360)} /></View>
          </ShellCard>}
          {panchang && <ShellCard><Text style={[styles.blockTitle, { color: theme.text }]}>{L('Panchang at birth', 'जन्म का पंचांग')}</Text>
            <View style={styles.metrics}>
              <Metric label={L('Tithi', 'तिथि')} value={hi ? `${panchang.tithi.pakshaHi} · ${panchang.tithi.hi}` : `${panchang.tithi.paksha} · ${panchang.tithi.name}`} />
              <Metric label={L('Nakshatra', 'नक्षत्र')} value={hi ? `${panchang.nakshatra.hi} · चरण ${panchang.nakshatra.pada}` : `${panchang.nakshatra.name} · Pada ${panchang.nakshatra.pada}`} />
              <Metric label={L('Yoga', 'योग')} value={hi ? panchang.yoga.hi : panchang.yoga.name} />
              <Metric label={L('Karana', 'करण')} value={hi ? panchang.karana.hi : panchang.karana.name} />
            </View>
          </ShellCard>}
          {!!report.data.kundli?.data.planets?.length && <PlanetTable planets={report.data.kundli.data.planets} />}
          {report.avakhada && <AvakhadaCard a={report.avakhada} />}
        </>}
        {tab === 'dasha' && <>
          {dasha?.lord && <ShellCard glow>
            <Text style={[styles.blockTitle, { color: theme.goldText }]}>{L('Current planetary period', 'अभी कौन-सी दशा है?')}</Text>
            <Text style={[styles.domainText, { color: theme.text }]}>{aPlanet(dasha.lord, lang)} {L('Mahadasha', 'महादशा')}
              {dasha.antardasha?.lord ? ` · ${aPlanet(dasha.antardasha.lord, lang)} ${L('Antardasha', 'अंतर्दशा')}` : ''}</Text>
            {!!dasha.antardasha?.end && <Text style={[styles.heroText, { color: theme.textSoft }]}>{L('Antardasha ends', 'अंतर्दशा का समापन')} · {formatDay(dasha.antardasha.end)}</Text>}
          </ShellCard>}
          <DashaCard timeline={report.data.timeline} dasha={report.data.dasha} />
          {!!report.data.transitForecast?.years?.length && <ShellCard>
            <Text style={[styles.blockTitle, { color: theme.text }]}>{L('Saturn and Jupiter by year', 'साल के अनुसार शनि और गुरु')}</Text>
            <Text style={[styles.formHint, { color: theme.textSoft }]}>{L('Positions on 1 July of each year. Signs can change during the year.', 'हर साल 1 जुलाई की ग्रह-स्थिति। साल के बीच ग्रहों की राशि बदल सकती है।')}</Text>
            {report.data.transitForecast.years.map(year => <View key={year.year} style={[styles.transitRow, { borderColor: theme.cardBorder }]}>
              <Text style={[styles.choiceValue, { color: theme.goldText }]}>{year.year}</Text>
              <Text style={[styles.heroText, { flex: 1, marginTop: 0, color: theme.text }]}>{L('Saturn', 'शनि')} · {safeSign(year.shani.sign, lang)}{year.shani.event ? `  ·  ${L(year.shani.event, year.shani.eventHi || '')}` : ''}{'\n'}{L('Jupiter', 'गुरु')} · {safeSign(year.guru.sign, lang)}</Text>
            </View>)}
          </ShellCard>}
          {!!report.varshphal?.years?.length && <VarshphalCard v={report.varshphal} />}
        </>}
        {tab === 'reading' && <>
          <Text style={[styles.sourceNote, { color: theme.textSoft }]}>{L('This reading explains how Vedic astrology traditionally interprets your chart.', 'यहाँ आपकी कुंडली में बने योगों का अर्थ वैदिक ज्योतिष की परंपरा के अनुसार समझाया गया है।')}</Text>
          {(report.domains || []).filter(item => item.summary).map(item => <DomainCard key={item.key} item={item} />)}
          {(!!report.data.yoga?.yogas?.length || !!s?.doshas?.length) && <YogaDoshaCard yogas={report.data.yoga?.yogas} doshas={s?.doshas} />}
          {report.data.remedies && <RemediesCard rem={report.data.remedies} />}
        </>}
        {tab === 'details' && <>
          {report.ashtakavarga && <AshtakavargaCard av={report.ashtakavarga} />}
          {report.numerology && <NumerologyCard nu={report.numerology} />}
          {!!report.jaimini?.charaKarakas.length && <JaiminiCard j={report.jaimini} />}
          {!!report.kp?.planets.length && <KpCard kp={report.kp} />}
          {report.shadbala && <ShadbalaCard sb={report.shadbala} />}
          {!!report.lalKitab?.houses.length && <LalKitabCard lk={report.lalKitab} />}
        </>}
      </View>}
      <GoldDatePicker visible={picker === 'date'} initialDate={calendarDate(dob)} maximumDate={new Date()} lang={lang}
        onCancel={() => setPicker(null)} onConfirm={date => { setDob(`${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()}`); setPicker(null); }} />
      <GoldTimePicker visible={picker === 'time'} value={tob} lang={lang} onCancel={() => setPicker(null)}
        onConfirm={value => {
          const [clock, period] = value.split(' ');
          const [hour, minute] = clock.split(':');
          setTob(`${pad(Number(hour) % 12 + (period === 'PM' ? 12 : 0))}:${minute}`);
          setPicker(null);
        }} />
    </Page>
  );
}

const styles = StyleSheet.create({
  resultHero: { borderWidth: 1, borderRadius: 22, padding: 18 },
  heroActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconAction: { width: 44, height: 44, borderWidth: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  editLink: { flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 44, marginTop: 7 },
  formFields: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  selectedPlace: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderWidth: 1, borderRadius: 15 },
  formChoice: { flexGrow: 1, flexBasis: 116, borderWidth: 1, borderRadius: 15, padding: 12, gap: 5 },
  choiceValue: { fontFamily: fonts.interSemi, fontSize: 14 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  tab: { flexGrow: 1, flexBasis: 126, minHeight: 48, borderWidth: 1, borderRadius: 13, padding: 9, gap: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  transitRow: { flexDirection: 'row', gap: 12, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 10, marginTop: 5 },
  hero: { borderWidth: 1, borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14, overflow: 'hidden' },
  heroIcon: { width: 58, height: 58, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontFamily: fonts.cinzel, fontSize: 22 },
  heroText: { fontFamily: fonts.inter, fontSize: 13, lineHeight: 21, marginTop: 4 },
  card: { borderWidth: 1, borderRadius: radii.lg, padding: 15, marginTop: 14 },
  formHead: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 13 },
  formTitle: { fontFamily: fonts.playfairBold, fontSize: 16 },
  formHint: { fontFamily: fonts.inter, fontSize: 12, lineHeight: 17, marginTop: 2 },
  form: { gap: 11, marginBottom: 14 },
  report: { marginTop: 2 },
  kicker: { fontFamily: fonts.interBold, fontSize: 10.5, letterSpacing: 1.5 },
  reportTitle: { fontFamily: fonts.playfairBold, fontSize: 22, marginTop: 4 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 14 },
  metric: { width: '47.8%', borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  metricLabel: { fontFamily: fonts.interSemi, fontSize: 10.5, letterSpacing: 1 },
  metricValue: { fontFamily: fonts.playfairBold, fontSize: 15, marginTop: 3 },
  sourceNote: { fontFamily: fonts.inter, fontSize: 12, lineHeight: 18, marginTop: 12 },
  blockTitle: { fontFamily: fonts.playfairBold, fontSize: 17, marginBottom: 4 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  sectionTitle: { fontFamily: fonts.interSemi, fontSize: 13.5 },
  sectionSub: { fontFamily: fonts.inter, fontSize: 11.5, marginTop: 3 },
  statusPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  statusText: { fontFamily: fonts.interBold, fontSize: 9.5, letterSpacing: 0.8 },
  outsideTitle: { fontFamily: fonts.playfairBold, fontSize: 18, marginTop: 16, marginBottom: 2 },
  domain: { borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 10 },
  domainTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  domainTitle: { fontFamily: fonts.playfairBold, fontSize: 16 },
  domainMeta: { fontFamily: fonts.inter, fontSize: 11.5, marginTop: 3 },
  domainText: { fontFamily: fonts.inter, fontSize: 12.5, lineHeight: 18.5, marginTop: 10 },
  domainChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10 },
  smallChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  smallChipText: { fontFamily: fonts.interSemi, fontSize: 10.5 },
  roadmapGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  roadmap: { width: '48%', borderWidth: 1, borderRadius: 13, padding: 10 },
  roadmapTitle: { flex: 1, minWidth: 0, fontFamily: fonts.interSemi, fontSize: 12 },
  roadmapStatus: { fontFamily: fonts.interSemi, fontSize: 9.5, letterSpacing: 0.3 },
  pdfLink: { marginTop: 14, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  pdfText: { fontFamily: fonts.interBold, fontSize: 12.5, letterSpacing: 0.4 },
  trHead: { flexDirection: 'row', alignItems: 'center', paddingBottom: 7, marginTop: 8, borderBottomWidth: 1 },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  thTxt: { fontFamily: fonts.interBold, fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase' },
  tdTxt: { fontFamily: fonts.interSemi, fontSize: 12 },
  cP: { flex: 1.5 },
  cS: { flex: 1.25 },
  cD: { flex: 1 },
  cN: { flex: 1.7 },
  cH: { flex: 0.6, textAlign: 'right' },
  savGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  savCell: { width: '14.7%', borderWidth: 1, borderRadius: 9, paddingVertical: 7, alignItems: 'center' },
  savSign: { fontFamily: fonts.interSemi, fontSize: 9, letterSpacing: 0.3 },
  savNum: { fontFamily: fonts.playfairBold, fontSize: 16, marginTop: 1 },
  bavRow: { flexDirection: 'row', alignItems: 'center' },
  bavCell: { width: 30, textAlign: 'center', fontFamily: fonts.interSemi, fontSize: 11.5, paddingVertical: 6 },
  bavHead: { fontFamily: fonts.interBold, fontSize: 9.5, letterSpacing: 0.3, textTransform: 'uppercase' },
  bavLabel: { width: 52, textAlign: 'left', fontFamily: fonts.interSemi },
  numCard: { borderWidth: 1, borderRadius: 14, padding: 12 },
  numTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  numCircle: { width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  numBig: { fontFamily: fonts.playfairBold, fontSize: 20 },
  numLabel: { fontFamily: fonts.interBold, fontSize: 10.5, letterSpacing: 0.8, textTransform: 'uppercase' },
  numPlanet: { fontFamily: fonts.playfairBold, fontSize: 16, marginTop: 1 },
  numAttrs: { fontFamily: fonts.inter, fontSize: 11.5, lineHeight: 17, marginTop: 9 },
  dashaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  dashaLord: { fontFamily: fonts.interSemi, fontSize: 13.5 },
  dashaRange: { fontFamily: fonts.inter, fontSize: 12 },
  doshaChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 4, marginBottom: 6 },
  doshaChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  doshaChipTxt: { fontFamily: fonts.interSemi, fontSize: 11 },
  yogaRow: { paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  yogaName: { fontFamily: fonts.interSemi, fontSize: 13 },
  yogaDesc: { fontFamily: fonts.inter, fontSize: 11.5, lineHeight: 16.5, marginTop: 2 },
  mantraTxt: { fontFamily: fonts.inter, fontSize: 12, lineHeight: 18 },
  modHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modCount: { fontFamily: fonts.interBold, fontSize: 11, letterSpacing: 0.5 },
  progressTrack: { height: 6, borderRadius: 999, marginTop: 8, marginBottom: 6, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 999 },
  alBox: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  alLabel: { fontFamily: fonts.interBold, fontSize: 10.5, letterSpacing: 0.8, textTransform: 'uppercase' },
  alValue: { fontFamily: fonts.playfairBold, fontSize: 16 },
  karakaRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  karakaTag: { width: 40, borderWidth: 1, borderRadius: 8, paddingVertical: 4, alignItems: 'center' },
  karakaTagTxt: { fontFamily: fonts.interBold, fontSize: 11, letterSpacing: 0.5 },
  karakaName: { fontFamily: fonts.interSemi, fontSize: 13 },
  karakaSig: { fontFamily: fonts.inter, fontSize: 11, marginTop: 2 },
  vYear: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 13, padding: 10, marginTop: 8 },
  vYearBadge: { borderWidth: 1, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 6, minWidth: 56, alignItems: 'center' },
  vYearNum: { fontFamily: fonts.playfairBold, fontSize: 15 },
  vYearSign: { fontFamily: fonts.interSemi, fontSize: 13.5 },
  vYearTheme: { fontFamily: fonts.inter, fontSize: 11.5, marginTop: 2 },
  kP: { flex: 1.1, fontFamily: fonts.interSemi },
  kL: { flex: 1, textAlign: 'left' },
  sbRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 9 },
  sbName: { width: 58, fontFamily: fonts.interSemi, fontSize: 12.5 },
  sbTrack: { flex: 1, height: 8, borderRadius: 999, overflow: 'hidden' },
  sbFill: { height: 8, borderRadius: 999 },
  sbVal: { width: 34, textAlign: 'right', fontFamily: fonts.interBold, fontSize: 12 },
  lkGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  lkCell: { width: '31.5%', borderWidth: 1, borderRadius: 9, padding: 7, minHeight: 52 },
  lkHouse: { fontFamily: fonts.interBold, fontSize: 9.5, letterSpacing: 0.3 },
  lkPlanets: { fontFamily: fonts.interSemi, fontSize: 11, marginTop: 3 },
  roadmapTop: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  roadmapDot: { width: 7, height: 7, borderRadius: 4 },
  roadmapBadge: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, marginTop: 8 },
});
