import React, { useState } from 'react';
import { Image, View, Pressable, Text, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Choice, Copy, InsightPanel, Row } from './InsightPanel';
import { useLang } from '../i18n/LanguageProvider';
import { bearings, rules } from '../lib/homePlanner';
import type { Bearing, Room, Brief } from '../lib/homePlanner';
import { describe, directions, roomLabel } from '../lib/homePlanDrawing';

type Kind = keyof typeof rules;
type Pin = { kind: Kind; x: number; y: number };
export function ExistingPlan() {
  const hi = useLang().lang === 'hi';
  const l = (a: string, h: string) => (hi ? h : a);
  const [pic, setPic] = useState<ImagePicker.ImagePickerAsset>();
  const [top, setTop] = useState<Bearing>('N');
  const [kind, setKind] = useState<Kind>('kitchen');
  const [pins, setPins] = useState<Pin[]>([]);
  const [bounds, setBounds] = useState({ width: 0, height: 0 });
  async function choose() {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (!r.canceled && r.assets[0]?.width && r.assets[0]?.height) {
        setPic(r.assets[0]);
        setPins([]);
        setTop('N');
      }
    } catch {
      Alert.alert(l('Could not load this image', 'फ़ोटो नहीं खुली'));
    }
  }
  if (!pic)
    return (
      <Choice label={l('Analyse an existing plan image', 'पुराने नक्शे की फ़ोटो जाँचें')} onPress={choose} />
    );
  const b: Brief = {
    width: pic.width,
    depth: pic.height,
    road: bearings[(bearings.indexOf(top) + 4) % 8],
    front: 0,
    rear: 0,
    left: 0,
    right: 0,
    beds: 1,
    baths: 1,
    parking: false,
    stairs: 'inside',
    study: false,
    puja: false,
    use: 'ground',
    upstairsBeds: 1,
  };
  function asRoom({ kind, x, y }: Pin): Room {
    return { kind, x: x * pic!.width, y: y * pic!.height, w: 0, h: 0, access: 'none' };
  }
  return (
    <InsightPanel title={l('Check your map', 'अपने नक्शे की जाँच')}>
      <Copy>
        {l(
          'Use an image cropped to the plot edges. Set the direction at the top, choose a room and tap its centre. Manual markers stay on this screen only.',
          'प्लॉट की सीमा तक कटी फ़ोटो लें। ऊपर की दिशा और कमरा चुनकर उसके बीच में टैप करें। चिह्न इसी स्क्रीन पर रहते हैं।',
        )}
      </Copy>
      <Row>
        {bearings.map((a) => (
          <Choice key={a} label={hi ? directions[a] : a} active={a === top} onPress={() => setTop(a)} />
        ))}
      </Row>
      <Row>
        {(Object.keys(rules) as Kind[]).map((k) => (
          <Choice
            key={k}
            label={roomLabel(b, asRoom({ kind: k, x: 0, y: 0 }), hi)}
            active={k === kind}
            onPress={() => setKind(k)}
          />
        ))}
      </Row>
      <View style={{ width: '100%', aspectRatio: pic.width / pic.height, backgroundColor: '#fff' }}>
        <Image source={{ uri: pic.uri }} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
        <Pressable
          style={{ position: 'absolute', inset: 0 }}
          onLayout={(e) => setBounds(e.nativeEvent.layout)}
          onPress={(e) => {
            const { locationX, locationY } = e.nativeEvent;
            const { width: w, height: h } = bounds;
            if (w && h && locationX >= 0 && locationY >= 0 && locationX <= w && locationY <= h)
              setPins((old) => [...old, { kind, x: locationX / w, y: locationY / h }]);
          }}
        >
          <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
            {[1 / 3, 2 / 3].map((v) => (
              <React.Fragment key={v}>
                <View
                  style={{
                    position: 'absolute',
                    width: 1,
                    height: '100%',
                    left: `${100 * v}%`,
                    backgroundColor: '#15726588',
                  }}
                />
                <View
                  style={{
                    position: 'absolute',
                    height: 1,
                    width: '100%',
                    top: `${100 * v}%`,
                    backgroundColor: '#15726588',
                  }}
                />
              </React.Fragment>
            ))}
            {pins.map((p, i) => (
              <Text
                key={i}
                style={{
                  position: 'absolute',
                  left: `${p.x * 100}%`,
                  top: `${p.y * 100}%`,
                  marginLeft: -11,
                  marginTop: -11,
                  color: 'white',
                  backgroundColor: '#9f410b',
                  textAlign: 'center',
                  borderRadius: 11,
                  width: 22,
                  lineHeight: 22,
                }}
              >
                {i + 1}
              </Text>
            ))}
          </View>
        </Pressable>
      </View>
      <Row>
        <Choice
          label={l('Undo pin', 'चिह्न हटाएँ')}
          disabled={!pins.length}
          onPress={() => setPins(pins.slice(0, -1))}
        />
        <Choice label={l('Replace', 'फ़ोटो बदलें')} onPress={choose} />
        <Choice
          label={l('Close', 'बंद करें')}
          onPress={() => {
            setPic(undefined);
            setPins([]);
          }}
        />
      </Row>
      {pins.map((pin, i) => (
        <Copy key={i}>
          {i + 1}. {roomLabel(b, asRoom(pin), hi)} · {describe(b, asRoom(pin), hi)}
        </Copy>
      ))}
    </InsightPanel>
  );
}
