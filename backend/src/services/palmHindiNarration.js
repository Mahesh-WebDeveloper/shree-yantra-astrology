const hindiCopyPrompt = require('./hindiCopyPrompt');
const titles = {
  heart: 'दिल की रेखा',
  head: 'सोच की रेखा',
  life: 'जीवन रेखा',
  fate: 'भाग्य रेखा',
};

// Everyday Hindi for observations selected by the scan. Suggestions are things
// a reader may try, without inferring their personality or predicting events.
const copy = {
  'heart:under_index': {
    seen: ['दिल की रेखा अँगूठे के बगल वाली उँगली के नीचे तक जाती दिख रही है।', 'दिल की रेखा का सिरा अँगूठे के बगल वाली उँगली के नीचे दिख रहा है।'],
    meaning: 'हस्तरेखा की मान्यता में यह रिश्तों में समझ और भरोसे को अहमियत देने का संकेत है।',
    tip: 'किसी अपने से एक बात कहें जो आपके लिए रिश्ते में बहुत मायने रखती है।',
  },
  'heart:between_index_middle': {
    seen: ['दिल की रेखा पहली और बीच वाली उँगली के बीच तक जाती दिख रही है।', 'दिल की रेखा का सिरा पहली और बीच वाली उँगली के बीच दिख रहा है।'],
    meaning: 'हस्तरेखा की मान्यता में इसे अपनी बात कहने और अपनों की बात सुनने से जोड़ते हैं।',
    tip: 'किसी अपने से बात करते समय अपनी पसंद बताएं और पूछें कि उन्हें क्या ठीक लगेगा।',
  },
  'heart:under_middle': {
    seen: ['आपकी हथेली में दिल की रेखा का सिरा बीच वाली उँगली के नीचे दिख रहा है।', 'दिल की रेखा बीच वाली उँगली के नीचे जाकर खत्म होती दिख रही है।'],
    meaning: 'हस्तरेखा की मान्यता में इसे अपनों के लिए अपनी परवाह जताने से जोड़ते हैं।',
    tip: 'किसी अपने को बताएं कि उनकी कौन-सी बात आपको अच्छी लगती है।',
  },
  'head:straight': {
    seen: ['हथेली के बीच वाली रेखा काफ़ी सीधी दिख रही है।', 'आपकी सोच की रेखा हथेली के बीच से सीधी जाती दिख रही है।'],
    meaning: 'हस्तरेखा की मान्यता में इसे सोच-समझकर, एक-एक कदम आगे बढ़ने से जोड़ते हैं।',
    tip: 'इस हफ़्ते कोई फैसला अटका है तो दो रास्ते लिखें और सबसे आसान कदम से शुरू करें।',
  },
  'head:sloping': {
    seen: ['हथेली के बीच वाली रेखा किनारे की ओर नीचे जाती दिख रही है।', 'आपकी सोच की रेखा हथेली के किनारे की ओर नीचे मुड़ती दिख रही है।'],
    meaning: 'हस्तरेखा की मान्यता में इसे अटके काम का नया तरीका ढूँढने से जोड़ते हैं।',
    tip: 'किसी अटके काम के लिए एक नया तरीका चुनें और शुरुआत छोटी रखें।',
  },
  'head:forked': {
    seen: ['हथेली के बीच वाली रेखा आखिर में दो हिस्सों में बँटती दिख रही है।', 'आपकी सोच की रेखा आखिर में दो तरफ जाती दिख रही है।'],
    meaning: 'हस्तरेखा की मान्यता में इसे फैसला करने से पहले एक बात को दो तरीकों से देखने से जोड़ते हैं।',
    tip: 'अगली बार कोई फैसला लेना हो, दोनों तरीकों का एक-एक फायदा सोचें।',
  },
  'life:wide_arc': {
    seen: ['अँगूठे के नीचे वाली रेखा खुलकर गोलाई में जाती दिख रही है।', 'जीवन रेखा अँगूठे के नीचे चौड़ा घेरा बनाती दिख रही है।'],
    meaning: 'इसे आप अपने दिन में काम और आराम का सही समय ढूँढने की याद की तरह ले सकते हैं।',
    tip: 'देखें कि दिन के किस समय आप अपना ज़रूरी काम आराम से कर पाते हैं। अगले कुछ दिन वही समय चुनकर देखें।',
  },
  'life:close_arc': {
    seen: ['अँगूठे के नीचे वाली रेखा उसके पास ही मुड़ती दिख रही है।', 'जीवन रेखा अँगूठे के पास ही घूमती दिख रही है।'],
    meaning: 'इसे आप अपनी रोज़ की एक छोटी आदत सुधारने की याद की तरह ले सकते हैं।',
    tip: 'दोपहर या शाम को कोई काम भूल जाते हैं तो उसकी याद अपने फोन में लगाकर देखें।',
  },
  'fate:vertical': {
    seen: ['हथेली के बीच में एक रेखा नीचे से ऊपर जाती दिख रही है।', 'भाग्य रेखा हथेली के बीच में ऊपर की ओर जाती दिख रही है।'],
    meaning: 'हस्तरेखा की मान्यता में इसे अपने काम का लक्ष्य चुनकर उस पर आगे बढ़ने से जोड़ते हैं।',
    tip: 'एक ऐसा काम चुनें जिसे आप इस हफ़्ते आगे बढ़ाना चाहते हैं। आज उसका पहला छोटा कदम उठाएँ।',
  },
};

const unclear = {
  heart: 'उँगलियों के नीचे दिल की रेखा दिख रही है। इसका सिरा कहाँ जाता है, वह फोटो में साफ़ नहीं दिखा।',
  head: 'हथेली के बीच की रेखा दिख रही है। उसका पूरा आकार फोटो से समझ नहीं आया।',
  life: 'अँगूठे के पास जीवन रेखा दिख रही है। उसका घुमाव फोटो में पूरा साफ़ नहीं है।',
  fate: 'हथेली के बीच भाग्य रेखा का कुछ हिस्सा दिख रहा है। उसका पूरा रास्ता फोटो में साफ़ नहीं है।',
};

function applyHindiReading(line, style = 'a') {
  const writer = copy[`${line.id}:${line.pattern}`];
  const observation = writer ? writer.seen[style === 'b' ? 1 : 0]
    : line.visibility === 'clear' ? unclear[line.id] : 'इस फोटो में यह रेखा ठीक से दिख नहीं रही।';
  return {
    ...line, title: titles[line.id], observation,
    interpretation: writer?.meaning || null,
    guidance: writer?.tip || null,
    readingText: [observation, writer?.meaning].filter(Boolean).join(' '),
  };
}

function reportGeminiKey() {
  if (process.env.PALM_GEMINI_NARRATION_ENABLED !== 'true') return '';
  return (process.env.PALM_GEMINI_NARRATION_API_KEY || process.env.GEMINI_API_KEY || '').trim();
}

async function generatePalmCopy(input, instruction, schema, { request, signal, key, timeout, maxOutputTokens, temperature }) {
  try {
    const deadline = AbortSignal.timeout(timeout);
    const response = await request('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
      method: 'POST', redirect: 'error', signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instruction + '\n' + hindiCopyPrompt }] },
        contents: [{ parts: [{ text: JSON.stringify(input) }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema, maxOutputTokens, temperature },
      }),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return null;
    }
    const result = await response.json();
    const choice = result.candidates?.[0];
    if (result.promptFeedback?.blockReason || choice?.finishReason !== 'STOP') return null;
    const text = choice.content?.parts?.filter((part) => !part.thought).map((part) => part.text || '').join('');
    return text && text.length <= 8000 ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

async function narrateHindiReport(report, { signal, request = fetch, key = reportGeminiKey() } = {}) {
  if (!key || signal?.aborted || report.status !== 'complete' || report.lang !== 'hi') return report;
  const options = Object.fromEntries(report.lines.flatMap(({ id, pattern, visibility }) => {
    const item = copy[`${id}:${pattern}`];
    return item && visibility === 'clear' ? [[id, { pattern, a: item.seen[0], b: item.seen[1] }]] : [];
  }));
  const ids = Object.keys(options);
  if (!ids.length) return report;

  const schema = {
    type: 'object', additionalProperties: false, required: ids,
    properties: Object.fromEntries(ids.map((id) => [id, { type: 'string', enum: ['a', 'b'] }])),
  };
  const styles = await generatePalmCopy(options,
    'Edit a beginner-friendly Hindi palmistry reading. For each anonymous scan label, choose a or b to make the observations sound conversational and avoid repetitive openings.',
    schema, { request, signal, key, timeout: 2600, maxOutputTokens: 120, temperature: 0 });
  if (!styles || Object.keys(styles).length !== ids.length || !ids.every((id) => ['a', 'b'].includes(styles[id]))) return report;
  return { ...report, lines: report.lines.map((line) => options[line.id] ? applyHindiReading(line, styles[line.id]) : line) };
}

module.exports = { applyHindiReading, narrateHindiReport };
