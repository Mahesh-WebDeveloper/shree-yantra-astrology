import React from 'react';
import { Image } from 'react-native';

const artwork = require('../../assets/images/shree-yantra-logo.png');

export function BrandLogo({ size }: { size: number }) {
  return <Image source={artwork} accessible={false} resizeMode="contain" fadeDuration={0}
    style={{ width: size, height: size, alignSelf: 'center' }} />;
}
