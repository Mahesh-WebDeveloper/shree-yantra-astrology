import React from 'react';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { lineIds, linePalette, type PalmLineId } from '../lib/palmReport';

const hand = 'M125 331 L118 294 C102 286 87 274 73 252 L32 237 C15 231 13 220 20 213 C26 205 38 206 50 211 L84 223 L77 102 C76 90 81 83 90 82 C100 81 105 87 108 98 L124 160 L128 44 C129 27 137 19 147 19 C160 19 166 27 166 43 L171 148 L180 58 C182 44 189 36 200 38 C213 40 217 48 217 62 L217 157 L233 103 C237 90 246 86 255 89 C266 92 270 100 267 114 L259 210 C259 244 260 267 240 293 L230 331 Z';

const curves: Record<PalmLineId, string> = {
  life: 'M87 211 C111 220 131 231 147 246 C163 261 169 283 152 302',
  head: 'M88 199 C133 204 173 212 208 225 C226 231 240 237 255 243',
  heart: 'M104 184 C155 184 209 189 259 200',
  fate: 'M174 292 C170 263 172 237 175 209 C177 185 173 167 170 153',
};

export function PalmReportDiagram({ side, active, variant }: {
  side: 'left' | 'right';
  active?: PalmLineId;
  variant?: 'guide' | 'gold';
}) {
  // With the palm facing the camera and fingers up, this base path is the left hand.
  const mirrored = side === 'right';
  return (
    <Svg width="100%" height="100%" viewBox="0 0 290 350" accessibilityElementsHidden>
      <Defs>
        <LinearGradient id="diagram-skin" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={variant ? '#745034' : '#eed0aa'} />
          <Stop offset="1" stopColor={variant ? '#21151a' : '#d8a57a'} />
        </LinearGradient>
      </Defs>
      <G transform={mirrored ? 'translate(290 0) scale(-1 1)' : undefined}>
        {variant && <Path d={hand} fill="none" stroke="#ffcf77" opacity={0.16} strokeWidth={9} />}
        <Path d={hand} fill={variant === 'guide' ? 'none' : 'url(#diagram-skin)'} stroke={variant ? '#ffd689' : '#a97a59'} strokeWidth={2} />
        {variant !== 'guide' && lineIds.map((id) => (
          <Path key={id} d={curves[id]} fill="none" stroke={active === id ? linePalette[id] : variant ? '#ffcf78' : '#986c52'}
            opacity={active === id ? 1 : 0.48} strokeWidth={active === id ? 5.5 : 1.9}
            strokeLinecap="round" strokeDasharray={id === 'fate' ? [4, 5] : undefined} />
        ))}
      </G>
    </Svg>
  );
}
