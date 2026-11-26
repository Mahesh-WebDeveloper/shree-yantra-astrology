import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';
import { PalmReportDiagram } from './PalmReportDiagram';

export function PalmCaptureGuide({ lang, hand }: { lang: 'hi' | 'en'; hand: 'left' | 'right' }) {
  const { theme } = useTheme();
  const text = (hi: string, en: string) => lang === 'hi' ? hi : en;

  return (
    <View style={[styles.guide, { backgroundColor: theme.cardBg2, borderColor: theme.cardBorder }]}>
      <View style={styles.examples}>
        <View style={styles.example}>
          <View style={[styles.diagram, { backgroundColor: theme.bgDeep, borderColor: theme.gold3 }]}>
            <PalmReportDiagram side={hand} />
            <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} viewBox="0 0 120 106" accessibilityElementsHidden>
              <Path d="M9 24V9h15m72 0h15v15m0 58v15H96m-72 0H9V82" stroke={theme.goldText} strokeWidth={2.2} fill="none" strokeLinecap="round" />
            </Svg>
          </View>
          <Text style={[styles.label, { color: theme.text }]}>{text('पूरी हथेली', 'Entire palm')}</Text>
          <Text style={[styles.caption, { color: theme.textSoft }]}>
            {text('उँगलियों के सिरों से कलाई तक। अँगूठा और दोनों किनारे भी दिखें।', 'Include the fingertips, thumb, sides of the palm and wrist crease.')}
          </Text>
        </View>
        <View style={styles.example}>
          <View style={[styles.diagram, { backgroundColor: theme.bgDeep, borderColor: theme.gold3 }]}>
            <Svg width="100%" height="100%" viewBox="0 0 120 106" accessibilityElementsHidden>
              <Rect x={27} y={24} width={66} height={13} rx={4} fill="none" stroke={theme.goldText} strokeWidth={2.5} />
              <Path d="M63 39v25m-4-4 4 4 4-4m-20 4 7-15m25 15-7-15" stroke={theme.goldText} strokeWidth={1.7} fill="none" strokeLinecap="round" strokeDasharray="2 4" />
              <Path d="M21 78c10 0 18-1 28-3l14-4c5-1 8 2 6 5m-20 4 28-4 16-1c4 0 6 4 2 6l-21 7c-5 2-9 3-16 3H21" fill="none" stroke={theme.goldText} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </View>
          <Text style={[styles.label, { color: theme.text }]}>{text('ऊपर से सीधी फोटो', 'Straight from above')}</Text>
          <Text style={[styles.caption, { color: theme.textSoft }]}>
            {text('फोन ठीक ऊपर और हथेली के बराबर रखें। रेखाएँ साफ़ दिखने पर फोटो लें।', 'Hold the phone directly above and parallel to your palm. Capture when the lines are in focus.')}
          </Text>
        </View>
      </View>
      <Text style={[styles.tip, { color: theme.textSoft, borderTopColor: theme.cardBorder }]}>
        {text('खिड़की की हल्की रोशनी में लें। चमक दिखे तो फ्लैश बंद करें या हाथ की जगह बदलकर एक और सीधी फोटो लें।', 'Use soft light from a window. If there is glare, turn off the flash or move your hand and take another straight-on photo.')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  guide: { marginTop: 8, borderWidth: 1, borderRadius: 16, padding: 10 },
  examples: { flexDirection: 'row', gap: 10 },
  example: { flex: 1, minWidth: 0 },
  diagram: { height: 104, borderWidth: 1, borderRadius: 12, padding: 7, overflow: 'hidden' },
  label: { fontFamily: fonts.devanagariBold, fontSize: 13, lineHeight: 20, marginTop: 6 },
  caption: { fontSize: 12, lineHeight: 18 },
  tip: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, marginTop: 10, fontSize: 12, lineHeight: 19 },
});
