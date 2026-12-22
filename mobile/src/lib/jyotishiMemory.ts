import * as Store from 'expo-secure-store';

export type Notes = { work:string; interests:string; question:string; advice:string; feedback:string };
export const blank:Notes = {work:'', interests:'', question:'', advice:'', feedback:''};
type Settings = {notes:Notes; enabled:boolean; automatic:string[]};
const key = (id:string) => 'jyotishi_notes_'+id;
const birthKey = (id:string) => 'jyotishi_time_'+id;
type Birth = { dob:string; tob:string; place?:string; lat?:number; lng?:number; tz?:string };
const signature = (b:Birth) => JSON.stringify([b.dob,b.tob,b.place,b.lat,b.lng,b.tz]);
export async function saveAccuracy(id:string, birth:Birth, birthAccuracy:number, changed:string[]) {
  if (!(await readSettings(id)).enabled) return;
  await Store.setItemAsync(birthKey(id), JSON.stringify({signature:signature(birth),birthAccuracy,changed}));
}
export async function accuracyFor(id:string,birth:Birth) {
  const data = JSON.parse(await Store.getItemAsync(birthKey(id)) || 'null');
  return data?.signature===signature(birth) ? {birthAccuracy:data.birthAccuracy as number,changed:data.changed as string[]} : {};
}

export async function readSettings(id:string):Promise<Settings> {
  const raw=JSON.parse(await Store.getItemAsync(key(id)) || '{}');
  // Older versions stored the five user-entered fields directly.
  const notes={...blank};
  for(const k of Object.keys(blank) as (keyof Notes)[]) {
    const value=(raw.notes || raw)[k];
    if(typeof value==='string') notes[k]=value;
  }
  return {notes,enabled:raw.enabled!==false,automatic:raw.automatic || []};
}
let revision=0;
export async function saveSettings(id:string, notes:Notes, enabled:boolean) {
  revision++;
  await Store.setItemAsync(key(id),JSON.stringify({notes,enabled,automatic:[]}));
}
export async function eraseLocalMemory(id:string) {
  await saveSettings(id,blank,false);
  await Store.deleteItemAsync(birthKey(id));
}

// Persist only approved category names, never raw questions, names, contacts or model guesses.
const subjects: [string, RegExp][] = [
  ['Career',/नौकरी|करियर|जॉब|\b(job|career|naukri|promotion|interview)\b/i],
  ['Business',/व्यापार|व्यवसाय|बिजनेस|\b(business|startup|vyapar|dhandha)\b/i],
  ['Education',/पढ़ाई|शिक्षा|परीक्षा|\b(studies|exam|education|college|padhai)\b/i],
  ['Travel',/यात्रा|\b(travel|yatra)\b/i],
];
const roles: [string,RegExp][] = [
  ['Software developer',/^(?:(?:software|web|app|frontend|backend|full stack) (?:developer|engineer)|programmer|सॉफ्टवेयर (?:इंजीनियर|डेवलपर))$/i],
  ['Teacher',/^(teacher|शिक्षक|अध्यापक)$/i],
  ['Student',/^(student|विद्यार्थी|छात्र|छात्रा)$/i],
  ['Designer',/^(designer|डिजाइनर)$/i],
  ['Business owner',/^(business owner|entrepreneur|व्यापारी)$/i],
];
export function inferNotes(state:Settings, text:string):Settings {
  if(!state.enabled || /(?:\b(?:not|never|don't|forget|nahi|nhi|mat|brother|sister|friend|husband|wife|son|daughter)\b|मत |नहीं|भूल|भाई|बहन|दोस्त|पत्नी|पति |बेटा|बेटी)/iu.test(text)) return state;
  const notes={...state.notes}, automatic=new Set(state.automatic);
  const intro=text.trim().split(/\s+(?:aur|and|और|abhi|lekin|but)\s+/iu)[0].match(/^(?:i am|i['’]m|main|mai|mein|मैं)\s+(?:(?:an?|ek|एक)\s+)?([^.,।!?\n]+)(?:[.,।!\n]|$)/iu);
  if(intro && (!notes.work || automatic.has('work'))) {
    const role=roles.find(([,re])=>re.test(intro[1].replace(/\s+(?:hu|hoon|hun|हूँ|हूं)$/iu,'').trim()));
    if(role) { notes.work=role[0]; automatic.add('work'); }
  }
  if(!notes.interests || automatic.has('interests')) {
    const topics=subjects.filter(([,re])=>re.test(text)).map(([name])=>name);
    if(topics.length) {
      notes.interests=[...new Set([...topics,...notes.interests.split(', ').filter(Boolean)])].slice(0,3).join(', ');
      automatic.add('interests');
    }
  }
  return {...state,notes,automatic:[...automatic]};
}
export async function chatContext(id:string|undefined,birth:Birth,text:string) {
  if(!id) return {};
  const before=revision;
  const state=await readSettings(id);
  if(before!==revision || !state.enabled) return {};
  const timing=await accuracyFor(id,birth).catch(()=>({}));
  if(before!==revision) return {};
  const next=inferNotes(state,text);
  if(JSON.stringify(next.notes)!==JSON.stringify(state.notes)) {
    await Store.setItemAsync(key(id),JSON.stringify(next));
  }
  if(before!==revision) return {};
  const memory={...next.notes};
  // A pinned exchange can be unrelated to the current topic. Include it only
  // for a matching subject or a direct request to recall the earlier advice.
  const recall=/पिछल|पहले|याद|\b(previous|last time|earlier|remember|pichl\w*|pehle|yaad)\b/i.test(text);
  if(!recall && !subjects.some(([,re])=>re.test(text) && re.test(memory.question+' '+memory.advice))) {
    memory.question=''; memory.advice=''; memory.feedback='';
  }
  return {...timing,memory};
}
