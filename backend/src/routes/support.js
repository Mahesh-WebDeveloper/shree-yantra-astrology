const express = require('express');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const path = require('node:path');
const { createHash } = require('node:crypto');
const requireAuth = require('../middleware/auth');
const requireAdmin = require('../middleware/admin');
const asyncHandler = require('../middleware/asyncHandler');

const router = express.Router();
const adminOnly = [requireAuth, requireAdmin];
const sendLimit = rateLimit({
  windowMs: 60_000, max: 20, standardHeaders: true, legacyHeaders: false,
  keyGenerator: req => String(req.user._id),
  message: { error: 'Too many messages. Please wait a minute.' },
});
const threads = () => mongoose.connection.collection('supportthreads');
const messages = () => mongoose.connection.collection('supportmessages');
const objectId = value => mongoose.isObjectIdOrHexString(value) ? new mongoose.Types.ObjectId(value) : null;
// The original support collections stored references as strings. Read both
// formats so the inbox can also open conversations with BSON references.
const reference = id => ({ $in: [String(id), objectId(id)] });
const attachmentsRoot = path.resolve(__dirname, '../../uploads/support');
const pageSize = 40;

router.use(['/support', '/admin/support'], (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

const publicMessage = message => ({
  id: String(message._id),
  body: message.body || '',
  senderRole: message.senderRole,
  createdAt: message.createdAt,
  hasImage: !!imageFile(message),
});

function imageFile(message) {
  // Old records store relative upload URLs. Read only a single permitted image filename.
  return /^\/uploads\/support\/([\w.-]+\.(?:jpe?g|png|gif|webp))$/i.exec(message?.attachment?.url || '')?.[1];
}

function messageInput(req) {
  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  const requestId = req.body?.requestId;
  if (!body || body.length > 4000 || typeof requestId !== 'string' || !/^[\w-]{12,80}$/.test(requestId)) {
    throw Object.assign(new Error('Enter a message between 1 and 4000 characters.'), { status: 400 });
  }
  return { body, requestId };
}

async function listMessages(thread, before) {
  if (!thread) return { messages: [], next: null };
  const filter = { thread: reference(thread._id) };
  if (before !== undefined) {
    const cursor = await messages().findOne({ ...filter, _id: objectId(before) });
    if (!cursor) throw Object.assign(new Error('Message page not found.'), { status: 404 });
    filter.$or = [{ createdAt: { $lt: cursor.createdAt } }, { createdAt: cursor.createdAt, _id: { $lt: cursor._id } }];
  }
  const rows = await messages().find(filter).sort({ createdAt: -1, _id: -1 }).limit(pageSize + 1).toArray();
  const page = rows.slice(0, pageSize);
  return { messages: page.map(publicMessage), next: rows.length > pageSize ? String(page.at(-1)._id) : null };
}

async function saveMessage(thread, user, senderRole, input) {
  const now = new Date();
  const key = createHash('sha256').update([thread._id, user._id, senderRole, input.requestId].join(':')).digest('hex');
  const record = {
    _id: objectId(key.slice(0, 24)), thread: String(thread._id), sender: String(user._id),
    senderRole, body: input.body, createdAt: now, updatedAt: now,
  };
  await messages().updateOne({ _id: record._id }, { $setOnInsert: record }, { upsert: true });
  const message = await messages().findOne({ _id: record._id });
  await threads().updateOne({
    _id: thread._id,
    $or: [
      { lastMessageAt: { $lt: message.createdAt } },
      { lastMessageAt: message.createdAt, lastMessageId: { $lt: message._id } },
      { lastMessageAt: { $exists: false } },
    ],
  }, {
    $set: {
      lastMessageAt: message.createdAt,
      lastMessageId: message._id,
      lastMessagePreview: message.body.slice(0, 180),
      lastSenderRole: message.senderRole,
      updatedAt: message.createdAt,
      ...(senderRole === 'user' ? { status: 'open' } : {}),
    },
  });
  return publicMessage(message);
}

router.get('/support/messages', requireAuth, asyncHandler(async (req, res) => {
  const thread = await threads().findOne({ user: reference(req.user._id) });
  res.json(await listMessages(thread, req.query.before));
}));

router.post('/support/messages', requireAuth, sendLimit, asyncHandler(async (req, res) => {
  const input = messageInput(req);
  const user = req.user;
  let thread = await threads().findOne({ user: reference(user._id) });
  if (!thread) {
    await threads().updateOne({ _id: user._id }, { $setOnInsert: {
      user: String(user._id), userName: user.name, userEmail: user.email, userPhone: user.phone,
      status: 'open', createdAt: new Date(),
    } }, { upsert: true });
    thread = await threads().findOne({ _id: user._id, user: reference(user._id) });
  }
  res.status(201).json({ message: await saveMessage(thread, user, 'user', input) });
}));

router.get('/admin/support/threads', adminOnly, asyncHandler(async (req, res) => {
  const page = Math.max(1, Math.min(1000, Number.parseInt(req.query.page, 10) || 1));
  const rows = await threads().find(
    { lastMessageAt: { $exists: true } },
    { projection: { userName: 1, userEmail: 1, userPhone: 1, lastMessageAt: 1, lastMessagePreview: 1, lastSenderRole: 1 } }
  ).sort({ lastMessageAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize + 1).toArray();
  res.json({ threads: rows.slice(0, pageSize), hasMore: rows.length > pageSize });
}));

router.get('/admin/support/threads/:id', adminOnly, asyncHandler(async (req, res) => {
  const thread = await threads().findOne({ _id: objectId(req.params.id) });
  if (!thread) return res.sendStatus(404);
  res.json(await listMessages(thread, req.query.before));
}));

router.post('/admin/support/threads/:id/messages', adminOnly, sendLimit, asyncHandler(async (req, res) => {
  const input = messageInput(req);
  const thread = await threads().findOne({ _id: objectId(req.params.id) });
  if (!thread) return res.sendStatus(404);
  res.status(201).json({ message: await saveMessage(thread, req.user, 'admin', input) });
}));

async function sendImage(req, res, admin, next) {
  const message = await messages().findOne({ _id: objectId(req.params.id) });
  const file = imageFile(message);
  if (!file || (!admin && !await threads().findOne({ _id: objectId(message.thread), user: reference(req.user._id) }))) {
    return res.sendStatus(404);
  }
  res.sendFile(file, { root: attachmentsRoot, dotfiles: 'deny', cacheControl: false }, error => {
    if (error && !res.headersSent) {
      if (error.status === 404) res.sendStatus(404);
      else next(error);
    }
  });
}

router.get('/support/messages/:id/image', requireAuth, asyncHandler((req, res, next) => sendImage(req, res, false, next)));
router.get('/admin/support/messages/:id/image', adminOnly, asyncHandler((req, res, next) => sendImage(req, res, true, next)));

module.exports = router;
