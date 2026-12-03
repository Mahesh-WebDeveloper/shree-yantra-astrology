// Exercise the same services as the report with a cold cache and offline ephemeris.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = '../backend/src/';
require(src+'models/Kundli').findOne = async () => null;
const engine = require(src+'services/vedastro.service');
engine.tripVedastro();
const input = {dob:'19-04-2005',tob:'22:00',tz:'+05:30',lat:26.285,lng:72.635,place:'Agolai',lang:'hi',skipAi:true,gender:'Male',candidate:'महेश',scope:'patrika',fromYear:2025,toYear:2033};
(async () => {
  const kundli = await engine.getKundli(input);
  const varga = require(src+'services/varga.service').chartsFromKundli(kundli);
  const chart = code => varga.data.charts.find(c=>c.code===code);
  assert.equal(chart('D1').ascendantSign,'Scorpio');
  assert.equal(chart('D9').ascendantSign,'Scorpio');
  assert.equal(chart('MOON').ascendantSign,'Leo');
  const placements = Object.fromEntries(chart('D9').planets.map(p=>[p.planet,p.sign]));
  assert.deepEqual(placements,{Sun:'Taurus', Moon:'Gemini', Mars:'Virgo', Mercury:'Libra', Jupiter:'Gemini', Venus:'Cancer', Saturn:'Gemini', Rahu:'Pisces', Ketu:'Virgo'});
  assert.equal(chart('D9').planets.find(p=>p.planet==='Moon').house,'House8');
  const {getReading,getNameSuggestions} = require(src+'services/reading.service');
  const reading = await getReading(input), names = await getNameSuggestions(input);
  assert.equal(reading.naamakshar.syllable,'मू');
  assert(!reading.predictions.some(p=>p.key==='bal_arishta'));
  assert.equal(names.verdict,'different');
  assert(names.names.length === 8 && names.otherNames.length >= 6);
  assert(names.names.every(n=>/^म[ुू]/.test(n.nameHi)));
  assert(names.otherNames.every(n=>!/^म[ुू]/.test(n.nameHi)));
  assert([...names.names,...names.otherNames].every(n=>n.gender==='boy'));
  const female = await getNameSuggestions({...input,gender:'Female',candidate:'मुक्ता'});
  assert.equal(female.verdict,'exact');
  assert(female.names.length >= 6 && female.names.some(n=>n.nameHi==='मुक्ता'));
  assert([...female.names,...female.otherNames].every(n=>n.gender==='girl' && n.meaningHi));
  assert(![...names.names,...names.otherNames].some(n=>!n.meaningHi));
  assert.equal(reading.birthPanchang.samvatsaraHi,'पार्थिव');
  // Same chart on either side of the twelfth birthday in India.
  const clock = Date.now;
  try {
    for (const [instant, showChildCare] of [['2017-04-18T18:29:00Z',true],['2017-04-18T18:30:00Z',false]]) {
      Date.now = () => Date.parse(instant);
      const birthdayReading = await getReading(input);
      assert.equal(birthdayReading.predictions.some(p=>p.key==='bal_arishta'),showChildCare);
    }
  } finally { Date.now = clock; }
  const transitForecast = await require(src+'services/transitForecast.service').getTransitForecast(input);
  assert.equal(transitForecast.years.length,9);
  for(const y of transitForecast.years) {
    assert.equal(y.shani.event?.startsWith('Dhaiya')||false,[4,8].includes(y.shani.houseFromMoon));
    assert.equal(y.shani.event?.startsWith('Sade Sati')||false,[12,1,2].includes(y.shani.houseFromMoon));
  }
  assert.equal(transitForecast.years[1].shani.sign,'Pisces');
  assert.equal(transitForecast.years[2].shani.sign,'Aries');
  assert(new Set(transitForecast.years.map(y=>y.guru.sign)).size>6);
  const timeline = await require(src+'services/lifeTimeline.service').getLifeTimeline(input);
  const remedies = await require(src+'services/remedies.service').getRemedies(input);
  const gochar = await engine.getGochar(input);
  console.log(placements,transitForecast.years.map(y=>[y.year,y.shani.sign,y.guru.sign]),names.names.map(n=>n.nameHi));
  if(process.argv[2]) fs.writeFileSync(process.argv[2],JSON.stringify({kundli,varga,names,reading,timeline,remedies,gochar,transitForecast,person:{name:'महेश',gender:'Male',lang:'hi',dob:'19 अप्रैल 2005',tob:'22:00',place:'आगोलाई, जोधपुर, राजस्थान'}}));
})().catch(e=>{console.error(e.message);process.exitCode=1});
