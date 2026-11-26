import React from 'react';
import { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { hindiChartGlyphs } from '../data/hindiChartGlyphs';
import { fonts } from '../theme/tokens';

type Point = readonly [x: number, y: number];
type Region = readonly Point[];

export const DIAMOND_HOUSES: Record<number, Region> = {
  1: [[100, 10], [145, 55], [100, 100], [55, 55]],
  2: [[10, 10], [100, 10], [55, 55]],
  3: [[10, 10], [55, 55], [10, 100]],
  4: [[10, 100], [55, 55], [100, 100], [55, 145]],
  5: [[10, 100], [55, 145], [10, 190]],
  6: [[10, 190], [55, 145], [100, 190]],
  7: [[100, 190], [55, 145], [100, 100], [145, 145]],
  8: [[100, 190], [145, 145], [190, 190]],
  9: [[190, 190], [145, 145], [190, 100]],
  10: [[190, 100], [145, 55], [100, 100], [145, 145]],
  11: [[190, 100], [145, 55], [190, 10]],
  12: [[190, 10], [145, 55], [100, 10]],
};

export function squareChartCell(x: number, y: number): Region {
  return [[x, y], [x + 45, y], [x + 45, y + 45], [x, y + 45]];
}

type ChartLabel = { text: string; color: string; onPress?: () => void; marked?: boolean };
type PositionedLabel = ChartLabel & { x: number; y: number; width: number };

const HEIGHT = 12;
const GAP = 1.5;
const INSET = 2.5;
const SCALES = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4];
const DENSE_SCALES = [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6, 0.5, 0.4];

function labelWidth(label: ChartLabel, isNumber: boolean, compact: boolean) {
  const glyph = hindiChartGlyphs[label.text];
  const width = glyph
    ? Math.max(compact ? 9.5 : 12, glyph.width + (compact ? 2.5 : 4))
    : isNumber ? 7 * label.text.length + 5 : compact ? 13 : 17;
  return width + (label.marked ? 7 : 0);
}

// The full row must fit within the polygon at both its top and bottom edges.
function rowBounds(region: Region, top: number, bottom: number) {
  const edgesAt = (y: number) => region.flatMap(([x1, y1], i) => {
    const [x2, y2] = region[(i + 1) % region.length];
    if (y1 === y2 || y < Math.min(y1, y2) || y > Math.max(y1, y2)) return [];
    return [x1 + ((x2 - x1) * (y - y1)) / (y2 - y1)];
  });
  const upper = edgesAt(top);
  const lower = edgesAt(bottom);
  return [Math.max(Math.min(...upper), Math.min(...lower)) + INSET,
    Math.min(Math.max(...upper), Math.max(...lower)) - INSET];
}

function placeLabels(region: Region, heading: ChartLabel, planets: ChartLabel[], numbered: boolean, compact: boolean) {
  const midY = region.reduce((sum, point) => sum + point[1], 0) / region.length;
  const topY = Math.min(...region.map((point) => point[1])) + INSET;
  const bottomY = Math.max(...region.map((point) => point[1])) - INSET;
  const labels = [heading, ...planets];
  const widths = labels.map((label, i) => labelWidth(label, i === 0 && numbered, compact));
  const lineHeight = compact ? 10 : HEIGHT;
  const labelGap = compact ? 1 : GAP;

  for (const scale of compact ? DENSE_SCALES : SCALES) {
    const height = lineHeight * scale;
    const gap = labelGap * scale;
    let best: { labels: PositionedLabel[]; score: number } | undefined;

    for (let start = topY; start + height <= bottomY; start += 0.5) {
      const placed: PositionedLabel[] = [];
      let index = 0;
      for (let top = start; index < labels.length && top + height <= bottomY; top += height + gap) {
        const [left, right] = rowBounds(region, top, top + height);
        let rowWidth = widths[index] * scale;
        if (rowWidth > right - left) break;

        let end = index + 1;
        // Keep the rashi number or sign on its own row, with planets directly below it.
        while (index > 0 && end < labels.length && rowWidth + gap + widths[end] * scale <= right - left) {
          rowWidth += gap + widths[end] * scale;
          end++;
        }

        let x = (left + right - rowWidth) / 2;
        for (; index < end; index++) {
          const width = widths[index] * scale;
          placed.push({ ...labels[index], x: x + width / 2, y: top + height / 2, width });
          x += width + gap;
        }
      }
      if (index < labels.length) continue;
      const lastY = placed[placed.length - 1].y;
      const score = Math.abs((placed[0].y + lastY) / 2 - midY) + (lastY - placed[0].y) * 0.2;
      if (!best || score < best.score) best = { labels: placed, score };
    }

    if (best) return { labels: best.labels, scale, height };
  }
  return { labels: [], scale: 1, height: lineHeight };
}

export function KundliChartLabels({ region, heading, planets, background, numbered = false, dense = false }: {
  region: Region;
  heading: ChartLabel;
  planets: ChartLabel[];
  background: string;
  numbered?: boolean;
  dense?: boolean;
}) {
  const { labels, scale, height } = placeLabels(region, heading, planets, numbered, dense && planets.length >= 4);

  return labels.map(({ text, color, onPress, marked, x, y, width }, index) => {
    const isNumber = numbered && index === 0;
    const glyph = hindiChartGlyphs[text];
    const textX = marked ? x - 3.5 * scale : x;
    return (
      <G key={index} onPress={onPress} accessible={!!onPress} accessibilityLabel={text}>
        <Rect x={x - width / 2} y={y - height / 2} width={width} height={height}
          rx={2.4 * scale} fill={index === 0 && !isNumber ? 'transparent' : background} />
        {glyph ? (
          <Path d={glyph.path} transform={`translate(${textX} ${y}) scale(${scale})`} fill={color} />
        ) : (
          <SvgText x={textX} y={y + (isNumber ? 3.5 : 3) * scale} textAnchor="middle"
            fontFamily={isNumber ? fonts.cinzelSemi : fonts.cinzel} fontWeight="700"
            fontSize={(isNumber ? 10.5 : 8.5) * scale} fill={color}>{text}</SvgText>
        )}
        {marked && <Path d="M0 -3H5V2Z" transform={`translate(${x + width / 2 - 7 * scale} ${y}) scale(${scale})`} fill={color} />}
      </G>
    );
  });
}
