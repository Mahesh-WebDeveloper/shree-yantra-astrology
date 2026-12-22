const {test} = require('node:test');
const assert = require('node:assert/strict');
const {cleanContext, requestedYears, checkYears} = require('./jyotishiContext');
const {readingFacts, read} = require('./jyotishiReading');
const Kundli = require('../models/Kundli');
const birth = {dob:'19-04-2005', tob:'22:00', tz:'+05:30', lat:26.285, lng:72.635, lang:'hi'};
const now = new Date('2026-12-07T06:00:00Z');

test('allowlists memory fields and validates uncertainty', () => {
  const data=cleanContext({memory:{work:' Developer ',id:'other',advice:['untrusted']},birthAccuracy:15,changed:['D9','other']});
  assert.deepEqual(data,{memory:{work:'Developer'},birthAccuracy:15,changed:['D9']});
  assert.equal(cleanContext({birthAccuracy:99}).birthAccuracy,undefined);
});
test('calendar years accept Devanagari and skip prices',()=>{
  assert.deepEqual(requestedYears('२०३२ और 2032 या 2034 ₹2000 2100 रुपये'),[2032,2034]);
  assert.throws(()=>checkYears({answer:'In 2099'},{years:[],asOf:now.toISOString()}));
});
test('year windows cover a dasha transition, with dated transit samples',async t=>{
  t.mock.method(Kundli,'findOne',async()=>null);
  const context=await readingFacts({...birth,question:'2027 और 2032 और 2000'},now,'work',['D10']);
  const [change,later,early]=context.years;
  assert.equal(new Set(change.windows.map(w=>w.maha)).size,2);
  assert.equal(later.snapshots.length,4);
  assert.equal(later.snapshots[0].date,'2032-01-01');
  assert.ok(later.snapshots[0].signs.Jupiter);
  assert.equal(early.unavailable,true);
  assert.ok(context.facts.year_2032);
});
test('a direct year question uses calculated periods without an AI request',async t=>{
  t.mock.method(Kundli,'findOne',async()=>null);
  const network=t.mock.method(global,'fetch',async()=>{throw Error('Unexpected AI call')});
  const answer=await read({...birth,question:'2032 mein meri kaunsi mahadasha hogi'},[],now,['D1']);
  assert.match(answer.answer,/सूर्य.*केतु.*शुक्र/);
  assert.doesNotMatch(answer.vedastroBasis[0],/2032-01-01/);
  assert.equal(network.mock.callCount(),0);
});
test('unknown time omits time-sensitive evidence',async t=>{
  t.mock.method(Kundli,'findOne',async()=>null);
  const result=await readingFacts({...birth,birthAccuracy:-1,question:'2032'},now,'work',['D10']);
  assert.deepEqual(Object.keys(result.facts).sort(),['numbers','time_unknown']);
  assert.equal(result.houses,undefined);
  assert.equal(result.timeline,undefined);
});
test('long Hinglish answer with calculation terminology, context and references survives',async t=>{
  t.mock.method(Kundli,'findOne',async()=>null);
  const old=process.env.CHAT_GEMINI_PAID_API_KEY;
  process.env.CHAT_GEMINI_PAID_API_KEY='test-only';
  t.after(()=>{if(old==null)delete process.env.CHAT_GEMINI_PAID_API_KEY;else process.env.CHAT_GEMINI_PAID_API_KEY=old;});
  const reply='2032 mein mahadasha ka matlab समझिए। '+'Aapke kaam ke liye iska arth hai. '.repeat(15);
  let payload='';
  t.mock.method(global,'fetch',async (_,options)=>{
    payload=options.body;
    return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({
      topic:'reading',reply:[reply],fact_ids:['year_2032'],followUps:['Mere liye kya zaroori hai?']
    })}]}}]});
  });
  const result=await read({...birth,question:'Us saal kya hoga?',memory:{work:'Designer'},birthAccuracy:15,changed:['D9']},
    [{question:'2032?',answer:'Career'}],now,['D10']);
  assert.match(payload,/Designer/);
  assert.match(payload,/Roman Hinglish/);
  assert.equal(result.answer,reply.trim());
  assert.match(result.vedastroBasis[0],/2032/);
  assert.match(result.sections[0].text,/D9/);
  assert.equal(result.followUpQuestions.length,1);
});
