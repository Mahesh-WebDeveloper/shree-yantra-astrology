import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from '@react-navigation/native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radii } from '../theme/tokens';
import { Screen } from '../components/Screen';
import { BrandHeader } from '../components/BrandHeader';
import {
  UserGlyph, CalendarIcon, ClockIcon, MapPinIcon, MailIcon,
  EditIcon, BellLine, CrownIcon, BookmarkIcon, GlobeIcon, LockIcon, HelpIcon,
  CameraIcon, ChevronIcon,
} from '../components/icons/ProfileIcons';
import { openAppDrawer } from '../navigation/AppDrawerHost';
import { useDialog, type DialogButton } from '../components/DialogProvider';
import { hTap, hSelect, hSuccess } from '../lib/haptics';
import { useCurrentUser, updateStoredUser, hasPremiumAccess } from '../lib/auth';
import { uploadAvatar, removeAvatarApi, avatarUrl } from '../lib/api';
import { useScreen } from '../context/AppConfigProvider';
import { useLang } from '../i18n/LanguageProvider';
import { useLibraryStore } from '../lib/libraryStore';
import { useUnreadCount } from '../lib/notificationStore';

const AVATAR_KEY = 'sy.avatar';
const gold = ['#f9e5af', '#ecc177'] as const;
const goldInk = '#392411';
const ripple = { color: 'rgba(145, 95, 32, 0.2)', foreground: true } as const;
const dark = {
  hero: ['#36261b', '#211914', '#161312'], panel: '#1c1815', tile: '#31261d', inset: '#12100f', line: '#6a5238',
  text: '#fff4e2', dim: '#d9c5ad', accent: '#f3ce87', purple: '#d7b9ed', purpleTile: '#34273b',
} as const;
const light = {
  hero: ['#ffeac1', '#fff4e2', '#fffaf1'], panel: '#fff9ee', tile: '#f6e7cb', inset: '#fffdf7', line: '#d4bd97',
  text: '#302419', dim: '#604d3b', accent: '#74460d', purple: '#664782', purpleTile: '#efe5f4',
} as const;
type ProfilePalette = typeof dark | typeof light;
type Icon = typeof EditIcon;
const hasHindi = (value: string) => /[\u0900-\u097F]/.test(value);

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const hindiMonths = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];

function birthDate(value: string | undefined, hi: boolean) {
  if (!value) return '';
  const [first, month, last] = value.split('-');
  const monthName = (hi ? hindiMonths : months)[Number(month) - 1];
  if (!monthName || !first || !last) return value;
  return first.length === 4 ? last + ' ' + monthName + ' ' + first : first + ' ' + monthName + ' ' + last;
}

function birthTime(value?: string) {
  if (!value) return '';
  const match = value.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return value;
  const hour = Number(match[1]);
  const period = match[3]?.toUpperCase() || (hour >= 12 ? 'PM' : 'AM');
  return String(hour % 12 || 12).padStart(2, '0') + ':' + match[2] + ' ' + period;
}

function savedDate(value: string | null | undefined, hi: boolean, showDay: boolean) {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const month = (hi ? hindiMonths : months)[date.getMonth()];
  return [showDay ? date.getDate() : null, month, date.getFullYear()].filter(Boolean).join(' ');
}

function IconTile({ icon: Glyph, palette, purple }: { icon: Icon; palette: ProfilePalette; purple?: boolean }) {
  return (
    <View style={[styles.iconTile, { backgroundColor: purple ? palette.purpleTile : palette.tile }]} importantForAccessibility="no-hide-descendants">
      <Glyph color={purple ? palette.purple : palette.accent} size={19} />
    </View>
  );
}

function Detail({ icon, label, value, palette }: { icon: Icon; label: string; value: string; palette: ProfilePalette }) {
  return (
    <View style={styles.detail}>
      <IconTile icon={icon} palette={palette} />
      <View style={styles.copy}>
        <Text style={[styles.detailLabel, hasHindi(label) && styles.hindi, { color: palette.dim }]}>{label}</Text>
        <Text style={[styles.detailValue, hasHindi(value) && styles.hindi, { color: palette.text }]}>{value}</Text>
      </View>
    </View>
  );
}

function ProfileSection({ title, palette, children }: { title: string; palette: ProfilePalette; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, hasHindi(title) && styles.hindi, { color: palette.text }]}>{title}</Text>
      <View style={[styles.panel, { backgroundColor: palette.panel, borderColor: palette.line }]}>{children}</View>
    </View>
  );
}

function ActionRow({ icon, label, subtitle, palette, onPress, bordered, purple }: {
  icon: Icon; label: string; subtitle: string; palette: ProfilePalette; onPress: () => void; bordered?: boolean; purple?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" android_ripple={ripple} onPress={onPress}
      style={[styles.actionRow, bordered && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line }]}>
      <IconTile icon={icon} palette={palette} purple={purple} />
      <View style={styles.copy}>
        <Text style={[styles.actionTitle, hasHindi(label) && styles.hindi, { color: palette.text }]}>{label}</Text>
        <Text style={[styles.actionSub, { color: palette.dim }]}>{subtitle}</Text>
      </View>
      <ChevronIcon color={palette.accent} size={18} />
    </Pressable>
  );
}

export function ProfileScreen({ navigation }: any) {
  const { theme } = useTheme();
  const palette = theme.isDark ? dark : light;
  const { fontScale } = useWindowDimensions();
  const compact = fontScale >= 1.45;
  const reduceMotion = useReducedMotion();
  const dialog = useDialog();
  const user = useCurrentUser();
  const profileConfig = useScreen('profile');
  const { lang, t } = useLang();
  const hi = lang === 'hi';
  const { saved } = useLibraryStore();
  const unread = useUnreadCount();
  const [avatar, setAvatar] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingPhoto = useRef(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    if (savingPhoto.current || !user?.id) return;
    const remote = avatarUrl(user.profile?.avatar);
    if (remote) setAvatar(remote);
    else void AsyncStorage.getItem(AVATAR_KEY).then((uri) => { if (active) setAvatar(uri); }).catch(() => {});
    return () => { active = false; };
  }, [user?.id, user?.profile?.avatar]));

  useEffect(() => { setPhotoFailed(false); }, [avatar]);
  const entrance = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduceMotion) return;
    entrance.setValue(0);
    const motion = Animated.timing(entrance, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false });
    motion.start();
    return () => motion.stop();
  }, [entrance, reduceMotion]);
  const enterStyle = reduceMotion ? undefined : { transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [9, 0] }) }] };

  const changePhoto = async (uri: string | null) => {
    if (!user || savingPhoto.current) return;
    const previous = avatar;
    savingPhoto.current = true;
    setSaving(true);
    setAvatar(uri);
    try {
      if (uri) {
        const result = await uploadAvatar(uri);
        const remote = avatarUrl(result.avatar) || uri;
        await updateStoredUser({ profile: { avatar: result.avatar } });
        await AsyncStorage.setItem(AVATAR_KEY, remote).catch(() => {});
        setAvatar(remote);
      } else {
        await removeAvatarApi();
        await updateStoredUser({ profile: { avatar: undefined } });
        await AsyncStorage.removeItem(AVATAR_KEY).catch(() => {});
      }
      hSuccess();
    } catch {
      setAvatar(previous);
      dialog(hi ? 'फ़ोटो अपडेट नहीं हुई' : 'Photo couldn’t be updated',
        hi ? 'इंटरनेट जाँचकर फिर कोशिश करें।' : 'Check your connection and try again.');
    } finally {
      savingPhoto.current = false;
      setSaving(false);
    }
  };

  const choosePhoto = async (camera: boolean) => {
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          dialog(hi ? 'कैमरा अनुमति आवश्यक' : 'Camera permission needed',
            hi ? 'सेटिंग्स में कैमरा एक्सेस की अनुमति दें।' : 'Allow camera access in Settings to take a profile photo.');
          return;
        }
      } else {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          dialog(hi ? 'फ़ोटो की अनुमति आवश्यक' : 'Photo access needed',
            hi ? 'प्रोफ़ाइल फ़ोटो चुनने के लिए गैलरी की अनुमति दें।' : 'Allow photo access to choose a profile photo.');
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.85 };
      const result = await (camera ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
      const uri = !result.canceled && result.assets[0]?.uri;
      if (uri) await changePhoto(uri);
    } catch {
      dialog(hi ? 'फ़ोटो नहीं खुली' : 'Couldn’t open the photo picker', hi ? 'फिर कोशिश करें।' : 'Try again.');
    }
  };

  const showPhotoOptions = () => {
    hTap();
    const options: DialogButton[] = [
      { text: hi ? 'फ़ोटो लें' : 'Take Photo', onPress: () => { void choosePhoto(true); } },
      { text: hi ? 'गैलरी से चुनें' : 'Choose from Gallery', onPress: () => { void choosePhoto(false); } },
    ];
    if (avatar) options.push({
      text: hi ? 'फ़ोटो हटाएँ' : 'Remove Photo', style: 'destructive',
      onPress: () => dialog(hi ? 'प्रोफ़ाइल फ़ोटो हटाएँ?' : 'Remove profile photo?', undefined, [
        { text: hi ? 'रखें' : 'Keep', style: 'cancel' },
        { text: hi ? 'हटाएँ' : 'Remove', style: 'destructive', onPress: () => { void changePhoto(null); } },
      ]),
    });
    options.push({ text: hi ? 'रद्द करें' : 'Cancel', style: 'cancel' });
    dialog(hi ? 'प्रोफ़ाइल फ़ोटो' : 'Profile Photo', undefined, options);
  };

  const open = (screen: string, params?: object) => { hTap(); navigation.navigate(screen, params); };
  const displayName = user?.name?.trim() || (hi ? 'मेरी प्रोफ़ाइल' : 'My Profile');
  const since = savedDate(user?.createdAt, hi, false);
  const active = hasPremiumAccess(user);
  const trial = active && (user?.access?.source === 'trial' ||
    (!user?.access && !!user?.subscription?.trialEndsAt && new Date(user.subscription.trialEndsAt).getTime() > Date.now()));
  const until = savedDate(user?.access ? user.access.expiresAt : user?.subscription?.accessUntil, hi, true);
  const membership = trial ? (hi ? 'ट्रायल सक्रिय' : 'Trial active') : active
    ? profileConfig.t('premiumBadge', hi ? 'प्रीमियम सदस्य' : 'Premium member')
    : (hi ? 'मुफ़्त खाता' : 'Free account');
  const membershipSub = active ? (until ? (hi ? until + ' तक पहुँच' : 'Access through ' + until) : (hi ? 'प्रीमियम सक्रिय है' : 'Premium is active'))
    : (hi ? 'प्रीमियम प्लान देखें' : 'View premium plan');
  const edit = t('profile.editProfile', 'Edit Profile');
  const unset = hi ? 'जानकारी नहीं भरी' : 'Not set';
  const details = [
    { icon: MapPinIcon, label: t('profile.place', 'Place of Birth'), value: user?.profile?.place || unset },
    { icon: MailIcon, label: user?.phone ? t('profile.mobile', 'Mobile') : t('profile.email', 'Email'), value: user?.phone || user?.email || unset },
  ];
  if (user?.phone && user?.email) details.push({ icon: MailIcon, label: t('profile.email', 'Email'), value: user.email });

  return (
    <Screen header={<BrandHeader onMenu={openAppDrawer} onBell={() => open('Notifications')} />}>
      <Animated.View style={[styles.heroWrap, enterStyle]}>
        <LinearGradient colors={palette.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { borderColor: palette.line }]}>
          {!compact && (
            <View style={styles.ornament} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Svg width={151} height={151} viewBox="0 0 150 150" fill="none" stroke={palette.accent}>
                <Circle cx={75} cy={75} r={72} strokeOpacity={0.24} /><Circle cx={75} cy={75} r={59} strokeOpacity={0.32} strokeDasharray="1.5 5" />
                <Path d="M75 21l54 54-54 54-54-54zM75 47l4 24 24 4-24 4-4 24-4-24-24-4 24-4z" strokeOpacity={0.21} />
              </Svg>
            </View>
          )}
          <View style={[styles.identity, compact && styles.identityStacked]}>
            <Pressable onPress={showPhotoOptions} disabled={!user || saving} accessibilityRole="button" accessibilityState={{ busy: saving, disabled: !user || saving }}
              accessibilityLabel={hi ? 'प्रोफ़ाइल फ़ोटो बदलें' : 'Change profile photo'} style={styles.avatar}>
              <LinearGradient colors={gold} style={styles.avatarRim}>
                <View style={[styles.avatarCenter, { backgroundColor: palette.inset }]}>
                  {user && avatar && !photoFailed ? <Image source={{ uri: avatar }} style={styles.avatarImage} resizeMode="cover" resizeMethod="resize"
                    fadeDuration={0} onError={() => setPhotoFailed(true)} /> : <UserGlyph color={palette.accent} size={43} />}
                </View>
              </LinearGradient>
              <View style={[styles.camera, { backgroundColor: palette.inset, borderColor: palette.line }]}>
                {saving ? <ActivityIndicator size="small" color={palette.accent} /> : <CameraIcon size={18} color={palette.accent} />}
              </View>
            </Pressable>
            <View style={styles.copy}>
              {!!user?.name?.trim() && <Text style={[styles.eyebrow, hi && styles.hindi, { color: palette.accent }]}>{hi ? 'मेरी प्रोफ़ाइल' : 'MY PROFILE'}</Text>}
              <Text accessibilityRole="header" style={[styles.name, hasHindi(displayName) && styles.hindi, { color: palette.text }]}>{displayName}</Text>
              {!!since && <Text style={[styles.since, { color: palette.dim }]}>{hi ? since + ' से सदस्य' : 'Member since ' + since}</Text>}
            </View>
          </View>
          {!!user && (
            <Pressable accessibilityRole="button" android_ripple={ripple} style={styles.edit} onPress={() => open('EditProfile')}>
              <LinearGradient colors={gold} style={styles.editFill}>
                <EditIcon color={goldInk} size={18} />
                <Text style={[styles.editLabel, hi && styles.hindi]}>{edit}</Text>
                <ChevronIcon color={goldInk} size={17} />
              </LinearGradient>
            </Pressable>
          )}
        </LinearGradient>
      </Animated.View>

      {!!user && (
        <>
          <Pressable accessibilityRole="button" android_ripple={ripple} onPress={() => open(active ? 'ManageSubscription' : 'Subscribe')}
            style={[styles.membership, { backgroundColor: active ? palette.tile : palette.panel, borderColor: palette.line }]}>
            <IconTile icon={CrownIcon} palette={palette} />
            <View style={styles.copy}>
              <Text style={[styles.actionTitle, hasHindi(membership) && styles.hindi, { color: palette.text }]}>{membership}</Text>
              <Text style={[styles.actionSub, { color: palette.dim }]}>{membershipSub}</Text>
            </View>
            <ChevronIcon color={palette.accent} size={18} />
          </Pressable>

          <ProfileSection title={t('profile.myInfo', 'My Information')} palette={palette}>
            <View style={[styles.detailGrid, compact && styles.detailGridStacked]}>
              <Detail icon={CalendarIcon} label={t('profile.dob', 'Date of Birth')} value={birthDate(user.profile?.dob, hi) || unset} palette={palette} />
              <Detail icon={ClockIcon} label={t('profile.tob', 'Time of Birth')} value={birthTime(user.profile?.tob) || unset} palette={palette} />
            </View>
            {details.map((item) => <View key={item.label} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line }}><Detail {...item} palette={palette} /></View>)}
          </ProfileSection>

          <ProfileSection title={t('profile.account', 'Account')} palette={palette}>
            <ActionRow icon={BookmarkIcon} label={t('menu.Saved Library', 'Saved Library')} palette={palette} purple
              subtitle={saved.length ? (hi ? saved.length + ' सहेजे हुए' : saved.length + ' saved') : (hi ? 'सहेजे हुए ग्रंथ और ऑडियो' : 'Saved books and audio')}
              onPress={() => open('Library', { section: 'saved' })} />
            <ActionRow icon={BellLine} label={t('menu.Notifications', 'Notifications')} palette={palette} bordered
              subtitle={unread ? (hi ? unread + ' नई सूचनाएँ' : unread + ' unread') : (hi ? 'सूचनाएँ और राशिफल रिमाइंडर' : 'Alerts and daily reminders')}
              onPress={() => open('Notifications')} />
            {!active && <ActionRow icon={CrownIcon} label={t('menu.Manage Subscription', 'Manage Subscription')} palette={palette} bordered
              subtitle={hi ? 'प्लान और भुगतान की जानकारी' : 'Plan and billing details'} onPress={() => open('ManageSubscription')} />}
          </ProfileSection>
        </>
      )}

      <ProfileSection title={t('profile.preferences', 'Preferences')} palette={palette}>
        <ActionRow icon={GlobeIcon} label={t('menu.Language', 'Language')} subtitle={hi ? 'हिंदी' : 'English'} palette={palette}
          onPress={() => open('LanguageSelect', { mode: 'settings' })} />
        <ActionRow icon={LockIcon} label={t('menu.Privacy & Security', 'Privacy & Security')} palette={palette} bordered
          subtitle={hi ? 'आपका खाता और जानकारी' : 'Your account and data'} onPress={() => open('PrivacySecurity')} />
        <ActionRow icon={HelpIcon} label={t('menu.Help & Support', 'Help & Support')} palette={palette} bordered
          subtitle={hi ? 'सवाल और सहायता' : 'Answers and support'} onPress={() => open('Help')} />
      </ProfileSection>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroWrap: { marginTop: 8 },
  hero: { padding: 16, borderRadius: radii.xl, borderWidth: 1, overflow: 'hidden' },
  ornament: { position: 'absolute', top: -41, right: -36 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  identityStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  avatar: { width: 93, height: 88, justifyContent: 'center', alignItems: 'flex-start' },
  avatarRim: { width: 80, height: 80, borderRadius: 40, padding: 2 },
  avatarCenter: { flex: 1, borderRadius: 38, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%' },
  camera: { position: 'absolute', right: 0, bottom: 0, width: 44, height: 44, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0 },
  eyebrow: { fontFamily: fonts.interBold, fontSize: 10.5, letterSpacing: 1.1 },
  name: { fontFamily: fonts.playfairBold, fontSize: 26, marginTop: 2 },
  since: { fontFamily: fonts.inter, fontSize: 12, marginTop: 3 },
  hindi: { fontFamily: fonts.devanagariBold, letterSpacing: 0 },
  edit: { marginTop: 14, borderRadius: 13, overflow: 'hidden' },
  editFill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46, paddingHorizontal: 12, paddingVertical: 7 },
  editLabel: { color: goldInk, fontFamily: fonts.interBold, fontSize: 13.5, flexShrink: 1 },
  membership: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: radii.lg, minHeight: 67, padding: 11, marginTop: 10, overflow: 'hidden' },
  section: { marginTop: 19 },
  sectionTitle: { fontFamily: fonts.playfairBold, fontSize: 18, marginBottom: 8, marginHorizontal: 3 },
  panel: { borderWidth: 1, borderRadius: radii.lg, overflow: 'hidden' },
  detailGrid: { flexDirection: 'row' },
  detailGridStacked: { flexDirection: 'column' },
  detail: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 10 },
  detailLabel: { fontFamily: fonts.interSemi, fontSize: 11 },
  detailValue: { fontFamily: fonts.interSemi, fontSize: 13.5, marginTop: 2 },
  iconTile: { width: 35, height: 35, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  actionRow: { flexDirection: 'row', alignItems: 'center', minHeight: 62, gap: 10, paddingHorizontal: 11, paddingVertical: 9 },
  actionTitle: { fontFamily: fonts.interBold, fontSize: 14 },
  actionSub: { fontFamily: fonts.inter, fontSize: 12, marginTop: 2 },
});
