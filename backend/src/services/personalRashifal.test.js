const test = require('node:test');
const assert = require('node:assert/strict');
const { evidence, profileBirth, safeWindow, shape } = require('./personalRashifal');
require('../config/env').vedastro.verify = true;
const { getDasha, getKundli } = require('./vedastro.service');
const Kundli = require('../models/Kundli');
const Settings = require('../models/Settings');

test('personal reports require a real saved date, time and location', () => {
  const birth = {dob:'29-02-2000',tob:'01:30',tz:'+05:30',lat:0,lng:0};
  assert.equal(profileBirth(birth).lat,0);
  for (const patch of [{dob:'29-02-2001'},{tob:'24:45'},{tz:''},{lat:null}]) {
    assert.throws(()=>profileBirth({...birth,...patch}), e=>e.status===422);
  }
});
test('a partly overlapping Rahu Kaal disqualifies an entire offered window', () => {
  const windows = [{name:'Abhijit',start:'12:00 PM',end:'12:54 PM'},{name:'Brahma',start:'4:18 AM',end:'5:06 AM'}];
  const blocked = [{name:'Rahu Kaal',start:'12:32 PM',end:'2:00 PM'}];
  assert.equal(safeWindow({auspicious:windows,inauspicious:blocked}),windows[1]);
  assert.equal(safeWindow({auspicious:windows}),null);
});
test('only computed dates and lucky values survive the Gemini response', () => {
  const basis={dates:[],phases:[],lucky:{color:'पीला',number:'3',best_time:''},natal:{moonSign:'Pisces'}};
  basis.categoryEvidence=Object.fromEntries(['career','money','love_family','health'].map(id=>[id,[{planet:'Moon',transitSign:'Cancer'}]]));
  const raw={headline:'शीर्षक',top_hook:'विवरण',badges:['काम'],special_warning:{message:'दस्तावेज़ की तारीख देखें।'},
    categories:['health','love_family','money','career'].map(id=>({id,title:id,evidence_planet:'Moon',score:71,action_tip:'कदम',prediction:'फल'})),
    dos_and_donts:{dos:['करें'],donts:['टालें']},remedy:{title:'शीर्षक',steps:'विधि',mantra:'मंत्र',mantra_count:'११ बार'},
    auspicious_dates:['Rahu Kaal'],lucky_strip:{number:'9'},period_breakdown:[{period:'invented',summary:'invented'}]};
  const result=shape(raw,basis);
  assert.deepEqual(result.auspicious_dates,[]);
  assert.deepEqual(result.period_breakdown,[]);
  assert.equal(result.lucky_strip.number,'3');
  assert.equal(result.categories[0].id,'career');
  assert.equal(result.categories[0].anchor.transitSign,'Cancer');
  assert.throws(()=>shape({...raw,categories:raw.categories.map(c=>({...c,evidence_planet:'invented'}))},basis));
  assert.throws(()=>shape({...raw,categories:[]},basis));
  assert.throws(()=>shape(raw,{...basis,phases:[{period:'2027'}]}));
});

test('Dainik Rashifal shares the Kundli and Dasha when VedAstro replies with wrong placements', async t => {
  const birth = { dob: '19-04-2005', tob: '22:00', tz: '+05:30', lat: 26.285, lng: 72.635 };
  const now = new Date('2026-11-27T08:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now: +now });
  t.mock.method(Kundli, 'findOne', async () => null);
  t.mock.method(Settings, 'getGlobal', async () => ({ vedastroTier: 'free' }));
  const upstream = t.mock.method(global, 'fetch', async url => {
    const isHouse = url.includes('/AllHouseRasiSigns/');
    const method = isHouse ? 'AllHouseRasiSigns' : 'AllPlanetRasiSigns';
    const row = isHouse ? { House: 'House1', AllHouseRasiSigns: 'Aquarius: 2.6' }
      : { Planet: 'Saturn', AllPlanetRasiSigns: 'Libra: 9.9025' };
    return Response.json({ Status: 'Pass', Payload: { [method]: [row] } });
  });
  const chart = await getKundli(birth);
  const dasha = await getDasha(birth);
  const report = await evidence(birth, 'daily', 'en', now);
  assert.equal(chart.data.verification, 'provider-mismatch');
  assert.equal(report.natal.ascendant, chart.data.ascendant);
  assert.equal(report.natal.moonSign, chart.data.moonSign);
  assert.equal(report.active.maha, dasha.dasha[0].lord);
  assert.equal(report.active.antar, 'Ketu');
  const saturn = report.transits.find(p => p.planet === 'Saturn');
  assert.equal(saturn.sign, 'Pisces');
  assert.equal(saturn.fromMoon, 8);
  assert.equal(upstream.mock.callCount(), 3);
});
