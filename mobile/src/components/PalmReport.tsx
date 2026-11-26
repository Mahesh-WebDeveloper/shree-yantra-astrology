import React, { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import type { PalmReadingResult } from '../lib/api';
import { getPalmGuidance, getPalmLineTabs, getPalmSummary, getPalmSummaryBlocks, linePalette, sharePalmReportText, type PalmLineId } from '../lib/palmReport';
import { PalmReportDiagram } from './PalmReportDiagram';
import { PalmScanPreview, type ScanPhoto } from './PalmScanPreview';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';

const iconPaths = {
  career_job: 'M3 8h18v12H3z M8 8V5h8v3 M3 12q9 5 18 0',
  wealth_assets: 'M2 11l10-8 10 8 M5 10v11h14V10 M10 21v-7h4v7',
  marriage_love: 'M12 20 4 12C-2 3 8 0 12 7c5-7 14-4 8 5z',
  travel_opportunities: 'M2 13l8 1 8-10 3-1-1 4-7 9-1 6-3-5-5-1z',
  health: 'M2 12h5l3-7 4 14 3-7h5',
  back: 'M19 12H5m0 0 6 6m-6-6 6-6',
  share: 'M8 12l8-5M8 12l8 5m4-12a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM8 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm12 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  save: 'M6 4h12v16l-6-4-6 4V4Z',
  check: 'm5 12 4 4 10-10',
} as const;
type IconName = keyof typeof iconPaths;


const light = {
  page: '#f5eee7', panel: '#fffdfa', tile: '#fffaf3', inset: '#fdf8f0', ink: '#321c23', muted: '#68565a',
  gold: '#94601e', rule: '#eaded2', accentSurface: '#f6ead8', accentInk: '#74522e',
  green: '#285e46', greenSurface: '#eef5ed', outline: '#d8b888', action: '#5a1627', actionInk: '#ffe4ae',
};
const dark = {
  page: '#130e14', panel: '#21171e', tile: '#281d24', inset: '#2a1c25', ink: '#fff0dc', muted: '#c9b5ad',
  gold: '#f0ca84', rule: '#4c343d', accentSurface: '#382a28', accentInk: '#f4d3a1',
  green: '#b6e0ba', greenSurface: '#25362d', outline: '#8b6544', action: '#e7ba71', actionInk: '#341c19',
};

function Icon({ name, color, size = 19 }: { name: IconName; color?: string; size?: number }) {
  const { theme } = useTheme();
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
    <Path d={iconPaths[name]} stroke={color || (theme.isDark ? dark.gold : light.gold)} strokeWidth={1.55} strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg>;
}

function ScoreBar({ score, label, heading, styles, motion = false }: {
  motion?: boolean; score: number | null; label: string; heading: string; styles: ReturnType<typeof makeStyles>;
}) {
  const progress = useRef(new Animated.Value(motion ? 0 : 1)).current;
  useEffect(() => {
    progress.setValue(motion ? 0 : 1);
    if (!motion) return;
    const animation = Animated.timing(progress, { toValue: 1, duration: 650, useNativeDriver: false, isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [motion, score, progress]);
  if (score == null || !Number.isInteger(score) || score < 0 || score > 100) return null;
  return (
    <View style={styles.scoreGroup}>
      <View style={styles.scoreHeader}>
        <Text style={styles.scoreLegend}>{label}</Text>
        <Text style={styles.score}>{score}%</Text>
      </View>
      <View style={styles.scoreTrack} accessibilityRole="progressbar"
        accessibilityLabel={`${heading} · ${label}`} accessibilityValue={{ min: 0, max: 100, now: score }}>
        <Animated.View style={[styles.scoreFill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', `${score}%`] }) }]} />
      </View>
    </View>
  );
}

export function PalmReport({ report, photo, canSave, isSaved, reduceMotion, onClose, onViewPhoto, onSave, onRemove }: {
  report: PalmReadingResult;
  photo: ScanPhoto | null;
  canSave: boolean;
  isSaved: boolean;
  reduceMotion: boolean;
  onClose: () => void;
  onViewPhoto: () => void;
  onSave: () => Promise<void>;
  onRemove: () => Promise<void>;
}) {
  const hi = report.lang === 'hi';
  const { theme } = useTheme();
  const palette = theme.isDark ? dark : light;
  const styles = theme.isDark ? darkStyles : lightStyles;
  const tr = (h: string, e: string) => hi ? h : e;
  const entering = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const tabs = getPalmLineTabs(report);
  const [choice, setSelected] = useState<PalmLineId | null>(null);
  const [feedback, setFeedback] = useState('');
  const [writing, setWriting] = useState(false);
  const [photoFrame, setPhotoFrame] = useState({ width: 0, height: 0 });
  const blocks = getPalmSummaryBlocks(report);
  const summary = blocks.length ? '' : getPalmSummary(report);
  const badges = report.hand_summary?.badges || [];
  const line = tabs.find((item) => item.id === choice) || tabs.find((item) => item.observation) || tabs[0];
  const career = report.career_and_job;
  const marriage = report.marriage_and_love;
  const careerHeading = tr('करियर, नौकरी और भविष्य', 'Career, work and the future');
  const marriageHeading = tr('शादी और वैवाहिक जीवन', 'Marriage and relationships');
  const scoreLabel = tr('हस्तरेखा का प्रतीकात्मक स्कोर', 'Symbolic palmistry score');
  const noReading = tr('इस पहलू पर साफ़ संकेत नहीं मिले।', 'The photo did not show a clear indication for this area.');
  const legacyAspects = !career && !marriage ? report.life_aspects || [] : [];
  const simpleSummary = report.simple_summary || [];
  const guidance = getPalmGuidance(report);

  useEffect(() => {
    if (reduceMotion) { entering.setValue(1); return; }
    const reveal = Animated.timing(entering, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    reveal.start();
    return () => reveal.stop();
  }, [entering, reduceMotion]);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => back.remove();
  }, [onClose]);

  const share = async () => {
    try { await Share.share({ message: sharePalmReportText(report) }); }
    catch { setFeedback(tr('अभी रिपोर्ट शेयर नहीं हो पाई।', 'Could not share this report.')); }
  };
  const toggleSaved = async () => {
    if (writing) return;
    setWriting(true);
    try {
      if (isSaved) await onRemove();
      else await onSave();
      setFeedback(isSaved ? tr('सहेजी गई रिपोर्ट हटा दी।', 'Saved report removed.') : tr('रिपोर्ट इस फोन पर सहेज ली गई।', 'Report saved on this phone.'));
    } catch {
      setFeedback(tr('अभी बदलाव नहीं हो पाया। फिर कोशिश करें।', 'Could not update the saved report. Try again.'));
    } finally { setWriting(false); }
  };

  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Animated.View style={{ opacity: entering }}>
          <LinearGradient colors={theme.isDark ? ['#512433', '#31131f', '#24121c'] : ['#661d2d', '#490d1a', '#370b17']} start={{ x: 0.1, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <View style={styles.heroBar}>
              <Pressable accessibilityRole="button" accessibilityLabel={tr('वापस', 'Back')} onPress={onClose} style={styles.heroAction}><Icon name="back" color="#ffdea5" size={21} /></Pressable>
              <Text style={styles.brand}>{tr('श्री यंत्र ज्योतिष', 'SHREE YANTRA ASTROLOGY')}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={tr('रिपोर्ट शेयर करें', 'Share report')} onPress={() => void share()} style={styles.heroAction}><Icon name="share" color="#ffdea5" size={21} /></Pressable>
            </View>
            {report.detected_hand ? <View style={{ width: 138, height: 166, marginTop: 8 }}><PalmReportDiagram side={report.detected_hand} variant="gold" /></View> : photo && (
              <Pressable accessibilityRole="button" accessibilityLabel={tr('अपनी हथेली की पूरी फोटो देखें', 'Open your palm photo')}
                onPress={onViewPhoto} style={styles.heroPhoto}
                onLayout={({ nativeEvent: { layout: { width, height } } }) => {
                  setPhotoFrame((previous) => previous.width === width && previous.height === height ? previous : { width, height });
                }}>
                <PalmScanPreview photo={photo} frame={photoFrame} reduceMotion={reduceMotion}
                  label={tr('स्कैन की हुई हथेली', 'Scanned palm')} />
              </Pressable>
            )}
            <Text accessibilityRole="header" style={styles.heroTitle}>{report.hand_summary?.title || tr('आपकी हस्तरेखा रिपोर्ट', 'Your Palm Reading')}</Text>
            <Text style={styles.heroHint}>{tr(
              report.hand === 'left' ? 'बायाँ हाथ' : 'दायाँ हाथ',
              report.hand === 'left' ? 'Left hand' : 'Right hand',
            )}</Text>
            {!!badges.length && <View style={styles.badges}>
              {badges.map((badge) => <Text key={badge} style={styles.badge} textBreakStrategy="simple">{badge}</Text>)}
            </View>}
            {report.header && <>
              <Text style={[styles.heroTitle, { fontSize: 17 }]}>✨ आपका व्यक्तित्व कैसा है?</Text>
              {!!report.header.observation && <Text style={styles.heroHint}>{report.header.observation}</Text>}
              <Text style={styles.heroHint}>{report.header.personality_overview}</Text>
            </>}
          </LinearGradient>

          {!!(blocks.length || summary || simpleSummary.length) && <View style={[styles.panel, styles.simplePanel]}>
            <Text accessibilityRole="header" style={styles.title}>{tr(report.header ? 'एक नज़र में आपका भविष्य' : 'एक नज़र में — आपका व्यक्तित्व', 'At a glance — Your personality')}</Text>
            {!!summary && <Text style={styles.paragraph}>{summary}</Text>}
            {blocks.filter(block=>!!block.text).map(({ key, heading, text }) => (
              <View key={key} style={styles.bulletRow}>
                <View accessible={false} style={styles.bullet} />
                <View style={styles.summaryBlock}>
                  <Text style={styles.summaryLabel}>{heading}</Text>
                  <Text style={styles.summaryBody}>{text || noReading}</Text>
                </View>
              </View>
            ))}
            {simpleSummary.map((point) => (
              <View key={point} style={styles.bulletRow}>
                <View accessible={false} style={styles.bullet} />
                <Text style={[styles.summaryBlock, styles.summaryBody]}>{point}</Text>
              </View>
            ))}
          </View>}

          {career && <View style={[styles.panel, styles.specialty]}>
            <Text accessibilityRole="header" style={styles.title}>{careerHeading}</Text>
            <ScoreBar score={career.score} label={scoreLabel} heading={careerHeading} styles={styles} />
            {!!career.current_potential && <>
              <Text style={styles.readingLabel}>{tr('काम करने का आपका तरीका', 'Your work style')}</Text>
              <Text style={styles.paragraph}>{career.current_potential}</Text>
            </>}
            {!!career.future_prediction && <>
              <Text style={styles.readingLabel}>{tr('आगे की संभावनाएँ', 'Possibilities ahead')}</Text>
              <Text style={styles.paragraph}>{career.future_prediction}</Text>
            </>}
            {!!career.best_fields.length && <>
              <Text style={styles.readingLabel}>{tr('काम के क्षेत्र', 'Fields to explore')}</Text>
              <View style={styles.fieldTags}>
                {career.best_fields.map((field) => <Text key={field} style={styles.fieldTag}>{field}</Text>)}
              </View>
            </>}
            {!(career.current_potential || career.future_prediction || career.best_fields.length) &&
              <Text style={styles.paragraph}>{noReading}</Text>}
          </View>}

          {marriage && <View style={[styles.panel, styles.specialty]}>
            <Text accessibilityRole="header" style={styles.title}>{marriageHeading}</Text>
            <ScoreBar score={marriage.score} label={scoreLabel} heading={marriageHeading} styles={styles} />
            {!!marriage.love_style && <>
              <Text style={styles.readingLabel}>{tr('प्यार जताने का तरीका', 'How you show affection')}</Text>
              <Text style={styles.paragraph}>{marriage.love_style}</Text>
            </>}
            {!!marriage.marriage_prediction && <>
              <Text style={styles.readingLabel}>{tr('रिश्ते की संभावनाएँ', 'Relationship possibilities')}</Text>
              <Text style={styles.paragraph}>{marriage.marriage_prediction}</Text>
            </>}
            {!(marriage.love_style || marriage.marriage_prediction) && <Text style={styles.paragraph}>{noReading}</Text>}
          </View>}

          {!!report.detailed_predictions?.length && <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.title}>विस्तृत भविष्यवाणी</Text>
            {report.detailed_predictions.map(card => <View key={card.id} style={styles.aspect}>
              <Icon name={card.id in iconPaths ? card.id as IconName : 'check'} />
              <Text accessibilityRole="header" style={styles.aspectTitle}>{card.title}</Text>
              <ScoreBar score={card.score} heading={card.title} label={scoreLabel} styles={styles} motion={!reduceMotion} />
              {!!card.observation && <Text style={styles.readingLabel}>{card.observation}</Text>}
              <Text style={styles.paragraph}>{card.prediction}</Text>
            </View>)}
          </View>}
          {!report.detailed_predictions && !!legacyAspects.length && <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.title}>{tr('जीवन के अलग-अलग पहलू', 'Different areas of your life')}</Text>
            {legacyAspects.map(({ category, score, prediction }) => (
              <View key={category} style={styles.aspect}>
                <Text accessibilityRole="header" style={styles.aspectTitle}>{category}</Text>
                <ScoreBar score={score} label={scoreLabel} heading={category} styles={styles} />
                <Text style={styles.paragraph}>{prediction}</Text>
              </View>
            ))}
          </View>}

          {line && <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.title}>{tr('अपनी हस्तरेखाओं को जानें', 'Explore your palm lines')}</Text>
            <View style={styles.tabs} accessibilityRole="tablist">
              {tabs.map(({ id, title }) => (
                <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: id === line.id }} onPress={() => setSelected(id)}
                  style={[styles.tab, id === line.id && styles.tabActive]}>
                  <View style={[styles.dot, { backgroundColor: linePalette[id] }]} />
                  <Text style={[styles.tabText, id === line.id && styles.tabTextActive]}>{title}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.lineHand}><PalmReportDiagram side={report.hand} active={line.id} /></View>
            <Text style={styles.mapCaption}>{tr('रेखा की जगह समझने के लिए उदाहरण', 'Illustration showing where to look')}</Text>
            <View style={[styles.lineReading, { borderLeftColor: linePalette[line.id] }]}>
              <Text accessibilityRole="header" style={styles.lineTitle}>{line.title}</Text>
              <Text style={styles.readingLabel}>{tr('फोटो में क्या दिखा', 'What the photo shows')}</Text>
              <Text style={styles.paragraph}>{line.observation || tr('इस फोटो में यह रेखा साफ़ नहीं दिखी।', 'This line was not clear in the photo.')}</Text>
              {!!line.meaning && <>
                <Text style={styles.readingLabel}>{tr('हस्तरेखा में इसका मतलब', 'What it means in palmistry')}</Text>
                <Text style={styles.paragraph}>{line.meaning}</Text>
              </>}
            </View>
          </View>}

          {!!guidance.length && <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.title}>{tr('आपके लिए खास सलाह', 'Personal guidance')}</Text>
            {guidance.map(({ topic, advice }) => (
              <View key={topic} style={styles.guidance}>
                <Icon name="check" color={palette.green} size={18} />
                <View style={styles.guidanceText}><Text style={styles.guidanceTitle}>{topic}</Text><Text style={styles.paragraph}>{advice}</Text></View>
              </View>
            ))}
          </View>}
          {!!report.notice && <Text style={styles.note}>{report.notice}</Text>}

          <View style={styles.footer}>
            {canSave && (
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: writing }} disabled={writing} onPress={() => void toggleSaved()} style={styles.outlineButton}>
                <Icon name={isSaved ? 'check' : 'save'} /><Text style={styles.textButtonLabel}>{isSaved ? tr('सहेजी रिपोर्ट हटाएँ', 'Remove saved report') : tr('रिपोर्ट सहेजें', 'Save report')}</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" onPress={() => void share()} style={styles.printButton}>
              <Icon name="share" color={palette.actionInk} /><Text style={styles.printLabel}>{tr('रिपोर्ट शेयर करें', 'Share report')}</Text>
            </Pressable>
          </View>
          {!!feedback && <Text accessibilityLiveRegion="polite" style={styles.feedback}>{feedback}</Text>}
          <Pressable accessibilityRole="button" onPress={onClose} style={[styles.textButton, styles.start]}><Text style={styles.textButtonLabel}>{tr('नई हथेली स्कैन करें', 'Scan another palm')}</Text></Pressable>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (palette: typeof light | typeof dark) => StyleSheet.create({
  page: { flex: 1, backgroundColor: palette.page },
  content: { padding: 12, paddingBottom: 30, alignSelf: 'center', width: '100%', maxWidth: 620 },
  hero: { borderRadius: 24, borderWidth: 1, borderColor: '#8d5740', padding: 13, paddingBottom: 19, alignItems: 'center' },
  heroBar: { flexDirection: 'row', alignSelf: 'stretch', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  heroAction: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 24, borderWidth: 1, borderColor: '#ab79632e', backgroundColor: '#9a543e32' },
  brand: { flexShrink: 1, fontFamily: fonts.devanagariBold, fontSize: 14, color: '#f8d89a', textAlign: 'center' },
  badges: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 7, paddingHorizontal: 3, paddingTop: 12 },
  badge: { maxWidth: '100%', flexShrink: 1, textAlign: 'center', color: '#ffe4aa', borderColor: '#ecc49359', borderWidth: 1, backgroundColor: '#f2c6951f', borderRadius: 20, paddingHorizontal: 11, paddingVertical: 4, fontFamily: fonts.devanagariBold, fontSize: 12, lineHeight: 19 },
  heroPhoto: { width: '100%', maxWidth: 360, alignSelf: 'center', height: 255, marginTop: 12, borderRadius: 16, borderWidth: 1, borderColor: '#ecc49340', backgroundColor: '#1b1119', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  dot: { height: 8, width: 8, borderRadius: 4 },
  heroTitle: { alignSelf: 'stretch', color: '#ffdd94', fontFamily: fonts.devanagariBold, fontSize: 22, lineHeight: 31, marginTop: 12, textAlign: 'center' },
  heroHint: { alignSelf: 'stretch', color: '#f9e0c0', fontFamily: fonts.devanagari, fontSize: 13, lineHeight: 21, marginTop: 3, textAlign: 'center' },
  panel: { backgroundColor: palette.panel, borderColor: palette.rule, borderWidth: 1, borderRadius: 20, padding: 14, marginTop: 10 },
  title: { fontFamily: fonts.devanagariBold, fontSize: 19, lineHeight: 28, color: palette.ink },
  paragraph: { color: palette.ink, fontFamily: fonts.devanagari, fontSize: 14, lineHeight: 23, marginTop: 5 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 6 },
  tab: { minHeight: 44, maxWidth: '100%', paddingHorizontal: 9, borderRadius: 19, flexDirection: 'row', gap: 6, alignItems: 'center' },
  tabActive: { backgroundColor: palette.accentSurface },
  tabText: { flexShrink: 1, color: palette.muted, fontFamily: fonts.devanagari, fontSize: 13 },
  tabTextActive: { color: palette.ink, fontFamily: fonts.devanagariBold },
  lineHand: { width: '100%', height: 253, marginTop: 7 },
  mapCaption: { textAlign: 'center', color: palette.muted, fontSize: 12, marginBottom: 12 },
  lineReading: { backgroundColor: palette.inset, borderWidth: 1, borderColor: palette.rule, borderLeftWidth: 3, borderRadius: 13, padding: 11 },
  lineTitle: { fontFamily: fonts.devanagariBold, color: palette.ink, fontSize: 17, lineHeight: 24 },
  readingLabel: { marginTop: 9, color: palette.gold, fontFamily: fonts.devanagariBold, fontSize: 12, lineHeight: 18 },
  textButton: { minHeight: 44, gap: 6, flexDirection: 'row', alignItems: 'center' },
  textButtonLabel: { fontFamily: fonts.devanagariBold, color: palette.gold, fontSize: 13 },
  scoreGroup: { marginTop: 8 },
  scoreHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  scoreLegend: { flex: 1, color: palette.muted, fontFamily: fonts.devanagari, fontSize: 12, lineHeight: 18 },
  aspect: { padding: 12, marginTop: 10, borderRadius: 14, borderWidth: 1, borderColor: palette.rule, backgroundColor: palette.tile },
  aspectTitle: { color: palette.ink, fontFamily: fonts.devanagariBold, fontSize: 15, lineHeight: 23 },
  score: { color: palette.accentInk, backgroundColor: palette.accentSurface, borderRadius: 14, paddingHorizontal: 9, paddingVertical: 3, fontFamily: fonts.interSemi, fontVariant: ['tabular-nums'] },
  scoreTrack: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: palette.rule, marginTop: 9, marginBottom: 5 },
  scoreFill: { height: '100%', borderRadius: 3, backgroundColor: palette.gold },
  simplePanel: { borderColor: palette.outline, backgroundColor: palette.accentSurface },
  specialty: { borderColor: palette.outline, backgroundColor: palette.tile },
  fieldTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7 },
  fieldTag: { maxWidth: '100%', flexShrink: 1, color: palette.accentInk, backgroundColor: palette.accentSurface, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4, fontFamily: fonts.devanagari, fontSize: 12, lineHeight: 18 },
  bulletRow: { flexDirection: 'row', gap: 9, alignItems: 'flex-start', marginTop: 9 },
  bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: palette.gold, marginTop: 9 },
  summaryBlock: { flex: 1 },
  summaryLabel: { color: palette.accentInk, fontFamily: fonts.devanagariBold, fontSize: 14, lineHeight: 22 },
  summaryBody: { color: palette.ink, fontFamily: fonts.devanagari, fontSize: 14, lineHeight: 23 },
  guidance: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: palette.greenSurface, borderRadius: 12, padding: 10, marginTop: 8 },
  guidanceText: { flex: 1 },
  guidanceTitle: { color: palette.green, fontFamily: fonts.devanagariBold, fontSize: 13 },
  note: { fontSize: 12, lineHeight: 19, color: palette.muted, marginTop: 12 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 13 },
  outlineButton: { flexGrow: 1, minHeight: 46, borderWidth: 1, borderColor: palette.outline, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  printButton: { flexGrow: 1, minHeight: 46, backgroundColor: palette.action, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  printLabel: { color: palette.actionInk, fontFamily: fonts.devanagariBold, fontSize: 13 },
  feedback: { textAlign: 'center', color: palette.muted, marginTop: 8, fontSize: 13 },
  start: { justifyContent: 'center', marginTop: 5 },
});
const lightStyles = makeStyles(light);
const darkStyles = makeStyles(dark);
