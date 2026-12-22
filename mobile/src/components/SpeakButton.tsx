import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import * as Speech from 'expo-speech';
import { useTheme } from '../theme/ThemeProvider';
import { useLang } from '../i18n/LanguageProvider';
import { fonts } from '../theme/tokens';
import { hTap } from '../lib/haptics';

/* "Bolne wala jyotishi" — kisi bhi text ko zor se padh deta hai (Hindi/English TTS).
   Reusable: <SpeakButton text={answer} /> ya <SpeakButton text={[a, b, c]} />. */
const MAX = 3800; // Android TTS per-utterance safe limit

export function SpeakButton({ text, label, speedControl }: { speedControl?: boolean; text: string | string[]; label?: string }) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const [rate,setRate]=useState(1);
  const [speaking, setSpeaking] = useState(false);
  const ownsSpeech = useRef(false);

  const full = (Array.isArray(text) ? text.filter(Boolean).join('. ') : (text || '')).trim().slice(0, MAX);

  // A virtualized row can unmount while another row is speaking.
  useEffect(() => () => { if (ownsSpeech.current) Speech.stop(); }, []);

  const finish = () => {
    ownsSpeech.current = false;
    setSpeaking(false);
  };

  const toggle = () => {
    hTap();
    if (speaking) { Speech.stop(); finish(); return; }
    if (!full) return;
    ownsSpeech.current = true;
    setSpeaking(true);
    Speech.speak(full, {
      language: lang === 'hi' ? 'hi-IN' : 'en-IN',
      rate: rate * (lang === 'hi' ? 0.94 : 1.0),
      pitch: 1.0,
      onDone: finish,
      onStopped: finish,
      onError: finish,
    });
  };

  if (!full) return null;
  const txt = label || (lang === 'hi' ? (speaking ? 'रोकें' : 'सुनें') : (speaking ? 'Stop' : 'Listen'));
  const col = speaking ? theme.goldInk : theme.gold1;

  return (
    <>
    {speedControl && <Pressable accessibilityRole="button" accessibilityLabel={lang==='hi'?'पढ़ने की गति':'Reading speed'} onPress={()=>{
      if(speaking){void Speech.stop();finish()}
      setRate(r => r === 1 ? 1.25 : r === 1.25 ? 0.8 : 1);
    }} style={styles.speedButton}><Text style={[styles.speedLabel, {color:theme.goldText}]}>{rate}×</Text></Pressable>}
    <Pressable
      onPress={toggle}
      hitSlop={speedControl ? {top: 7, bottom: 7} : 8}
      style={({ pressed }) => [
        styles.btn,
        speedControl && styles.chatButton,
        speaking
          ? { backgroundColor: theme.gold1, borderColor: theme.gold1 }
          : { backgroundColor: theme.isDark ? 'rgba(233,184,80,0.12)' : 'rgba(176,115,22,0.10)', borderColor: theme.cardBorder },
        pressed && { opacity: 0.85 },
      ]}
    >
      {speaking ? (
        <Svg width={14} height={14} viewBox="0 0 24 24" fill={col}><Rect x={6} y={6} width={12} height={12} rx={2} /></Svg>
      ) : (
        <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={col} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M11 5L6 9H2v6h4l5 4V5z" fill={col} />
          <Path d="M15.5 8.5a5 5 0 010 7" /><Path d="M18.5 5.5a9 9 0 010 13" />
        </Svg>
      )}
      <Text style={[styles.label, speedControl && styles.chatLabel, { color: col }]}>{txt}</Text>
    </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  speedButton: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  speedLabel: { fontFamily: fonts.interSemi, fontSize: 14, lineHeight: 20, includeFontPadding: false },
  chatButton: { alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  chatLabel: { lineHeight: 20, includeFontPadding: false },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, alignSelf: 'flex-start' },
  label: { fontFamily: fonts.interSemi, fontSize: 12, letterSpacing: 0.3 },
});
