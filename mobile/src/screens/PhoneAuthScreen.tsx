import { openLegalPage } from '../lib/legalLinks';
import { BrandLogo } from '../components/BrandLogo';
import React, { useEffect, useRef, useState } from 'react';
import {
  Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { KeyboardAwareScroll, useKeyboardAwareFocus } from '../components/KeyboardAwareScroll';
import { CosmicBackground } from '../components/CosmicBackground';
import { GradientText } from '../components/GradientText';
import { TextField } from '../components/TextField';
import { useTheme } from '../theme/ThemeProvider';
import { onboardingGold, onboardingHeading, onboardingInk, onboardingPalette } from '../theme/onboarding';
import { fonts } from '../theme/tokens';
import { hPress, hError, hSuccess, hTap } from '../lib/haptics';
import { verifyMsg91WidgetSession, googleLogin, truecallerLogin, type VerifyOtpResponse } from '../lib/api';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { initializeMsg91Widget, retryMsg91WidgetOtp, sendMsg91WidgetOtp, verifyMsg91WidgetOtp } from '../lib/msg91Widget';
import { routeAfterSignIn, saveAuth } from '../lib/auth';
import { secureGet, secureSet } from '../lib/secureStore';
import { registerForPush } from '../lib/notifications';
import { track } from '../lib/analytics';
import { isIndianMobile, normalizeIndianMobile } from '../lib/indianPhone';
import { normalizeOtpDigits, otpFromSms } from '../lib/otpAutofill';
import { useT, useLang } from '../i18n/LanguageProvider';

const PhoneIcon = ({ color }: { color: string }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M22 16.92V21a1 1 0 0 1-1.11 1A19.94 19.94 0 0 1 2 4.11 1 1 0 0 1 3 3h4a1 1 0 0 1 1 .75l1.5 6a1 1 0 0 1-.27 1L7 13a16 16 0 0 0 4 4l2.25-2.23a1 1 0 0 1 1-.27l6 1.5A1 1 0 0 1 22 17z" />
  </Svg>
);

const GOOGLE_WEB_CLIENT_ID = '946405354801-crhr95aq5fq7nlhhl8r0i6nr4aveoqme.apps.googleusercontent.com';

const GoogleG = () => (
  <Svg width={20} height={20} viewBox="0 0 48 48">
    <Path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8a12 12 0 1 1 7.9-21l5.7-5.7A20 20 0 1 0 24 44c11 0 19.5-8 19.5-20 0-1.3-.1-2.3-.4-3.5z" />
    <Path fill="#FF3D00" d="M6.3 14.7l6.6 4.8A12 12 0 0 1 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7A20 20 0 0 0 6.3 14.7z" />
    <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A12 12 0 0 1 12.7 28l-6.5 5A20 20 0 0 0 24 44z" />
    <Path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C39.9 35.6 44 30.5 44 24c0-1.3-.1-2.3-.4-3.5z" />
  </Svg>
);

const COPY = {
  en: {
    change: 'Change number', otpInput: 'Verification code',
    invalidNumber: 'Enter a valid 10-digit Indian mobile number.',
    sendFailed: 'We couldn’t send the OTP. Try again in a moment.',
    wrongCode: 'That code didn’t match. Check your SMS and try again.',
    expired: 'This code has expired. Request a new OTP.',
    verifyFailed: 'We couldn’t verify your code. Please try again.',
    googleFailed: 'Google sign-in didn’t complete. Try again or use your mobile number.',
    resend: 'Resend OTP', resendIn: 'Resend OTP in',
  },
  hi: {
    change: 'नंबर बदलें', otpInput: 'OTP',
    invalidNumber: 'सही 10 अंकों का भारतीय मोबाइल नंबर डालें।',
    sendFailed: 'OTP नहीं भेज पाए। थोड़ी देर में फिर कोशिश करें।',
    wrongCode: 'यह OTP सही नहीं है। SMS देखकर दोबारा डालें।',
    expired: 'यह OTP अब काम नहीं करेगा। नया OTP मँगाएँ।',
    verifyFailed: 'OTP की पुष्टि नहीं हो सकी। फिर कोशिश करें।',
    googleFailed: 'Google से लॉगिन पूरा नहीं हुआ। फिर कोशिश करें या मोबाइल नंबर इस्तेमाल करें।',
    resend: 'OTP दोबारा मँगाएँ', resendIn: 'दोबारा OTP मँगाने में',
  },
};
type Words = typeof COPY.en;
type Palette = ReturnType<typeof onboardingPalette>;
type Challenge = { digits: string; requestId: string; length: number; expires: number; resendAt: number };
type Operation = 'send' | 'verify' | 'google' | 'truecaller';
const truecaller = Platform.OS === 'android' && process.env.EXPO_PUBLIC_TRUECALLER_ENABLED === 'true' ? requireOptionalNativeModule<{
  isAvailable(): Promise<boolean>;
  authorize(language: string): Promise<{ code: string; verifier: string } | null>;
}>('TruecallerLogin') : null;

function CodeField({ label, palette, length, code, busy, onChange }: {
  label: string; palette: Palette; length: number; code: string; busy: boolean; onChange: (value: string) => void;
}) {
  const input = useRef<TextInput>(null);
  const lift = useKeyboardAwareFocus();
  return (
    <Pressable onPress={() => input.current?.focus()} style={styles.otpRow}>
      {Array.from({ length }, (_, i) => (
        <View key={i} importantForAccessibility="no-hide-descendants" style={[
          styles.otpBox,
          { borderColor: i === code.length ? palette.gold : palette.line, backgroundColor: i === code.length ? palette.tile : palette.field },
          i === code.length && styles.otpBoxActive,
        ]}>
          <Text style={[styles.otpDigit, { color: palette.text }]}>{code[i] || ''}</Text>
        </View>
      ))}
      <TextInput
        ref={input} value={code} onChangeText={onChange}
        accessibilityLabel={label} keyboardType="number-pad" maxLength={length}
        textContentType={Platform.OS === 'ios' ? 'oneTimeCode' : undefined} autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
        importantForAutofill="yes" editable={!busy} autoFocus={code.length < length}
        onFocus={lift} caretHidden underlineColorAndroid="transparent" style={styles.otpCaptureInput}
      />
    </Pressable>
  );
}

function ResendAction({ words, palette, resendAt, busy, onPress }: {
  words: Words; palette: Palette; resendAt: number; busy: boolean; onPress: () => void;
}) {
  const [secs, setSecs] = useState(() => Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
  useEffect(() => {
    if (secs === 0) return;
    const timer = setTimeout(() => setSecs(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000))), 1000);
    return () => clearTimeout(timer);
  }, [resendAt, secs]);
  const time = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={secs > 0 || busy} hitSlop={8} style={styles.resend}>
      <Text style={[styles.resendText, { color: secs > 0 ? palette.muted : palette.gold }]}>
        {secs > 0 ? words.resendIn + ' ' + time : words.resend}
      </Text>
    </Pressable>
  );
}

export function PhoneAuthScreen({ navigation }: any) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const t = useT();
  const hi = lang === 'hi';
  const words = COPY[hi ? 'hi' : 'en'];
  const palette = onboardingPalette(theme);
  const insets = useSafeAreaInsets();

  const [phone, setPhone] = useState('');
  const [canUseTruecaller, setCanUseTruecaller] = useState(false);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [code, setCode] = useState('');
  const [operation, setOperation] = useState<Operation | null>(null);
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [manualSmsEntry, setManualSmsEntry] = useState(false);
  const phoneRef = useRef<TextInput>(null);
  const phoneDigits = useRef('');
  const flight = useRef<Operation | null>(null);
  const active = useRef(true);
  const completed = useRef(false);
  const smsSubscription = useRef<{ remove(): void } | null>(null);

  const clearSms = () => {
    smsSubscription.current?.remove();
    smsSubscription.current = null;
    if (Platform.OS === 'android') {
      try {
        void require('@pushpendersingh/react-native-otp-verify').removeSmsListener().catch(() => {});
      } catch { /* Manual entry remains available. */ }
    }
  };

  const startSms = async (length: number) => {
    if (Platform.OS !== 'android') return;
    setManualSmsEntry(false);
    let deadline: ReturnType<typeof setTimeout> | undefined;
    try {
      const sms = require('@pushpendersingh/react-native-otp-verify');
      smsSubscription.current?.remove();
      const listener = sms.addSmsListener((event: { status?: string; message?: string }) => {
        if (!active.current || smsSubscription.current !== listener) return;
        const value = event.status === 'success' && event.message ? otpFromSms(event.message, length) : null;
        listener.remove();
        smsSubscription.current = null;
        if (value) {
          setCode((current) => current.length === length ? current : value);
        } else setManualSmsEntry(true);
      });
      smsSubscription.current = listener;
      const starting = process.env.EXPO_PUBLIC_OTP_SMS_RETRIEVER_READY === 'true'
        ? sms.startSmsRetriever().catch(() => active.current && smsSubscription.current === listener ? sms.requestPhoneNumber() : undefined)
        : sms.requestPhoneNumber(); // Starts one-message Android SMS User Consent.
      // A fast SMS can arrive before Play services finishes registering on a cold start.
      // Only continue early in manual-entry mode if the device cannot arm the listener.
      await Promise.race([starting, new Promise<never>((_, reject) => { deadline = setTimeout(() => reject(new Error('SMS listener unavailable')), 8000); })]);
    } catch {
      if (active.current) setManualSmsEntry(true);
    }
    finally { if (deadline) clearTimeout(deadline); }
  };

  const finishPhoneLogin = async (response: VerifyOtpResponse, digits: string | null, method: 'otp' | 'truecaller') => {
    if (!active.current) return;
    await saveAuth(response.token, response.user);
    if (!active.current) return;
    completed.current = true;
    clearSms();
    if (digits) void secureSet('sy.lastVerifiedPhone', digits).catch(() => {});
    void registerForPush();
    track(response.isNew ? 'register' : 'login', undefined, { method });
    hSuccess();
    const nextScreen = routeAfterSignIn(response.user);
    navigation.replace(nextScreen, nextScreen === 'Subscribe' ? { authScreen: 'PhoneAuth' } : undefined);
  };

  const finishOtpLogin = async (accessToken: string, digits: string) =>
    finishPhoneLogin(await verifyMsg91WidgetSession({ mobile: '+91' + digits, accessToken, lang }), digits, 'otp');

  const onTruecaller = async () => {
    if (!truecaller || !active.current || flight.current || completed.current) return;
    flight.current = 'truecaller';
    setOperation('truecaller');
    setError('');
    Keyboard.dismiss();
    try {
      const credentials = await truecaller.authorize(lang);
      if (!credentials || !active.current) return;
      const response = await truecallerLogin(credentials);
      await finishPhoneLogin(response, normalizeIndianMobile(response.user.phone), 'truecaller');
    } catch {
      if (active.current) setError(hi ? 'Truecaller से लॉगिन पूरा नहीं हुआ। मोबाइल नंबर और OTP से जारी रखें।' : 'Truecaller sign-in didn’t finish. Continue with your phone number and OTP.');
    } finally {
      flight.current = null;
      if (active.current) setOperation(null);
    }
  };

  const send = async (digits: string, previous?: Challenge) => {
    if (flight.current || completed.current || !active.current) return;
    if (previous && Date.now() < previous.resendAt) return;
    setError('');
    setInvalid(!isIndianMobile(digits));
    if (!isIndianMobile(digits)) {
      hError();
      setError(words.invalidNumber);
      phoneRef.current?.focus();
      return;
    }
    hPress();
    flight.current = 'send';
    setOperation('send');
    setCode('');
    Keyboard.dismiss();
    try {
      const config = await initializeMsg91Widget();
      if (!active.current) return;
      const retry = previous && Date.now() < previous.expires ? previous : null;
      const length = retry?.length ?? config.otpLength;
      await startSms(length);
      if (!active.current) return;
      if (retry && Date.now() < retry.expires) {
        const requestId = await retryMsg91WidgetOtp(retry.requestId);
        if (!active.current) return;
        setChallenge({ ...retry, requestId, resendAt: Math.min(retry.expires, Date.now() + config.resendAfterSeconds * 1000) });
        hSuccess();
        return;
      }
      if (retry && length !== config.otpLength) await startSms(config.otpLength);
      if (!active.current) return;
      const result = await sendMsg91WidgetOtp('91' + digits);
      if (!active.current) return;
      if (result.accessToken) {
        await finishOtpLogin(result.accessToken, digits);
      } else if (result.requestId) {
        const now = Date.now();
        setChallenge({
          digits, requestId: result.requestId,
          length: config.otpLength, expires: now + config.expirySeconds * 1000,
          resendAt: now + Math.min(config.expirySeconds, config.resendAfterSeconds) * 1000,
        });
        hSuccess();
      }
    } catch (e) {
      if (!active.current) return;
      clearSms();
      setCode('');
      hError();
      if (previous && (e as { code?: string })?.code === 'OTP_EXPIRED') {
        setChallenge({ ...previous, expires: 0, resendAt: 0 });
        setError(words.expired);
      } else setError(words.sendFailed);
    } finally {
      flight.current = null;
      if (active.current) setOperation(null);
    }
  };

  useEffect(() => {
    active.current = true;
    let current = true;
    let useSimHint = !truecaller;
    void initializeMsg91Widget().catch(() => {});
    if (truecaller) {
      void truecaller.isAvailable().then(available => {
        useSimHint = !available;
        if (!current) return;
        setCanUseTruecaller(available);
        if (available && navigation.isFocused() && !phoneRef.current?.isFocused() && !flight.current && !completed.current) {
          void onTruecaller();
        }
      }).catch(() => { useSimHint = true; });
    }
    const timer = setTimeout(async () => {
      const previous = await secureGet('sy.lastVerifiedPhone').catch(() => null);
      if (!current || phoneDigits.current || flight.current || completed.current || navigation.isFocused?.() === false) return;
      const saved = normalizeIndianMobile(previous);
      if (saved) {
        phoneDigits.current = saved;
        setPhone(saved);
      }
      if (saved) return;
      if (Platform.OS !== 'android' || !useSimHint) return;
      try {
        const picker = require('expo-phone-number-hint');
        if (!(await picker.isAvailableAsync()) || !current || phoneDigits.current || flight.current || phoneRef.current?.isFocused()) return;
        const selection = await picker.showPhoneNumberHintAsync();
        if (!current || selection?.canceled || phoneDigits.current || flight.current || completed.current || navigation.isFocused?.() === false) return;
        const selected = normalizeIndianMobile(selection?.hint?.e164 || selection?.hint?.number);
        if (!selected) {
          setInvalid(true);
          setError(words.invalidNumber);
          return;
        }
        phoneDigits.current = selected;
        setPhone(selected);
        void send(selected);
      } catch { /* Devices without a SIM hint keep the manual field. */ }
    }, 280);
    return () => {
      current = false;
      active.current = false;
      clearTimeout(timer);
      clearSms();
    };
  }, []);

  const verify = async (current: Challenge, fullCode: string) => {
    if (completed.current || flight.current || fullCode.length !== current.length) return;
    if (Date.now() >= current.expires) {
      setError(words.expired);
      return;
    }
    flight.current = 'verify';
    setOperation('verify');
    setError('');
    Keyboard.dismiss();
    try {
      const token = await verifyMsg91WidgetOtp(current.requestId, fullCode);
      if (active.current) await finishOtpLogin(token, current.digits);
    } catch (e) {
      if (!active.current) return;
      hError();
      setCode('');
      const type = (e as { code?: string })?.code;
      if (type === 'OTP_EXPIRED') setChallenge({ ...current, expires: 0, resendAt: 0 });
      setError(type === 'OTP_INVALID' ? words.wrongCode : type === 'OTP_EXPIRED' ? words.expired : words.verifyFailed);
    } finally {
      flight.current = null;
      if (active.current) setOperation(null);
    }
  };

  useEffect(() => {
    if (challenge && code.length === challenge.length && !operation) void verify(challenge, code);
  }, [challenge, code, operation]);

  const onGoogle = async () => {
    if (flight.current || completed.current) return;
    hTap();
    setError('');
    flight.current = 'google';
    setOperation('google');
    Keyboard.dismiss();
    try {
      const { GoogleSignin } = require('@react-native-google-signin/google-signin');
      GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, offlineAccess: false });
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      await GoogleSignin.signOut().catch(() => {});
      const info = await GoogleSignin.signIn();
      if (info?.type === 'cancelled' || !active.current) return;
      const token = info?.data?.idToken || info?.idToken;
      if (!token) throw new Error('Missing Google token.');
      const response = await googleLogin(token);
      if (!active.current) return;
      await saveAuth(response.token, response.user);
      if (!active.current) return;
      completed.current = true;
      void registerForPush();
      track(response.isNew ? 'register' : 'login', undefined, { method: 'google' });
      hSuccess();
      const nextScreen = routeAfterSignIn(response.user);
      navigation.replace(nextScreen, nextScreen === 'Subscribe' ? { authScreen: 'PhoneAuth' } : undefined);
    } catch (e) {
      const failure = e as { code?: string; message?: string };
      if (active.current && failure.code !== '-5' && failure.code !== 'SIGN_IN_CANCELLED' && !/cancel/i.test(failure.message || '')) {
        hError();
        setError(words.googleFailed);
      }
    } finally {
      flight.current = null;
      if (active.current) setOperation(null);
    }
  };

  const onPhoneChange = (value: string) => {
    const next = normalizeIndianMobile(value) ?? value.replace(/[^\d+]/g, '');
    phoneDigits.current = next;
    setPhone(next);
    setError('');
    setInvalid(false);
  };

  const changeNumber = () => {
    if (flight.current) return;
    hTap();
    clearSms();
    setChallenge(null);
    setCode('');
    setInvalid(false);
    setError('');
  };

  const busy = operation !== null;
  const canVerify = !!challenge && code.length === challenge.length && !busy;
  return (
    <LinearGradient colors={palette.page} style={styles.fill}>
      <CosmicBackground transparent />
      <KeyboardAwareScroll
        contentContainerStyle={[styles.shell, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        {challenge && (
          <Pressable accessibilityRole="button" accessibilityLabel={words.change} onPress={changeNumber} disabled={busy}
            style={[styles.back, { borderColor: palette.line, backgroundColor: palette.panel }]} hitSlop={6}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={palette.gold} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M19 12H5M12 19l-7-7 7-7" />
            </Svg>
          </Pressable>
        )}

        <View style={styles.hero}>
          <BrandLogo size={68} />
          <GradientText colors={onboardingHeading(theme)} style={styles.h1}>
            {challenge ? t('auth.verifyOtp', 'Verify OTP') : t('auth.enterMobile', 'Enter Mobile')}
          </GradientText>
          <Text style={[styles.lead, { color: palette.muted }]}>
            {challenge ? t('auth.otpSentTo', 'Code sent to') + ' +91 ' + challenge.digits : t('auth.enterMobileSub', 'We’ll send a one-time code to verify your number')}
          </Text>
        </View>

        {challenge ? (
          <View style={{ gap: 18, marginTop: 8 }}>
            <CodeField label={words.otpInput} palette={palette} code={code} length={challenge.length} busy={busy}
              onChange={(value) => { setCode(normalizeOtpDigits(value).replace(/\D/g, '').slice(0, challenge.length)); setError(''); }} />
            {manualSmsEntry && !error && !code && <Text style={[styles.terms, { color: palette.muted }]}>
              {hi ? 'SMS में आया कोड यहाँ डालें। पूरा कोड डालते ही पुष्टि हो जाएगी।' : 'Enter the code from your SMS. It will be verified automatically.'}
            </Text>}

            {!!error && <Text accessibilityRole="alert" style={[styles.terms, { color: palette.danger }]}>{error}</Text>}
            <Pressable accessibilityRole="button" disabled={!canVerify} onPress={() => void verify(challenge, code)}
              style={({ pressed }) => [styles.btnShadow, !canVerify && { opacity: 0.55 }, pressed && styles.pressed]}>
              <LinearGradient colors={onboardingGold} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.primaryBtn}>
                <Text style={styles.primaryText}>
                  {operation === 'verify' ? t('auth.verifying', 'VERIFYING…')
                    : operation === 'send' ? t('auth.sending', 'SENDING…') : t('auth.verifyContinue', 'VERIFY & CONTINUE')}
                </Text>
              </LinearGradient>
            </Pressable>

            <ResendAction key={challenge.resendAt} words={words} palette={palette} resendAt={challenge.resendAt}
              busy={busy} onPress={() => void send(challenge.digits, challenge)} />
          </View>
        ) : (
          <View style={{ gap: 16, marginTop: 8 }}>
            <TextField icon={<PhoneIcon color={palette.gold} />} label={t('auth.mobileNumber', 'Mobile Number')}
              value={phone} onChangeText={onPhoneChange} placeholder="98XXXXXXXX" keyboardType="phone-pad"
              autoComplete="tel" textContentType="telephoneNumber" importantForAutofill="yes"
              inputRef={phoneRef} maxLength={18} editable={!busy} error={invalid ? error : undefined} />
            {!!error && !invalid && <Text accessibilityRole="alert" style={[styles.terms, { color: palette.danger }]}>{error}</Text>}

            <Pressable accessibilityRole="button" onPress={() => void send(phoneDigits.current)} disabled={busy}
              style={({ pressed }) => [styles.btnShadow, pressed && styles.pressed]}>
              <LinearGradient colors={onboardingGold} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.primaryBtn}>
                <Text style={styles.primaryText}>{operation === 'send' ? t('auth.sending', 'SENDING…') : t('auth.sendOtp', 'SEND OTP')}</Text>
              </LinearGradient>
            </Pressable>
            <Text style={[styles.terms, { color: palette.muted }]}>{hi ? 'जारी रखने पर आप ' : 'By continuing, you agree to our '}<Text accessibilityRole="link" style={{ textDecorationLine: 'underline' }} onPress={() => openLegalPage('terms', hi)}>{hi ? 'सेवा की शर्तों' : 'Terms of Service'}</Text>{hi ? ' और ' : ' and '}<Text accessibilityRole="link" style={{ textDecorationLine: 'underline' }} onPress={() => openLegalPage('privacy', hi)}>{hi ? 'गोपनीयता नीति' : 'Privacy Policy'}</Text>{hi ? ' से सहमत हैं।' : '.'}</Text>
          </View>
        )}

        <View style={styles.altWrap}>
          <View style={styles.divider}>
            <View style={[styles.line, { backgroundColor: palette.line }]} />
            <Text style={[styles.dividerText, { color: palette.gold }]}>{t('auth.or', 'OR')}</Text>
            <View style={[styles.line, { backgroundColor: palette.line }]} />
          </View>
          {!challenge && canUseTruecaller && (
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void onTruecaller()}
              style={({ pressed }) => [styles.btnShadow, { marginBottom: 6 }, pressed && styles.pressed]}>
              <LinearGradient colors={onboardingGold} style={[styles.primaryBtn, styles.truecallerBtn]}>
                <PhoneIcon color={onboardingInk} />
                <Text style={styles.primaryText}>
                  {operation === 'truecaller'
                    ? hi ? 'Truecaller से पुष्टि हो रही है…' : 'Verifying with Truecaller…'
                    : hi ? 'Truecaller से जारी रखें' : 'Continue with Truecaller'}
                </Text>
              </LinearGradient>
            </Pressable>
          )}
          <Pressable key={theme.name} accessibilityRole="button" onPress={() => void onGoogle()} disabled={busy}
            android_ripple={{ color: palette.ripple }}
            style={({ pressed }) => [styles.altBtn, { borderColor: palette.line, backgroundColor: palette.panel }, pressed && { transform: [{ scale: 0.98 }] }]}>
            <GoogleG />
            <Text style={[styles.altBtnText, { color: palette.text }]}>{hi ? 'Google से जारी रखें' : 'Continue with Google'}</Text>
          </Pressable>
        </View>
      </KeyboardAwareScroll>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shell: { paddingHorizontal: 18, flexGrow: 1 },
  back: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },

  hero: { alignItems: 'center', paddingVertical: 18, marginTop: 6 },
  h1: { fontFamily: fonts.cinzel, fontSize: 22, letterSpacing: 3, marginTop: 14, marginBottom: 6 },
  lead: { fontFamily: fonts.inter, fontSize: 13.5, textAlign: 'center', maxWidth: 300 },

  btnShadow: { borderRadius: 999, marginTop: 4, shadowColor: '#e9b850', shadowOpacity: 0.28, shadowRadius: 20, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  pressed: { transform: [{ scale: 0.985 }], opacity: 0.96 },
  primaryBtn: { minHeight: 52, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  primaryText: { fontFamily: fonts.cinzel, fontSize: 13.5, letterSpacing: 1.8, color: onboardingInk },
  terms: { fontFamily: fonts.inter, fontSize: 11.5, textAlign: 'center', marginTop: 4, lineHeight: 17 },

  otpRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingVertical: 8 },
  otpBox: { flex: 1, maxWidth: 56, height: 56, borderRadius: 16, borderWidth: 1.4, alignItems: 'center', justifyContent: 'center' },
  otpBoxActive: { shadowColor: '#e9b850', shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 0 }, elevation: 4 },
  otpDigit: { fontFamily: fonts.interBold, fontSize: 22 },
  otpCaptureInput: {
    position: 'absolute', left: 0, right: 0, top: 8, height: 56,
    // Hide the native input even if Android paints its own text color.
    zIndex: 2, opacity: 0, color: 'transparent', backgroundColor: 'transparent', fontSize: 22,
  },

  resend: { alignSelf: 'center', paddingVertical: 6 },
  resendText: { fontFamily: fonts.interMed, fontSize: 13 },

  altWrap: { marginTop: 'auto', paddingTop: 24 },
  truecallerBtn: { flexDirection: 'row', gap: 10 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  line: { flex: 1, height: 1 },
  dividerText: { fontFamily: fonts.cinzelSemi, fontSize: 11, letterSpacing: 2 },
  altBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    minHeight: 52, borderRadius: 999, borderWidth: 1.4, paddingHorizontal: 18,
  },
  altBtnText: { fontFamily: fonts.cinzel, fontSize: 13, letterSpacing: 0.8 },
});
