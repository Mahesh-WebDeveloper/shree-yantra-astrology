// Groups reflect the line chapters in Cheiro's Palmistry for All. The practical
// suggestions are app-authored and are never predictions or source quotations.
const topics = {
  heart: { hi: 'रिश्ते और भावनाएँ', en: 'Relationships' },
  head: { hi: 'सोच और फैसले', en: 'Thinking and decisions' },
  life: { hi: 'रोज़मर्रा की आदतें', en: 'Daily habits' },
  fate: { hi: 'काम और लक्ष्य', en: 'Work and goals' },
};

const readings = {
  'heart:under_index': {
    meaning: { hi: 'तर्जनी के नीचे खत्म होने वाली हृदय रेखा को हस्तरेखा परंपरा रिश्तों में ऊँची उम्मीदों से जोड़ती है।', en: 'Palmistry associates this with hopes and values in close relationships.' },
    guidance: { hi: 'आने वाले दिनों में किसी करीबी से बात करें कि रिश्ते में आपके लिए क्या सबसे ज़रूरी है। उनसे भी उनकी अपेक्षा पूछें और एक छोटी बात चुनें जिसे आप दोनों निभा सकें।', en: 'In the coming days, tell someone close what you value most in the relationship. Ask what matters to them and agree on one small thing you can both do.' },
  },
  'heart:between_index_middle': {
    meaning: { hi: 'तर्जनी और मध्यमा के बीच खत्म होने वाली हृदय रेखा को परंपरा अपनी भावनाओं और दूसरे की ज़रूरतों में संतुलन से जोड़ती है।', en: 'Palmistry associates this with making room for your feelings and the needs of others.' },
    guidance: { hi: 'अगली बार किसी करीबी से असहमति हो, पहले उनकी बात सुनें। फिर अपनी ज़रूरत एक सीधे वाक्य में कहें और ऐसा छोटा कदम चुनें जिस पर दोनों सहमत हों।', en: 'The next time you disagree, listen first, state your need in one sentence, and choose a small next step you both agree on.' },
  },
  'heart:under_middle': {
    meaning: { hi: 'मध्यमा के नीचे खत्म होने वाली हृदय रेखा को इस परंपरा में भावनाएँ व्यक्त करने के तरीके पर विचार करने का संकेत माना जाता है।', en: 'In palmistry, this can be a reminder to notice how you show that you care.' },
    guidance: { hi: 'इस हफ़्ते किसी ऐसे व्यक्ति को धन्यवाद कहें जिसकी परवाह आप करते हैं। एक खास बात बताने से उन्हें समझ आएगा कि उनका साथ आपके लिए क्यों मायने रखता है।', en: 'This week, thank someone you care about for something specific so they know what their support means to you.' },
  },
  'head:straight': {
    meaning: { hi: 'सीधी मस्तिष्क रेखा को परंपरा काम को साफ़ योजना और छोटे कदमों में बाँटकर करने से जोड़ती है।', en: 'A straight head line is traditionally associated with a practical, step-by-step approach.' },
    guidance: { hi: 'कोई फैसला रुका है तो इस हफ़्ते दो विकल्प लिखें। हर विकल्प का एक फायदा और एक कठिनाई सोचें, फिर सबसे आसान अगला कदम तय करें।', en: 'If a decision is stalled, write down two options, one advantage and one difficulty for each, then decide on the easiest next step.' },
  },
  'head:sloping': {
    meaning: { hi: 'नीचे की ओर झुकी मस्तिष्क रेखा को परंपरा कल्पना और किसी समस्या को नए तरीके से देखने से जोड़ती है।', en: 'A sloping head line is traditionally associated with imagination and looking at a problem from a different angle.' },
    guidance: { hi: 'आने वाले दिनों में किसी अटके काम के दो नए तरीके सोचें। जिस तरीके को कम समय में आज़मा सकें, उसका छोटा परीक्षण करें और देखें कि क्या बेहतर हुआ।', en: 'Think of two new ways to approach a stalled task. Try the one you can test quickly and see what improves.' },
  },
  'head:forked': {
    meaning: { hi: 'मस्तिष्क रेखा के सिरे की दो शाखाओं को परंपरा नए विचार और व्यावहारिक सोच साथ रखने से जोड़ती है।', en: 'A fork at the end of the head line traditionally suggests reflecting on both imagination and practicality.' },
    guidance: { hi: 'अगले फैसले में एक जाना-पहचाना और एक नया रास्ता लिखें। नए रास्ते का छोटा हिस्सा आज़माएँ और जो उपयोगी लगे, उसे अपनी योजना में जोड़ें।', en: 'For your next decision, write down one familiar approach and one new one. Test a small part of the new approach and keep what works.' },
  },
  'life:wide_arc': {
    meaning: { hi: 'फोटो में जीवन रेखा अँगूठे के चारों ओर खुलकर घूमती है। इस रेखा के नाम से प्रेरित होकर अपने दिन की लय पर ध्यान दें।', en: 'In this tradition, it can be a reminder to find a steady balance between work and rest.' },
    guidance: { hi: 'अगले सात दिनों में देखें कि किस दिन और किस समय रोज़ का काम सबसे सहज लगता है। उसी समय पर अपना एक ज़रूरी काम रखने की कोशिश करें।', en: 'Over the next seven days, notice when your regular work feels easiest. Try using that time for one priority.' },
  },
  'life:close_arc': {
    meaning: { hi: 'जीवन रेखा का घुमाव अँगूठे के पास दिखता है। इस रेखा के नाम से प्रेरित होकर उन छोटी आदतों पर सोचें जो दिन को आसान बनाती हैं।', en: 'In this tradition, it can be a reminder to notice small habits that make your day easier.' },
    guidance: { hi: 'आने वाले हफ़्ते में एक छोटी आदत चुनें, जैसे शाम को अगले दिन का काम लिखना। कुछ दिन उसे आज़माकर देखें कि वह आपके लिए सुविधाजनक है या नहीं।', en: 'Pick one small habit this week, such as writing tomorrow’s first task in the evening. Try it for a few days and see whether it suits you.' },
  },
  'fate:vertical': {
    meaning: { hi: 'हथेली के बीच की खड़ी भाग्य रेखा को परंपरा काम और जीवन की दिशा पर सोचने से जोड़ती है।', en: 'Palmistry associates this upright central line with reflection on your direction in work and life.' },
    guidance: { hi: 'अगले कुछ हफ़्तों के लिए एक लक्ष्य और इस हफ़्ते का पहला कदम तय करें। हफ़्ते के अंत में देखें कि क्या आगे बढ़ा और अगले कदम में क्या बदलना है।', en: 'Pick one goal for the next few weeks and one action for this week. At the end of the week, review what moved forward and adjust your next step.' },
  },
};

function describeLine(id, pattern, lang) {
  const reading = readings[`${id}:${pattern}`];
  return {
    topic: topics[id][lang],
    interpretation: reading?.meaning[lang] || null,
    guidance: reading?.guidance[lang] || null,
    sourceId: reading && id !== 'life' ? 'cheiro' : null,
  };
}

module.exports = { describeLine };
