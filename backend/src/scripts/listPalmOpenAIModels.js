// Read-only account capability probe. Never print credentials or upstream error bodies.
require('../config/env');
(async () => {
  const res = await fetch('https://api.openai.com/v1/models', {
    headers: { Authorization: `Bearer ${process.env.PALM_OPENAI_API_KEY || ''}` },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) { console.log(JSON.stringify({ status: res.status, authenticated: false })); process.exitCode = 1; return; }
  const body = await res.json();
  console.log(JSON.stringify({ authenticated: true, models: (body.data || []).map((x) => x.id)
    .filter((id) => /^gpt-(6|5\.4|4\.1)/.test(id)).sort() }));
})().catch(() => { console.error('OpenAI model-list probe failed'); process.exitCode = 1; });
