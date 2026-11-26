import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PalmReadingResult } from './api';

export const lineIds = ['life', 'head', 'heart', 'fate'] as const;
export type PalmLineId = (typeof lineIds)[number];
export type ReportLine = PalmReadingResult['lines'][number];

export const linePalette = {
  life: '#178748', head: '#2461d8', heart: '#d64d62', fate: '#8a52bc',
};

export const lineNames = {
  life: { hi: 'जीवन', en: 'Life' }, head: { hi: 'सोच', en: 'Head' },
  heart: { hi: 'दिल', en: 'Heart' }, fate: { hi: 'भाग्य', en: 'Fate' },
};

export function getReadableLines(result: PalmReadingResult) {
  return result.lines.filter((line) => line.visibility === 'clear' && line.pattern !== 'other' && !!line.interpretation);
}

export function reportLineText(line: ReportLine) {
  return line.readingText || [line.observation, line.interpretation].filter(Boolean).join(' ');
}

export function getPalmSummary(result: PalmReadingResult) {
  if (result.hand_summary?.overview) return result.hand_summary.overview;
  if (result.overview) return result.overview;
  const firstLine = getReadableLines(result)[0];
  return firstLine ? reportLineText(firstLine) : result.summary || '';
}

const summaryHeadings = {
  nature: { hi: 'आपका स्वभाव', en: 'Your nature' },
  career_money: { hi: 'करियर और पैसा', en: 'Career and money' },
  family_relationships: { hi: 'रिश्ते और परिवार', en: 'Relationships and family' },
  health_energy: { hi: 'स्वास्थ्य और ऊर्जा', en: 'Health and energy' },
} as const;
const summaryKeys = ['nature', 'career_money', 'family_relationships', 'health_energy'] as const;

export function getPalmSummaryBlocks(result: PalmReadingResult) {
  const summary = result.top_simple_summary;
  return summary ? summaryKeys.map((key) => ({
    key, heading: summaryHeadings[key][result.lang], text: summary[key],
  })) : [];
}

export function getPalmLineTabs(result: PalmReadingResult) {
  if (result.lines_analysis) {
    const analysis = result.lines_analysis;
    return lineIds.map((id, index) => {
      const line = analysis[index];
      return {
        id, title: line?.line_name || lineNames[id][result.lang],
        observation: line?.visual_observation || '', meaning: line?.meaning || '',
      };
    });
  }
  const readable = getReadableLines(result);
  return lineIds.flatMap((id) => {
    const line = readable.find((entry) => entry.id === id);
    return line ? [{ id, title: line.title, observation: line.observation, meaning: line.interpretation || '' }] : [];
  });
}

export function getPalmGuidance(result: PalmReadingResult) {
  return result.guidance ?? getReadableLines(result)
    .flatMap((line) => line.guidance ? [{ topic: line.title, advice: line.guidance }] : []);
}

function textOnly(result: PalmReadingResult): PalmReadingResult {
  const { scanDetails, photoRotation, orientationDetected, ...report } = result;
  return { ...report, lines: report.lines.map(({ trace, ...line }) => line) };
}

const keyFor = (accountId: string) => `@shreeyantra/palm-report/${accountId}`;

export async function savePalmReport(accountId: string, report: PalmReadingResult) {
  await AsyncStorage.setItem(keyFor(accountId), JSON.stringify(textOnly(report)));
}

export async function loadPalmReport(accountId: string): Promise<PalmReadingResult | null> {
  const raw = await AsyncStorage.getItem(keyFor(accountId));
  if (!raw) return null;
  try {
    const report = JSON.parse(raw) as PalmReadingResult;
    return report?.status === 'complete' && ['hi', 'en'].includes(report.lang) && Array.isArray(report.lines)
      ? textOnly(report) : null;
  } catch {
    return null;
  }
}

export const removePalmReport = (accountId: string) => AsyncStorage.removeItem(keyFor(accountId));

export function sharePalmReportText(result: PalmReadingResult) {
  const hi = result.lang === 'hi';
  const blocks = getPalmSummaryBlocks(result);
  const summary = blocks.length ? undefined : getPalmSummary(result);
  const career = result.career_and_job;
  const marriage = result.marriage_and_love;
  const section = (heading: string, parts: (string | undefined)[]) =>
    parts.some(Boolean) ? [heading, ...parts.filter(Boolean)].join('\n') : undefined;
  return [
    hi ? 'श्री यंत्र ज्योतिष · मेरी हस्तरेखा रिपोर्ट' : 'Shree Yantra Astrology · My palm report',
    result.hand_summary?.title === summary ? '' : result.hand_summary?.title,
    result.header?.observation,
    result.header?.personality_overview,
    summary,
    ...blocks.map(({ heading, text }) => section(heading, [text])),
    career && section(hi ? 'करियर, नौकरी और भविष्य' : 'Career, work and the future',
      [career.current_potential, career.future_prediction, career.best_fields.join(' · ')]),
    marriage && section(hi ? 'शादी और वैवाहिक जीवन' : 'Marriage and relationships',
      [marriage.love_style, marriage.marriage_prediction]),
    ...getPalmLineTabs(result).filter((line) => line.observation || line.meaning)
      .map((line) => [line.title, line.observation, line.meaning].filter(Boolean).join('\n')),
    ...(result.detailed_predictions || []).map(c=>[c.title,c.observation,c.prediction].filter(Boolean).join("\n")),
    ...(!result.detailed_predictions && !career && !marriage ? (result.life_aspects || []).map(({ category, prediction }) => `${category}\n${prediction}`) : []),
    ...(result.simple_summary || []).map((point) => `• ${point}`),
    ...getPalmGuidance(result).map(({ topic, advice }) => `${topic}\n${advice}`),
    result.notice,
  ].filter(Boolean).join('\n\n');
}
