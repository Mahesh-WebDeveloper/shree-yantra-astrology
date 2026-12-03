const { NAAMAKSHAR_TABLE } = require('./naamakshar');
const { romanPrefix, lengthOk } = require('./nameMatch');
const { NAMES } = require('../data/babyNames');
const { hindiNameMeanings } = require('./patrikaNames');
const { nameNumerology } = require('./numerology');

const signs = 'मेष वृषभ मिथुन कर्क सिंह कन्या तुला वृश्चिक धनु मकर कुंभ मीन'.split(' ');
const stars = 'अश्विनी भरणी कृत्तिका रोहिणी मृगशिरा आर्द्रा पुनर्वसु पुष्य आश्लेषा मघा पूर्वाफाल्गुनी उत्तराफाल्गुनी हस्त चित्रा स्वाती विशाखा अनुराधा ज्येष्ठा मूल पूर्वाषाढ़ा उत्तराषाढ़ा श्रवण धनिष्ठा शतभिषा पूर्वाभाद्रपद उत्तराभाद्रपद रेवती'.split(' ');
const qualities = ['नेतृत्व', 'सहयोग', 'अभिव्यक्ति', 'व्यवस्था', 'जिज्ञासा', 'सौंदर्यबोध', 'चिंतन', 'अनुशासन', 'साहस'];
const banned = /^(birju|bipin|bimal|binay|bhushan|ramesh|suresh|bablu|guddu)$/i;
const origins = { Sanskrit: ['संस्कृत'], Hindu: ['हिंदू','हिन्दू','वैदिक','संस्कृत','पौराणिक'], Sikh: ['सिख','पंजाबी','गुरमुखी'], Muslim: ['मुस्लिम','इस्लामी','अरबी','फ़ारसी','फारसी','उर्दू'], Christian: ['ईसाई','बाइबिल','हिब्रू'] };
function matchesLetter(hi, en, query) {
  return String(query).toLowerCase().split(/[,/\s]+/).filter(Boolean).some(q => {
    if (/^[\u0900-\u097f]/u.test(q)) return hi.startsWith(q);
    const first = romanPrefix(hi[0]);
    if (!en.toLowerCase().startsWith(q)) return false;
    const special = { sh: ['श','ष'], bh: ['भ'], kh: ['ख'], gh: ['घ'], chh: ['छ'],
      jh: ['झ'], dh: ['ध','ढ'], th: ['थ','ठ'], ph: ['फ'], ksh: ['क्ष'], gy: ['ज्ञ'] };
    const sound = Object.keys(special).find(key => q.startsWith(key));
    if (sound) return special[sound].some(prefix => hi.startsWith(prefix));
    const aliases = { w: ['व'], f: ['फ'], z: ['ज','ज़'], c: ['च','छ','क'], x: ['क','ज़'] };
    return first.startsWith(q[0]) || !!aliases[q[0]]?.some(prefix => hi.startsWith(prefix));
  });
}
function romanSounds(word) {
  const vowels = { 'ा':'a', 'ि':'i', 'ी':'i', 'ु':'u', 'ू':'u', 'ृ':'ri', 'े':'e', 'ै':'ai', 'ो':'o', 'ौ':'au', '्':'' };
  let sound = '';
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    if (/[क-ह]/u.test(ch)) {
      sound += romanPrefix(ch);
      if (Object.hasOwn(vowels, word[i + 1])) sound += vowels[word[++i]];
      else if (i + 1 < word.length) sound += 'a';
    } else if (ch === 'ं' || ch === 'ँ') sound += 'n';
    else if (/[a-zअ-औ]/u.test(ch)) sound += romanPrefix(ch);
  }
  return sound;
}
// Require an identifiable fragment of each parent's name, in either script.
function combinesBoth(hi, en, query) {
  const parents = String(query).normalize('NFC').toLowerCase().split(/[,،+&/\s]+/u)
    .filter(word => word && !['and','और'].includes(word));
  if (parents.length !== 2) return false;
  return parents.every(parent => {
    const source = romanSounds(parent);
    const targets = [en.toLowerCase(), romanSounds(hi)];
    if (!source) return false;
    if (source.length === 1) return targets.some(t => t.startsWith(source));
    for (let i = 0; i + 1 < source.length; i++) {
      if (targets.some(t => t.includes(source.slice(i, i + 2)))) return true;
    }
    return false;
  });
}
const knownByHindi = new Map(NAMES.map(name => [name.hi, name.g]));
const extraMeanings = {
  बालम: 'युवा और बलवान', बलजीत: 'बल से विजय पाने वाला', बलराम: 'श्रीकृष्ण के बड़े भाई',
  भगवान: 'ईश्वर', भरत: 'राम के अनुज का नाम', भास्कर: 'प्रकाश देने वाला सूर्य', भवेश: 'संसार के स्वामी',
  भाविक: 'श्रद्धा रखने वाला', भाविन: 'होने वाला', भुव: 'आकाश', भुवन: 'संसार',
  बोधि: 'जागृति और ज्ञान', ब्रजेश: 'ब्रज के स्वामी श्रीकृष्ण', ब्रिज: 'श्रीकृष्ण की भूमि ब्रज',
};
const themes = { 'प्रकाश': 'light', 'रोशनी': 'light', 'सूर्य': 'sun', 'शक्ति': 'strength', 'प्रेम': 'love', 'ज्ञान': 'knowledge', 'शांति': 'peace', 'खुशी': 'joy' };

function matchingLocalNames(filters, previous, limit, exclude = []) {
  const seen = new Set([...exclude, ...previous.map(name => name.nameHi)]);
  const query = String(filters.query || '').trim().toLowerCase();
  const rows = [];
  for (const name of NAMES) {
    if (seen.has(name.hi) || seen.has(name.name.toLowerCase()) || banned.test(name.name) || !lengthOk(name.name, filters.length)) continue;
    if (filters.gender !== 'any' && name.g !== filters.gender) continue;
    const traditions = name.origin.split('/').map(origin => origin.trim());
    if (filters.origin && !traditions.includes(filters.origin) && !(filters.origin === 'Hindu' && traditions.includes('Sanskrit'))) continue;
    if (filters.mode === 'letter' && !matchesLetter(name.hi, name.name, query)) continue;
    if (filters.mode === 'combine' && !combinesBoth(name.hi, name.name, query)) continue;
    const hindiMeaning = hindiNameMeanings[name.hi] || extraMeanings[name.hi] || '';
    if (filters.mode === 'meaning' && !hindiMeaning.includes(query) &&
        ![name.meaning, ...name.themes].join(' ').toLowerCase().includes(themes[query] || query)) continue;
    seen.add(name.hi);
    const origin = traditions.flatMap(value => origins[value]?.[0] || []).join(' · ');
    rows.push(mapName(name.name, name.hi, hindiMeaning, origin, name.g));
  }
  return rows.sort((a, b) => Number(!!b.meaningHi) - Number(!!a.meaningHi)).slice(0, limit);
}

function mapName(en, hi, meaning, origin, gender, styleTag, shubhtaNote) {
  const syllable = hi.match(/^[अ-ह](?:़)?(?:्[क-ह]़?)*[ािीुूृेैोौ]?/u)?.[0];
  const pada = NAAMAKSHAR_TABLE.flat().indexOf(syllable);
  const numerology = nameNumerology(en);
  const number = numerology.nameNumber;
  return { name: en, nameHi: hi, meaning, meaningHi: meaning, origin, gender, styleTag,
    rashi: pada < 0 ? null : signs[Math.floor(pada / 9)], nakshatra: pada < 0 ? null : stars[Math.floor(pada / 4)],
    numerology: { ...numerology, number }, letterCount: en.replace(/[^a-z]/gi, '').length,
    numerologyNote: 'अंक परंपरा में नामांक ' + number + ' को ' + qualities[number - 1] + ' से जोड़ा जाता है।',
    shubhtaNote };
}

function validateNames(rows, filters, previous = [], exclude = []) {
  const seen = new Set([...exclude, ...previous.flatMap(n => [n.nameHi, n.name.toLowerCase()])]);
  const names = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || !['name_hi','meaning_hi','origin_hi','style_tag','shubhta_note'].every(k =>
      typeof row[k] === 'string' && /[अ-ह]/u.test(row[k]) && !/[a-z]/i.test(row[k]))) continue;
    const hi = row.name_hi.trim().normalize('NFC');
    const en = String(row.name_en || '').trim();
    if (!/^[a-z][a-z '-]*$/i.test(en) || banned.test(en) || seen.has(hi) || seen.has(en.toLowerCase())) continue;
    if (!lengthOk(en, filters.length) || (filters.mode === 'letter' && !matchesLetter(hi, en, filters.query))) continue;
    if (filters.mode === 'combine' && !combinesBoth(hi, en, filters.query)) continue;
    if (origins[filters.origin] && !origins[filters.origin].some(o => row.origin_hi.includes(o))) continue;
    const gender = knownByHindi.get(hi) || row.gender;
    if (!['boy', 'girl', 'unisex'].includes(gender) || (filters.gender !== 'any' && gender !== filters.gender)) continue;
    names.push(mapName(en, hi, row.meaning_hi, row.origin_hi, gender, row.style_tag, row.shubhta_note));
    seen.add(hi); seen.add(en.toLowerCase());
    if (previous.length + names.length >= 15) break;
  }
  return names;
}
module.exports = { validateNames, matchingLocalNames };