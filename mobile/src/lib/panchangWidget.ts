import { requireOptionalNativeModule } from 'expo-modules-core';
import { getPanchang, getPanchangFestivals, type PanchangResponse } from './api';
import { buildPeriods } from '../data/choghadiya';

export const widget = requireOptionalNativeModule<{
  active(): boolean;
  pin(large: boolean): boolean;
  save(value: string): Promise<void>;
}>('PanchangWidget');

const DAY = 86400000;
const IST = 330 * 60000;
const names: Record<string,string> = { Amrit:'अमृत', Shubh:'शुभ', Labh:'लाभ', Char:'चर', Udveg:'उद्वेग', Kaal:'काल', Rog:'रोग' };
const dateKey = (ms:number) => new Date(ms+IST).toISOString().slice(0,10).split('-').reverse().join('/');
const midnight = (dmy:string) => Date.parse(dmy.split('/').reverse().join('-')+'T00:00:00+05:30');
function clock(value:string) {
  const m = /^(\d{1,2}):(\d\d)\s*(AM|PM)?/i.exec(value);
  if (!m) throw Error('Invalid solar time');
  return { h:m[3] ? +m[1]%12 + (m[3].toUpperCase()==='PM'?12:0) : +m[1], m:+m[2] };
}
type Where = {place?:string;lat?:number;lng?:number};
type Source = {where:Where; city:string; hi:boolean; today:PanchangResponse};
let generation = 0;
let cached = '';
export function clearWidget() {
  generation++;
  cached = '';
  void widget?.save('').catch(()=>{});
}

export async function syncWidget({where,city,hi,today}:Source, force=false) {
  if (!widget || (!force && !widget.active())) return;
  const base = midnight(dateKey(Date.now()));
  const key = JSON.stringify([base,city,hi]);
  if (cached===key && !force) return;
  const version = ++generation;
  const data: Record<string,unknown> = {city,hi};
  const slots: {name:string;start:number;end:number;good:boolean}[] = [];
  const days = new Map<number,PanchangResponse>();
  const save = async () => {
    if (version===generation && slots.some(p=>p.start<=Date.now() && p.end>Date.now())) await widget.save(JSON.stringify({...data,slots}));
  };
  // Use the same period boundaries as the in-app screen. Never cache GPS or auth details.
  for (const offset of [-1, 0, 1, 2, 3, 4]) {
    if (version!==generation) return;
    const start = base+offset*DAY;
    const date = dateKey(start);
    const pc = offset===0 && today.date===date ? today :
      await getPanchang({...where,date,tz:'+05:30'}, {background:true}).catch(()=>null);
    if (!pc || pc.date!==date) continue;
    days.set(offset,pc);
    // Match HomePanchangCard: observances use the two sunrise values.
    const t = pc.sunriseTithi || pc.tithi;
    const n = pc.sunriseNakshatra || pc.nakshatra;
    data[date] = { tithi: hi ? t.hi || t.name : t.name, nak: hi ? n.hi || n.name : n.name, sunrise: pc.sunrise };
    const prev = days.get(offset-1);
    if (!prev) continue;
    const [d,m,y] = prev.date.split('/').map(Number);
    const local = new Date(y,m-1,d);
    const sun = { sunrise:clock(prev.sunrise), sunset:clock(prev.sunset) };
    for (const p of buildPeriods(local,sun,clock(pc.sunrise))) {
      const instant = (time:Date) => start-DAY+(+time- +local)
        +(local.getTimezoneOffset()-time.getTimezoneOffset())*60000;
      slots.push({name:hi?names[p.name]||p.name:p.name,start:instant(p.start),end:instant(p.end),good:p.meta.nature==='good'});
    }
    if (offset===1) await save();
  }
  if (version!==generation) return;
  await save();
  const festivals = await getPanchangFestivals({...where,tz:'+05:30',date:dateKey(base),days:30});
  data.events = festivals.items.flatMap(day => {
    const obs = day.observances.find(o=>o.type==='festival') ||
      day.observances.find(o=>o.type==='vrat');
    return obs ? [{until:midnight(day.date)+DAY,label:day.date.slice(0,5)+'  ·  '+(hi?obs.name.hi:obs.name.en)}] : [];
  });
  await save();
  if (version===generation && slots.length>=64) cached=key;
}
