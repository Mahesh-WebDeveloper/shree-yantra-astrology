import React,{useEffect,useState} from 'react';
import {Alert,Keyboard,Modal,Platform,Pressable,ScrollView,Text,TextInput,View} from 'react-native';
import { readSettings, saveSettings, eraseLocalMemory, blank, type Notes } from '../lib/jyotishiMemory';
import * as Speech from 'expo-speech';
import {requireOptionalNativeModule} from 'expo-modules-core';
import Feather from '@expo/vector-icons/Feather';
import {useTheme} from '../theme/ThemeProvider';
import {getStoredUser} from '../lib/auth';
import {Choice,Copy,InsightPanel,Row} from './InsightPanel';

const voice=Platform.OS==='android'?requireOptionalNativeModule<{listen:(lang:string)=>Promise<string|null>}>('JyotishiVoice'):null;
export function Dictate({hi,insert}:{hi:boolean;insert:(v:string)=>void}){
  const {theme}=useTheme();
  const [busy,setBusy]=useState(false);
  if(!voice)return null;
  const listen=async(language:string)=>{
    setBusy(true);
    try{
      Keyboard.dismiss();
      await Speech.stop();
      const words=await voice.listen(language);
      if(words?.trim())insert(words.trim());
    }catch{Alert.alert(hi?'फ़ोन में वॉइस टाइपिंग उपलब्ध नहीं है।':'Voice typing is unavailable on this phone.')}
    finally{setBusy(false)}
  };
  return <Pressable accessibilityRole="button" accessibilityLabel={hi?'बोलकर लिखें':'Dictate question'} disabled={busy}
    style={{height:44,width:40,justifyContent:'center',alignItems:'center'}}
    onPress={()=>Alert.alert(hi?'बोलकर लिखें':'Dictate question',hi?'फ़ोन की वॉइस सेवा आपकी आवाज़ प्रोसेस करेगी। भेजने से पहले सवाल जाँच लें।':'Your phone’s speech service processes your voice. Review the text before sending.',[
      {text:hi?'रद्द करें':'Cancel',style:'cancel'},
      {text:'Hindi',onPress:()=>listen('hi-IN')},{text:'Hinglish / English',onPress:()=>listen('en-IN')},
    ])}><Feather name="mic" size={20} color={theme.goldText}/></Pressable>;
}

export function MemoryEditor({hi,close,last}:{hi:boolean;close:()=>void;last?:{question:string;response?:{answer:string}}}){
  const {theme:t}=useTheme();
  const [id,setId]=useState(''),[notes,setNotes]=useState(blank),[failed,setFailed]=useState(false);
  useEffect(()=>{let active=true;
    (async()=>{
      const user=await getStoredUser();
      if(!user?.id)throw Error();
      const saved=await readSettings(user.id);
      if(active){setNotes(saved.notes);setId(user.id)}
    })().catch(()=>{if(active)setFailed(true)});
    return ()=>{active=false};
  },[]);
  async function save(remove=false){
    try{
      if(!id||(await getStoredUser())?.id!==id)throw Error();
      if(remove)await eraseLocalMemory(id);
      else await saveSettings(id,notes,true);
      close();
    }catch{Alert.alert(hi?'बदलाव सहेजे नहीं जा सके।':'Could not save changes.')}
  }
  const labels=hi?['काम या व्यापार','रुचियाँ, जैसे करियर या विवाह','पिछला सवाल','पिछला सुझाव','आपका अनुभव']:['Work or business','Interests, e.g. marriage or career','Previous question','Previous suggestion','Your feedback'];
  return <Modal transparent animationType="slide" onRequestClose={close}>
    <View style={{flex:1,backgroundColor:'#0009',justifyContent:'flex-end'}}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:'88%',backgroundColor:t.bgDeep,borderTopLeftRadius:24,borderTopRightRadius:24}} contentContainerStyle={{padding:16,paddingBottom:44}}>
        <Row><Choice label={hi?'बंद करें':'Close'} onPress={close}/></Row>
        <InsightPanel title={hi?'ज्योतिषी क्या याद रखें?':'What should Jyotishi remember?'}>
          <Copy>{hi?'काम और रुचियों की सीमित श्रेणियाँ इस फ़ोन पर अपने आप सहेजी जाती हैं। ये श्रेणियाँ और काम व रुचि के नोट AI सेवा को भेजे जाते हैं। सहेजा सवाल, सुझाव और अनुभव विषय मिलने पर या याद दिलाने पर भेजे जाते हैं। अपनी बात सुधारने के लिए नीचे बदलाव करें। मेमोरी बंद करने पर पुरानी चैट बनी रहेगी।':'Limited work and interest categories are saved automatically on this phone. Work and interests go to the AI service with each question. A pinned exchange and feedback are included for matching subjects or recall requests. Edit them here. Turning memory off keeps chat history.'}</Copy>
          {failed&&<Copy>{hi?'नोट उपलब्ध नहीं हैं।':'Notes unavailable.'}</Copy>}
          {last?.response&&<Choice label={hi?'पिछला सवाल और जवाब जोड़ें':'Include latest exchange'} onPress={()=>setNotes({...notes,question:last.question.slice(0,120),advice:last.response!.answer.slice(0,180)})}/>}
          {(Object.keys(blank) as (keyof Notes)[]).map((k,i)=><View key={k}>
            <Text style={{color:t.goldText,fontSize:14,marginBottom:5}}>{labels[i]}</Text>
            <TextInput multiline editable={!!id} maxLength={k==='advice'?180:k==='question'?120:80} value={notes[k]} accessibilityLabel={labels[i]}
              onChangeText={v=>setNotes(prev=>({...prev,[k]:v}))}
              style={{color:t.text,fontSize:16,borderRadius:12,minHeight:46,borderWidth:1,borderColor:t.cardBorder,padding:10,backgroundColor:t.cardBg}}/>
          </View>)}
          <Choice active label={hi?'सहेजें और मेमोरी चालू रखें':'Save and enable memory'} disabled={!id} onPress={()=>save()}/>
          <Choice label={hi?'नोट मिटाएँ और बंद करें':'Erase notes and turn off'} disabled={!id} onPress={()=>Alert.alert(hi?'नोट और जन्म समय की जाँच का चयन मिटाएँ?':'Erase notes and birth time preference?',undefined,[{text:hi?'रद्द':'Cancel'},{text:hi?'मिटाएँ':'Erase',onPress:()=>save(true)}])}/>
        </InsightPanel>
      </ScrollView>
    </View>
  </Modal>;
}
