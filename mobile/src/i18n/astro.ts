/**
 * Astrology terms — English ↔ Hindi (Devanagari).
 * VedAstro/constants se English naam aate hain; Hindi mode me ye Devanagari me dikhte hain.
 * Har function (name, lang) leta hai; map me na ho to original return karta hai.
 */
import { Lang } from './strings';

const normalizeTerm = (name: string) => String(name || '')
  .replace(/([a-z])([A-Z])/g, '$1 $2')
  .replace(/\d+[A-Z]?$/i, '')
  .replace(/\s+/g, ' ')
  .trim();

const pick = (map: Record<string, string>, name: string | undefined, lang: Lang) => {
  if (!name) return name || '';
  if (lang !== 'hi') return name;
  const str = String(name);
  const clean = normalizeTerm(str);
  const foundKey = Object.keys(map || {}).find((key) => key.toLowerCase() === clean.toLowerCase());
  return (map && (map[str] || map[str.trim()] || map[clean] || (foundKey ? map[foundKey] : str))) || str;
};

const YOGA_WORD_HI: Record<string, string> = {
  Gaja: 'गज', Gaj: 'गज', Kesari: 'केसरी', Gajakesari: 'गज केसरी',
  Budhaditya: 'बुधादित्य', Budha: 'बुध', Aditya: 'आदित्य',
  Raj: 'राज', Raja: 'राज', Dhana: 'धन', Sunapha: 'सुनफा',
  Anapha: 'अनफा', Durudhara: 'दुरुधरा', Chandra: 'चंद्र',
  Mangal: 'मंगल', Vipreet: 'विपरीत', Viparita: 'विपरीत',
  Neecha: 'नीच', Bhanga: 'भंग', Ruchaka: 'रुचक',
  Bhadra: 'भद्र', Hamsa: 'हंस', Malavya: 'मालव्य',
  Sasa: 'शश', Sasha: 'शश', Kemadruma: 'केमद्रुम',
  Kendra: 'केंद्र', Trikona: 'त्रिकोण', Panch: 'पंच',
  Mahapurush: 'महापुरुष', Mahapurusha: 'महापुरुष',
  Lakshmi: 'लक्ष्मी', Yoga: 'योग',
  // VedAstro yoga-naam ke shabd — fallback word-by-word Hindi ke liye
  Dhurdhura: 'दुरुधरा', Adhi: 'अधि', Chatussagara: 'चतुस्सागर', Vasumathi: 'वसुमती',
  Rajalakshana: 'राजलक्षण', Vanchana: 'वंचन', Chora: 'चोर', Bheethi: 'भीति',
  Sakata: 'शकट', Amala: 'अमला', Parvata: 'पर्वत', Kahala: 'काहल',
  Vesi: 'वेशि', Vasi: 'वाशि', Obhayachari: 'उभयचरी', Mangala: 'मंगल',
  Amara: 'अमर', Bheri: 'भेरी', Mridanga: 'मृदंग', Shrinatha: 'श्रीनाथ',
  Matsya: 'मत्स्य', Kurma: 'कूर्म', Khadga: 'खड्ग', Kusuma: 'कुसुम',
  Kalanidhi: 'कलानिधि', Chandala: 'चांडाल', Guru: 'गुरु',
};

const yogaFallbackHi = (name: string | undefined) => {
  const clean = normalizeTerm(name || '').replace(/\bYoga\b/i, '').trim();
  if (!clean) return 'योग';
  const translated = clean
    .split(/\s+/)
    .map((word) => YOGA_WORD_HI[word] || YOGA_WORD_HI[word.replace(/[^A-Za-z]/g, '')] || word)
    .join(' ')
    .trim();
  return translated.endsWith('योग') ? translated : translated + ' योग';
};

const yogaDetailFallbackHi = 'इस योग से कुंडली में शुभ प्रभाव, क्षमता और सकारात्मक परिणाम के संकेत मिलते हैं।';

// Choghadiya periods
const PERIOD: Record<string, string> = {
  Amrit: 'अमृत', Shubh: 'शुभ', Labh: 'लाभ', Char: 'चर', Udveg: 'उद्वेग', Kaal: 'काल', Rog: 'रोग',
};
// Quality / tag
const TAG: Record<string, string> = {
  Auspicious: 'शुभ', Neutral: 'सामान्य', Inauspicious: 'अशुभ',
  Good: 'अच्छा', Bad: 'अशुभ', Active: 'सक्रिय', Upcoming: 'आगामी', Present: 'मौजूद', Clear: 'मुक्त',
  Strong: 'प्रबल', Forming: 'बन रहा है', Favourable: 'अनुकूल', Favorable: 'अनुकूल', Watch: 'ध्यान दें', Low: 'कम',
  Exalted: 'उच्च', Debilitated: 'नीच', 'Own Sign': 'स्वराशि', Friendly: 'मित्र राशि',
};
// Planets
const PLANET: Record<string, string> = {
  Sun: 'सूर्य', Moon: 'चंद्र', Mars: 'मंगल', Mercury: 'बुध', Jupiter: 'गुरु',
  Venus: 'शुक्र', Saturn: 'शनि', Rahu: 'राहु', Ketu: 'केतु', Ascendant: 'लग्न', Lagna: 'लग्न',
};
// Rashi (signs)
const SIGN: Record<string, string> = {
  Aries: 'मेष', Taurus: 'वृषभ', Gemini: 'मिथुन', Cancer: 'कर्क', Leo: 'सिंह', Virgo: 'कन्या',
  Libra: 'तुला', Scorpio: 'वृश्चिक', Sagittarius: 'धनु', Capricorn: 'मकर', Aquarius: 'कुंभ', Pisces: 'मीन',
};
const NAKSHATRA: Record<string, string> = {
  Ashwini: 'अश्विनी', Bharani: 'भरणी', Krittika: 'कृत्तिका', Rohini: 'रोहिणी',
  Mrigashira: 'मृगशीर्ष', Mrigashirsha: 'मृगशीर्ष', Ardra: 'आर्द्रा', Punarvasu: 'पुनर्वसु',
  Pushya: 'पुष्य', Ashlesha: 'आश्लेषा', Magha: 'मघा',
  'Purva Phalguni': 'पूर्वा फाल्गुनी', 'Poorva Phalguni': 'पूर्वा फाल्गुनी',
  'Uttara Phalguni': 'उत्तरा फाल्गुनी', Hasta: 'हस्त', Chitra: 'चित्रा', Swati: 'स्वाती',
  Vishakha: 'विशाखा', Anuradha: 'अनुराधा', Jyeshtha: 'ज्येष्ठा', Jyeshta: 'ज्येष्ठा',
  Mula: 'मूल', Moola: 'मूल',
  'Purva Ashadha': 'पूर्वाषाढ़ा', 'Poorva Ashadha': 'पूर्वाषाढ़ा',
  'Uttara Ashadha': 'उत्तराषाढ़ा', Shravana: 'श्रवण',
  Dhanishta: 'धनिष्ठा', Dhanishtha: 'धनिष्ठा',
  Shatabhisha: 'शतभिषा', Shatabhishak: 'शतभिषा', Shathabhisha: 'शतभिषा',
  'Purva Bhadrapada': 'पूर्व भाद्रपद', 'Poorva Bhadrapada': 'पूर्व भाद्रपद',
  'Uttara Bhadrapada': 'उत्तर भाद्रपद', Revati: 'रेवती',
  // VedAstro South-Indian spellings (ConstellationName enum) — kundli API inhi naamo se
  // nakshatra bhejta hai; bina in aliases ke बुध(Pubba)/राहु(Chitta)/केतु(Aswini) jaise
  // rows Hindi mode me English reh jaate the.
  Aswini: 'अश्विनी', Mrigasira: 'मृगशीर्ष', Aridra: 'आर्द्रा', Pushyami: 'पुष्य',
  Aslesha: 'आश्लेषा', Makha: 'मघा', Pubba: 'पूर्वा फाल्गुनी', Uttara: 'उत्तरा फाल्गुनी',
  Chitta: 'चित्रा', Swathi: 'स्वाती', Vishhaka: 'विशाखा', Jyesta: 'ज्येष्ठा',
  Poorvashada: 'पूर्वाषाढ़ा', Uttarashada: 'उत्तराषाढ़ा', Sravana: 'श्रवण',
  Satabhisha: 'शतभिषा', Poorvabhadra: 'पूर्व भाद्रपद', Uttarabhadra: 'उत्तर भाद्रपद',
  Revathi: 'रेवती',
};
const TITHI: Record<string, string> = {
  Pratipada: 'प्रतिपदा', Dwitiya: 'द्वितीया', Tritiya: 'तृतीया', Chaturthi: 'चतुर्थी',
  Panchami: 'पंचमी', Shashthi: 'षष्ठी', Sashti: 'षष्ठी', Saptami: 'सप्तमी',
  Ashtami: 'अष्टमी', Navami: 'नवमी', Dashami: 'दशमी', Ekadashi: 'एकादशी',
  Dwadashi: 'द्वादशी', Trayodashi: 'त्रयोदशी', Chaturdashi: 'चतुर्दशी',
  Purnima: 'पूर्णिमा', Poornima: 'पूर्णिमा', Amavasya: 'अमावस्या',
};
const PAKSHA: Record<string, string> = {
  Shukla: 'शुक्ल पक्ष', Krishna: 'कृष्ण पक्ष', 'Shukla Paksha': 'शुक्ल पक्ष', 'Krishna Paksha': 'कृष्ण पक्ष',
  Waxing: 'शुक्ल पक्ष', Waning: 'कृष्ण पक्ष',
};
const PANCHANG_YOGA: Record<string, string> = {
  Vishkambha: 'विष्कम्भ', Priti: 'प्रीति', Ayushman: 'आयुष्मान', Saubhagya: 'सौभाग्य',
  Shobhana: 'शोभन', Atiganda: 'अतिगण्ड', Sukarma: 'सुकर्मा', Dhriti: 'धृति',
  Shoola: 'शूल', Shula: 'शूल', Ganda: 'गण्ड', Vriddhi: 'वृद्धि', Dhruva: 'ध्रुव',
  Vyaghata: 'व्याघात', Harshana: 'हर्षण', Vajra: 'वज्र', Siddhi: 'सिद्धि',
  Vyatipata: 'व्यतीपात', Variyana: 'वरीयान', Parigha: 'परिघ', Shiva: 'शिव',
  Siddha: 'सिद्ध', Sadhya: 'साध्य', Shubha: 'शुभ', Shukla: 'शुक्ल',
  Brahma: 'ब्रह्म', Indra: 'इंद्र', Vaidhriti: 'वैधृति',
};
const KARANA: Record<string, string> = {
  Bava: 'बव', Balava: 'बालव', Kaulava: 'कौलव', Taitila: 'तैतिल', Gara: 'गर',
  Garaja: 'गर', Vanija: 'वणिज', Vishti: 'विष्टि', Bhadra: 'भद्रा',
  Shakuni: 'शकुनि', Chatushpada: 'चतुष्पाद', Naga: 'नाग', Kimstughna: 'किंस्तुघ्न',
  Kinstughna: 'किंस्तुघ्न',
};
const AREA: Record<string, string> = {
  Energy: 'ऊर्जा', Love: 'प्रेम', Career: 'करियर', Finance: 'धन', Health: 'स्वास्थ्य',
  Relationship: 'रिश्ते', Relationships: 'रिश्ते', Money: 'धन', Wealth: 'धन',
  Family: 'परिवार', Education: 'शिक्षा', Business: 'व्यापार', Work: 'काम',
};
const MOOD: Record<string, string> = {
  Energy: 'ऊर्जा', Love: 'प्रेम', Career: 'करियर', Finance: 'धन', Health: 'स्वास्थ्य',
};
const COLOR: Record<string, string> = {
  Gold: 'सुनहरा', Golden: 'सुनहरा', Yellow: 'पीला', White: 'सफ़ेद', Red: 'लाल',
  Saffron: 'केसरिया', Orange: 'केसरिया', Green: 'हरा', Blue: 'हल्का नीला',
  'Light blue': 'हल्का नीला', Pink: 'गुलाबी', Cream: 'क्रीम',
  // Values returned by older releases of the personal Rashifal endpoint.
  Grey: 'क्रीम', Gray: 'क्रीम', धूसर: 'क्रीम', सफेद: 'सफ़ेद',
  'Earth brown': 'केसरिया', मटमैला: 'केसरिया',
  'Navy blue': 'हल्का नीला', 'गहरा नीला': 'हल्का नीला',
};
const HINDI_LUCKY_COLOURS = new Set(Object.values(COLOR));
const PANCHANG_LABEL: Record<string, string> = {
  Tithi: 'तिथि', Paksha: 'पक्ष', Nakshatra: 'नक्षत्र', Yoga: 'योग', Karana: 'करण',
  Moon: 'चंद्र', Sun: 'सूर्य', Sunrise: 'सूर्योदय', Sunset: 'सूर्यास्त',
  Moonrise: 'चंद्रोदय', Moonset: 'चंद्रास्त', 'Rahu Kaal': 'राहु काल', RahuKaal: 'राहु काल',
  Rahu: 'राहु काल', Yamaganda: 'यमगण्ड', Gulika: 'गुलिक काल', 'Dur Muhurat': 'दुर मुहूर्त',
  Durmuhurtham: 'दुर मुहूर्त', Abhijit: 'अभिजित मुहूर्त', 'Lucky Time': 'शुभ समय',
  'Best Focus': 'ध्यान लगाने का अच्छा समय',
};
// Choghadiya period descriptions
const PERIOD_DESC: Record<string, string> = {
  Amrit: 'यह पूजा या किसी ज़रूरी काम की शुरुआत के लिए अच्छा समय है।',
  Shubh: 'इस समय आप पूजा कर सकते हैं या कोई नया काम शुरू कर सकते हैं।',
  Labh: 'यह समय खरीदारी, पैसों के लेन-देन और व्यापार की बातचीत के लिए अच्छा माना जाता है।',
  Char: 'इस समय यात्रा शुरू करना या बाहर के छोटे काम निपटाना ठीक माना जाता है।',
  Udveg: 'रोज़ के काम जारी रखें। नया काम शुरू करने के लिए अगले शुभ समय का इंतज़ार करें।',
  Kaal: 'अभी ज़रूरी काम की तैयारी कर लें। उसकी शुरुआत अगले शुभ समय में करें।',
  Rog: 'रोज़ के काम कर सकते हैं। ज़रूरी काम की शुरुआत अगले शुभ समय के लिए रखें।',
};
const BLURB: Record<string, string> = {
  Amrit: 'अत्यंत शुभ समय', Shubh: 'महत्वपूर्ण कार्यों के लिए', Labh: 'धन-संबंधी कार्यों के लिए',
};
// Activity card titles (id → hi)
const ACTIVITY: Record<string, string> = {
  business: 'व्यापार / सौदा', buying: 'नई वस्तुएँ खरीदना', gold: 'सोना / आभूषण खरीद',
  vehicle: 'वाहन खरीद', money: 'धन हस्तांतरण', travel: 'यात्रा', social: 'सोशल मीडिया पोस्ट',
  interview: 'इंटरव्यू / मीटिंग', worship: 'पूजा / प्रार्थना',
};

// Kundli doshas
const DOSHA: Record<string, string> = {
  'Mangal Dosha': 'मंगल दोष', 'Manglik Dosha': 'मांगलिक दोष', 'Kaal Sarp Dosha': 'काल सर्प दोष',
  'Kaal Sarpa Dosha': 'काल सर्प दोष', 'Sade Sati': 'साढ़े साती', 'Shani Dhaiya': 'शनि ढैय्या',
  'Pitra Dosha': 'पितृ दोष', 'Pitru Dosha': 'पितृ दोष', 'Guru Chandal Dosha': 'गुरु चांडाल दोष',
  'Grahan Dosha': 'ग्रहण दोष', 'Kemadruma Dosha': 'केमद्रुम दोष', 'Angarak Dosha': 'अंगारक दोष',
  'Shrapit Dosha': 'श्रापित दोष', 'Nadi Dosha': 'नाड़ी दोष',
};
// Kundli yogas (raja/dhana/mahapurusha etc.)
const YOGA: Record<string, string> = {
  'Gaj Kesari Yoga': 'गज केसरी योग', 'Gajakesari Yoga': 'गज केसरी योग', 'Budhaditya Yoga': 'बुधादित्य योग',
  'Raj Yoga': 'राज योग', 'Raja Yoga': 'राज योग', 'Dhana Yoga': 'धन योग', 'Sunapha Yoga': 'सुनफा योग',
  'Anapha Yoga': 'अनफा योग', 'Durudhara Yoga': 'दुरुधरा योग', 'Chandra Mangal Yoga': 'चंद्र-मंगल योग',
  'Vipreet Raj Yoga': 'विपरीत राज योग', 'Viparita Raja Yoga': 'विपरीत राज योग',
  'Neecha Bhanga Raja Yoga': 'नीच भंग राज योग', 'Ruchaka Yoga': 'रुचक योग', 'Bhadra Yoga': 'भद्र योग',
  'Hamsa Yoga': 'हंस योग', 'Malavya Yoga': 'मालव्य योग', 'Sasa Yoga': 'शश योग', 'Sasha Yoga': 'शश योग',
  'Kemadruma Yoga': 'केमद्रुम योग', 'Kendra Trikona Raja Yoga': 'केंद्र त्रिकोण राज योग',
  'Panch Mahapurush Yoga': 'पंच महापुरुष योग', 'Lakshmi Yoga': 'लक्ष्मी योग',
  // VedAstro HoroscopePredictions ke Yoga-tag naam (prettyName ke baad) — BV Raman ke
  // classic combinations. In ke bina yoga tab Hindi mode me English titles dikhata tha.
  'Dhurdhura Yoga': 'दुरुधरा योग', 'Adhi Yoga': 'अधि योग',
  'Chatussagara Yoga': 'चतुस्सागर योग', 'Vasumathi Yoga': 'वसुमती योग',
  'Rajalakshana Yoga': 'राजलक्षण योग', 'Vanchana Chora Bheethi Yoga': 'वंचन चोर भीति योग',
  'Sakata Yoga': 'शकट योग', 'Amala Yoga': 'अमला योग', 'Parvata Yoga': 'पर्वत योग',
  'Kahala Yoga': 'काहल योग', 'Vesi Yoga': 'वेशि योग', 'Vasi Yoga': 'वाशि योग',
  'Obhayachari Yoga': 'उभयचरी योग', 'Chandra Mangala Yoga': 'चंद्र-मंगल योग',
  'Budha Aditya Yoga': 'बुधादित्य योग', 'Guru Chandala Yoga': 'गुरु चांडाल योग',
  'Guru Mangala Yoga': 'गुरु-मंगल योग', 'Amara Yoga': 'अमर योग',
  'Bheri Yoga': 'भेरी योग', 'Mridanga Yoga': 'मृदंग योग',
  'Shrinatha Yoga': 'श्रीनाथ योग', 'Matsya Yoga': 'मत्स्य योग',
  'Kurma Yoga': 'कूर्म योग', 'Khadga Yoga': 'खड्ग योग',
  'Kusuma Yoga': 'कुसुम योग', 'Kalanidhi Yoga': 'कलानिधि योग',
};
// short standard phrases used in dosha/yoga detail + sources
const PHRASE: Record<string, string> = {
  'Mars not in dosha houses': 'मंगल दोष भावों में नहीं है', 'Not formed in your chart': 'आपकी कुंडली में नहीं बना',
  'Present in your chart': 'आपकी कुंडली में मौजूद है', 'Planetary positions': 'ग्रह स्थिति',
  'running now': 'अभी चल रही है', 'Beneficial yoga present in your chart': 'आपकी कुंडली में शुभ योग मौजूद है',
};

export const aDosha = (n: string | undefined, lang: Lang) => pick(DOSHA, n, lang);
export const aYoga = (n: string | undefined, lang: Lang) => {
  if (!n) return n || '';
  if (lang !== 'hi') return normalizeTerm(n);
  const translated = pick(YOGA, n, lang);
  return translated === n ? yogaFallbackHi(n) : translated;
};
export const aYogaDetail = (n: string | undefined, lang: Lang) => {
  if (!n) return n || '';
  if (lang !== 'hi') return n;
  const translated = pick(PHRASE, n, lang);
  return translated === n ? yogaDetailFallbackHi : translated;
};
export const aPhrase = (n: string | undefined, lang: Lang) => pick(PHRASE, n, lang);

export const aPeriod = (n: string | undefined, lang: Lang) => pick(PERIOD, n, lang);
export const aTag = (n: string | undefined, lang: Lang) => pick(TAG, n, lang);
export const aPlanet = (n: string | undefined, lang: Lang) => pick(PLANET, n, lang);
export const aSign = (n: string | undefined, lang: Lang) => pick(SIGN, n, lang);
export const aPeriodDesc = (n: string | undefined, lang: Lang) => (lang === 'hi' && n && PERIOD_DESC[n] ? PERIOD_DESC[n] : '');
export const aBlurb = (n: string | undefined, lang: Lang) => pick(BLURB, n, lang);
export const aActivity = (id: string, lang: Lang, fallback: string) => (lang === 'hi' && ACTIVITY[id] ? ACTIVITY[id] : fallback);

const PANCHANG_TERM: Record<string, string> = {
  ...PLANET,
  ...SIGN,
  ...NAKSHATRA,
  ...TITHI,
  ...PANCHANG_YOGA,
  ...KARANA,
  ...PAKSHA,
};
const TEXT_TERM: Record<string, string> = {
  'Moon sign': 'चंद्र राशि',
  'Moon Sign': 'चंद्र राशि',
  'Moon in': 'चंद्र',
  Ascendant: 'लग्न',
  Lagna: 'लग्न',
  'Current dasha': 'वर्तमान दशा',
  'Current Dasha': 'वर्तमान दशा',
  Mahadasha: 'महादशा',
  Dasha: 'दशा',
  Nakshatra: 'नक्षत्र',
  Tithi: 'तिथि',
  Paksha: 'पक्ष',
  Karana: 'करण',
  Pada: 'चरण',
  House: 'भाव',
  house: 'भाव',
  Direct: 'मार्गी',
  Retrograde: 'वक्री',
  Combust: 'अस्त',
  'Today nakshatra': 'आज का नक्षत्र',
  'Today Nakshatra': 'आज का नक्षत्र',
  Today: 'आज',
  'LIVE DATA': 'ताज़ा जानकारी',
  'Live Data': 'ताज़ा जानकारी',
  'Chart Data + AI': 'कुंडली आधारित',
  'Astro Basis': 'ज्योतिष आधार',
  'Jyotish Aadhar': 'ज्योतिष आधार',
  "Today's Cosmic Mood": 'आज के ग्रह भाव',
  "Today's Panchang": 'आज का पंचांग',
  'Best Timing Today': 'आज का शुभ समय',
  'More Insights': 'और जानकारी',
  'Do And Avoid': 'क्या करें और क्या न करें',
  Do: 'करें',
  Avoid: 'बचें',
  'Suggested Remedies': 'सुझाए गए उपाय',
  'Suggested remedies': 'सुझाए गए उपाय',
  'Calculation basis': 'गणना आधार',
  'Ask the Astrologer': 'ज्योतिषी से पूछें',
  'Source |': 'स्रोत |',
  'Precise Vedic chart & Panchang data': 'सटीक वैदिक कुंडली और पंचांग की जानकारी',
  'Planetary positions': 'ग्रह स्थिति',
  'running now': 'अभी चल रही है',
  Running: 'चल रही है',
  Active: 'सक्रिय',
  Upcoming: 'आगामी',
  Present: 'मौजूद',
  Clear: 'मुक्त',
  Monday: 'सोमवार',
  Tuesday: 'मंगलवार',
  Wednesday: 'बुधवार',
  Thursday: 'गुरुवार',
  Friday: 'शुक्रवार',
  Saturday: 'शनिवार',
  Sunday: 'रविवार',
};

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const replaceFromMap = (text: string, map: Record<string, string>) => Object.keys(map)
  .sort((a, b) => b.length - a.length)
  .reduce((out, key) => {
    const left = /^[A-Za-z0-9]/.test(key) ? '\\b' : '';
    const right = /[A-Za-z0-9]$/.test(key) ? '\\b' : '';
    return out.replace(new RegExp(`${left}${escapeRegExp(key)}${right}`, 'gi'), map[key]);
  }, text);

export const aNakshatra = (n: string | undefined, lang: Lang) => pick(NAKSHATRA, n, lang);
export const aTithi = (n: string | undefined, lang: Lang) => pick(TITHI, n, lang);
export const aPanchangLabel = (n: string | undefined, lang: Lang) => pick(PANCHANG_LABEL, n, lang);
export const aPanchangTerm = (n: string | undefined, lang: Lang) => pick(PANCHANG_TERM, n, lang);
export const aArea = (n: string | undefined, lang: Lang) => pick(AREA, n, lang);
export const aMood = (n: string | undefined, lang: Lang) => pick(MOOD, n, lang);
export const aColor = (n: string | undefined, lang: Lang) => {
  if (lang !== 'hi') return n || '';
  const colour = pick(COLOR, n?.trim().normalize('NFC'), lang);
  return HINDI_LUCKY_COLOURS.has(colour) ? colour : '';
};
export const sanitizeBranding = (text: string | undefined, lang: Lang) => {
  const raw = String(text || '');
  const generic = lang === 'hi' ? 'गणना प्रणाली' : 'calculation engine';
  return raw
    .replace(/\bVedAstro(?:\s+API)?\b/gi, generic)
    .replace(/\bVedastro(?:\s+API)?\b/gi, generic)
    .replace(/\s+/g, ' ')
    .trim();
};
export const aAstroText = (text: string | undefined, lang: Lang) => {
  const clean = sanitizeBranding(text, lang);
  if (lang !== 'hi' || !clean) return clean;
  return replaceFromMap(
    replaceFromMap(
      replaceFromMap(
        replaceFromMap(clean, { ...PANCHANG_LABEL, ...TEXT_TERM }),
        { ...PANCHANG_TERM, ...AREA, ...MOOD, ...COLOR, ...TAG, ...PHRASE }
      ),
      YOGA
    ),
    DOSHA
  );
};

// Ramayana kanda names
const KANDA: Record<string, string> = {
  'Bala Kanda': 'बालकांड', 'Ayodhya Kanda': 'अयोध्याकांड', 'Aranya Kanda': 'अरण्यकांड',
  'Kishkindha Kanda': 'किष्किंधाकांड', 'Sundara Kanda': 'सुंदरकांड', 'Yuddha Kanda': 'युद्धकांड',
  'Uttara Kanda': 'उत्तरकांड',
};
export const aKanda = (n: string | undefined, lang: Lang) => pick(KANDA, n, lang);

// Hindi date format: "18 जून 2026, गुरुवार"
const MON_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
const WDAY_HI = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
export const aDateHi = (d: Date) => `${d.getDate()} ${MON_HI[d.getMonth()]} ${d.getFullYear()}, ${WDAY_HI[d.getDay()]}`;
