import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { Page } from '../components/Page';
import { ReadingBar } from '../components/ReadingBar';
import { SpeakButton } from '../components/SpeakButton';
import { homeRashifalPalette } from '../components/HomeDailyCards';
import { ZodiacWheel } from '../components/icons/WelcomeArt';
import { ServiceIcon, type ServiceIconName } from '../components/icons/ServiceIcons';
import { useLang } from '../i18n/LanguageProvider';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radii } from '../theme/tokens';
import { useReadingPrefs, readingStyle } from '../hooks/useReadingPrefs';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { getPersonalRashifal, type PersonalRashifal, type RashifalPeriod } from '../lib/api';
import { aColor, aPlanet, aSign } from '../i18n/astro';
import { hSelect } from '../lib/haptics';

const tabs = [
  ['daily','दैनिक','Daily','आज का राशिफल','Today at a glance'],
  ['week','साप्ताहिक','Weekly','इस सप्ताह का राशिफल','Your week at a glance'],
  ['month','मासिक','Monthly','इस महीने का राशिफल','Your month at a glance'],
  ['year','वार्षिक','Yearly','इस साल का राशिफल','Your year at a glance'],
] as const;
const luckySwatches: Record<string,string> = Object.fromEntries([
  ['सुनहरा','Gold','#D4A638'], ['सफ़ेद','White','#FFFFFF'], ['पीला','Yellow','#F5CE32'],
  ['क्रीम','Cream','#FFF1D0'], ['हरा','Green','#348653'], ['गुलाबी','Pink','#E595AF'],
  ['केसरिया','Saffron','#E98A2B'], ['हल्का नीला','Light blue','#8BC5EC'], ['लाल','Red','#C94440'],
  ['','Grey','#888888'], ['','Earth brown','#927453'], ['','Navy blue','#213762'],
].flatMap(([hi,en,color])=>hi ? [[hi,color],[en,color]] : [[en,color]]));
const actionPaths = {
  ask:'M4 4h16v12H9l-5 4z M8 9h8 M8 12h5',
  save:'M6 3h12v18l-6-4-6 4z', share:'M12 15V3m-4 4 4-4 4 4 M5 12v8h14v-8',
};
const icons: Record<string, ServiceIconName> = {career:'timeline', money:'gem', love_family:'milan', health:'orbit'};
function Chakra({ hi }: { hi:boolean }) {
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  const spin = useRef(new Animated.Value(0)).current;
  const [step,setStep] = useState(0);
  useEffect(()=>{
    if (reduced) return;
    const animation = Animated.loop(Animated.timing(spin,{toValue:1,duration:16000,easing:Easing.linear,useNativeDriver:true,isInteraction:false}));
    animation.start();
    const timer=setInterval(()=>setStep(s=>(s+1)%3),4500);
    return ()=>{animation.stop();clearInterval(timer);};
  },[reduced,spin]);
  const messages = hi ? ['आपकी जन्मकुंडली देख रहे हैं…','ग्रहों की चाल और पंचांग पढ़ रहे हैं…','आपका व्यक्तिगत राशिफल तैयार हो रहा है…']
    : ['Reading your birth chart…','Checking transits and the Panchang…','Preparing your personal forecast…'];
  return <View style={s.loading}><Animated.View style={{transform:[{rotate:spin.interpolate({inputRange:[0,1],outputRange:['0deg','360deg']})}]}}>
    <ZodiacWheel size={124} dark={theme.isDark}/></Animated.View>
    <Text accessibilityLiveRegion="polite" style={[s.center,{color:theme.goldText,fontFamily:hi?fonts.devanagari:fonts.inter}]}>{messages[step]}</Text></View>;
}
export function DailyPredictionScreen({navigation}:any) {
  const {theme}=useTheme(), {lang}=useLang(), hi=lang==='hi';
  const {width,fontScale}=useWindowDimensions();
  const compact=(width-32)/fontScale<380;
  const pref=useReadingPrefs();
  const [tab,setTab]=useState<RashifalPeriod>('daily');
  const [retry,setRetry]=useState(0);
  const [result,setResult]=useState<{key:string; report?:PersonalRashifal; status?:number}>();
  const [saved,setSaved]=useState(false);
  const key=[tab,lang,retry].join('|');
  useFocusEffect(useCallback(()=>{
    let active=true;
    setResult(undefined);setSaved(false);
    getPersonalRashifal(tab).then(report=>{if(active)setResult({key,report});})
      .catch(err=>{if(active)setResult({key,status:err.status||503});});
    return ()=>{active=false;};
  },[tab,key]));
  const r=result?.key===key?result.report:undefined;
  const status=result?.key===key?result.status:undefined;
  const palette=homeRashifalPalette(theme.isDark);
  const panel=[s.panel,{backgroundColor:theme.cardBg,borderColor:theme.cardBorder}];
  const body=[readingStyle(pref.scale,pref.weight,16,26),{color:theme.text,fontFamily:hi?(pref.weight?fonts.devanagariBold:fonts.devanagari):readingStyle(pref.scale,pref.weight,16,26).fontFamily}];
  const title=[s.title,{color:theme.goldText,fontFamily:hi?fonts.devanagariBold:fonts.playfairBold}];
  const label=(h:string,e:string)=>hi?h:e;
  const reportText=r?[r.top_hook,r.special_warning.message,...r.categories.flatMap(c=>[c.title,c.prediction,c.action_tip]),...r.dos_and_donts.dos,...r.dos_and_donts.donts,r.remedy.steps,r.remedy.mantra,r.remedy.mantra_count,...r.period_breakdown.map(p=>p.period+' '+p.summary),...r.auspicious_dates]:[];
  const current=tabs.find(t=>t[0]===tab)!;
  const button=(name:string,action:()=>void,icon?:keyof typeof actionPaths)=><Pressable accessibilityRole="button" onPress={action} style={({pressed})=>[s.button,{opacity:pressed?0.76:1,borderColor:theme.cardBorder,backgroundColor:icon==='ask'?palette.accent+'23':theme.cardBg2}]}>{icon&&<Svg width={22} height={22} viewBox="0 0 24 24"><Path d={actionPaths[icon]} fill="none" stroke={theme.goldText} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round"/></Svg>}<Text style={[body,{color:theme.goldText,textAlign:'center',flexShrink:1}]}>{name}</Text></Pressable>;
  return <Page title={label('मेरा राशिफल','My Rashifal')} onBack={()=>navigation.goBack()}>
    <View style={s.stack}>
      <View accessibilityRole="tablist" style={[s.row,s.tabRail,{backgroundColor:theme.cardBg2,borderColor:theme.cardBorder}]}>{tabs.map(([id,h,e])=><Pressable key={id} accessibilityRole="tab" accessibilityState={{selected:id===tab}}
        onPress={()=>{hSelect();setTab(id);}} style={[s.tab,{flexBasis:compact?'45%':'21%',backgroundColor:id===tab?theme.gold1:theme.cardBg,borderColor:theme.cardBorder}]}>
        <Text style={{color:id===tab?theme.buttonInk:theme.text,fontFamily:hi?fonts.devanagariBold:fonts.interSemi,textAlign:'center'}}>{label(h,e)}</Text></Pressable>)}</View>
      <ReadingBar {...pref} theme={theme} lang={lang}/>
      {status ? <View style={panel}><Text style={body}>{status===422?label('राशिफल के लिए जन्म की तारीख, समय और स्थान जोड़ें।','Add your birth date, time and place to see your reading.'):label('अभी आपकी रिपोर्ट तैयार नहीं हो पाई।','Your reading could not be prepared.')}</Text>
        {button(status===422?label('जन्म विवरण भरें','Edit birth details'):label('फिर कोशिश करें','Retry'),()=>status===422?navigation.navigate('EditProfile'):setRetry(n=>n+1))}</View>
        : !r ? <Chakra hi={hi}/> : <>
        {(tab==='daily'||tab==='week')&&<View style={s.row}>{[[label('शुभ रंग','Colour'),aColor(r.lucky_strip.color,lang)],[label('शुभ अंक','Number'),r.lucky_strip.number],[label('शुभ समय','Time'),r.lucky_strip.best_time]].filter(([,value])=>!!value).map(([name,value])=><View key={name} style={[panel,s.metric,{flexBasis:name===label('शुभ समय','Time')?'100%':'42%',borderColor:palette.accent+'44',backgroundColor:palette.accent+'0D'}]}>
          <Text style={[s.center,{color:theme.textSoft}]}>{name}</Text><View style={s.metricValue}>{name===label('शुभ रंग','Colour')&&luckySwatches[value]&&<View style={{width:15,height:15,borderRadius:8,borderWidth:1,borderColor:theme.textSoft,backgroundColor:luckySwatches[value]}}/>}<Text style={[body,s.center,{flexShrink:1}]}>{value}</Text></View></View>)}</View>}
        <LinearGradient colors={palette.gradient} style={[s.panel,{borderColor:palette.accent+'61',alignItems:'center'}]}>
          <View style={s.heroMeta}><ServiceIcon name="zodiac" color={palette.accent} size={20}/>
            <Text style={{color:palette.accent,flexShrink:1,textAlign:'center'}}>{label('जन्म राशि','Birth Moon sign')} · {aSign(r.moonSign,lang)}</Text></View>
          <Text style={[title,s.center]}>{current[hi?3:4]}</Text>
          <View style={s.row}>{r.badges.map((badge,i)=><Text key={i} style={[s.badge,{color:palette.accent,borderColor:palette.accent+'44',backgroundColor:palette.accent+'13'}]}>{badge}</Text>)}</View>
          <View style={[s.heroReading,{borderColor:palette.accent+'40'}]}><Text style={body}>{r.top_hook}</Text></View><SpeakButton text={reportText}/></LinearGradient>
        <View style={[panel,{borderColor:theme.gold2,backgroundColor:theme.isDark?'#392614':'#fff0da'}]}><Text style={title}>⚠ {label('खास सावधानी','Take care')}</Text><Text style={body}>{r.special_warning.message}</Text></View>
        {r.categories.map(c=><View key={c.id} style={panel}>
          <View style={s.cardHead}><View style={[s.iconTile,{backgroundColor:palette.accent+'18'}]}><ServiceIcon name={icons[c.id]} color={palette.accent} size={24}/></View>
            <Text style={[title,{flex:1,minWidth:0}]}>{c.title}</Text></View>
          <Text style={body}>{c.prediction}</Text>
          <View style={[s.tipBox,{backgroundColor:theme.gold2+'12',borderColor:theme.gold2+'48'}]}><Text style={[body,{color:theme.goldText}]}>{c.action_tip}</Text></View>
          {c.anchor&&<Text style={{color:theme.textSoft,fontFamily:hi?fonts.devanagari:fonts.inter,fontSize:14,lineHeight:22}}>
            {label('कुंडली का आधार','Chart basis')} · {aPlanet(c.anchor.planet,lang)} · {label('जन्म के समय','at birth')} {aSign(c.anchor.natalSign,lang)} · {label('अभी','now')} {aSign(c.anchor.transitSign,lang)}
          </Text>}
        </View>)}
        <View style={s.row}>{(['dos','donts'] as const).map(id=><View key={id} style={[panel,{flexGrow:1,flexBasis:width/fontScale<350?'100%':'46%',borderColor:(id==='dos'?theme.green:theme.red)+'55'}]}>
          <Text style={title}>{id==='dos'?label('क्या करें','Do'):label('क्या न करें','Avoid')}</Text>{r.dos_and_donts[id].map((p,i)=><Text key={i} style={body}>• {p}</Text>)}</View>)}</View>
        <View style={panel}><Text style={title}>{r.remedy.title}</Text><Text style={body}>{r.remedy.steps}</Text><View style={[s.mantra,{backgroundColor:palette.accent+'13'}]}><Text style={[body,s.center,{color:theme.goldText}]}>{r.remedy.mantra}</Text><Text style={[body,s.center]}>{r.remedy.mantra_count}</Text></View></View>
        {tab==='year'&&<View style={panel}><Text style={title}>{label('साल के अलग-अलग चरण','Your year in stages')}</Text>{r.period_breakdown.map(p=><View key={p.period} style={s.stack}><Text style={[body,{color:theme.goldText}]}>{p.period}</Text><Text style={body}>{p.summary}</Text></View>)}</View>}
        {tab!=='daily'&&r.auspicious_dates.length>0&&<View style={panel}><Text style={title}>{label('शुभ दिन और समय','Favourable dates and times')}</Text>{r.auspicious_dates.map(d=><Text key={d} style={body}>{d}</Text>)}</View>}
        {button(label('ज्योतिषी से पूछें','Ask the astrologer'),()=>navigation.navigate('AiAstrologer'),'ask')}
        <View style={s.row}>{button(saved?label('सहेजा गया','Saved'):label('सहेजें','Save'),()=>setSaved(!saved),'save')}{button(label('शेयर करें','Share'),()=>{void Share.share({message:reportText.join('\n\n')}).catch(()=>{});},'share')}</View>
        </>}
    </View>
  </Page>;
}
const s=StyleSheet.create({
  stack:{gap:12,paddingBottom:8},row:{flexDirection:'row',alignItems:'stretch',justifyContent:'center',flexWrap:'wrap',gap:7},
  tabRail:{padding:5,borderRadius:radii.lg,borderWidth:1},
  readerToggle:{alignSelf:'flex-end',maxWidth:'100%',flexDirection:'row',alignItems:'center',gap:8,minHeight:44,paddingHorizontal:12,borderRadius:radii.pill,borderWidth:1},
  heroMeta:{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'center',justifyContent:'center'},
  heroReading:{alignSelf:'stretch',borderTopWidth:1,paddingTop:14},
  iconTile:{width:44,height:44,borderRadius:15,alignItems:'center',justifyContent:'center'},
  tipBox:{borderRadius:radii.md,borderWidth:1,padding:12},
  tab:{flexGrow:1,minWidth:0,minHeight:44,paddingHorizontal:6,justifyContent:'center',borderWidth:1,borderRadius:radii.pill},
  panel:{borderRadius:radii.xl,borderWidth:1,padding:17,gap:13},metric:{flexGrow:1,flexBasis:0,paddingHorizontal:8,paddingVertical:4,gap:1,justifyContent:'center'},
  metricValue:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6},
  center:{textAlign:'center'},title:{fontSize:19,lineHeight:28},headline:{fontSize:23,lineHeight:33},cardHead:{flexDirection:'row',gap:8,alignItems:'center',flexWrap:'wrap'},
  badge:{maxWidth:'100%',borderWidth:1,borderRadius:20,paddingHorizontal:12,paddingVertical:5,textAlign:'center'},
  loading:{minHeight:290,alignItems:'center',justifyContent:'center',gap:21},track:{height:5,borderRadius:4,overflow:'hidden'},
  tip:{borderLeftWidth:2,paddingLeft:10},mantra:{borderRadius:radii.md,padding:12},button:{flexGrow:1,flexDirection:"row",gap:8,alignItems:"center",justifyContent:"center",minHeight:48,padding:9,borderWidth:1,borderRadius:radii.md},
});
