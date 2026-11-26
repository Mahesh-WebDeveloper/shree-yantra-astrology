import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, StyleSheet, Text, View, type ScrollView, useWindowDimensions } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { Page } from '../components/Page';
import { PalmCamera } from '../components/PalmCamera';
import { PalmCaptureGuide } from '../components/PalmCaptureGuide';
import { PalmReport } from '../components/PalmReport';
import { PalmScanPreview, type ScanPhoto } from '../components/PalmScanPreview';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';
import { useLang } from '../i18n/LanguageProvider';
import { getPalmAvailability, readPalmPhoto, PalmReadingResult, PalmAvailability } from '../lib/api';
import { useCurrentUser } from '../lib/auth';
import { loadPalmReport, removePalmReport, savePalmReport } from '../lib/palmReport';

type Lang = 'en' | 'hi';
type Hand = 'left' | 'right';
type PalmPhoto = { uri: string; mimeType: 'image/jpeg'; consentVersion: string; width: number; height: number };
const PALM_PROVIDERS: Record<PalmAvailability['provider'], { consent: string; name: string }> = {
  openai: { consent: 'palm-openai-v1', name: 'OpenAI' },
  gemini: { consent: 'palm-gemini-v1', name: 'Google Gemini' },
  groq: { consent: 'palm-groq-v1', name: 'Groq' },
};

function removeScan(uri?: string) {
  if (!uri) return;
  try { new File(uri).delete(); } catch { /* Temporary cache may already have been cleared. */ }
}

type PhotoInput = Pick<ImagePicker.ImagePickerAsset, 'uri' | 'width' | 'height'>;

async function preparePalmPhoto(asset: PhotoInput, maxBytes: number, consentVersion: string): Promise<PalmPhoto> {
  if (asset.width > 0 && asset.height > 0 && Math.min(asset.width, asset.height) < 400) throw new Error('image too small');
  const context = ImageManipulator.manipulate(asset.uri);
  try {
    if (Math.max(asset.width, asset.height) > 1600) {
      context.resize(asset.width >= asset.height ? { width: 1600, height: null } : { width: null, height: 1600 });
    }
    const image = await context.renderAsync();
    try {
      const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
      const size = new File(saved.uri).size;
      if (size > maxBytes || Math.min(saved.width, saved.height) < 400) {
        removeScan(saved.uri);
        throw new Error('image out of limits');
      }
      return { uri: saved.uri, mimeType: 'image/jpeg', consentVersion, width: saved.width, height: saved.height };
    } finally { image.release(); }
  } finally { context.release(); }
}

async function rotatePhoto(photo: ScanPhoto, degrees: number): Promise<ScanPhoto> {
  const context = ImageManipulator.manipulate(photo.uri);
  try {
    context.rotate(degrees);
    const image = await context.renderAsync();
    try {
      const { uri, width, height } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.93 });
      return { uri, width, height };
    } finally { image.release(); }
  } finally { context.release(); }
}
const WORDS = {
  "title": {
    "en": "Palm Reading",
    "hi": "हस्तरेखा"
  },
  "heading": {
    "en": "Discover your palm",
    "hi": "अपनी हथेली जानें"
  },
  "hint": {
    "en": "Open your hand. Keep the palm clear.",
    "hi": "हाथ खोलें। हथेली साफ दिखाएँ।"
  },
  "readyHint": {
    "en": "Tap the scanner or choose a photo below",
    "hi": "स्कैनर छुएँ या नीचे से फोटो चुनें"
  },
  "chooseHand": {
    "en": "1  Choose your hand",
    "hi": "1  अपना हाथ चुनें"
  },
  "left": {
    "en": "Left hand",
    "hi": "बायाँ हाथ"
  },
  "right": {
    "en": "Right hand",
    "hi": "दायाँ हाथ"
  },
  "choosePhoto": {
    "en": "2  Add a palm photo",
    "hi": "2  हथेली की फोटो दें"
  },
  "camera": {
    "en": "Take photo",
    "hi": "फोटो लें"
  },
  "gallery": {
    "en": "Gallery",
    "hi": "गैलरी"
  },
  "photoReady": {
    "en": "Photo ready",
    "hi": "फोटो तैयार है"
  },
  "scanning": {
    "en": "Examining your photo…",
    "hi": "आपकी हथेली देख रहे हैं…"
  },
  "openPhoto": { "en": "View full palm photo", "hi": "हथेली की पूरी फोटो देखें" },
  "closePhoto": { "en": "Close", "hi": "बंद करें" },
  "rotatePhoto": { "en": "Rotate photo", "hi": "फोटो घुमाएँ" },
  "uploadAgain": { "en": "Upload another photo", "hi": "दूसरी फोटो चुनें" },
  "waiting": {
    "en": "Please wait a moment",
    "hi": "थोड़ा इंतज़ार करें"
  },
  "retake": {
    "en": "Try another photo",
    "hi": "एक और फोटो लें"
  },
  "retakePhoto": {
    "en": "Retry",
    "hi": "फिर से फोटो लें"
  },
  "photoHelp": {
    "en": "How to take your photo",
    "hi": "फोटो कैसे लें?"
  },
  "tryAgain": {
    "en": "Try again",
    "hi": "फिर कोशिश करें"
  },
  "clear": {
    "en": "Start over",
    "hi": "फिर से शुरू करें"
  },
  "cancel": {
    "en": "Cancel",
    "hi": "रद्द करें"
  },
  "unavailable": {
    "en": "Palm reading is unavailable right now.",
    "hi": "हस्तरेखा अभी उपलब्ध नहीं है।"
  },
  "dobRequired": {
    "en": "Add your date of birth in your profile to use palm reading.",
    "hi": "हस्तरेखा देखने के लिए अपनी प्रोफ़ाइल में जन्मतिथि दर्ज करें।"
  },
  "adultsOnly": {
    "en": "Palm reading is available from age 18.",
    "hi": "हस्तरेखा सुविधा 18 साल या उससे अधिक उम्र के लोगों के लिए है।"
  },
  "permission": {
    "en": "Allow camera access in Settings, or choose a photo from Gallery.",
    "hi": "सेटिंग में कैमरे की अनुमति दें, या गैलरी से फोटो चुनें।"
  },
  "settings": {
    "en": "Open Settings",
    "hi": "सेटिंग खोलें"
  },
  "imageError": {
    "en": "Use a clear photo, at least 400 × 400 pixels and under 5 MB.",
    "hi": "साफ फोटो चुनें, कम से कम 400 × 400 पिक्सल और 5 MB से कम।"
  },
  "consentUpdate": {
    "en": "Please update the app and review photo consent.",
    "hi": "ऐप अपडेट करें और फोटो की सहमति दोबारा पढ़ें।"
  },
  "rate": {
    "en": "Too many requests. Please try again later.",
    "hi": "कुछ देर बाद फिर कोशिश करें।"
  },
  "failed": {
    "en": "Could not read this photo. Please try again.",
    "hi": "यह फोटो पढ़ नहीं पाए। फिर कोशिश करें।"
  }
};

function PalmArt({ side, color }: { side: Hand; color: string }) {
  return <Svg width="100%" height="100%" viewBox="0 0 87 153" fill="none">
    <G transform={side === 'right' ? 'translate(87 0) scale(-1 1)' : undefined} stroke={color} strokeWidth={1.85} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M30 84V43c0-6 9-6 9 0v27-44c0-7 10-7 10 0v44-51c0-7 10-7 10 0v51-46c0-7 10-7 10 0v47-35c0-7 10-7 10 0v54c0 13-3 19-7 26l-2 24H36l-4-27c-5-5-10-13-15-26L8 69c-3-7 6-11 10-5l12 20Z" />
      <Path opacity={0.68} d="M31 84c12-7 26-8 44-3M35 97c12-9 27-10 39-5M37 111c12-4 22-4 31-1" />
    </G>
  </Svg>;
}

function PhotoIcon({ kind, color }: { kind: 'camera' | 'gallery'; color: string }) {
  return <Svg width={32} height={32} viewBox="0 0 32 32" fill="none">
    {kind === 'camera' ? <>
      <Path d="M5 10h5l2-3h8l2 3h5v17H5V10Z" stroke={color} strokeWidth={2.1} strokeLinejoin="round" />
      <Circle cx={16} cy={18} r={5} stroke={color} strokeWidth={2.1} />
      <Circle cx={24} cy={13} r={1.2} fill={color} />
    </> : <>
      <Rect x={4} y={5} width={24} height={22} rx={3} stroke={color} strokeWidth={2.1} />
      <Circle cx={11} cy={12} r={2.1} stroke={color} strokeWidth={1.8} />
      <Path d="m5 23 7-7 5 5 4-4 6 6" stroke={color} strokeWidth={2.1} strokeLinejoin="round" />
    </>}
  </Svg>;
}

export function PalmReadingScreen({ navigation }: any) {
  const { theme } = useTheme();
  const accountId = useCurrentUser()?.id;
  const { lang } = useLang();
  const reduceMotion = useReducedMotion();
  const { height: windowHeight, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const l: Lang = lang === 'hi' ? 'hi' : 'en';
  const t = (key: keyof typeof WORDS) => WORDS[key][l];
  const compact = windowHeight < 700;
  const tight = windowHeight < 600;
  const [hand, setHand] = useState<Hand>('right');
  const [photo, setPhoto] = useState<PalmPhoto | null>(null);
  const [preview, setPreview] = useState<ScanPhoto | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [availability, setAvailability] = useState<PalmAvailability | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [canceled, setCanceled] = useState(false);
  const [picking, setPicking] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<PalmReadingResult | null>(null);
  const [showCaptureGuide, setShowCaptureGuide] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<PalmAvailability | null>(null);
  const [stored, setStored] = useState<{ owner: string; report: PalmReadingResult } | null>(null);
  const [scannerFrame, setScannerFrame] = useState({ width: 0, height: 220 });
  const [viewerFrame, setViewerFrame] = useState({ width: 0, height: 0 });
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const [photoInfo,setPhotoInfo]=useState(false);
  const consented = useRef<string | null>(null);
  const firstPhoto = useRef<PalmPhoto | undefined>(undefined);
  const scanUri = useRef<string | undefined>(undefined);
  const previewUri = useRef<string | undefined>(undefined);
  const pickerLock = useRef(false);
  const scrollRef = useRef<ScrollView>(null);
  const guidedRetake = useRef<PalmReadingResult | null>(null);

  const refresh = () => {
    setChecking(true);
    void getPalmAvailability().then((value) => { if (mounted.current) setAvailability(value); })
      .catch(() => { if (mounted.current) setAvailability(null); })
      .finally(() => { if (mounted.current) setChecking(false); });
  };
  useEffect(() => {
    mounted.current = true;
    refresh();
    return () => { mounted.current = false; request.current?.abort(); removeScan(scanUri.current); removeScan(firstPhoto.current?.uri); removeScan(previewUri.current); };
  }, []);
  useEffect(() => {
    request.current?.abort(); request.current = null; setBusy(false); setResult(null); setError('');
  }, [l]);
  useEffect(() => {
    if (!accountId) return;
    let current = true;
    void loadPalmReport(accountId).then((saved) => {
      if (current) setStored(saved ? { owner: accountId, report: saved } : null);
    }).catch(() => {});
    return () => { current = false; };
  }, [accountId]);

  const provider = availability && PALM_PROVIDERS[availability.provider];
  const eligible = availability?.available === true && !!provider && provider.consent === availability.consentVersion;
  const pick = (camera: boolean) => {
    if (!eligible || !availability || !provider || pickerLock.current || request.current || cameraStatus) return;
    consented.current = availability.consentVersion;
    void choosePhoto(camera, availability);
  };
  const submitPhoto = async (asset: PhotoInput, status: PalmAvailability) => {
    const selectedPhoto = await preparePalmPhoto(asset, status.maxBytes, status.consentVersion);
    if (!mounted.current) { removeScan(selectedPhoto.uri); return; }
    if (result?.needs_second_photo && photo) {
      removeScan(firstPhoto.current?.uri);
      firstPhoto.current = photo;
    } else {
      removeScan(scanUri.current);
      removeScan(firstPhoto.current?.uri);
      firstPhoto.current = undefined;
    }
    scanUri.current = selectedPhoto.uri;
    setPhoto(selectedPhoto); setResult(null); setCanceled(false);
    await read(selectedPhoto);
  };
  const finishCapture = async (asset: PhotoInput, status: PalmAvailability) => {
    setCameraStatus(null);
    if (pickerLock.current) { removeScan(asset.uri); return; }
    pickerLock.current = true; setPicking(true); setError('');
    try { await submitPhoto(asset, status); }
    catch { if (mounted.current) setError(t('imageError')); }
    finally {
      removeScan(asset.uri);
      pickerLock.current = false;
      if (mounted.current) setPicking(false);
    }
  };
  const choosePhoto = async (camera: boolean, status: PalmAvailability, useSystemCamera = false) => {
    if (pickerLock.current || request.current) return;
    pickerLock.current = true; setPicking(true); setError(''); setPermissionDenied(false);
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) { setPermissionDenied(true); setError(t('permission')); return; }
        if (!useSystemCamera) {
          if (mounted.current) setCameraStatus(status);
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: false, quality: 0.9, exif: false, base64: false };
      const selection = camera
        ? await ImagePicker.launchCameraAsync({ ...options, cameraType: ImagePicker.CameraType.back })
        : await ImagePicker.launchImageLibraryAsync(options);
      if (!mounted.current || selection.canceled) return;
      try { await submitPhoto(selection.assets[0], status); }
      finally { if (useSystemCamera) removeScan(selection.assets[0].uri); }
    } catch { if (mounted.current) setError(t('imageError')); }
    finally { pickerLock.current = false; if (mounted.current) setPicking(false); }
  };
  const read = async (selectedPhoto: PalmPhoto) => {
    if (!eligible || request.current || consented.current !== selectedPhoto.consentVersion || availability.consentVersion !== selectedPhoto.consentVersion) return;
    const ctrl = new AbortController(); request.current = ctrl;
    setBusy(true); setCanceled(false); setError(''); setResult(null); resetPreview();
    try {
      const value = await readPalmPhoto({ ...selectedPhoto, firstPhoto: firstPhoto.current, hand, lang: l }, ctrl.signal);
      if (!mounted.current || request.current !== ctrl || ctrl.signal.aborted) return;
      const rotation = value.photoRotation || 0;
      let corrected: ScanPhoto | null = null;
      if (Number.isInteger(rotation) && Math.abs(rotation) <= 180 && rotation !== 0) {
        try { corrected = await rotatePhoto(selectedPhoto, rotation); } catch { /* Keep the original photo. */ }
      }
      if (!mounted.current || request.current !== ctrl || ctrl.signal.aborted) {
        removeScan(corrected?.uri);
        return;
      }
      if (corrected) { previewUri.current = corrected.uri; setPreview(corrected); }
      removeScan(firstPhoto.current?.uri); firstPhoto.current = undefined;
      setResult(value);
    } catch (err: any) {
      if (mounted.current && request.current === ctrl && !ctrl.signal.aborted) {
        const key = ['PALM_INVALID_IMAGE', 'PALM_IMAGE_SMALL'].includes(err.code) ? 'imageError'
          : ['PALM_UNAVAILABLE', 'PALM_QUOTA_EXCEEDED'].includes(err.code) ? 'unavailable'
          : err.code === 'PALM_DOB_REQUIRED' ? 'dobRequired'
          : err.code === 'PALM_ADULTS_ONLY' ? 'adultsOnly'
          : err.code === 'PALM_CONSENT_UPDATE_REQUIRED' ? 'consentUpdate'
          : ['PALM_RATE_LIMIT', 'PALM_BUSY'].includes(err.code) ? 'rate' : 'failed';
        if (err.code === 'PALM_CONSENT_UPDATE_REQUIRED') { consented.current = null; refresh(); }
        setError(err.status === 401 || err.status === 402 ? err.message : t(key));
      }
    } finally {
      if (mounted.current && request.current === ctrl) { request.current = null; setBusy(false); }
    }
  };
  const resetPreview = () => {
    removeScan(previewUri.current); previewUri.current = undefined;
    setPreview(null); setViewerOpen(false);
  };
  const clear = () => {
    request.current?.abort(); request.current = null;
    removeScan(firstPhoto.current?.uri); firstPhoto.current = undefined;
    removeScan(scanUri.current); scanUri.current = undefined; resetPreview();
    setShowCaptureGuide(false);
    setCameraStatus(null);
    setBusy(false); setPhoto(null); setResult(null); setError(''); setCanceled(false); setPermissionDenied(false);
  };
  const cancel = () => { request.current?.abort(); request.current = null; setBusy(false); setCanceled(true); };
  const inspect = () => setViewerOpen(true);
  const rotatePreview = async () => {
    if (!photo || busy || rotating) return;
    setRotating(true);
    try {
      const rotated = await rotatePhoto(preview || photo, 90);
      if (!mounted.current || scanUri.current !== photo.uri) { removeScan(rotated.uri); return; }
      removeScan(previewUri.current); previewUri.current = rotated.uri;
      setPreview(rotated);
    } catch {
      // Keep the currently viewable photo.
    } finally {
      if (mounted.current) setRotating(false);
    }
  };

  const artHeight = Math.min(220, Math.max(60, scannerFrame.height - 68));
  const artWidth = artHeight * 0.74;
  const scrollable = !!result || showCaptureGuide || !!error || permissionDenied || (!checking && !eligible) || fontScale > 1.25;
  const [scanStep, setScanStep] = useState(0);
  useEffect(() => {
    setScanStep(0);
    if (!busy) return;
    const timer = setInterval(() => setScanStep(step => (step + 1) % 3), 3500);
    return () => clearInterval(timer);
  }, [busy]);
  const scanMessages = l === 'hi' ? ['आपकी हथेली की फोटो देख रहे हैं…', 'हस्तरेखा परंपरा के संकेत समझ रहे हैं…', 'आपकी व्यक्तिगत रिपोर्ट तैयार हो रही है…']
    : ['Checking your palm photo?', 'Interpreting traditional palm signs?', 'Preparing your personal reading?'];
  const status = busy ? t('scanning') : photo ? t('photoReady') : t('readyHint');
  const disabled = !eligible || busy || picking;
  const visiblePhoto = preview || photo;
  const retake = result && (result.status === 'retake' || result.is_valid_palm === false) ? result : null;
  const saved = stored?.owner === accountId ? stored?.report : null;
  const viewer = (
      <Modal visible={viewerOpen && !!visiblePhoto} transparent={false} animationType={reduceMotion ? 'none' : 'fade'}
        onRequestClose={() => setViewerOpen(false)}>
        <View style={[styles.viewer, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.viewerBar}>
            <Text style={styles.viewerTitle}>{t('openPhoto')}</Text>
            <Pressable accessibilityRole="button" onPress={() => setViewerOpen(false)} style={styles.viewerButton}>
              <Text style={styles.viewerButtonText}>{t('closePhoto')}</Text>
            </Pressable>
          </View>
          <View style={styles.viewerImage} onLayout={({ nativeEvent }) => {
            const { width, height } = nativeEvent.layout;
            setViewerFrame({ width, height });
          }}>
            {visiblePhoto && viewerOpen && <PalmScanPreview photo={visiblePhoto} frame={viewerFrame}
              reduceMotion={reduceMotion} label={t('photoReady')} />}
          </View>
          <Pressable accessibilityRole="button" disabled={rotating} onPress={() => void rotatePreview()} style={[styles.viewerButton, styles.viewerRotate]}>
            <Text style={styles.viewerButtonText}>{t('rotatePhoto')}</Text>
          </Pressable>
        </View>
      </Modal>
  );

  if (result?.status === 'complete' && !retake) {
    return (
      <>
        <PalmReport report={result} photo={visiblePhoto} canSave={!!accountId} isSaved={saved === result} reduceMotion={reduceMotion}
          onClose={clear} onViewPhoto={inspect}
          onSave={async () => {
            if (!accountId) return;
            await savePalmReport(accountId, result);
            setStored({ owner: accountId, report: result });
          }}
          onRemove={async () => {
            if (!accountId) return;
            await removePalmReport(accountId);
            setStored(null);
          }}
        />
        {viewer}
      </>
    );
  }

  return (
    <Page title={t('title')} onBack={() => navigation.goBack()} scroll={scrollable} scrollRef={scrollRef}
      contentStyle={[styles.page, { paddingBottom: insets.bottom + (scrollable ? 28 : 10) }]}>
      {!retake && !busy && <>
      <Text style={[styles.title, tight && styles.titleTight, { color: theme.goldText }]}>{t('heading')}</Text>
      <Text style={[styles.hint, tight && styles.hintTight, { color: theme.textSoft }]}>{t('hint')}</Text>
      {eligible && provider && <View style={{alignItems:'center'}}>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:photoInfo}} onPress={()=>setPhotoInfo(!photoInfo)} hitSlop={8}>
          <Text style={[styles.photoDisclosure,{color:theme.textSoft}]}>{l==='hi'?'फोटो की गोपनीयता':'Photo privacy'}</Text>
        </Pressable>
        {photoInfo && <Text style={[styles.photoDisclosure,{color:theme.textSoft}]}>{l==='hi'
          ? `फोटो चुनने पर उसकी छोटी कॉपी पढ़ने के लिए ${provider.name} को भेजी जाती है।`
          : `Choosing a photo sends a resized copy to ${provider.name} for analysis.`}</Text>}
      </View>}
      </>}
      {!retake && <Pressable accessibilityRole="button" accessibilityLabel={t(photo ? 'openPhoto' : 'readyHint')}
        disabled={photo ? busy || picking : disabled} onPress={() => photo ? inspect() : pick(true)}
        onLayout={({ nativeEvent }) => {
          const { width, height } = nativeEvent.layout;
          if (Math.abs(height - scannerFrame.height) > 1 || Math.abs(width - scannerFrame.width) > 1) {
            setScannerFrame({ width, height });
          }
        }}
        style={[styles.scanner, compact && styles.scannerCompact, tight && styles.scannerTight,
          scrollable && styles.scannerScrolling, { borderColor: theme.gold3, backgroundColor: theme.isDark ? '#191012' : '#f7ede0' }]}>
        {visiblePhoto ? (
          <PalmScanPreview photo={visiblePhoto} frame={scannerFrame} scanning={busy} hand={hand}
            reduceMotion={reduceMotion} label={t('photoReady')} />
        ) : (
          <View style={[styles.illustration, { width: artWidth, height: artHeight }]}>
            <PalmArt side={hand} color={theme.goldText} />
          </View>
        )}
        {[styles.cornerTL, styles.cornerTR, styles.cornerBL, styles.cornerBR].map((corner, index) => (
          <View key={index} pointerEvents="none" style={[styles.corner, corner, { borderColor: theme.gold2 }]} />
        ))}
        <View pointerEvents="none" style={styles.scannerFooter}>
          <View style={[styles.statusDot, { backgroundColor: busy ? '#ffcc73' : '#ffe8a4' }]} />
          <Text accessibilityLiveRegion="polite" style={styles.scannerStatus}>{status}</Text>
        </View>
      </Pressable>}

      {!retake && !busy && <>
      <Text style={[styles.step, tight && styles.stepTight, { color: theme.text }]}>{t('chooseHand')}</Text>
      <View style={styles.choiceRow}>
        {(['left', 'right'] as const).map((side) => (
          <Pressable key={side} accessibilityRole="radio" accessibilityLabel={t(side)}
            accessibilityState={{ checked: hand === side }} disabled={busy || picking}
            onPress={() => { if (side !== hand) { clear(); setHand(side); } }}
            style={({ pressed }) => [styles.handTile, compact && styles.handTileCompact, tight && styles.handTileTight, {
              borderColor: hand === side ? theme.gold2 : theme.cardBorder,
              backgroundColor: hand === side ? (theme.isDark ? '#302313' : '#fff3d7') : theme.cardBg2,
              opacity: pressed ? 0.8 : 1,
            }]}>
            <View style={[styles.handIcon, compact && styles.handIconCompact]}><PalmArt side={side} color={theme.goldText} /></View>
            <Text style={[styles.tileLabel, compact && styles.tileLabelCompact, { color: theme.text }]}>{t(side)}</Text>
            <View style={[styles.radio, { borderColor: theme.gold2, backgroundColor: hand === side ? theme.gold2 : 'transparent' }]} />
          </Pressable>
        ))}
      </View>
      <Text style={[styles.step, tight && styles.stepTight, { color: theme.text }]}>{t('choosePhoto')}</Text>
      <View style={styles.choiceRow}>
        {(['camera', 'gallery'] as const).map((kind) => (
          <Pressable key={kind} accessibilityRole="button" accessibilityLabel={t(kind)} disabled={disabled}
            onPress={() => pick(kind === 'camera')}
            style={({ pressed }) => [styles.photoTile, compact && styles.photoTileCompact, tight && styles.photoTileTight, {
              borderColor: theme.cardBorder, backgroundColor: theme.cardBg2, opacity: pressed ? 0.75 : 1,
            }]}>
            <PhotoIcon kind={kind} color={theme.goldText} />
            <Text style={[styles.tileLabel, compact && styles.tileLabelCompact, { color: theme.text }]}>{t(kind)}</Text>
          </Pressable>
        ))}
      </View>
      {photo && !busy && !result && (
        <Pressable accessibilityRole="button" onPress={clear} style={styles.inlineStartOver}>
          <Text style={{ color: theme.goldText, fontFamily: fonts.interSemi, fontSize: 12 }}>{t('clear')}</Text>
        </Pressable>
      )}
      {photo && (error || canceled) && eligible && !busy && !picking && !result && consented.current === photo.consentVersion && (
        <Pressable accessibilityRole="button" onPress={() => void read(photo)} style={styles.link}>
          <Text style={{ color: theme.goldText }}>{t('tryAgain')}</Text>
        </Pressable>
      )}
      {picking && !busy && <ActivityIndicator style={styles.space} color={theme.goldText} />}
      {!result && !busy && !picking && (
        <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showCaptureGuide }}
            onPress={() => setShowCaptureGuide((open) => !open)} style={styles.photoHelp}>
            <Text style={{ color: theme.goldText, fontFamily: fonts.interSemi }}>{t('photoHelp')}</Text>
          </Pressable>
          {showCaptureGuide && <PalmCaptureGuide lang={l} hand={hand} />}
        </>
      )}
      {!!saved && !photo && !busy && !picking && (
        <Pressable accessibilityRole="button" onPress={() => setResult(saved)} style={styles.savedButton}>
          <Text style={{ color: theme.goldText, fontFamily: fonts.interSemi }}>{l === 'hi' ? 'सहेजी गई रिपोर्ट देखें' : 'View saved report'}</Text>
        </Pressable>
      )}
      </>}
      {permissionDenied && (
        <Pressable accessibilityRole="button" onPress={() => void Linking.openSettings()} style={styles.link}>
          <Text style={{ color: theme.goldText }}>{t('settings')}</Text>
        </Pressable>
      )}
      {busy && (
        <View style={styles.busyRow}>
          <Text style={[styles.hint, { color: theme.textMuted }]}>{scanMessages[scanStep]}</Text>
          <Pressable onPress={cancel} accessibilityRole="button"><Text style={{ color: theme.goldText }}>{t('cancel')}</Text></Pressable>
        </View>
      )}
      {!checking && availability?.restriction && (
        <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: theme.textSoft }]}>
          {t(availability.restriction === 'PALM_DOB_REQUIRED' ? 'dobRequired' : 'adultsOnly')}
        </Text>
      )}
      {!checking && !eligible && !availability?.restriction && (
        <Pressable accessibilityRole="button" onPress={refresh} style={styles.link}>
          <Text style={{ color: theme.textSoft }}>{t('unavailable')}  {t('tryAgain')}</Text>
        </Pressable>
      )}
      {!!error && <Text accessibilityRole="alert" style={[styles.error, { color: theme.red }]}>{error}</Text>}
      {retake && (
        <View style={styles.result} onLayout={({ nativeEvent }) => {
          if (guidedRetake.current === retake) return;
          guidedRetake.current = retake;
          scrollRef.current?.scrollTo({ y: nativeEvent.layout.y, animated: !reduceMotion });
        }}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.goldText }]}>{retake.needs_second_photo ? 'एक और साफ़ फोटो लें' : t('retake')}</Text>
          <Text accessibilityRole="alert" style={[styles.resultIntro, { color: theme.textSoft }]}>{retake.retake_tip || retake.error_message || retake.message}</Text>
          <PalmCaptureGuide lang={l} hand={hand} />
          <Pressable accessibilityRole="button" disabled={disabled} onPress={() => pick(true)}
            style={[styles.retakeAction, { borderColor: theme.gold3, backgroundColor: theme.cardBg2 }]}>
            <PhotoIcon kind="camera" color={theme.goldText} />
            <Text style={{ color: theme.text, fontFamily: fonts.interSemi }}>{t('retakePhoto')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={disabled} onPress={() => pick(false)}
            style={[styles.retakeAction, { borderColor: theme.gold3, backgroundColor: theme.cardBg2 }]}>
            <PhotoIcon kind="gallery" color={theme.goldText} />
            <Text style={{ color: theme.text, fontFamily: fonts.interSemi }}>{t('uploadAgain')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={clear} style={styles.startOver}>
            <Text style={{ color: theme.goldText, fontFamily: fonts.interSemi }}>{t('clear')}</Text>
          </Pressable>
        </View>
      )}
      {viewer}
      {cameraStatus && (
        <PalmCamera lang={l} hand={hand} onClose={() => setCameraStatus(null)} onDiscard={removeScan} onGallery={() => { setCameraStatus(null); void choosePhoto(false, cameraStatus); }}
          onCapture={(asset) => void finishCapture(asset, cameraStatus)}
          onFallback={() => {
            setCameraStatus(null);
            void choosePhoto(true, cameraStatus, true);
          }}
        />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  page: { paddingTop: 8 },
  title: { fontFamily: fonts.playfairBold, fontSize: 25, lineHeight: 32, textAlign: "center" },
  titleTight: { fontSize: 22, lineHeight: 28 },
  hint: { fontFamily: fonts.inter, fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 2 },
  hintTight: { fontSize: 12, lineHeight: 17 },
  photoDisclosure: { fontFamily: fonts.inter, fontSize: 11, lineHeight: 15, textAlign: "center", marginTop: 5 },
  scanner: { flex: 1, minHeight: 125, maxHeight: 360, borderWidth: 1.5, borderRadius: 22, overflow: "hidden", marginTop: 10, justifyContent: "center", alignItems: "center" },
  scannerCompact: { minHeight: 110, maxHeight: 300, marginTop: 8 },
  scannerTight: { minHeight: 95, maxHeight: 250, marginTop: 6 },
  scannerScrolling: { flex: 0, height: 260 },
  illustration: { opacity: 0.85 },
  corner: { position: "absolute", width: 28, height: 28, borderWidth: 2.5 },
  cornerTL: { top: 16, left: 16, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 8 },
  cornerTR: { top: 16, right: 16, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 8 },
  cornerBL: { bottom: 16, left: 16, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 8 },
  cornerBR: { bottom: 16, right: 16, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 8 },
  scannerFooter: { position: "absolute", bottom: 13, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 7, maxWidth: '90%', paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20, backgroundColor: 'rgba(23,13,19,0.88)' },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  scannerStatus: { color: "#ffe8a4", fontFamily: fonts.interSemi, fontSize: 12, textAlign: "center" },
  step: { fontFamily: fonts.interBold, fontSize: 15, lineHeight: 20, marginTop: 12, marginBottom: 6 },
  stepTight: { fontSize: 14, lineHeight: 18, marginTop: 8, marginBottom: 4 },
  choiceRow: { flexDirection: "row", gap: 10 },
  handTile: { flex: 1, minHeight: 82, borderWidth: 1.5, borderRadius: 16, alignItems: "center", justifyContent: "center", padding: 5 },
  handTileCompact: { minHeight: 74 },
  handTileTight: { minHeight: 68 },
  handIcon: { width: 34, height: 44 },
  handIconCompact: { width: 28, height: 36 },
  tileLabel: { fontFamily: fonts.interSemi, fontSize: 14, marginTop: 2, textAlign: "center" },
  tileLabelCompact: { fontSize: 12.5, marginTop: 1 },
  radio: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, marginTop: 3 },
  photoTile: { flex: 1, minHeight: 76, borderWidth: 1, borderRadius: 16, alignItems: "center", justifyContent: "center", padding: 8 },
  photoTileCompact: { minHeight: 70 },
  photoTileTight: { minHeight: 62, padding: 5 },
  space: { marginTop: 14 },
  inlineStartOver: { alignSelf: "flex-start", minHeight: 32, justifyContent: "center", paddingHorizontal: 3 },
  busyRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12 },
  link: { paddingVertical: 14 },
  savedButton: { minHeight: 44, justifyContent: "center", alignItems: "center", marginTop: 6 },
  photoHelp: { minHeight: 36, alignSelf: "center", justifyContent: "center", paddingHorizontal: 12, marginTop: 3 },
  error: { fontFamily: fonts.interSemi, fontSize: 13, lineHeight: 20, marginTop: 12 },
  result: { marginTop: 30 },
  resultIntro: { fontFamily: fonts.inter, fontSize: 15, lineHeight: 23, marginVertical: 12, textAlign: "center" },
  retakeAction: { minHeight: 52, padding: 10, marginTop: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderRadius: 16 },
  startOver: { padding: 16, alignItems: "center", marginBottom: 8 },
  viewer: { flex: 1, paddingHorizontal: 12, backgroundColor: '#140e13' },
  viewerBar: { paddingHorizontal: 4, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'space-between' },
  viewerTitle: { flex: 1, fontFamily: fonts.playfairBold, fontSize: 19, color: '#f5d990' },
  viewerButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: '#846d46' },
  viewerButtonText: { color: '#f7e2b1', fontFamily: fonts.interSemi },
  viewerImage: { flex: 1, alignItems: 'center', justifyContent: 'center', marginVertical: 12 },
  viewerRotate: { alignSelf: 'center' },
});
