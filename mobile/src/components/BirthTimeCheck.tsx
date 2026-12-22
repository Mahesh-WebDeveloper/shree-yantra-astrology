import {getStoredUser} from '../lib/auth';
import {saveAccuracy} from '../lib/jyotishiMemory';
import React,{useState} from 'react';
import {ActivityIndicator} from 'react-native';
import {getVargaCharts,type KundliInput} from '../lib/api';
import {aSign} from '../i18n/astro';
import {useLang} from '../i18n/LanguageProvider';
import {Choice,Copy,InsightPanel,Row} from './InsightPanel';

// Shift the civil time without applying the device's timezone or DST.
export function shiftedBirth(b:KundliInput,delta:number){
  const [d,m,y]=b.dob.split(/[-/]/).map(Number);
  const [h,min]=b.tob.split(':').map(Number);
  const iso=new Date(Date.UTC(y,m-1,d,h,min+delta)).toISOString();
  return {...b,dob:iso.slice(0,10).split('-').reverse().join('-'),tob:iso.slice(11,16)};
}
export function BirthTimeCheck({birth}:{birth:KundliInput}){
  const {lang}=useLang(), hi=lang==='hi';
  const [range,setRange]=useState<number>(),[busy,setBusy]=useState(false),[error,setError]=useState(false);
  const [samples,setSamples]=useState<{time:string;lagna:string;nav:string}[]>([]);
  async function check(min:number){
    setRange(min);setSamples([]);setError(false);
    const user=getStoredUser();
    const remember=async (changed:string[])=>{
      const id=(await user)?.id;
      if(id) await saveAccuracy(id,birth,min,changed);
    };
    if(min<0){await remember([]).catch(()=>{});return;}
    setBusy(true);
    try{
      const rows=await Promise.all((min?[-min,0,min]:[0]).map(async delta=>{
        const input=shiftedBirth(birth,delta);
        const {data}=await getVargaCharts({...input,charts:['D1','D9']});
        const sign=(code:string)=>data.charts.find(c=>c.code===code)?.ascendantSign;
        const lagna=sign('D1'),nav=sign('D9');
        if(!lagna||!nav)throw Error('Incomplete chart');
        return {time:(input.dob!==birth.dob?input.dob+' ':'')+input.tob,lagna,nav};
      }));
      setSamples(rows);
      await remember(['D1','D9'].filter((_,i)=>new Set(rows.map(r=>i?r.nav:r.lagna)).size>1)).catch(()=>{});
    }catch{setError(true)}finally{setBusy(false)}
  }
  const changes=(key:'lagna'|'nav')=>new Set(samples.map(s=>s[key])).size>1;
  const changed=[changes('lagna')?'D1':'',changes('nav')?'D9':''].filter(Boolean).join(', ');
  return <InsightPanel title={hi?'जन्म समय कितना पक्का है?':'How certain is your birth time?'}>
    <Copy>{hi?'दर्ज समय':'Recorded time'} · {birth.tob}   {hi?'लग्न और नवांश की तुलना करें।':'Compare D1 and D9 ascendants.'}</Copy>
    <Copy>{hi?'इस फ़ोन पर आपका चयन ज्योतिषी चैट में भी इस्तेमाल होगा।':'Your choice on this phone also informs Jyotishi Chat.'}</Copy>
    <Row>{[0,5,15,-1].map((n,i)=><Choice key={n} active={range===n} disabled={busy} onPress={()=>check(n)}
      label={(hi?['सटीक','±5 मिनट','±15 मिनट','मालूम नहीं']:['Exact','±5 min','±15 min','Unknown'])[i]}/>)}</Row>
    {busy&&<ActivityIndicator/>}
    {error&&<Copy>{hi?'गणना उपलब्ध नहीं है। दोबारा कोशिश करें।':'Calculation unavailable. Try again.'}</Copy>}
    {range===-1&&<Copy>{hi?'समय अज्ञात होने पर लग्न, भाव और नवांश पर भरोसा न करें। यह जाँच आपकी प्रोफ़ाइल नहीं बदलती।':'Without a birth time, ascendant, houses and D9 are uncertain. Your profile stays unchanged.'}</Copy>}
    {samples.map(s=><Copy key={s.time}>{s.time}   ·   D1 {aSign(s.lagna,lang)}   ·   D9 {aSign(s.nav,lang)}</Copy>)}
    {samples.length>1&&<Copy>{changed?(hi?'इन समयों में लग्न बदलता है — ':'Ascendant differs across samples — ')+changed:
      hi?'इन तीन समयों पर दोनों लग्न समान हैं।':'Both ascendants agree at these three times.'}</Copy>}
    {!!samples.length&&<Copy>{hi?'यह तुलना वास्तविक जन्म समय की पुष्टि नहीं करती।':'This comparison cannot verify the recorded time.'}</Copy>}
  </InsightPanel>
}
