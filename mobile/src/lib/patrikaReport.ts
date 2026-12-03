import type { JanamPatriData } from './janamPatriPdf';
import { aNakshatra, aPlanet, aSign, aAstroText } from '../i18n/astro';

export type Entry = { label: string; value: string; active?: boolean };
export function patrikaReport(d: JanamPatriData) {
  const lang = d.person.lang || 'hi';
  const hi = lang === 'hi';
  const tr = (h: string, e: string) => hi ? h : e;
  const sign = (s?: string | null) => aSign(s || '', lang);
  const planet = (s: string) => aPlanet(s, lang);
  const entry = (label: string, value?: string | number | null, active = false): Entry => ({label, value: String(value ?? '—'), active});
  const bi = (v?: {hi?: string; en?: string; name?: string} | null) => hi ? v?.hi : v?.en || v?.name;
  const clean = (s?: string) => {
    if (!s || !hi) return s || '';
    const localized = aAstroText(s, lang).replace(/[A-Za-z]+/g, word => {
      const translations: Record<string,string> = { Kapha:'कफ', Pitta:'पित्त', Vata:'वात' };
      return translations[word] || [aNakshatra(word,lang),planet(word),sign(word)].find(x => x && x !== word) || word;
    });
    return localized.split(/(?<=[।!?])\s*/).filter(sentence => !/[a-z]/i.test(sentence)).join(' ').trim();
  };
  const r = d.reading, k = d.kundli?.data, n = d.names, bp = r?.birthPanchang, j = r?.janma;
  const nm = r?.naamakshar || n?.naamakshar;
  const star = [aNakshatra(nm?.nakshatra,lang), nm?.pada && tr('चरण ','Pada ')+nm.pada].filter(Boolean).join(' · ');
  const meta = [entry(tr('जन्म तिथि','Birth date'),d.person.dob),entry(tr('समय','Time'),d.person.tob),
    entry(tr('जन्म स्थान','Birthplace'),d.person.place),entry(tr('लिंग','Gender'),d.person.gender === 'Male' ? tr('पुरुष','Male') : tr('स्त्री','Female')),
    entry(tr('लग्न','Ascendant'),sign(k?.ascendant)),entry(tr('चंद्र राशि','Moon sign'),sign(k?.moonSign))];
  const names = (items: NonNullable<typeof n>['names'] = []) =>
    items.map(x => entry((hi ? x.nameHi : x.name) || '',hi ? x.meaningHi || '' : x.meaning));
  const exact = names(n?.names), other = names(n?.otherNames);
  const verdicts = {
    exact: tr('शुभ मिलान','Exact match'), related: tr('आंशिक मिलान','Moon-sign match'),
    different: tr('चरण अक्षर से भिन्न','Different initial sound'), unknown: tr('हिंदी वर्तनी की आवश्यकता','Hindi spelling needed')
  };
  const verdict = n?.verdict && n.proposedName ? entry(n.proposedName, verdicts[n.verdict]) : null;
  const note = tr('यह जन्म पत्रिका लाहिड़ी अयनांश एवं शुद्ध खगोलीय पंचांग गणना पर आधारित है।','Calculated using the Lahiri sidereal zodiac and the birth panchang.');
  const exactTitle = tr('नक्षत्र चरण के सटीक नाम','Birth syllable names'), otherTitle = tr('राशि के अन्य शुभ नाम','Other Moon-sign names');
  const charts = d.varga?.data.charts || [];
  const gem = d.remedies?.remedies.lifeGem;
  const saturn = d.gochar?.sadeSati || d.remedies?.sadeSati;
  const saturnHeading = saturn?.active ? tr('शनि साढ़े साती उपाय','Saturn Sade Sati remedies')
    : saturn?.dhaiya ? tr('शनि ढैय्या उपाय','Saturn Dhaiya remedies')
    : tr('शनि शांति उपाय','Saturn peace remedies');
  const current = d.timeline?.periods.find(p=>p.current);
  const summary = hi
    ? 'जन्म के समय चंद्रमा '+sign(k?.moonSign)+' राशि में थे। '+star+' के अनुसार संस्कार में नाम की पहली ध्वनि “'+(nm?.syllable || '—')+'” रखी जाती है।'+(current?' इस समय '+planet(current.lord)+' की महादशा चल रही है।':'')
    : 'At birth the Moon was in '+sign(k?.moonSign)+'. The birth star gives the ceremonial opening sound '+(nm?.syllable || '—')+'.';
  const groups = [
    {title:tr('नामकरण','Naming'), rows:[entry(tr('शुभ नामाक्षर','Naming syllable'),nm?.syllable),entry(tr('जन्म नक्षत्र','Birth star'),star),...(verdict?[verdict,entry(tr('नाम पर विचार','Naming guidance'),n?.verdict==='unknown' ? tr('पहली ध्वनि जाँचने के लिए नाम हिंदी में लिखें।','Enter the Devanagari spelling to check the first sound.') : tr('जन्म चरण का अक्षर '+(nm?.syllable||'')+' है। परिवार चाहे तो इस ध्वनि से संस्कार का नाम और अपनी पसंद से पुकार का नाम रख सकता है।','Use the birth syllable for the ceremonial name and choose a familiar name for daily use.'))]:[])]},
    {title:tr('पंचांग व अवकहड़ा','Panchang & Avakhada'),rows:[
      entry(tr('तिथि','Tithi'),[hi ? bp?.tithi?.pakshaHi : bp?.tithi?.paksha,bi(bp?.tithi)].filter(Boolean).join(' ')),
      entry(tr('योग','Yoga'),bi(bp?.yoga)),entry(tr('करण','Karana'),bi(bp?.karana)),entry(tr('मास','Lunar month'),bi(bp?.masa?.amanta)),
      entry(tr('विक्रम संवत्','Vikram Samvat'),[bp?.samvat?.vikram,hi ? bp?.samvatsaraHi : bp?.samvatsara].filter(Boolean).join(' · ')),
      entry(tr('गण','Gana'),bi(j?.gana)),entry(tr('योनि','Yoni'),bi(j?.yoni)),entry(tr('नाड़ी','Nadi'),bi(j?.nadi)),entry(tr('वर्ण','Varna'),bi(j?.varna)),
      entry(tr('नामाक्षर','Syllable'),nm?.syllable),entry(tr('गण्डमूल','Gandmool'),j?.gandmool?.present ? star : tr('नहीं','No'))]},
    {title:tr('कुंडली चक्र','Birth charts'),rows:charts.map(c=>entry(hi ? c.nameHi || c.code : c.name, sign(c.code==='MOON'?k?.moonSign:c.ascendantSign)))},
    {title:tr('ग्रह व दशा','Planets & periods'),rows:[...(k?.planets || []).map(p=>entry(planet(p.planet),[sign(p.sign),p.degreeInSign,aNakshatra(typeof p.nakshatra === 'string' ? p.nakshatra : (p.nakshatra as {Name?:string}|undefined)?.Name,lang)].filter(Boolean).join(' · '))),
      ...(d.timeline?.periods || []).map(p=>entry(planet(p.lord)+' '+tr('महादशा','period')+(p.current?tr(' · वर्तमान',' · Current'):''),[p.fromYear+'–'+p.toYear,p.sign && p.house ? (hi ? 'जन्म के समय '+planet(p.lord)+' '+sign(p.sign)+' राशि में थे। जन्म कुंडली में उनका भाव '+p.house+' है।' : planet(p.lord)+' occupies house '+p.house+' in '+sign(p.sign)+'.') : '',clean(p.phala?.effect)].filter(Boolean).join(' · '),p.current))]},
    {title:tr('गोचर','Transits'),rows:[...(d.gochar?.sadeSati ? [entry(tr('शनि की स्थिति','Saturn transit'),d.gochar.sadeSati.active ? tr('साढ़े साती','Sade Sati') : d.gochar.sadeSati.dhaiya ? tr('ढैय्या','Dhaiya') : tr('साढ़े साती और ढैय्या से बाहर','Outside Sade Sati and Dhaiya'))] : []),...(d.gochar?.transits || []).map(p=>entry(planet(p.planet),sign(p.sign)+' · '+tr('चंद्र से भाव ','House from Moon ')+p.houseFromMoon)),
      ...(d.transitForecast?.years || []).map(y=>entry(tr('१ जुलाई ','1 July ')+y.year,[y.shani,y.guru].map((p,i)=>planet(i?'Jupiter':'Saturn')+' · '+sign(p.sign)+' · '+tr('चंद्र से भाव ','House from Moon ')+p.houseFromMoon+(p.event?' · '+(hi?p.eventHi:p.event):'')).join('\n')))]},
    {title:tr('फलादेश व उपाय','Reading & remedies'),rows:[
      ...(r?.predictions || []).map(p=>entry(clean(bi(p.title)),clean(bi(p.text)))).filter(x=>x.label && x.value),
      ...(gem ? [entry(tr('भाग्य रत्न','Gemstone'),(hi?gem.gemstoneHi:gem.gemstone)+' ('+planet(gem.planet)+')'),
        entry(tr('धातु','Metal'),(hi?gem.metalHi:gem.metal)?.replace(/ · /g,tr(' या ',' or '))),
        entry(tr('उंगली','Finger'),hi?gem.fingerHi:gem.finger),entry(tr('धारण करने का दिन','Day'),hi?gem.dayHi:gem.day),entry(tr('मंत्र','Mantra'),gem.mantra)] : []),
      ...(d.remedies?.remedies.doshaRemedies || []).filter(x=>x.present || x.key==='sadesati').map(x=>entry(x.key==='sadesati' ? saturnHeading : (hi?x.nameHi:x.name)||'',(x.remedies||[]).map(a=>hi?a.titleHi:a.title).filter(Boolean).join('। ')))]}
  ];
  return {groups,meta,summary,star,syllable:nm?.syllable || '—',exact,other,exactTitle,otherTitle,note,charts,hi};
}
