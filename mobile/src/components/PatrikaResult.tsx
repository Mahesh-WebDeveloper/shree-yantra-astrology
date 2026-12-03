import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clipboard, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { loadShortlist, subscribeShortlist, toggleShortlist } from '../lib/nameShortlist';
import { VedicChart } from './VedicChart';
import { patrikaReport, Entry } from '../lib/patrikaReport';
import type { JanamPatriData } from '../lib/janamPatriPdf';
import { fonts } from '../theme/tokens';

export function PatrikaResult({data, scroll}: {data: JanamPatriData; scroll: React.RefObject<ScrollView | null>}) {
  const r = useMemo(()=>patrikaReport(data),[data]);
  const [other,setOther] = useState(false), [code,setCode] = useState('D1'), [expanded,setExpanded] = useState(false);
  const [copied,setCopied] = useState('');
  const [saved,setSaved] = useState<string[]>([]);
  useEffect(()=>{
    let mounted=true;
    const update=(items: {name:string}[])=>{ if (mounted) setSaved(items.map(n=>n.name)); };
    const unsub=subscribeShortlist(update);
    void loadShortlist().then(update);
    return ()=>{mounted=false;unsub();};
  },[]);
  const offsets = useRef<number[]>([]);
  const width = useWindowDimensions().width;
  const chart = r.charts.find(c=>c.code === code);
  const pill = (label:string, selected:boolean, press:()=>void) => <Pressable key={label} accessibilityRole="button" accessibilityState={{selected}} onPress={press} style={[s.pill,selected && s.selected]}><Text style={[s.label,selected && {color:'#20160C'}]}>{label}</Text></Pressable>;
  const copy = (text:string) => pill(copied === text ? '✓' : (r.hi?'कॉपी करें':'Copy'),false,()=>{ Clipboard.setString(text); setCopied(text); });
  const row = (x:Entry,i:number) => <View key={i} style={[s.row,x.active && s.active]}><Text style={s.label}>{x.label}</Text><Text selectable style={s.value}>{x.value}</Text>{(x.label==='मंत्र'||x.label==='Mantra') && copy(x.value)}</View>;
  return <ScrollView ref={scroll} contentInsetAdjustmentBehavior="never" style={s.page} contentContainerStyle={{paddingBottom:16}}>
    <View style={s.card}><Text style={s.invocation}>॥ श्री गणेशाय नमः ॥</Text><Text style={s.name}>{data.person.name || (r.hi?'जन्म पत्रिका':'Birth report')}</Text>
      <View style={s.grid}>{r.meta.map(x=><View key={x.label} style={s.cell}><Text style={s.label}>{x.label}</Text><Text style={s.value}>{x.value}</Text></View>)}</View>
      <View style={s.spot}><Text style={s.label}>{r.hi?'शुभ नामाक्षर':'Naming syllable'}</Text><Text style={s.syllable}>{r.syllable}</Text><Text style={s.value}>{r.star}</Text></View><Text style={s.value}>{r.summary}</Text>
    </View>
    <View style={s.sectionGrid}>
      {r.groups.map((group, index) => (
        <Pressable key={group.title} accessibilityRole="button" style={s.sectionButton}
          onPress={() => scroll.current?.scrollTo({ y: offsets.current[index] || 0, animated: true })}>
          <Text style={s.sectionLabel}>{group.title}</Text>
        </Pressable>
      ))}
    </View>
    {r.groups.map((g,i)=><View key={g.title} style={s.card} onLayout={e=>{offsets.current[i]=e.nativeEvent.layout.y;}}>
      <Text accessibilityRole="header" style={s.heading}>{g.title}</Text>
      {i===0 ? <>
        {g.rows.slice(2).map(row)}
        <View style={s.pills}>{pill(r.exactTitle,!other,()=>setOther(false))}{pill(r.otherTitle,other,()=>setOther(true))}</View>
        {(other?r.other:r.exact).map((x,index)=><View key={x.label} style={s.row}><View style={s.nameRow}><Text style={s.heading}>{x.label}</Text>{copy(x.label)}
          <Pressable accessibilityRole="button" accessibilityLabel={r.hi?'मेरी पसंद':'Favorite name'} style={s.pill} onPress={()=>{
            const item=(other?data.names?.otherNames:data.names?.names)?.[index]; if(item) void toggleShortlist(item);
          }}><Text style={s.label}>{saved.includes((other?data.names?.otherNames:data.names?.names)?.[index]?.name || '')?'♥':'♡'}</Text></Pressable></View><Text style={s.label}>{r.meta[3].value}</Text><Text style={s.value}>{x.value}</Text></View>)}
        {!(other?r.other:r.exact).length && <Text style={s.value}>{r.hi?'इस समूह में अभी कोई नाम उपलब्ध नहीं है।':'No names available in this group yet.'}</Text>}
      </> : i===2 ? <>
        <View style={s.pills}>{r.charts.filter(c=>['D1','MOON','D9'].includes(c.code)).map(c=>pill((r.hi?c.nameHi:c.name)||c.code,c.code===code,()=>setCode(c.code)))}</View>
        {chart && <View style={{alignItems:'center'}}><VedicChart key={code} planets={chart.planets} ascendant={chart.ascendantSign} style={data.person.chartStyle||'north'} lang={data.person.lang} size={Math.min(360,width-70)} /></View>}
        {pill((r.hi?'वर्ग सारणी':'Varga table')+(expanded?'  −':'  +'),expanded,()=>setExpanded(!expanded))}
        {expanded && g.rows.map(row)}
      </> : i===1 ? <View style={s.grid}>{g.rows.map((x,j)=><View key={j} style={s.cell}><Text style={s.label}>{x.label}</Text><Text style={s.value}>{x.value}</Text></View>)}</View> : g.rows.map(row)}
    </View>)}
    <Text style={s.foot}>{r.note}</Text>
  </ScrollView>;
}
const s=StyleSheet.create({
 page:{backgroundColor:'#0F0D0A'},card:{marginHorizontal:12,marginTop:12,padding:16,borderRadius:18,borderWidth:1,borderColor:'#58432B',backgroundColor:'#16120E',gap:10},
 invocation:{color:'#F3C860',textAlign:'center',fontSize:15},name:{color:'#FFF2D7',fontFamily:fonts.devanagariBold,fontSize:27,textAlign:'center'},
 spot:{alignItems:'center',alignSelf:'center',paddingVertical:10,paddingHorizontal:26,borderColor:'#C6972C',borderWidth:1,borderRadius:18,backgroundColor:'#2A2118'},
 syllable:{fontFamily:fonts.devanagariBold,color:'#F3C860',fontSize:38},heading:{fontFamily:fonts.devanagariBold,color:'#F3C860',fontSize:19},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:8},cell:{flexGrow:1,flexBasis:'45%',backgroundColor:'#2A2118',borderRadius:9,padding:8},
 sectionGrid:{flexDirection:'row',flexWrap:'wrap',gap:8,margin:12},
 sectionButton:{flexBasis:'46%',flexGrow:1,minHeight:44,borderRadius:12,borderWidth:1,borderColor:'#58432B',backgroundColor:'#2A2118',alignItems:'center',justifyContent:'center',paddingHorizontal:8},
 sectionLabel:{color:'#F3C860',textAlign:'center',fontFamily:fonts.devanagariBold,fontSize:14},
 pills:{flexDirection:'row',gap:6,flexWrap:'wrap'},
 pill:{paddingHorizontal:10,minHeight:40,justifyContent:'center',borderRadius:20,borderColor:'#776038',borderWidth:1},selected:{backgroundColor:'#E5B84B'},
 row:{borderTopWidth:StyleSheet.hairlineWidth,borderColor:'#58432B',paddingVertical:7,gap:3},active:{backgroundColor:'#382C16',paddingHorizontal:10,borderRadius:8},
 nameRow:{flexDirection:'row',flexWrap:'wrap',gap:5,alignItems:'center',justifyContent:'space-between'},label:{color:'#E5BD7F',fontFamily:fonts.devanagari,fontSize:13},value:{color:'#FAECD7',fontSize:16,lineHeight:25},foot:{color:'#CCB898',margin:18,textAlign:'center'}
});
