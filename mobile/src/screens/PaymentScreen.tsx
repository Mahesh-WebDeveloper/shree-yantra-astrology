import { openLegalPage } from '../lib/legalLinks';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path } from 'react-native-svg';
import RazorpayCheckout from 'react-native-razorpay';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radii } from '../theme/tokens';
import { useLang } from '../i18n/LanguageProvider';
import { CosmicBackground } from '../components/CosmicBackground';
import { TopBar } from '../components/TopBar';
import { BellIcon } from '../components/icons/NavIcons';
import { hError, hSuccess, hTap } from '../lib/haptics';
import { getStoredUser, updateStoredUser, isProfileComplete } from '../lib/auth';
import {
  createPaymentSubscription,
  getMe,
  getPaymentConfig,
  getPaymentSubscription,
  verifyPaymentSubscription,
  type PaymentConfig,
  type SubscriptionResponse,
} from '../lib/api';
import { track } from '../lib/analytics';


const ShieldIcon = ({ color }: { color: string }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M12 2l8 4v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z" />
    <Path d="m8.5 12 2.2 2.2 4.8-5" />
  </Svg>
);

const money = (paise?: number) => `₹${((paise || 0) / 100).toLocaleString('en-IN')}`;
const DEFAULT_MONTHLY_AMOUNT_PAISE = 19900;
const CHECKOUT_EMAIL = 'shreeyantraapp@gmail.com';

function contactForCheckout(phone?: string | null) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (phone?.startsWith('+') && digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  return undefined;
}

function indiaDate(value?: string | null, hi = false) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(hi ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

function checkoutFailure(raw: unknown): { cancelled: boolean; authenticationFailed: boolean } {
  const parse = (value: unknown): any => {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return value; }
  };
  const outer: any = parse(raw);
  const wrapper: any = parse(outer?.description);
  const nested: any = parse(outer?.error) || parse(wrapper?.error) || outer;
  const inner: any = parse(nested?.description);
  const deepest: any = parse(inner?.error) || inner;
  const details = [outer?.reason, nested?.reason, deepest?.reason, outer?.description, nested?.description]
    .filter((value) => typeof value === 'string').join(' ');
  return {
    cancelled: /cancel|dismiss|pressed back/i.test(details)
      || (!details && (outer?.code === 0 || nested?.code === 0 || deepest?.code === 0)),
    authenticationFailed: outer?.step === 'payment_authentication' || nested?.step === 'payment_authentication'
      || deepest?.step === 'payment_authentication' || outer?.reason === 'payment_error'
      || nested?.reason === 'payment_error' || deepest?.reason === 'payment_error',
  };
}

export function PaymentScreen({ navigation, route }: any) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const hi = lang === 'hi';
  const insets = useSafeAreaInsets();
  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [trialEligible, setTrialEligible] = useState(true);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const paymentBusy = useRef(false);
  const requestedOffer = useRef(route.params?.offer);

  const trialEnd = useMemo(() => {
    const d = new Date();
    if (trialEligible) d.setDate(d.getDate() + (config?.trialDays || 7));
    else d.setMonth(d.getMonth() + 1);
    return d;
  }, [config?.trialDays, trialEligible]);

  const finish = async (response: SubscriptionResponse) => {
    await updateStoredUser(response.user);
    hSuccess();
    track('subscribe_success', undefined, { provider: 'razorpay', status: response.subscription.status });
    const u = await getStoredUser().catch(() => response.user);
    const target = isProfileComplete(u) ? 'Main' : 'BirthDetails';
    navigation.reset({ index: 0, routes: [{ name: target }] });
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [cfg, current] = await Promise.all([
          getPaymentConfig(),
          getPaymentSubscription().catch(() => null),
        ]);
        if (!mounted) return;
        setConfig(cfg);
        if (!cfg.enabled) setError(hi ? 'भुगतान सेवा अभी उपलब्ध नहीं है। कृपया सहायता टीम से संपर्क करें।' : 'Payments are not available right now. Please contact support.');
        if (mounted && current) {
          setTrialEligible(current.subscription.trialEligible !== false);
          if (current.subscription.entitlementActive) {
            await finish(current);
            return;
          }
        }
      } catch (e: any) {
        if (mounted) setError(e?.message || (hi ? 'भुगतान की जानकारी लोड नहीं हो सकी।' : 'Payment details could not be loaded.'));
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
    // The active language is captured for the initial load message.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recoverStatus = async () => {
    const current = await getPaymentSubscription();
    if (current.subscription.entitlementActive) {
      await finish(current);
      return true;
    }
    return false;
  };

  const checkPayment = async () => {
    if (checking || paymentBusy.current) return;
    setChecking(true);
    setError('');
    try {
      const recovered = await recoverStatus();
      if (!recovered) setError(hi ? 'अभी सफल भुगतान नहीं मिला। भुगतान पूरा करके दोबारा जाँचें।' : 'No successful payment was found yet. Complete the payment and check again.');
    } catch (e: any) {
      setError(e?.message || (hi ? 'भुगतान की स्थिति जाँची नहीं जा सकी।' : 'Payment status could not be checked.'));
    } finally {
      setChecking(false);
    }
  };

  const startPayment = async () => {
    if (paymentBusy.current || checking || !config?.enabled) return;
    paymentBusy.current = true;
    setProcessing(true);
    setError('');
    try {
      const session = await createPaymentSubscription();
      if (session?.alreadyEntitled) {
        await recoverStatus();
        return;
      }

      const keyToUse = session?.keyId || config?.keyId;
      if (!keyToUse) throw new Error(hi ? 'सुरक्षित भुगतान कॉन्फ़िगरेशन उपलब्ध नहीं है।' : 'Secure payment configuration is unavailable.');
      const sessionTrialEligible = session?.initialPeriodType !== 'paid';

      if (sessionTrialEligible !== trialEligible) {
        setTrialEligible(sessionTrialEligible);
        setError(hi ? 'इस डिवाइस पर ऑफ़र बदल गया है। नई कीमत देखकर भुगतान चुनें।' : 'Your offer has changed. Review the updated price before continuing.');
        return;
      }
      if (!navigation.isFocused()) return;
      const expectedAmount = sessionTrialEligible ? config.trialAmountPaise : config.monthlyAmountPaise;
      if (session.upfrontAmountPaise !== expectedAmount || session.monthlyAmountPaise !== config.monthlyAmountPaise
        || (sessionTrialEligible && session.trialDays !== config.trialDays)) {
        setConfig(await getPaymentConfig());
        setError(hi ? 'ऑफ़र बदल गया है। कृपया राशि देखकर आगे बढ़ें।' : 'Your offer changed. Review the price before continuing.');
        return;
      }
      const user = await getStoredUser().catch(() => null);
      const contact = contactForCheckout(user?.phone)
        ?? contactForCheckout((await getMe().catch(() => null))?.user.phone);
      if (!navigation.isFocused()) return;

      const checkoutOptions: any = {
        key: keyToUse,
        name: 'Shree Yantra Astrology',
        description: sessionTrialEligible
          ? (hi ? '7 दिन का Premium ट्रायल (₹1)' : '7-day Premium trial (₹1)')
          : (hi
            ? `Premium सदस्यता, ${money(config?.monthlyAmountPaise || DEFAULT_MONTHLY_AMOUNT_PAISE)} प्रति माह`
            : `Premium membership, ${money(config?.monthlyAmountPaise || DEFAULT_MONTHLY_AMOUNT_PAISE)} per month`),
        currency: session?.currency || 'INR',
        prefill: { email: CHECKOUT_EMAIL, ...(contact ? { contact, method: 'upi' } : {}) },
        hidden: { email: true, contact: !!contact },
        readonly: { email: true, contact: !!contact },
        config: {
          display: {
            blocks: { upi_first: { name: 'UPI AutoPay', instruments: [{ method: 'upi' }] } },
            sequence: ['block.upi_first'],
            preferences: { show_default_blocks: true },
          },
        },
        notes: { product: 'Shree Yantra Premium Monthly' },
        theme: { color: '#b88621' },
        modal: { confirm_close: true, handleback: true, animation: true },
        timeout: 600,
      };

      const effectiveOrderId = session?.orderId || (session?.providerSubscriptionId?.startsWith('order_') ? session?.providerSubscriptionId : undefined);
      if (session?.providerSubscriptionId?.startsWith('sub_') && !session?.providerSubscriptionId?.startsWith('sub_test_')) {
        checkoutOptions.subscription_id = session.providerSubscriptionId;
      } else if (effectiveOrderId) {
        checkoutOptions.order_id = effectiveOrderId;
        checkoutOptions.amount = session?.upfrontAmountPaise;
      } else {
        checkoutOptions.amount = session?.upfrontAmountPaise || (sessionTrialEligible ? 100 : (config?.monthlyAmountPaise || DEFAULT_MONTHLY_AMOUNT_PAISE));
      }

      const subscriptionId = checkoutOptions.subscription_id;
      const result = await RazorpayCheckout.open(checkoutOptions);

      const orderId = result.razorpay_order_id || session?.orderId;
      if (!result.razorpay_payment_id) {
        throw new Error(hi ? 'भुगतान की पुष्टि अधूरी है।' : 'Payment confirmation is incomplete.');
      }

      try {
        const verified = await verifyPaymentSubscription({
          razorpay_payment_id: result.razorpay_payment_id,
          razorpay_subscription_id: subscriptionId || session?.providerSubscriptionId,
          razorpay_order_id: orderId,
          razorpay_signature: result.razorpay_signature,
        });
        if (!verified.subscription.entitlementActive) throw new Error('Payment confirmation is pending.');
        await finish(verified);
      } catch (verifyError) {
        // Recovery check in case of slight network delay
        await new Promise((resolve) => setTimeout(resolve, 1400));
        const recovered = await recoverStatus().catch(() => false);
        if (!recovered) throw verifyError;
      }
    } catch (raw: any) {
      const failure = checkoutFailure(raw);
      if (failure.cancelled) {
        setError('');
        track('subscribe_cancelled', undefined, { provider: 'razorpay' });
        return;
      }
      hError();
      setError(failure.authenticationFailed
        ? (hi ? 'भुगतान पूरा नहीं हुआ। दोबारा प्रयास करें या दूसरा भुगतान तरीका चुनें। यदि पैसा कटा है तो “स्थिति जाँचें” दबाएँ।' : 'Payment was not completed. Retry or choose another payment method. If money was debited, tap “Check payment status”.')
        : (hi ? 'भुगतान पूरा नहीं हो सका। कृपया दोबारा प्रयास करें।' : 'Payment could not be completed. Please try again.'));
      track('subscribe_failed', undefined, { provider: 'razorpay', cancelled: false });
    } finally {
      paymentBusy.current = false;
      setProcessing(false);
    }
  };

  useEffect(() => {
    const offer = requestedOffer.current;
    if (!offer || loading) return;
    requestedOffer.current = undefined;
    if (navigation.isFocused() && config?.enabled && !error && offer.trialEligible === trialEligible
      && offer.monthlyAmountPaise === config.monthlyAmountPaise
      && (!trialEligible || (config.trialAmountPaise === 100 && config.trialDays === 7))) {
      void startPayment();
    }
  });

  const monthlyAmount = money(config?.monthlyAmountPaise || DEFAULT_MONTHLY_AMOUNT_PAISE);
  const upfrontAmount = money(trialEligible
    ? (config?.trialAmountPaise || 100)
    : (config?.monthlyAmountPaise || DEFAULT_MONTHLY_AMOUNT_PAISE));
  const panelBg = theme.isDark ? 'rgba(9,8,12,0.88)' : '#ffffff';

  return (
    <View style={[styles.root, { backgroundColor: theme.bgDeep }]}>
      <CosmicBackground />
      <TopBar
        title={hi ? 'सुरक्षित भुगतान' : 'Secure payment'}
        onBack={() => { hTap(); navigation.goBack(); }}
        right={<BellIcon color={theme.gold1} size={20} />}
        onRight={() => navigation.navigate('Notifications')}
      />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 36 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.headingWrap}>
          <Text style={[styles.eyebrow, { color: theme.gold1 }]}>{hi ? 'SHREE YANTRA PREMIUM' : 'SHREE YANTRA PREMIUM'}</Text>
          <Text style={[styles.heading, { color: theme.text }]}>
            {trialEligible
              ? (hi ? 'पहले 7 दिन केवल ₹1' : 'First 7 days for just ₹1')
              : (hi ? `${monthlyAmount} में Premium जारी रखें` : `Continue Premium for ${monthlyAmount}`)}
          </Text>
          <Text style={[styles.subheading, { color: theme.textSoft }]}>
            {trialEligible
              ? (hi ? `इसके बाद ${monthlyAmount} प्रति माह स्वतः भुगतान होगा। सदस्यता कभी भी रद्द की जा सकती है।` : `After that, ${monthlyAmount} is charged automatically every month. Cancel anytime.`)
              : (hi ? `आज ${monthlyAmount} का भुगतान होगा। अगला स्वतः भुगतान एक महीने बाद होगा।` : `Pay ${monthlyAmount} today. The next automatic payment will be one month later.`)}
          </Text>
        </View>

        <LinearGradient
          colors={theme.isDark ? ['rgba(33,23,8,0.92)', 'rgba(8,8,12,0.96)'] : ['#fffaf0', '#ffffff']}
          style={[styles.planCard, { borderColor: theme.cardBorder }]}
        >
          <View style={styles.planTop}>
            <View>
              <Text style={[styles.planLabel, { color: theme.textMuted }]}>{hi ? 'आज देय राशि' : 'PAYABLE TODAY'}</Text>
              <Text style={[styles.price, { color: theme.goldText }]}>{upfrontAmount}</Text>
            </View>
            <View style={[styles.secureBadge, { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(233,184,80,0.1)' : '#fff' }]}>
              <ShieldIcon color={theme.gold1} />
              <Text style={[styles.secureBadgeText, { color: theme.text }]}>
                {config?.sandbox ? (hi ? 'टेस्ट मोड' : 'Sandbox Mode') : (hi ? 'सुरक्षित' : 'Secure')}
              </Text>
            </View>
          </View>

          <View style={[styles.timeline, { borderTopColor: theme.line }]}>
            <View style={styles.timelineRow}>
              <View style={[styles.dot, { backgroundColor: theme.gold1 }]} />
              <View style={styles.timelineCopy}>
                <Text style={[styles.timelineTitle, { color: theme.text }]}>{hi ? `आज ${upfrontAmount}` : `${upfrontAmount} today`}</Text>
                <Text style={[styles.timelineText, { color: theme.textSoft }]}>
                  {hi ? 'UPI ऐप या कार्ड से एक बार AutoPay मंज़ूर करें' : 'Approve AutoPay once with UPI or card'}
                </Text>
              </View>
            </View>
            <View style={styles.timelineRow}>
              <View style={[styles.dot, { backgroundColor: '#4ade80' }]} />
              <View style={styles.timelineCopy}>
                <Text style={[styles.timelineTitle, { color: theme.text }]}>{hi ? `${indiaDate(trialEnd.toISOString(), true)} से ${monthlyAmount}/माह` : `${monthlyAmount}/month from ${indiaDate(trialEnd.toISOString())}`}</Text>
                <Text style={[styles.timelineText, { color: theme.textSoft }]}>{hi ? 'बाद में हर महीने अपने आप कटेगा' : 'Then automatically every month'}</Text>
              </View>
            </View>
          </View>
        </LinearGradient>

        <View style={[styles.consent, { borderColor: theme.cardBorder, backgroundColor: panelBg }]}>
          <Text style={[styles.consentText, { color: theme.textSoft }]}>
            {hi
              ? (trialEligible
                ? `मैं सहमत हूँ कि आज ${upfrontAmount} लिया जाएगा। 7 दिन बाद ${monthlyAmount} प्रति माह स्वतः भुगतान होगा, जब तक मैं सदस्यता रद्द नहीं करता/करती।`
                : `मैं सहमत हूँ कि आज ${upfrontAmount} लिया जाएगा। एक महीने बाद ${monthlyAmount} प्रति माह स्वतः भुगतान होगा, जब तक मैं सदस्यता रद्द नहीं करता/करती।`)
              : (trialEligible
                ? `I agree to pay ${upfrontAmount} today. After 7 days, ${monthlyAmount} will be charged automatically every month until I cancel.`
                : `I agree to pay ${upfrontAmount} today. After one month, ${monthlyAmount} will be charged automatically every month until I cancel.`)}
          </Text>
        </View>

        <Pressable onPress={() => openLegalPage('terms', hi)} style={styles.termsLink}>
          <Text style={[styles.termsText, { color: theme.goldText }]}>{hi ? 'सदस्यता और रद्द करने की शर्तें पढ़ें' : 'Read subscription and cancellation terms'}</Text>
        </Pressable>

        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

        <Pressable disabled={loading || processing || checking || !config?.enabled} onPress={() => void startPayment()} style={({ pressed }) => [styles.payWrap, (pressed || processing) && { opacity: 0.88, transform: [{ scale: 0.99 }] }]}>
          <LinearGradient colors={theme.buttonGradient} style={styles.payButton}>
            {loading || processing ? <ActivityIndicator color={theme.buttonInk} /> : <ShieldIcon color={theme.buttonInk} />}
            <Text style={[styles.payText, { color: theme.buttonInk }]}>
              {processing
                ? (hi ? 'भुगतान शुरू हो रहा है…' : 'Starting payment…')
                : (hi ? `${upfrontAmount} में AutoPay शुरू करें` : `Start AutoPay for ${upfrontAmount}`)}
            </Text>
          </LinearGradient>
        </Pressable>

        <Pressable disabled={checking || processing} onPress={checkPayment} style={styles.checkLink}>
          {checking && <ActivityIndicator size="small" color={theme.gold1} />}
          <Text style={[styles.checkText, { color: theme.textSoft }]}>{hi ? 'भुगतान हो गया? स्थिति जाँचें' : 'Already paid? Check payment status'}</Text>
        </Pressable>

        <View style={styles.providerRow}>
          <ShieldIcon color={theme.textMuted} />
          <Text style={[styles.providerText, { color: theme.textMuted }]}>{hi ? 'भुगतान Razorpay द्वारा सुरक्षित रूप से संसाधित किया जाता है। ऐप कार्ड, CVV या UPI PIN नहीं रखता।' : 'Payments are processed securely by Razorpay. The app never stores your card, CVV, or UPI PIN.'}</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 22 },
  headingWrap: { alignItems: 'center', paddingHorizontal: 12, marginBottom: 18 },
  eyebrow: { fontFamily: fonts.cinzelSemi, fontSize: 10.5, letterSpacing: 1.6, marginBottom: 8 },
  heading: { fontFamily: fonts.playfairBold, fontSize: 28, lineHeight: 35, textAlign: 'center' },
  subheading: { fontFamily: fonts.inter, fontSize: 13.5, lineHeight: 20, textAlign: 'center', marginTop: 8 },
  planCard: { borderWidth: 1, borderRadius: radii.lg, padding: 18, overflow: 'hidden' },
  planTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  planLabel: { fontFamily: fonts.interSemi, fontSize: 10, letterSpacing: 1.1 },
  price: { fontFamily: fonts.cinzelSemi, fontSize: 34, marginTop: 4 },
  secureBadge: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderRadius: radii.pill, paddingHorizontal: 11, paddingVertical: 7 },
  secureBadgeText: { fontFamily: fonts.interSemi, fontSize: 11.5 },
  timeline: { borderTopWidth: 1, marginTop: 16, paddingTop: 14, gap: 14 },
  timelineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  dot: { width: 9, height: 9, borderRadius: 5, marginTop: 5 },
  timelineCopy: { flex: 1 },
  timelineTitle: { fontFamily: fonts.interSemi, fontSize: 13.5 },
  timelineText: { fontFamily: fonts.inter, fontSize: 11.5, lineHeight: 17, marginTop: 2 },
  consent: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderWidth: 1, borderRadius: radii.lg, padding: 14, marginTop: 14 },
  consentText: { flex: 1, fontFamily: fonts.inter, fontSize: 12, lineHeight: 18 },
  termsLink: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 10 },
  termsText: { fontFamily: fonts.interSemi, fontSize: 11.5, textDecorationLine: 'underline' },

  error: { fontFamily: fonts.interMed, fontSize: 12, lineHeight: 18, color: '#ef6767', textAlign: 'center', marginBottom: 10, paddingHorizontal: 8 },
  payWrap: { borderRadius: radii.pill, overflow: 'hidden', shadowColor: '#d49b2d', shadowOpacity: 0.32, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  payButton: { minHeight: 54, borderRadius: radii.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 18 },
  payText: { fontFamily: fonts.interBold, fontSize: 14.5, textAlign: 'center' },
  checkLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 15 },
  checkText: { fontFamily: fonts.interSemi, fontSize: 11.5, textDecorationLine: 'underline' },
  providerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: 9, paddingHorizontal: 12, marginTop: 4 },
  providerText: { flex: 1, maxWidth: 390, fontFamily: fonts.inter, fontSize: 10.5, lineHeight: 16, textAlign: 'left' },
});
