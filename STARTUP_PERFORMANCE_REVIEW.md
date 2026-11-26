# Startup and AI latency review — 2026-11-03

## Evidence and scope

Read PROJECT_HANDOFF.md, startup/auth/navigation, home, network loading overlay,
API timeout/retries, AI provider chain, context preparation, Mongo cache and live
server metrics. Metrics below cover the available last 7 days, not a controlled
device benchmark. Counts are small and include warm cache responses.

| Server endpoint | Samples | Mean | Maximum |
|---|---:|---:|---:|
| Daily AI prediction, 200 | 14 | 6,939 ms | 39,058 ms |
| Panchang, 200 | 16 | 342 ms | 644 ms |
| Session validation, 200 | 7 | 19 ms | 52 ms |
| Session validation, 304 | 10 | 34 ms | 98 ms |
| App config, 200 | 47 | 16 ms | 84 ms |

Three daily requests exceeded 7 seconds. External-call logs include six ~18-second
timeouts; these aggregate entries alone do not establish which provider caused
every slow prediction. At inspection the VPS had low CPU/load and ~15 GB available
RAM. Public health round trips from this workstation were ~1.8–2.1 seconds;
network latency is separate from server handler time.

## How text is produced

1. Login verifies identity and subscription; startup checks `/auth/me` before paid access.
2. Home requests personal daily prediction and Panchang in parallel.
3. AI service checks Mongo AiCache using prompt version, birth signature, day and language.
4. A miss builds natal and daily context from deterministic chart, dasha, varga,
   transits, Sade Sati and Panchang services. Context itself is cached.
5. A detailed structured prompt asks the chosen provider for a full daily report,
   including summaries, areas, remedies and follow-up questions. Home only displays
   a subset, but currently generates the entire report.
6. Primary Gemini/Claude can fall back to Groq, OpenRouter and ofox. Multiple models
   and keys are attempted sequentially; each failed attempt adds latency.
7. Output is normalized, returned and cached. Explicit fallback output is not cached.

## Confirmed defects fixed

- Home's daily and Panchang calls selected global **blocking** loaders, despite
  already having card skeletons. Both now explicitly use background requests.
- `fetchT` silently reduced every production HTTPS timeout to 7 seconds, then replayed
  requests over the HTTP IP. It now respects endpoint timeouts and remains on the
  configured origin. Existing retry policy remains; prolonged AI calls no longer
  automatically trigger an origin switch or a duplicate after 7 seconds.
- Splash imposed 3 seconds even when session routing was ready. Removed that minimum.
  Fresh server subscription validation is retained.
- Root navigator eagerly imported every detail screen. Screens now use React
  Navigation getComponent so code is evaluated when needed.
- Concurrent cache misses independently generated the same expensive AI response.
  Mongo cache lookup + production now share one promise per key in a server process.
  Failed work is removed so later attempts can recover; fallback caching policy is unchanged.
- Home clears the previous language's prediction on language change and does not
  request a personalized reading for the placeholder birth date when profile data is absent.

## Delivery and validation

- Single-flight backend patch deployed to `/opt/shree-backend`; original saved as
  `src/services/ai.service.js.before-startup-20261103`. Remote service was compared
  with the local pre-change baseline before upload. Only the service and helper changed.
- PM2 online and public HTTPS health 200 after restart. First immediate local check
  ran before startup completed; subsequent check confirmed port 4000 listening.
- Two backend concurrency/recovery regression tests passed.
- Three mobile API tests passed: background daily, background Panchang, dedicated
  screen loader, HTTPS origin and actual 120-second AI timeout selection.
- Mobile TypeScript passed. No APK was built in this task and no phone startup
  benchmark was performed. Mobile improvements require a new app build/install.
- This change removes AI from the **home interaction critical path**; it does not
  claim a measured reduction in model inference time or guarantee instant AI text.

## Next improvements, in order

1. Measure cold/warm first-interactive time and first prediction time on a real
   lower-end Android device, both Hindi/English, slow network, new and returning
   users. Track p50/p95, cache hit/miss, context time and provider-generation time.
2. Separate a short home summary from the complete daily report, or use a durable
   background job with status polling. UI should continue showing honest card
   loading/retry states. Do not invent a placeholder horoscope.
3. Benchmark configured Gemini thinking settings, prompt length and output length
   against a representative Hindi/English quality set before changing models or
   reasoning budgets. Lowering output token limits blindly can truncate JSON.
4. Add a total generation deadline shared across provider/model attempts, rather
   than independent per-attempt timeouts. Carry cancellation through body reading.
   Choose the budget from measured tail latency and preserve honest failure states.
5. For multiple server workers, replace process-only coalescing with a distributed
   job lock/queue and capped concurrency. Prewarm only relevant active subscribers,
   within a cost budget; do not generate every feature for every user at login.
6. Review cache identity before broader reuse: current birthSig omits timezone and
   can prefer a place label over coordinates; personal names are present in prompts
   but not daily cache keys. Day keys use the server timezone. Correct these together
   with explicit date/location semantics and cache migration; avoid cross-user text reuse.

## Primary references

- React Native recommends lazy screen loading for startup:
  https://reactnative.dev/docs/next/optimizing-javascript-loading
- Gemini optimization mechanisms:
  https://ai.google.dev/gemini-api/docs/optimization
- Gemini thinking controls and output-budget tradeoffs:
  https://ai.google.dev/gemini-api/docs/thinking

## Reproduce checks

```
node --test backend/src/utils/singleFlight.test.js
node --test scripts/startup-api.test.cjs
node mobile/node_modules/typescript/bin/tsc --noEmit -p mobile/tsconfig.json
```

`backend/src/scripts/auditStartupLatency.js` is a read-only aggregate audit. Run it
from the backend directory with its configured database. It prints no user records,
prompts, birth information or credentials.
