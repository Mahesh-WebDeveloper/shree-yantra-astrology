# Palm reading: methodology, evidence and deployment

Researched 3 November 2026. This feature is **traditional reflection with AI-assisted
photo observations**, not scientifically validated prediction. There is no evidence
here for an “India's most accurate”, “perfect”, or zero-hallucination claim.

## Source review

Evidence check: **Lucas, Dhugga & Henneberg (2019), Predicting longevity from the line
of life: is it accurate?**, Anthropological Review, DOI 10.2478/anre-2019-0011:
https://czasopisma.uni.lodz.pl/ar/article/view/10778
The study measured 60 donated cadavers and found no significant correlation between
life-line length and longevity. Earlier studies had conflicting findings. This supports
excluding lifespan prediction; it does not measure this app's visual-classification
accuracy or validate other palmistry claims.

Computer-vision option reviewed: **Efficient Palm-Line Segmentation with U-Net Context
Fusion Module (ACOMP 2020)**, https://arxiv.org/abs/2102.12127. It addresses line
segmentation and difficult lighting/data scarcity. Its reported segmentation metrics
are not future-prediction accuracy and cannot be transferred to our OpenAI pipeline.
A future dedicated detector requires licensed, representative annotated photos,
held-out evaluation across phone cameras/lighting/skin tones, and human review. We do
not claim to have trained or validated that system in this implementation.

1. **Varahamihira, Brihat Samhita, chapter 68, verses 36–50**, English translation
   N. Chidambaram Iyer (1884):
   https://www.wisdomlib.org/hinduism/book/brihat-samhita/d/doc229330.html
   Historical Indian hand-mark context. It discusses hand features and symbolic marks.
   It is not itself a Vedic mantra, nor evidence for all modern named-line interpretations.
   Wealth, lifespan, offspring, status and moral-character claims in this historical
   source are NOT implemented as predictions. No invented Sanskrit verses or citations.
2. **Cheiro, Palmistry for All (1916), Part I, chapters II, III, V, VII**:
   https://www.gutenberg.org/ebooks/20480
   Primary historical source for modern head/heart/life/fate terminology. Only a small,
   reviewed subset of symbolic associations is paraphrased, clearly labelled as belief:
   head direction (practical/imaginative), heart endpoint (relationship reflection),
   fate-line topic (chosen direction). These are not personality assessments. Harmful,
   deterministic, discriminatory and medical claims in the book are excluded. Life-line
   observations carry an app-authored limitation, not a claim that Cheiro rejected lifespan
   prediction. Reflection questions are app-authored, not quotations from the source.
3. **OpenAI image understanding and structured-output documentation**:
   https://developers.openai.com/api/docs/guides/images-vision
   https://developers.openai.com/api/docs/guides/structured-outputs
   Inline image input and schema-constrained output. Schema validity does not prove that
   a visual classification is correct. The model is not allowed to generate report prose.
4. **OpenAI API data controls**:
   https://developers.openai.com/api/docs/guides/your-data
   Requests use `store: false` and no conversations/files/background mode. This disables
   response application-state storage; it does NOT promise zero abuse-monitoring
   retention. API content is not used for training by default, unless the project owner
   opts in. Adults only; explicit OpenAI photo consent is versioned and checked by the API.
5. **Sharp input/output documentation**:
   https://sharp.pixelplumbing.com/api-input/
   https://sharp.pixelplumbing.com/api-output/
   Decode validation, pixel limits, rotation, resizing and metadata-stripping re-encode.
6. **Expo ImagePicker / Nginx proxy documentation**:
   https://docs.expo.dev/versions/v55.0.0/sdk/imagepicker/
   https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_request_buffering
   Native camera/photo picker and avoiding proxy request-body temporary files.

## Data and inference pipeline

Authenticated, entitled user → explicit photo consent → multipart in memory → validate
JPEG/PNG/WebP signature, <=5 MB, single frame, >=400 px each axis, <=24 MP → decode,
auto-orient, resize within 1600 px, remove EXIF/GPS → one OpenAI Responses vision request → strict
runtime enum validation → conservative image-quality gate → reviewed bilingual rules.

Four lines: heart, head, life and fate. The classifier distinguishes `clear` from
`unclear`, never guesses that an unclear line is absent. A photo must show one open palm,
fingers and wrist, with at least two clear major creases. Any quality issue suppresses
the entire interpretation and asks for another photo. Each classified line is shown
with its expected location so users can challenge the observation. No numerical
confidence/accuracy score, future dates, diseases, death/lifespan, pregnancy, caste,
gender inference, financial promises or invented scripture.

AI is used for visual classification, unlike this app's deterministic astronomy.
There is no calibrated palm-line detector or manually labelled benchmark yet. Honest
limits remain: vision can mistake creases, shadows or illustrations; schema checks
and the retake gate reduce but cannot eliminate those errors. This is not a medical
scanner or a verified measurement system. Two-hand comparison, mounts, rare symbolic
marks and future prediction are deliberately outside v1's supported methodology.

## Privacy / operations

- No palm image or report is written to app-server files, Mongo, AI cache or content logs.
  Generic request metrics retain ordinary account/route/status metadata.
- Nginx upload location (including case variants and trailing slash) disables request/response buffering; this is essential
  to prevent temporary request-body files. OpenAI data policies still apply.
- Camera/gallery previews and results stay in screen memory; device picker cache/original
  images are not erased by the Clear button. The privacy page explains this.
- No text-provider fallback, retrieval from random websites or fabricated fallback report.
- One provider attempt; 55-second deadline through response parsing, 75-second client
  deadline; cancellation on screen exit. A sent request cannot be recalled from OpenAI.
- Per-user 8 attempts/hour, one active analysis/user, 4 active uploads/analyses/process;
  normal IP and premium gates also apply. In-memory limits are per PM2 process and reset
  on restart; multi-instance deployments should replace these with a shared limiter.
- New screen loads lazily from Home → All Services and the drawer; no home-startup AI call.

## Configuration and deployment

`PALM_READING_ENABLED` defaults true. A dedicated `PALM_OPENAI_API_KEY` is required;
there is no fallback to global OpenAI/Gemini/other provider keys. `PALM_OPENAI_MODEL`
defaults to `gpt-6.1-terra` (available in the supplied key's model listing). Use high-detail
image input, low reasoning effort and a strict JSON schema. Config never goes to mobile.
All other astrology AI settings remain unchanged. Legacy Gemini palm flags are ignored.
The API requires `consentVersion=palm-openai-v1`; an older APK that only disclosed Gemini
cannot silently submit a photo to the new provider. Responses contain enums only; source
citations and traditional interpretations continue to come from reviewed local rules.

Deploy new service/controller, route registration, sharp package dependency and lockfile;
apply `deploy/palm-nginx-location.conf` to both Nginx server blocks and run `nginx -t`.
Restart PM2 only after syntax/tests. Keep route, package and Nginx backups for rollback.
No database migration. No APK is built automatically: mobile changes need a fresh APK.

## Validation commands

```
node --test src/services/palmReading.test.js src/controllers/palmReading.test.js
node src/scripts/checkPalmConfig.js
node src/scripts/smokePalmProvider.js
```

The smoke probe sends a generated plain grey rectangle only. It runs against the exact
configured provider without changing any feature flags. Expect `retake`, zero
interpretations. Tests cover schema fail-closed behaviour, malicious extra model text,
privacy metadata removal, malformed/oversized images, consent, concurrent requests,
timeouts, provider failures and bilingual source-linked reports. Run mobile TypeScript
validation too. Physical camera/permission and real-palm accuracy acceptance tests remain
necessary on phones; automated tests do not establish prediction accuracy.

## Initial rollout record — 3 November 2026 (superseded by OpenAI migration below)

- Backend files and sharp dependency deployed to `/opt/shree-backend` on the current
  Hostinger VPS `187.126.118.172`; both Nginx blocks include the private-upload location.
- Backup: `/opt/shree-backend/backups/palm-20261103/` (original routes, package files,
  Nginx configuration). Restore those files and restart PM2/reload Nginx for rollback.
  New unreferenced service files and sharp may remain safely after route rollback.
- 12 tests passed locally and on VPS. Mobile TypeScript validation passed.
- Actual Gemini synthetic-image probe: `retake`, `not_palm`, zero interpretations,
  2232 ms on the observed run. This is one test, not a latency or accuracy guarantee.
- Public health endpoint returned `status: ok`, `db: connected`; unauthenticated upload
  was rejected. No physical Android device was connected for camera/UI testing.
- User photo analysis is intentionally **not enabled yet**: server paid-project
  confirmation is absent. Set `PALM_GEMINI_PAID_PROJECT=true` only after the owner confirms
  billing for the key's project, then `pm2 restart shree-backend --update-env`.
- Mobile source is integrated; no new APK was requested or built this turn.

## OpenAI-only migration — 3 November 2026

User explicitly selected OpenAI for palm reading only. Dedicated key configured in the
ignored backend environment and mode-600 server environment, never mobile or tracked
source. `/v1/models` authenticated successfully and listed `gpt-6.1-terra`. The old
Gemini paid-project requirement is removed for this OpenAI-only implementation.
The service now uses Responses structured output with `store: false`, explicit refusal/
incomplete-response rejection, and bounded output. Old consent is rejected before any
provider call. No automatic provider fallback. 14 backend tests and mobile TypeScript
validation pass.

Live generation probe returned HTTP 429, code `credit_balance_exhausted`, type
`insufficient_quota`: the OpenAI organization has no remaining prepaid credits. No
successful OpenAI visual result has been verified yet. The backend integration is
deployed; the owner must add API credits, then rerun `smokePalmProvider.js` before
declaring the feature production-validated. Billing failures are mapped to
`PALM_QUOTA_EXCEEDED`, not a transient busy error; no automatic retry/provider fallback.
`available` in the status endpoint describes configuration readiness, not a live billing
or provider-health guarantee. Consent-aware mobile source requires a fresh APK; no APK
was built. The previous Gemini success probe is historical and does not establish
OpenAI accuracy or successful generation.

Migration backup: `/opt/shree-backend/backups/palm-openai-20261103/code-before.tgz`.
Restore it and restart PM2 to revert the service; the old Gemini paid-project gate
remains applicable to that older code. The dedicated OpenAI key need not be exposed
or included in any archive. Official error reference:
https://developers.openai.com/api/docs/guides/error-codes
