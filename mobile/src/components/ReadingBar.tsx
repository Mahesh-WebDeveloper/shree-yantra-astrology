import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Theme } from '../theme/tokens';
import { ReadingScale, READING_SCALES } from '../hooks/useReadingPrefs';

export function ReadingBar({ scale, chooseScale, theme, lang }: {
  scale: ReadingScale; chooseScale: (size: ReadingScale) => void; theme: Theme; lang: string;
}) {
  const [width, setWidth] = useState(0);
  const origin = useRef(0);
  const index = READING_SCALES.indexOf(scale);
  const max = READING_SCALES.length - 1;
  const select = (x: number) => {
    if (width > 0) chooseScale(READING_SCALES[Math.min(max, Math.max(0, Math.round(x / width * max)))]);
  };
  const hi = lang === 'hi';
  const label = hi ? 'अक्षरों का आकार' : 'Text size';
  return <View style={[styles.panel,{backgroundColor:theme.cardBg,borderColor:theme.cardBorder}]}>
    <View style={styles.caption}>
      <Text style={{color:theme.textSoft}}>{label}</Text>
      <Text style={[styles.value,{color:theme.goldText}]}>{scale}×</Text>
    </View>
    <View style={styles.slider} accessible accessibilityRole="adjustable"
      accessibilityLabel={hi ? 'अक्षरों का आकार' : 'Text size'}
      accessibilityValue={{min:90,max:135,now:Math.round(scale*100),text:Math.round(scale*100)+'%'}}
      accessibilityActions={[{name:'increment'},{name:'decrement'}]}
      onAccessibilityAction={e => chooseScale(READING_SCALES[Math.max(0, Math.min(max, index + (e.nativeEvent.actionName === 'increment' ? 1 : -1)))])}
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
      onResponderGrant={e => {origin.current=e.nativeEvent.pageX-e.nativeEvent.locationX; select(e.nativeEvent.locationX);}}
      onResponderMove={e => select(e.nativeEvent.pageX-origin.current)}>
      <View pointerEvents="none" style={styles.ruler}>
        {READING_SCALES.map((value, i) => {
          const selected = index === i;
          const major = [0, 2, 5, max].includes(i);
          return <View key={value} style={[styles.mark, {left:width*i/max}]}>
            <View style={{height:selected ? 19 : major ? 14 : 7, width:selected ? 3 : 2,
              borderRadius:2, backgroundColor:selected || major ? theme.goldText : theme.textMuted}} />
            {major && <Text style={[styles.tickLabel,{color:selected ? theme.goldText : theme.textSoft}]}>{value}</Text>}
          </View>;
        })}
      </View>
    </View>
  </View>;
}
const styles = StyleSheet.create({
  panel:{borderWidth:1,borderRadius:16,paddingHorizontal:24,paddingTop:8,marginBottom:12},
  caption:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},
  value:{fontSize:17,fontWeight:'700',fontVariant:['tabular-nums']},
  slider:{minHeight:52,justifyContent:'center'},
  ruler:{height:42},
  mark:{position:'absolute',width:36,marginLeft:-18,height:20,alignItems:'center',justifyContent:'flex-end'},
  tickLabel:{position:'absolute',top:21,fontSize:10,fontVariant:['tabular-nums']},
});
