import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../theme/ThemeProvider';

export function InsightPanel({title,children}:{title:string;children:React.ReactNode}) {
  const {theme:t}=useTheme();
  return <LinearGradient colors={t.isDark?['#302419','#181514']:['#fff1d7','#fffaf4']} style={[css.panel,{borderColor:t.cardBorder}]}>
    <Text style={{fontSize:19,lineHeight:27,fontWeight:'700',color:t.text}}>{title}</Text>
    {children}
  </LinearGradient>;
}
export function Choice({label,onPress,active=false,disabled=false}:{label:string;onPress:()=>void;active?:boolean;disabled?:boolean}) {
  const {theme:t}=useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{selected:active,disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[css.choice,{opacity:disabled?.45:pressed?.7:1,backgroundColor:active?'#f7d594':t.cardBg,borderColor:active?'#ebbf70':t.cardBorder}]}>
    <Text style={{fontSize:14,lineHeight:21,fontWeight:'600',color:active?'#39220f':t.goldText}}>{label}</Text>
  </Pressable>;
}
export function Copy({children}:{children:React.ReactNode}){
  const {theme}=useTheme();
  return <Text style={{color:theme.text,fontSize:15,lineHeight:23}}>{children}</Text>;
}
export function Row({children}:{children:React.ReactNode}){return <View style={css.row}>{children}</View>}
const css=StyleSheet.create({
  panel:{borderRadius:20,borderWidth:1,padding:15,gap:12,marginTop:12},
  row:{flexDirection:'row',flexWrap:'wrap',gap:8},
  choice:{minHeight:44,paddingVertical:8,paddingHorizontal:12,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:14},
});
