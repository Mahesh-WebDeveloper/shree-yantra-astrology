import { openLegalPage } from '../lib/legalLinks';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Rect, Line, Polyline } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';
import { Theme, fonts } from '../theme/tokens';
import { Page } from '../components/Page';
import { Card } from '../components/Card';
import { GlassReflection } from '../components/GlassReflection';
import { PressableScale } from '../components/PressableScale';
import { hTap } from '../lib/haptics';
import { useLang } from '../i18n/LanguageProvider';

/* ── inline icon set (stroke) ───────────────────────────────────────── */
type IconName = 'shield' | 'mail' | 'doc' | 'trash';
const sp = (c: string) => ({ width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none' as const, stroke: c, strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });
function Icon({ name, color, size = 20 }: { name: IconName; color: string; size?: number }) {
  switch (name) {
    case 'shield': return <Svg {...sp(color)} width={size} height={size}><Path d="M12 2l8 4v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z" /><Polyline points="9 12 11 14 15 10" /></Svg>;
    case 'mail': return <Svg {...sp(color)}><Rect x={3} y={5} width={18} height={14} rx={2} /><Polyline points="3 7 12 13 21 7" /></Svg>;
    case 'doc': return <Svg {...sp(color)}><Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><Polyline points="14 2 14 8 20 8" /><Line x1={8} y1={13} x2={16} y2={13} /><Line x1={8} y1={17} x2={13} y2={17} /></Svg>;
    case 'trash': return <Svg {...sp(color)}><Polyline points="3 6 5 6 21 6" /><Path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></Svg>;
  }
}

function SectionLabel({ text, theme }: { text: string; theme: Theme }) {
  return <Text accessibilityRole="header" style={[styles.section, { color: theme.goldText }]}>{text}</Text>;
}

function ActionRow({ icon, title, sub, onPress, theme, last, destructive }: {
  icon: IconName; title: string; sub: string; onPress: () => void; theme: Theme; last?: boolean; destructive?: boolean;
}) {
  const color = destructive ? (theme.isDark ? '#ff8585' : '#c0392b') : theme.text;
  return (
    <PressableScale
      onPress={onPress}
      ripple={theme.ripple}
      style={[styles.row, { borderBottomColor: theme.line, marginHorizontal: -2, paddingHorizontal: 2 }, last && styles.noBorder]}
    >
      <View style={[styles.icCircle, { borderColor: destructive ? 'rgba(192,57,43,0.4)' : theme.cardBorder, backgroundColor: destructive ? 'rgba(192,57,43,0.08)' : (theme.isDark ? 'rgba(233,184,80,0.10)' : '#ffffff') }]}>
        <Icon name={icon} color={destructive ? (theme.isDark ? '#ff8585' : '#c0392b') : theme.gold1} />
      </View>
      <View style={styles.body}>
        <Text style={[styles.title, { color }]}>{title}</Text>
        <Text style={[styles.sub, { color: theme.textMuted }]}>{sub}</Text>
      </View>
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={theme.gold2} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Polyline points="9 18 15 12 9 6" /></Svg>
    </PressableScale>
  );
}

export function PrivacySecurityScreen({ navigation }: any) {
  const { theme } = useTheme();
  const hi = useLang().lang === 'hi';
  const reflection = <GlassReflection accent={theme.gold1} dark={theme.isDark} />;

  return (
    <Page title={hi ? 'गोपनीयता और सुरक्षा' : 'Privacy & Security'} onBack={() => { hTap(); navigation.goBack(); }}>
      <Card contentStyle={styles.intro}>
        {reflection}
        <View style={[styles.shieldWrap, { borderColor: theme.cardBorder, backgroundColor: theme.isDark ? 'rgba(233,184,80,0.10)' : '#ffffff' }]}>
          <Icon name="shield" color={theme.gold1} size={30} />
        </View>
        <Text style={[styles.introTitle, { color: theme.text }]}>{hi ? 'आपकी जानकारी सुरक्षित है' : 'Your data is protected'}</Text>
        <Text style={[styles.introSub, { color: theme.textMuted }]}>{hi ? 'गोपनीयता नीति पढ़ें और अपने खाते की जानकारी से जुड़े अनुरोध भेजें।' : 'Read our privacy policy and make requests about your account data.'}</Text>
      </Card>

      <SectionLabel text={hi ? 'नीतियाँ' : 'Policies'} theme={theme} />
      <Card padded={false} contentStyle={styles.listCard}>
        {reflection}
        <ActionRow icon="doc" title={hi ? 'गोपनीयता नीति' : 'Privacy Policy'} sub={hi ? 'हम आपकी जानकारी कैसे संभालते हैं' : 'How we handle your information'} onPress={() => { hTap(); openLegalPage('privacy', hi); }} theme={theme} />
        <ActionRow icon="doc" title={hi ? 'सेवा की शर्तें' : 'Terms of Service'} sub={hi ? 'हमारे नियम और शर्तें' : 'Our terms & conditions'} onPress={() => { hTap(); openLegalPage('terms', hi); }} theme={theme} last />
      </Card>

      <SectionLabel text={hi ? 'खाता और आपकी जानकारी' : 'Account & Personal Data'} theme={theme} />
      <Card padded={false} contentStyle={styles.listCard}>
        {reflection}
        <ActionRow icon="mail" title={hi ? 'अपनी जानकारी या शिकायत के बारे में लिखें' : 'Data Request / Grievance'} sub={hi ? 'अपनी जानकारी की कॉपी लेने, उसमें सुधार करने या उसे हटाने के लिए हमसे संपर्क करें' : 'Contact support for a copy, correction or deletion of your data'} onPress={() => { hTap(); navigation.navigate('Help'); }} theme={theme} />
        <ActionRow icon="trash" title={hi ? 'खाता और जानकारी हटाएँ' : 'Delete account and data'} sub={hi ? 'वेबसाइट पर अनुरोध भेजें' : 'Request deletion on our website'} onPress={() => { hTap(); openLegalPage('delete-account', hi); }} theme={theme} destructive last />
      </Card>

    </Page>
  );
}

const styles = StyleSheet.create({
  intro: { alignItems: 'center', paddingVertical: 22 },
  shieldWrap: { width: 56, height: 56, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  introTitle: { fontFamily: fonts.playfairBold, fontSize: 18 },
  introSub: { fontFamily: fonts.inter, fontSize: 12.5, lineHeight: 18, textAlign: 'center', marginTop: 6, paddingHorizontal: 8 },

  section: { fontFamily: fonts.cinzelSemi, fontSize: 13, letterSpacing: 1.4, marginTop: 22, marginBottom: 10, marginLeft: 2 },
  listCard: { paddingHorizontal: 14 },

  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, borderBottomWidth: 1 },
  noBorder: { borderBottomWidth: 0 },
  icCircle: { width: 38, height: 38, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0 },
  title: { fontFamily: fonts.interSemi, fontSize: 14 },
  sub: { fontFamily: fonts.inter, fontSize: 11.5, marginTop: 2, lineHeight: 16 },

});
