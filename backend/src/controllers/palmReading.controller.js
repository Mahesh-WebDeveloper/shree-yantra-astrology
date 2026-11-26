const multer = require('multer');
const rateLimit = require('express-rate-limit');
const service = require('../services/palmReading.service');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: service.MAX_BYTES, files: 2, fields: 4, parts: 7, fieldSize: 64 },
  fileFilter: (req, file, cb) => cb(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)),
}).fields([{ name: 'palm', maxCount: 1 }, { name: 'firstPalm', maxCount: 1 }]);
const userLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 8, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => String(req.user._id), message: { code: 'PALM_RATE_LIMIT', error: 'Please try again later.' } });
// Cap memory and provider concurrency before accepting multipart bytes. One job/user, no hidden retries.
const activeUsers = new Set();
const palmDate = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Kolkata', year: 'numeric', month: 'numeric', day: 'numeric' });

function geminiEligibility(provider, user) {
  if (provider !== 'gemini') return null;
  const dob = typeof user?.profile?.dob === 'string' && /^(\d{2})-(\d{2})-(\d{4})$/.exec(user.profile.dob.trim());
  if (!dob) return 'PALM_DOB_REQUIRED';
  const [day, month, year] = dob.slice(1).map(Number);
  const birth = new Date(Date.UTC(year, month - 1, day));
  if (birth.getUTCDate() !== day || birth.getUTCMonth() !== month - 1 || birth.getUTCFullYear() !== year) {
    return 'PALM_DOB_REQUIRED';
  }
  const today = Object.fromEntries(palmDate.formatToParts(new Date()).map(({ type, value }) => [type, Number(value)]));
  const birthDate = year * 10000 + month * 100 + day;
  if (birthDate > today.year * 10000 + today.month * 100 + today.day) return 'PALM_DOB_REQUIRED';
  if (birthDate > (today.year - 18) * 10000 + today.month * 100 + today.day) return 'PALM_ADULTS_ONLY';
  return null;
}

async function capacity(req, res, next) {
  res.set('Cache-Control', 'no-store');
  const status = await service.checkAvailability();
  if (req.aborted || res.destroyed) return;
  if (!status.available) return res.status(503).json({ error: 'Palm analysis is temporarily unavailable.', code: 'PALM_UNAVAILABLE' });
  const restriction = geminiEligibility(status.provider, req.user);
  if (restriction) return res.status(403).json({ error: 'Palm reading requires an adult birth date in your profile.', code: restriction });
  const id = String(req.user._id);
  if (activeUsers.size >= 4 || activeUsers.has(id)) return res.status(429).json({ error: 'Please wait for the current reading.', code: 'PALM_BUSY' });
  activeUsers.add(id);
  let released = false;
  req.releasePalm = () => { if (!released) { released = true; activeUsers.delete(id); } };
  // Keep the slot until the aborted upstream operation unwinds; avoid accumulating abandoned work.
  req.palmAbort = new AbortController();
  res.once('close', () => { if (!res.writableFinished) req.palmAbort.abort(); });
  next();
}
async function status(req, res) {
  const availability = await service.checkAvailability();
  if (res.destroyed) return;
  const restriction = availability.available && geminiEligibility(availability.provider, req.user);
  res.set('Cache-Control', 'no-store').json(restriction
    ? { ...availability, available: false, restriction } : availability);
}
function read(req, res) {
  upload(req, res, async (uploadError) => {
    try {
      if (uploadError) return res.status(400).json({ error: 'Choose a JPEG, PNG or WebP photo smaller than 5 MB.', code: 'PALM_INVALID_IMAGE' });
      if (req.body?.consentVersion !== service.availability().consentVersion) {
        return res.status(400).json({ error: 'Update the app and agree to the current palm-photo provider consent.', code: 'PALM_CONSENT_UPDATE_REQUIRED' });
      }
      if (!req.files?.palm?.[0] || req.body.consent !== 'true' || !['left', 'right'].includes(req.body.hand) || !['en', 'hi'].includes(req.body.lang)) {
        return res.status(400).json({ error: 'Photo, hand selection and consent are required.', code: 'PALM_INPUT_REQUIRED' });
      }
      if (req.palmAbort.signal.aborted) return;
      const result = await service.analyzePalm(req.files.palm[0].buffer, { firstPhoto: req.files.firstPalm?.[0]?.buffer, lang: req.body.lang, hand: req.body.hand, signal: req.palmAbort.signal });
      if (!res.destroyed) res.json(result);
    } catch (error) {
      if (!res.destroyed) {
        const code = error.code?.startsWith('PALM_') ? error.code : 'PALM_PROVIDER_ERROR';
        res.locals.errorCode = code;
        res.status(error.status || 503).json({ error: 'Palm analysis could not be completed. Please try again.', code,
          ...(code === 'PALM_QUOTA_EXCEEDED' ? { retriable: false } : {}) });
      }
    } finally {
      for (const files of Object.values(req.files || {})) for (const file of files) file.buffer?.fill(0);
      delete req.files;
      req.releasePalm();
    }
  });
}
module.exports = { status, read, userLimiter, capacity };
