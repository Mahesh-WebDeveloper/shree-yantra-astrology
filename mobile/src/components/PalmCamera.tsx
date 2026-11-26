import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, type CameraCapturedPicture } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { PalmReportDiagram } from './PalmReportDiagram';
import { fonts } from '../theme/tokens';

const lightModes = [
  { id: 'off', hi: 'बंद', en: 'Off' },
  { id: 'auto', hi: 'ऑटो', en: 'Auto' },
  { id: 'on', hi: 'फ्लैश', en: 'Flash' },
  { id: 'torch', hi: 'टॉर्च', en: 'Torch' },
] as const;

const paths = {
  close: 'M5 5l14 14M19 5 5 19', gallery: 'M3 4h18v16H3z M4 18l6-7 4 4 3-3 4 5 M15 8h1',
  flip: 'M3 10a9 9 0 0 1 16-4l2 3m0-5v5h-5 M21 14a9 9 0 0 1-16 4l-2-3m0 5v-5h5',
  off: 'M13 2 5 13h6l-1 8 8-12h-5 M3 3l18 18', auto: 'M11 2 3 14h6l-1 8 9-13h-6z M16 20l3-7 3 7m-5-2h4',
  on: 'M14 2 4 14h7l-1 8L21 9h-8z', torch: 'M6 3h12l-3 6v11H9V9z M7 6h10',
  camera: 'M3 7h5l2-3h4l2 3h5v13H3z M15 13a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
};
function CameraButton({ icon, label, disabled, onPress }: { icon: keyof typeof paths; label: string; disabled: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={[styles.close, disabled && styles.disabled]}>
    <Svg width={23} height={23} viewBox="0 0 24 24"><Path d={paths[icon]} stroke="#ffdc93" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
  </Pressable>;
}
interface Props {
  onGallery: () => void;
  lang: 'hi' | 'en';
  hand: 'left' | 'right';
  onClose: () => void;
  onCapture: (photo: CameraCapturedPicture) => void;
  onFallback: () => void;
  onDiscard: (uri: string) => void;
}

export function PalmCamera({ lang, hand, onGallery, onClose, onCapture, onFallback, onDiscard }: Props) {
  const camera = useRef<CameraView>(null);
  const mounted = useRef(true);
  const inFlight = useRef(false);
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [ready, setReady] = useState(false);
  const [taking, setTaking] = useState(false);
  const [light, setLight] = useState<(typeof lightModes)[number]['id']>('off');
  const [error, setError] = useState<'mount' | 'capture' | null>(null);
  const text = (hi: string, en: string) => lang === 'hi' ? hi : en;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function capture() {
    if (!ready || !camera.current || inFlight.current) return;
    inFlight.current = true;
    setTaking(true);
    setError(null);
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.94, exif: false });
      if (!mounted.current) { onDiscard(photo.uri); return; }
      onCapture(photo);
    } catch {
      if (mounted.current) setError('capture');
    } finally {
      inFlight.current = false;
      if (mounted.current) setTaking(false);
    }
  }

  const close = () => { if (!inFlight.current) onClose(); };
  return (
    <Modal visible onRequestClose={close}>
      <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            {hand === 'left' ? text('बाईं हथेली की फोटो', 'Photo of your left palm') : text('दाईं हथेली की फोटो', 'Photo of your right palm')}
          </Text>
          <CameraButton icon="close" label={text('बंद करें', 'Close')} onPress={close} disabled={taking} />
        </View>
        <View style={styles.live}>
          {!error || error === 'capture' ? (
            <>
              <CameraView ref={camera} style={StyleSheet.absoluteFill} facing={facing} mirror={false} mode="picture" ratio="4:3"
                flash={light === 'torch' ? 'off' : light} enableTorch={light === 'torch'}
                onCameraReady={() => setReady(true)} onMountError={() => { setReady(false); setError('mount'); }} />
              <View style={styles.target} pointerEvents="none">
                <PalmReportDiagram side={hand} variant="guide" />
              </View>
              {!ready && <ActivityIndicator color="#ffdfa0" style={styles.loader} />}
            </>
          ) : (
            <View style={styles.unavailable}>
              <Text accessibilityRole="alert" style={styles.help}>{text('ऐप का कैमरा अभी नहीं खुला।', 'The in-app camera could not open.')}</Text>
              <CameraButton icon="camera" label={text('फोन का कैमरा खोलें', 'Open phone camera')} disabled={false} onPress={onFallback} />
            </View>
          )}
        </View>
        <View style={styles.bottom}>
          <Text style={styles.help}>{text('फोन ठीक ऊपर रखें। उँगलियों के सिरे, अँगूठा और कलाई फ्रेम में रखें।',
            'Hold the phone directly above. Keep your fingertips, thumb and wrist in the frame.')}</Text>
          {error === 'capture' && (
            <Text accessibilityRole="alert" style={styles.help}>{text('फोटो लेते समय फोन स्थिर रखें और फिर कोशिश करें।', 'Hold the phone steady and try again.')}</Text>
          )}
          {error !== 'mount' && (
            <>
              <View style={styles.tools}>
                <CameraButton icon="gallery" label={text('गैलरी खोलें', 'Open gallery')} disabled={taking} onPress={onGallery} />
                <CameraButton icon={light} label={text('लाइट बदलें', 'Change flash') + ' · ' + lightModes.find(mode => mode.id === light)![lang]}
                  disabled={!ready || taking || facing === 'front'} onPress={() => setLight(lightModes[(lightModes.findIndex(mode => mode.id === light) + 1) % lightModes.length].id)} />
                <CameraButton icon="flip" label={text('कैमरा बदलें', 'Switch camera')} disabled={taking}
                  onPress={() => { setReady(false); setLight('off'); setFacing(facing === 'back' ? 'front' : 'back'); }} />
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={text('फोटो लें', 'Take photo')} disabled={!ready || taking}
                accessibilityState={{ disabled: !ready || taking, busy: taking }} onPress={() => void capture()}
                style={[styles.shutter, (!ready || taking) && styles.disabled]}>
                {taking ? <ActivityIndicator color="#311a1c" /> : <View style={styles.shutterCenter} />}
              </Pressable>
            </>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#160f17' },
  header: { minHeight: 59, flexDirection: 'row', gap: 9, alignItems: 'center', paddingHorizontal: 14 },
  title: { flex: 1, fontFamily: fonts.devanagariBold, fontSize: 18, color: '#fbe8c8' },
  close: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: '#927456' },
  buttonText: { color: '#ffe4ae', fontFamily: fonts.devanagari, fontSize: 13 },
  live: { backgroundColor: '#080707', flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  target: { width: '83%', height: '84%', maxWidth: 390 },
  loader: { position: 'absolute' },
  unavailable: { alignItems: 'center', gap: 12, padding: 15 },
  bottom: { padding: 12, alignItems: 'center', gap: 10 },
  help: { color: '#e7d5bc', fontSize: 13, lineHeight: 20, textAlign: 'center', maxWidth: 365 },
  tools: { flexDirection: 'row', justifyContent: 'center', gap: 14 },
  lightModes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 5 },
  lightOption: { minHeight: 44, minWidth: 62, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8, borderRadius: 20, borderWidth: 1, borderColor: '#715440' },
  lightSelected: { backgroundColor: '#f0ce89', borderColor: '#f0ce89' },
  lightText: { color: '#f7ddae', fontFamily: fonts.devanagari, fontSize: 13 },
  lightTextSelected: { color: '#332016', fontFamily: fonts.devanagariBold },
  shutter: { width: 59, height: 59, borderRadius: 30, borderWidth: 2, borderColor: '#f4d9a2', backgroundColor: '#e6b86e', alignItems: 'center', justifyContent: 'center' },
  shutterCenter: { width: 45, height: 45, borderRadius: 23, borderWidth: 1, borderColor: '#3f281e', backgroundColor: '#fce2ad' },
  disabled: { opacity: 0.48 },
});
