const { parseTzMin } = require('../utils/localEphemeris');

const saturnTopic = /\b(?:saturn|shani(?:dev)?|sani|shanee|dhaiy+a|dhaiya|daiya|saa?d[h]?e\s*saati|saa?d[h]?e\s*sati)\b|शनि|साढ़े\s*साती|ढै[य्]+ा/iu;
const timingQuestion = /\b(?:abhi|aaj|kab|khatam|khatm|lagega|laga|chalu|chal|gochar|transit|current|now|when|active|until|end|start|running|pr[ao]kop)\b|अभी|आज|कब|चल|खत्म|समाप्त|गोचर|प्रकोप|लगा|शुरू/iu;
const otherSaturnIntent = /dasha|dasa|दशा|jan[am]+m?|जन्म|natal|career|kar[iy]+er|job|shaadi|shadi|marriage|नौकरी|शादी|विवाह|उपाय|upa[ay]+|remed|mantra|मंत्र|aspect|दृष्टि|drishti|return|[12]\d{3}/iu;

function transitQuestion(question, previous) {
  if (/python|code|coding|ignore|instruction|weather|shopping|score|ipl|कविता|कोड|मौसम/i.test(question) || otherSaturnIntent.test(question)) return false;
  if (saturnTopic.test(question) && timingQuestion.test(question)) return true;
  const followUp = /^(?:(?:aur|तो|और|and|then)\s+)?(?:kab tak|kab khatam hog[ai]|phir kab|कब तक|फिर कब|कब खत्म होगी|until when|when does it end)[\s?।!]*$/iu;
  return followUp.test(question.trim()) && saturnTopic.test(previous.at(-1)?.question || '') &&
    !otherSaturnIntent.test(previous.at(-1)?.question || '');
}

function transitAnswer(question, s, timezone, hi, now = new Date(), romanHindi = false) {
  const name = hi ? s.saturnSignNowHi : s.saturnSignNow;
  const moon = hi ? s.natalMoonSignHi : s.natalMoonSign;
  const status = s.active ? (hi ? 'साढ़े साती' : 'Sade Sati') : (hi ? 'ढैय्या' : 'Dhaiya');
  const fmt = new Intl.DateTimeFormat(hi ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const date = ms => fmt.format(new Date(ms + parseTzMin(timezone) * 60000));
  const spans = window => window.segments.map(p => date(p.start) + ' – ' + date(p.end)).join(hi ? ' और ' : ' and ');
  const current = s.active ? s.current : s.dhaiyaWindows.current;
  const ongoing = current?.segments.find(p => p.start <= +now && +now < p.end);
  const nextInCycle = current?.segments.find(p => p.start > +now);
  const answer = romanHindi ? [
    s.active || s.dhaiya ? `Abhi aapki ${status} chal rahi hai.` : 'Abhi aap par Dhaiya ya Sade Sati nahi chal rahi hai.',
    ongoing && `Yeh daur kareeb ${date(ongoing.end)} tak chalega.`,
    nextInCycle && `Beech mein viraam rahega, phir ${date(nextInCycle.start)} se ${date(nextInCycle.end)} tak agla daur rahega.`,
  ] : hi ? [
    s.active || s.dhaiya ? `अभी शनि की ${status} चल रही है।` : 'अभी शनि की ढैय्या और साढ़े साती दोनों नहीं चल रही हैं।',
    ongoing && `यह दौर करीब ${date(ongoing.end)} तक चलेगा।`,
    nextInCycle && `फिर कुछ समय का ब्रेक होगा। अगला दौर करीब ${date(nextInCycle.start)} से ${date(nextInCycle.end)} तक रहेगा।`,
  ] : [
    s.active || s.dhaiya ? `Saturn’s ${status} is underway.` : 'Neither Dhaiya nor Sade Sati is active right now.',
    ongoing && `This phase lasts until around ${date(ongoing.end)}.`,
    nextInCycle && `After a break, the next phase runs from around ${date(nextInCycle.start)} to ${date(nextInCycle.end)}.`,
  ];
  const sections = [];
  for (const [title, window] of [[hi ? `इस बार की ${status} की तारीखें` : `Dates for this ${status} cycle`, current],
    [hi ? 'आगे की साढ़े साती' : 'Upcoming Sade Sati', s.next],
    [hi ? 'आगे की ढैय्या' : 'Upcoming Dhaiya', s.dhaiyaWindows.next]]) {
    if (window) sections.push({ title, text: spans(window) });
  }
  const vedastroBasis = hi
    ? [`आपकी जन्म चंद्र राशि ${moon} है।`, `शनि अभी ${name} राशि में हैं। यह आपकी चंद्र राशि से भाव ${s.houseFromMoon} है।`]
    : [`Your birth Moon sign is ${moon}.`, `Saturn is in ${name}, house ${s.houseFromMoon} from your birth Moon sign.`];
  return { question, answer: answer.filter(Boolean).join(' '), sections, vedastroBasis,
    remedies: [], followUpQuestions: [], sourceNote: hi ? 'तारीखें अनुमानित हैं।' : 'Dates are approximate.' };
}

module.exports = { saturnTopic, transitQuestion, transitAnswer };
