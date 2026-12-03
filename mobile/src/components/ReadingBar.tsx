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
  const letter = hi ? 'अ' : 'A';
  return <View style={styles.row}>
    <Text style={{color:theme.textSoft}}>{hi ? 'अक्षरों का आकार' : 'Text size'}</Text>
    <Text style={{color:theme.goldText, fontSize:13}}>{letter}</Text>
    <View style={styles.slider} accessible accessibilityRole="adjustable"
      accessibilityLabel={hi ? 'अक्षरों का आकार' : 'Text size'}
      accessibilityValue={{min:90,max:135,now:Math.round(scale*100),text:Math.round(scale*100)+'%'}}
      accessibilityActions={[{name:'increment'},{name:'decrement'}]}
      onAccessibilityAction={e => chooseScale(READING_SCALES[Math.max(0, Math.min(max, index + (e.nativeEvent.actionName === 'increment' ? 1 : -1)))])}
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
      onResponderGrant={e => {origin.current=e.nativeEvent.pageX-e.nativeEvent.locationX; select(e.nativeEvent.locationX);}}
      onResponderMove={e => select(e.nativeEvent.pageX-origin.current)}>
      <View pointerEvents="none" style={[styles.track,{backgroundColor:theme.cardBorder}]}>
        <View style={[styles.fill,{backgroundColor:theme.gold2,width:width*index/max}]} />
        <View style={[styles.thumb,{left:width*index/max-8,backgroundColor:theme.goldText}]} />
      </View>
    </View>
    <Text style={{color:theme.goldText,fontSize:21}}>{letter}</Text>
  </View>;
}
const styles = StyleSheet.create({
  row:{flexDirection:'row',alignItems:'center',gap:14,paddingHorizontal:8},
  slider:{flex:1,height:44,justifyContent:'center'},
  track:{height:4,borderRadius:2},fill:{height:4,borderRadius:2},
  thumb:{position:'absolute',top:-6,height:16,width:16,borderRadius:8},
});
