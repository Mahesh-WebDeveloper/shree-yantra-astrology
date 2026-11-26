import React from 'react';
import Svg, { Path, Circle, Rect, Polygon, Line } from 'react-native-svg';

export interface IconProps {
  color: string;
  size?: number;
  /** subtle fill behind line icons when active (matches web fill-opacity) */
  fillOpacity?: number;
}

const base = (size = 24) => ({ width: size, height: size, viewBox: '0 0 24 24' });

export const HomeIcon = ({ color, size, fillOpacity = 0 }: IconProps) => (
  <Svg {...base(size)} fill="none" stroke={color} strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M4 10.1 10.8 4a1.8 1.8 0 0 1 2.4 0l6.8 6.1v8.2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"
      fill={color} fillOpacity={fillOpacity} />
    <Path d="M9.5 20.3v-5.1a1.4 1.4 0 0 1 1.4-1.4h2.2a1.4 1.4 0 0 1 1.4 1.4v5.1" />
  </Svg>
);

export const ChoghadiyaIcon = ({ color, size, fillOpacity = 0.12 }: IconProps) => (
  <Svg {...base(size)} fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    <Circle cx={12} cy={12} r={8.3} fill={color} fillOpacity={fillOpacity} />
    <Path d="M12 7.4v4.9l3 1.9M12 3.7v1M20.3 12h-1M12 20.3v-1M3.7 12h1" />
  </Svg>
);

export const KundliIcon = ({ color, size, fillOpacity = 0 }: IconProps) => (
  <Svg {...base(size)} fill="none" stroke={color} strokeWidth={1.45} strokeLinecap="round" strokeLinejoin="round">
    <Rect x={3.4} y={3.4} width={17.2} height={17.2} rx={2} fill={color} fillOpacity={fillOpacity} />
    <Path d="m12 3.4 8.6 8.6-8.6 8.6L3.4 12zM4.3 4.3l15.4 15.4m0-15.4L4.3 19.7" />
  </Svg>
);

export const LibraryIcon = ({ color, size, fillOpacity = 0.12 }: IconProps) => (
  <Svg {...base(size)} fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    <Path
      d="M12 5.8C9.7 4 6.5 3.7 3.6 4.8v13.5c3-1.1 5.9-.7 8.4 1 2.5-1.7 5.4-2.1 8.4-1V4.8C17.5 3.7 14.3 4 12 5.8z"
      fill={color}
      fillOpacity={fillOpacity}
    />
    <Path d="M12 5.8v13.5M6.7 8.3c1-.1 1.8.1 2.6.5m8-.5c-1-.1-1.8.1-2.6.5M6.7 11.5c1-.1 1.8.1 2.6.5m8-.5c-1-.1-1.8.1-2.6.5" />
  </Svg>
);

export const ProfileIcon = ({ color, size, fillOpacity = 0 }: IconProps) => (
  <Svg {...base(size)} fill="none" stroke={color} strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round">
    <Circle cx={12} cy={7.5} r={3.6} fill={color} fillOpacity={fillOpacity} />
    <Path d="M4.7 19.6a7.5 7.5 0 0 1 14.6 0H4.7z" fill={color} fillOpacity={fillOpacity} />
  </Svg>
);

export const StarIcon = ({ color, size }: IconProps) => (
  <Svg {...base(size)} fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
    <Polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </Svg>
);

export const BellIcon = ({ color, size }: IconProps) => (
  <Svg {...base(size)} fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
    <Path d="M13.7 21a2 2 0 0 1-3.4 0" />
  </Svg>
);

export const MenuIcon = ({ color, size }: IconProps) => (
  <Svg {...base(size)} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <Line x1={4.5} y1={7} x2={19.5} y2={7} />
    <Line x1={4.5} y1={12} x2={16.5} y2={12} />
    <Line x1={4.5} y1={17} x2={19.5} y2={17} />
  </Svg>
);

/** Sri-Yantra style brand emblem used in the header / brand stack. */
export const BrandEmblem = ({ color, size = 34 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth={1.2} strokeLinejoin="round">
    <Circle cx={24} cy={24} r={21} opacity={0.55} />
    <Polygon points="24 7 38 32 10 32" />
    <Polygon points="24 41 10 16 38 16" />
    <Circle cx={24} cy={24} r={3.4} fill={color} opacity={0.85} />
  </Svg>
);
