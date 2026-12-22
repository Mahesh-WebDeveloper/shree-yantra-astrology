const { transits } = require('./personalRashifal');
const { parseTzMin } = require('../utils/localEphemeris');

function cleanContext(body) {
  const notes = {};
  for (const field of ['work', 'interests', 'question', 'advice', 'feedback']) {
    const value = body.memory?.[field];
    if (typeof value === 'string' && value.trim()) notes[field] = value.trim().slice(0, 180);
  }
  const accuracy = body.birthAccuracy;
  return {
    memory: Object.keys(notes).length ? notes : undefined,
    birthAccuracy: [-1, 0, 5, 15].includes(accuracy) ? accuracy : undefined,
    changed: Array.isArray(body.changed) && [5,15].includes(accuracy)
      ? ['D1','D9'].filter(c => body.changed.includes(c)) : [],
  };
}

// Only interpret standalone calendar years, never amounts, account numbers or times.
function requestedYears(text, limit = 3) {
  const q = text.replace(/[०-९]/g, digit => String(digit.charCodeAt(0)-2406));
  const years = [];
  for (const m of q.matchAll(/\b(?:19|20|21)\d{2}\b/g)) {
    if (/(?:₹|rs\.?|inr|\$)\s*$/i.test(q.slice(0,m.index)) ||
        /^\s*(?:रुप|हज़ार|हजार|rs\b|inr\b|rupee|k\b)/i.test(q.slice(m.index+4))) continue;
    years.push(Number(m[0]));
  }
  return [...new Set(years)].slice(0, limit);
}

function yearContext(year, periods, birth, natal, facts, hi) {
  const offset = parseTzMin(birth.tz)*60000;
  const start = Date.UTC(year,0,1)-offset, end = Date.UTC(year+1,0,1)-offset;
  const born = Date.parse(birth.dob.split('-').reverse().join('-')+'T'+birth.tob+':00'+birth.tz);
  const overlaps = p => Math.max(born,Date.parse(p.start))<end && Date.parse(p.end)>start;
  const local = ms => new Date(ms+offset).toISOString().slice(0,10);
  const windows = periods.flatMap(p => p.antardashas.filter(overlaps).map(a => ({
    maha:p.lord, antar:a.lord, start:a.start, end:a.end,
    mahaStartLocal:local(Date.parse(p.start)), antarStartLocal:local(Date.parse(a.start)),
    antarEndLocal:local(Date.parse(a.end)),
  })));
  if (!windows.length) return {year, unavailable:true};
  facts['year_'+year] = year+' · '+windows.map(w =>
    w.maha+' / '+w.antar+' ('+w.antarStartLocal+' – '+w.antarEndLocal+')').join(' · ');
  const snapshots = [0,3,6,9].map(month => Date.UTC(year,month,1,12)-offset)
    .filter(ms => ms>=born && windows.some(w => Date.parse(w.start)<=ms && ms<Date.parse(w.end)))
    .map(ms => ({
      date:local(ms),
      signs:Object.fromEntries(transits(new Date(ms), natal, ['Jupiter','Saturn','Rahu','Ketu']).map(t=>[t.planet,t.sign])),
    }));
  for (const s of snapshots) facts['sky_'+s.date] = [hi?'गोचर':'Transit',s.date,
    ...Object.entries(s.signs).map(([planet,sign])=>planet+' '+sign)].join(' · ');
  return {year, windows, snapshots};
}

function checkYears(result, evidence) {
  const supported = new Set(JSON.stringify([evidence.timeline, evidence.asOf,
    evidence.years?.filter(y=>!y.unavailable), evidence.saturn]).match(/\b(?:19|20|21)\d{2}/g) || []);
  for (const year of requestedYears(result.answer, Infinity)) {
    if (evidence.years?.some(y=>y.year===year && y.unavailable) || !supported.has(String(year))) {
      throw Error('Use only years supported by the supplied calculations. Omit unsupported dates.');
    }
  }
}
function calculatedDasha(question, evidence, hi, degraded=false) {
  const available=evidence.years.filter(y=>!y.unavailable);
  const names={Sun:'सूर्य',Moon:'चंद्र',Mars:'मंगल',Mercury:'बुध',Jupiter:'गुरु',Venus:'शुक्र',Saturn:'शनि',Rahu:'राहु',Ketu:'केतु'};
  const name=p=>hi ? names[p]||p : p;
  const date=s=>new Intl.DateTimeFormat(hi?'hi-IN-u-nu-latn':'en-IN',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'}).format(new Date(s));
  const answer=available.map(({year,windows})=>windows.map((w,i)=>{
    const at=i===0 && w.antarStartLocal.slice(0,4)<String(year)
      ? (hi?year+' की शुरुआत में':'At the start of '+year)
      : (hi?date(w.antarStartLocal)+' से':'From '+date(w.antarStartLocal));
    return hi ? at+' '+name(w.maha)+' की महादशा में '+name(w.antar)+' की अंतर्दशा है।'
      : at+', the '+name(w.maha)+' mahadasha includes the '+name(w.antar)+' antardasha.';
  }).join(' ')).join('\n\n');
  const notice=hi?'अभी विस्तृत व्याख्या उपलब्ध नहीं है। ये आपकी गणना की तारीखें हैं।':'Detailed interpretation is unavailable. These are calculated periods.';
  return {question,answer:(degraded?notice+'\n\n':'')+answer,sections:[],remedies:[],
    vedastroBasis:available.map(y=>evidence.facts['year_'+y.year]),
    sourceNote:hi?'विंशोत्तरी दशा · जन्मस्थान का समय':'Vimshottari periods in birth location time',
    followUpQuestions:[]};
}
module.exports = {cleanContext, requestedYears, yearContext, checkYears, calculatedDasha};
