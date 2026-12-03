const { NAMES } = require('../data/babyNames');

const meanings = { माहिर: 'अपने काम में निपुण', मानस: 'मन', माणिक: 'लाल रंग का रत्न', मिलिंद: 'भौंरा', मितेश: 'सीमित इच्छाओं वाला', मितुल: 'संतुलित', मोहन: 'मन को मोह लेने वाला', मुकुल: 'खिलने से पहले की कली', मुकुंद: 'मुक्ति देने वाले भगवान विष्णु', मुक्ता: 'मोती', मानव: 'मनुष्य', माधव: 'श्रीकृष्ण का एक नाम', माधवी: 'वसंत में खिलने वाली एक लता', मोहित: 'मुग्ध', मिहिर: 'सूर्य', मयंक: 'चंद्रमा', माला: 'फूलों की माला', मीरा: 'श्रीकृष्ण की भक्त कवयित्री', मेधा: 'बुद्धि और समझ', मोक्ष: 'मुक्ति' };
// Only offer entries with reviewed gender and bilingual meanings. Uncovered
// syllables remain empty; their neighbouring sounds belong in the second group.
const boys = 'मुकुल मुकुंद मानव माधव मोहित मिहिर मयंक मोक्ष माहिर मानस माणिक मिलिंद मितेश मितुल मोहन चेतस लोहित अभय उदार ओजस विक्रम वेद कार्तिक कुणाल केशव कोविद हार्दिक हेम पार्थ पियूष राघव रुचिर रेयांश रोहन तिलक तुहिन तेजस नारायण युधाजित भानु भूषण जीव गिरीश गोपाल सागर सुहास दानिश दीपक दुष्यंत देव चक्षु चिन्मय'.split(' ');
const girls = 'मुक्ता माधवी माला मीरा मेधा लास्या लीला लेखा लोहिता अदिति ईशा उदया वागीशा वीणा वेदा कुमारी केसर कोमल हीना हेमा मालिनी पार्वती पूजा राधिका रूपा रेणुका रोशनी तुलसी निधि नेहा यामिनी यूथिका भामा भूमिका धारिणी फाल्गुनी जानवी खुशी गार्गी गीता गोमती सीमा सुहाना दामिनी दीपा देवी चरिता'.split(' ');
Object.assign(meanings, {
 चेतस:'मन और चेतना',लोहित:'लाल रंग',अभय:'निर्भय',उदार:'बड़े हृदय वाला',ओजस:'तेज और ऊर्जा',विक्रम:'पराक्रम',वेद:'पवित्र ज्ञान',कार्तिक:'भगवान कार्तिकेय का नाम',कुणाल:'कमल',केशव:'श्रीकृष्ण का एक नाम',कोविद:'विद्वान',हार्दिक:'हृदय से निकला',हेम:'सोना',पार्थ:'पृथा के पुत्र अर्जुन',पियूष:'अमृत',राघव:'रघुकुल में जन्मे श्रीराम',रुचिर:'सुंदर और उज्ज्वल',रेयांश:'प्रकाश की किरण',रोहन:'ऊपर बढ़ने वाला',तिलक:'मस्तक का शुभ चिह्न',तुहिन:'हिम या ओस',तेजस:'चमक और तेज',नारायण:'भगवान विष्णु',युधाजित:'युद्ध में विजयी',भानु:'सूर्य',भूषण:'आभूषण',जीव:'प्राण',गिरीश:'पर्वतों के स्वामी शिव',गोपाल:'गौओं के रक्षक श्रीकृष्ण',सागर:'समुद्र',सुहास:'सुंदर मुस्कान',दानिश:'बुद्धि और विवेक',दीपक:'दीया',दुष्यंत:'प्राचीन भारत के एक राजा',देव:'देवता',चक्षु:'नेत्र',चिन्मय:'चेतना से परिपूर्ण',
 लास्या:'पार्वती से जुड़ी कोमल नृत्य शैली',लीला:'ईश्वर की क्रीड़ा',लेखा:'लिखावट',लोहिता:'लाल आभा वाली',अदिति:'असीम, देवताओं की माता',ईशा:'ईश्वरीय शक्ति',उदया:'उदय होती हुई',वागीशा:'वाणी की देवी',वीणा:'सरस्वती का वाद्य',वेदा:'ज्ञान',कुमारी:'कन्या',केसर:'सुगंधित केसर',कोमल:'मृदुल',हीना:'मेहंदी',हेमा:'सुनहरी',मालिनी:'फूलों की माला पहनने वाली',पार्वती:'पर्वतराज की पुत्री',पूजा:'आराधना',राधिका:'श्रीराधा का नाम',रूपा:'सौंदर्य',रेणुका:'परशुराम की माता',रोशनी:'उजाला',तुलसी:'पूजनीय तुलसी का पौधा',निधि:'खजाना',नेहा:'स्नेह',यामिनी:'रात्रि',यूथिका:'जूही का फूल',भामा:'तेजस्विनी',भूमिका:'आधार',धारिणी:'धारण करने वाली',फाल्गुनी:'फाल्गुन से संबंधित',जानवी:'गंगा का एक नाम',खुशी:'प्रसन्नता',गार्गी:'वैदिक विदुषी',गीता:'गाया हुआ ज्ञान',गोमती:'एक पवित्र नदी',सीमा:'मर्यादा',सुहाना:'मन को अच्छा लगने वाला',दामिनी:'बिजली',दीपा:'दीप की ज्योति',देवी:'देवी स्वरूप',चरिता:'सदाचरण वाली'
});
const additionalNames = [
  { name: 'Mudit', hi: 'मुदित', g: 'boy', meaning: 'Joyful', meaningHi: 'प्रसन्न और आनंदित' },
  { name: 'Mukesh', hi: 'मुकेश', g: 'boy', meaning: 'A name of Shiva', meaningHi: 'भगवान शिव का एक नाम' },
  { name: 'Murali', hi: 'मुरली', g: 'boy', meaning: 'Flute', meaningHi: 'श्रीकृष्ण की बाँसुरी' },
  { name: 'Munish', hi: 'मुनीश', g: 'boy', meaning: 'Lord of sages', meaningHi: 'मुनियों के स्वामी' },
  { name: 'Muktanand', hi: 'मुक्तानंद', g: 'boy', meaning: 'Joy of liberation', meaningHi: 'मुक्ति का आनंद' },
  { name: 'Murari', hi: 'मुरारि', g: 'boy', meaning: 'A name of Krishna', meaningHi: 'मुर दैत्य का वध करने वाले श्रीकृष्ण' },
  { name: 'Mukta', hi: 'मुक्ता', g: 'girl', meaning: 'Pearl', meaningHi: 'मोती' },
  { name: 'Mugdha', hi: 'मुग्धा', g: 'girl', meaning: 'Innocent and charming', meaningHi: 'सरल और मनमोहक' },
  { name: 'Mudita', hi: 'मुदिता', g: 'girl', meaning: 'Joyful', meaningHi: 'आनंद से भरी' },
  { name: 'Muktavali', hi: 'मुक्तावली', g: 'girl', meaning: 'String of pearls', meaningHi: 'मोतियों की माला' },
  { name: 'Muniya', hi: 'मुनिया', g: 'girl', meaning: 'A small bird', meaningHi: 'एक छोटी चिड़िया का नाम' },
  { name: 'Muskan', hi: 'मुस्कान', g: 'girl', meaning: 'Smile', meaningHi: 'हँसी की हल्की झलक' },
  { name: 'Mukta Mani', hi: 'मुक्तामणि', g: 'girl', meaning: 'Pearl jewel', meaningHi: 'मोती जैसा रत्न' },
];
const catalog = [
  ...NAMES.filter(name => (name.g === 'boy' ? boys : girls).includes(name.hi)),
  ...additionalNames,
];
for (const name of additionalNames) meanings[name.hi] = name.meaningHi;
const fold = text => text.normalize('NFC').replace(/^मू/u,'मु');
function starts(name, syllable) {
  const initial = fold(name).match(/^[अ-ह](?:़)?(?:्[क-ह]़?)*[ािीुूृेैोौंंः]?/u);
  return initial?.[0] === fold(syllable);
}
function patrikaNames(syllable, sounds, gender, candidate) {
  const group = /^(male|boy)$/i.test(gender) ? 'boy' : /^(female|girl)$/i.test(gender) ? 'girl' : null;
  const seen = new Set();
  const names = [], otherNames = [];
  for (const n of catalog) {
    if (group !== n.g || seen.has(n.hi) || !meanings[n.hi] || !sounds.some(s => starts(n.hi,s))) continue;
    seen.add(n.hi);
    const target = starts(n.hi,syllable) ? names : otherNames;
    target.push({ name:n.name, nameHi:n.hi, meaning:n.meaning, meaningHi:meanings[n.hi] || null, gender:n.g });
  }
  const entry = candidate && [...catalog, ...NAMES].find(n => n.name.toLowerCase() === candidate.trim().toLowerCase());
  const hindi = entry?.hi || candidate?.trim();
  const verdict = !hindi ? null : !/^[अ-ह]/u.test(hindi) ? 'unknown' : starts(hindi,syllable) ? 'exact' : sounds.some(s => starts(hindi,s)) ? 'related' : 'different';
  const ranked = list => list.sort((a,b) => Number(!!b.meaningHi)-Number(!!a.meaningHi)).slice(0,8);
  return { names:ranked(names), otherNames:ranked(otherNames), verdict, proposedName:candidate || null };
}
module.exports = { patrikaNames, hindiNameMeanings: meanings };
