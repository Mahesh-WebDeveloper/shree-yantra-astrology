import React from 'react';
import { Image, Text } from 'react-native';

const photos: Record<string, number> = {
  Sun: require('../../assets/grahas/sun.png'),
  Moon: require('../../assets/grahas/moon.png'),
  Mercury: require('../../assets/grahas/mercury.png'),
  Venus: require('../../assets/grahas/venus.png'),
  Mars: require('../../assets/grahas/mars.png'),
  Jupiter: require('../../assets/grahas/jupiter.png'),
  Saturn: require('../../assets/grahas/saturn.png'),
};

const glyphNames: Record<string, string> = {
  '☉': 'Sun', '☽': 'Moon', '☿': 'Mercury', '♀': 'Venus', '♂': 'Mars',
  '♃': 'Jupiter', '♄': 'Saturn', '☊': 'Rahu', '☋': 'Ketu',
};

export function PlanetIcon({ planet, size = 32, color }: {
  planet: string; size?: number; color: string;
}) {
  const name = glyphNames[planet] ?? planet;
  const source = photos[name];
  if (source) {
    return <Image accessible={false} source={source} resizeMode="contain"
      style={{ width: size, height: size, flexShrink: 0 }} />;
  }
  const symbol = name === 'Rahu' ? '☊' : name === 'Ketu' ? '☋' : planet.length === 1 ? planet : '✦';
  return <Text accessible={false} style={{ color, fontSize: size * 0.7, textAlign: 'center', width: size }}>{symbol}</Text>;
}
