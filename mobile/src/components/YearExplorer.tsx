import React,{useState} from 'react';
import {ScrollView,View,Pressable,Text} from 'react-native';
import {useTheme} from '../theme/ThemeProvider';
import {useLang} from '../i18n/LanguageProvider';
import type {DashaPeriod} from '../lib/api';
import {aPlanet} from '../i18n/astro';
import {Choice,Copy,InsightPanel,Row} from './InsightPanel';

const topics = [
  ['Career','करियर',[10,6]], ['Marriage','विवाह',[7,2]],
  ['Family','परिवार',[2,4]], ['Business','व्यापार',[7,11]],
] as const;

export function YearExplorer({periods,ask}:{periods:DashaPeriod[];ask:(q:string)=>void}){
  const {lang}=useLang(), {theme}=useTheme();
  const hi=lang==='hi', now=new Date().getFullYear();
  const [year,setYear]=useState(now), [topic,setTopic]=useState(0);
  const slider=React.useRef<ScrollView>(null);
  const scrollToYear=()=>slider.current?.scrollTo({x:Math.max(0,(selected-first-2)*66),animated:false});
  React.useEffect(()=>{if(periods.length) scrollToYear()},[year,periods]);
  if(!periods.length)return null;
  const first=periods[0].fromYear, last=periods[periods.length-1].toYear;
  const selected=Math.max(first,Math.min(last,year));
  const years=Array.from({length:Math.max(0,last-first+1)},(_,i)=>first+i);
  const during=(p:{start?:string;end?:string;fromYear:number;toYear:number})=>
    p.start && p.end ? Date.parse(p.start)<+new Date(selected+1,0) && Date.parse(p.end)>+new Date(selected,0)
      : p.fromYear<=selected && p.toYear>=selected;
  const date=(s:string)=>new Date(s).toLocaleDateString(hi?'hi-IN':'en-IN',{day:'numeric',month:'short',year:'numeric'});
  const name=topics[topic][hi?1:0];
  const houses=topics[topic][2].join(', ');
  const rows=periods.filter(during);
  const summary=rows.map(p=>[aPlanet(p.lord,lang),...(p.antardashas||[]).filter(during).map(d=>aPlanet(d.lord,lang))].join(' / ')).join(' · ');
  return <InsightPanel title={hi?'मेरी जीवन यात्रा':'My life timeline'}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} ref={slider} onContentSizeChange={scrollToYear}>
      {years.map(y=><Pressable key={y} accessibilityRole="tab" accessibilityState={{selected:y===selected}} onPress={()=>setYear(y)}
        style={{width:62,marginRight:4,borderRadius:14,paddingVertical:13,backgroundColor:selected===y?'#f7d594':theme.cardBg}}>
        <Text style={{textAlign:'center',color:selected===y?'#372512':theme.text,fontWeight:'700'}}>{y}</Text>
      </Pressable>)}
    </ScrollView>
    <Row>
      {selected>first && <Choice label={'‹ '+(selected-1)} onPress={()=>setYear(selected-1)}/>}
      <Choice label={hi?'आज':'Today'} onPress={()=>{setYear(now);if(year===now)scrollToYear()}}/>
      {selected<last && <Choice label={(selected+1)+' ›'} onPress={()=>setYear(selected+1)}/>}
    </Row>
    <Row>{topics.map((t,i)=><Choice key={t[0]} label={t[hi?1:0]} active={topic===i} onPress={()=>setTopic(i)}/>)}</Row>
    <Copy>{selected} · {name} · {hi?'संबंधित भाव':'Relevant houses'} {houses}</Copy>
    {rows.map(p=><View key={p.start||p.fromYear} style={{paddingLeft:12,borderLeftWidth:2,borderColor:theme.gold2,gap:6}}>
      <Text style={{fontSize:17,fontWeight:'700',color:theme.goldText}}>{aPlanet(p.lord,lang)} {hi?'महादशा':'Mahadasha'}{p.house?' · '+(hi?'भाव ':'House ')+p.house:''}</Text>
      <Copy>{p.start&&p.end?date(p.start)+' – '+date(p.end):p.fromYear+' – '+p.toYear}</Copy>
      {p.house && topics[topic][2].some(h=>h===p.house) && <Copy>{hi?'दशा स्वामी इस विषय से जुड़े भाव में है।':'The period lord occupies a house related to this topic.'}</Copy>}
      {(p.antardashas||[]).filter(during).map(d=><Copy key={d.lord}>{aPlanet(d.lord,lang)} {hi?'अंतर्दशा':'Antardasha'}{d.start&&d.end?' · '+date(d.start)+' – '+date(d.end):''}</Copy>)}
      {p.phala?.effect && <Copy>{p.phala.effect}</Copy>}
    </View>)}
    {!!summary && <Choice label={hi?name+' पर ज्योतिषी से पूछें →':'Ask about '+name+' →'} active onPress={()=>ask(hi?
      selected+' में '+name+' के लिए भाव '+houses+' और मेरी दशा / अंतर्दशा ('+summary+') का क्या अर्थ है?':
      'Explain '+name+' in '+selected+' using houses '+houses+' and my dasha / antardasha ('+summary+').')}/>}
  </InsightPanel>
}
