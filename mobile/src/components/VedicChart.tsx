import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Rect, Line } from 'react-native-svg';
import { DIAMOND_HOUSES, KundliChartLabels, squareChartCell } from './KundliChartLabels';
import { useTheme } from '../theme/ThemeProvider';
import { ApiPlanet } from '../lib/api';
import { ChartExplainModal } from './ChartExplainModal';
import { ExplainView, explainHouse, explainPlanet } from '../data/jyotish';

export type ChartStyle = 'north' | 'south' | 'east';
const SIGN = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const SIGN_ABBR = ['Ar', 'Ta', 'Ge', 'Cn', 'Le', 'Vi', 'Li', 'Sc', 'Sg', 'Cp', 'Aq', 'Pi'];
const SIGN_ABBR_HI = ['मे', 'वृ', 'मि', 'क', 'सिं', 'कन्', 'तु', 'वृश्', 'ध', 'मक', 'कुं', 'मी'];
const AB: Record<string, string> = { Sun: 'Su', Moon: 'Mo', Mars: 'Ma', Mercury: 'Me', Jupiter: 'Ju', Venus: 'Ve', Saturn: 'Sa', Rahu: 'Ra', Ketu: 'Ke' };
const AB_HI: Record<string, string> = { Sun: 'सू', Moon: 'चं', Mars: 'मं', Mercury: 'बु', Jupiter: 'गु', Venus: 'शु', Saturn: 'श', Rahu: 'रा', Ketu: 'के' };
const hnum = (h?: string) => { const m = String(h || '').match(/\d+/); return m ? Number(m[0]) : null; };
const planetAb = (p: string, hi: boolean) => (hi ? AB_HI[p] : AB[p]) || p.slice(0, 2);

// South-Indian fixed 4x4 sign cells
const SCELL: Record<number, [number, number]> = { 11: [0, 0], 0: [0, 1], 1: [0, 2], 2: [0, 3], 3: [1, 3], 4: [2, 3], 5: [3, 3], 6: [3, 2], 7: [3, 1], 8: [3, 0], 9: [2, 0], 10: [1, 0] };

export function VedicChart({ planets, ascendant, style, lang = 'en', size = 300, interactive = true }: {
  planets: ApiPlanet[]; ascendant?: string | null; style: ChartStyle; lang?: 'en' | 'hi'; size?: number; interactive?: boolean;
}) {
  const { theme } = useTheme();
  const [view, setView] = useState<ExplainView | null>(null);
  const stroke = theme.gold2;
  const numFill = theme.isDark ? '#e9b850' : theme.gold1;
  const chipBg = theme.isDark ? '#0c0c18' : '#ffffff';
  const pFill = theme.isDark ? '#f6d27a' : theme.goldText;
  const sFill = theme.isDark ? '#d6b05c' : theme.textSoft;
  const hi = lang === 'hi';
  const lagnaIdx = ascendant != null ? SIGN.indexOf(ascendant) : -1;

  const openHouse = interactive ? (h: number) => setView(explainHouse(planets, ascendant, h, lang)) : undefined;
  const openPlanet = interactive ? (p: string) => setView(explainPlanet(planets, ascendant, p, lang)) : undefined;
  const houseOfSignIdx = (si: number) => (lagnaIdx >= 0 ? ((si - lagnaIdx + 12) % 12) + 1 : si + 1);

  // group FULL planet names by house (north) and by sign-index (south/east)
  const byHouse: Record<number, string[]> = {};
  const bySign: Record<number, string[]> = {};
  (planets || []).forEach((p) => {
    if (!p.sign) return;
    const si = SIGN.indexOf(p.sign); if (si >= 0) (bySign[si] = bySign[si] || []).push(p.planet);
    const h = hnum(p.house); if (h) (byHouse[h] = byHouse[h] || []).push(p.planet);
  });

  const diamondLines = (
    <>
      <Rect x={10} y={10} width={180} height={180} stroke={stroke} strokeWidth={1.4} fill="none" />
      <Line x1={10} y1={10} x2={190} y2={190} stroke={stroke} strokeWidth={1} />
      <Line x1={190} y1={10} x2={10} y2={190} stroke={stroke} strokeWidth={1} />
      <Line x1={100} y1={10} x2={190} y2={100} stroke={stroke} strokeWidth={1} />
      <Line x1={190} y1={100} x2={100} y2={190} stroke={stroke} strokeWidth={1} />
      <Line x1={100} y1={190} x2={10} y2={100} stroke={stroke} strokeWidth={1} />
      <Line x1={10} y1={100} x2={100} y2={10} stroke={stroke} strokeWidth={1} />
    </>
  );

  const planetLabels = (names: string[]) => names.map((name) => ({
    text: planetAb(name, hi),
    color: pFill,
    onPress: openPlanet ? () => openPlanet(name) : undefined,
  }));

  const signHeading = (idx: number) => ({
    text: (hi ? SIGN_ABBR_HI : SIGN_ABBR)[idx],
    color: idx === lagnaIdx ? pFill : sFill,
    marked: idx === lagnaIdx,
    onPress: openHouse ? () => openHouse(houseOfSignIdx(idx)) : undefined,
  });

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Svg viewBox="0 0 200 200" width="100%" height="100%">
        {style === 'south' ? (
          <>
            <Rect x={10} y={10} width={180} height={180} stroke={stroke} strokeWidth={1.4} fill="none" />
            {[1, 2, 3].map((i) => <Line key={`v${i}`} x1={10 + i * 45} y1={10} x2={10 + i * 45} y2={190} stroke={stroke} strokeWidth={0.9} />)}
            {[1, 2, 3].map((i) => <Line key={`h${i}`} x1={10} y1={10 + i * 45} x2={190} y2={10 + i * 45} stroke={stroke} strokeWidth={0.9} />)}
            {Object.keys(SCELL).map((si) => {
              const idx = Number(si);
              const [r, c] = SCELL[idx];
              return (
                <KundliChartLabels
                  key={si}
                  region={squareChartCell(10 + c * 45, 10 + r * 45)}
                  heading={signHeading(idx)}
                  planets={planetLabels(bySign[idx] || [])}
                  background={chipBg}
                />
              );
            })}
          </>
        ) : (
          <>
            {diamondLines}
            {Object.entries(DIAMOND_HOUSES).map(([key, region]) => {
              const house = Number(key);
              const signIdx = house - 1;
              const east = style === 'east';
              const rashi = lagnaIdx >= 0 ? ((lagnaIdx + house - 1) % 12) + 1 : house;
              return (
                <KundliChartLabels
                  key={key}
                  region={region}
                  heading={east ? signHeading(signIdx) : {
                    text: String(rashi),
                    color: numFill,
                    onPress: openHouse ? () => openHouse(house) : undefined,
                  }}
                  planets={planetLabels((east ? bySign[signIdx] : byHouse[house]) || [])}
                  background={chipBg}
                  numbered={!east}
                />
              );
            })}
          </>
        )}
      </Svg>
      <ChartExplainModal view={view} lang={lang} onClose={() => setView(null)} />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { alignSelf: 'center' } });
