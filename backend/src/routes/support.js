const express = require('express');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const { createHash } = require('node:crypto');
const requireAuth = require('../middleware/auth');
const requireAdmin = require('../middleware/admin');
const asyncHandler = require('../middleware/asyncHandler');
const { root: attachmentsRoot, supportUpload, storeAttachment, attachmentFile } = require('../services/supportAttachments');
const Notification = require('../models/Notification');
const { pushToAudience } = require('../controllers/notifications.controller');
const { roomFor, notifySupportMessage } = require('../services/supportRealtime');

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
const pageSize = 40;

router.use(['/support', '/admin/support'], (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

function publicMessage(message) {
  const file = attachmentFile(message);
  const hasImage = !!file && !/\.pdf$/i.test(file);
  return {
    id: String(message._id),
    body: message.body || '',
    senderRole: message.senderRole,
    createdAt: message.createdAt,
    requestId: message.requestId,
    hasImage,
    attachment: file ? {
      name: message.attachment.fileName || file,
      type: hasImage ? 'image' : 'pdf',
    } : undefined,
  };
}

function messageInput(req) {
  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  const requestId = req.body?.requestId;
  if ((!body && !req.file) || body.length > 4000 || typeof requestId !== 'string' || !/^[\w-]{12,80}$/.test(requestId)) {
    throw Object.assign(new Error('Enter a message or attach a file.'), { status: 400 });
  }
  return { body, requestId, file: req.file, attachmentName: req.body?.attachmentName };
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
  const _id = objectId(key.slice(0, 24));
  let message = await messages().findOne({ _id });
  if (!message) {
    const record = {
      ...(senderRole === 'user' ? { adminUnread: true } : {}),
      _id, thread: String(thread._id), sender: String(user._id), senderRole,
      requestId: input.requestId, body: input.body, createdAt: now, updatedAt: now,
      ...(input.file ? { attachment: await storeAttachment(input.file, _id, input.attachmentName) } : {}),
    };
    message = await messages().findOneAndUpdate({ _id }, { $setOnInsert: record }, { upsert: true, returnDocument: 'after' });
  }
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
      lastMessagePreview: message.body.slice(0, 180) || message.attachment?.fileName || 'Attachment',
      lastSenderRole: message.senderRole,
      updatedAt: message.createdAt,
      ...(senderRole === 'user' ? { status: 'open' } : {}),
    },
  });
  return publicMessage(message);
}

async function alertUserOfReply(message, userId, io) {
  const id = objectId(message.id);
  const title = 'सहायता टीम का जवाब';
  const body = 'अपना जवाब पढ़ने के लिए सहायता चैट खोलें।';
  const result = await Notification.updateOne({ _id: id }, { $setOnInsert: {
    title, body, audience: 'user', type: 'account', targetUserId: userId, sentAt: new Date(),
  } }, { upsert: true });
  if (result.upsertedCount && !io?.sockets.adapter.rooms.get(roomFor(userId))?.size) {
    await pushToAudience({ _id: id, title, body, audience: 'user', type: 'account', targetUserId: userId });
  }
}

router.get('/support/messages', requireAuth, asyncHandler(async (req, res) => {
  const thread = await threads().findOne({ user: reference(req.user._id) });
  res.json(await listMessages(thread, req.query.before));
}));

router.post('/support/messages', requireAuth, sendLimit, supportUpload, asyncHandler(async (req, res) => {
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
  const message = await saveMessage(thread, user, 'user', input);
  res.status(201).json({ message });
  notifySupportMessage(req.app.get('supportRealtime'), thread, 'user');
}));

router.get('/admin/support/unread', adminOnly, asyncHandler(async (_req, res) => {
  res.json({ count: await messages().countDocuments({ adminUnread: true }) });
}));

router.post('/admin/support/threads/:id/read', adminOnly, asyncHandler(async (req, res) => {
  const thread = objectId(req.params.id);
  const last = await messages().findOne({ thread: reference(thread), _id: objectId(req.body.through) });
  if (!thread || !last) return res.sendStatus(404);
  const result = await messages().updateMany({
    thread: reference(thread), adminUnread: true,
    $or: [{ createdAt: { $lt: last.createdAt } }, { createdAt: last.createdAt, _id: { $lte: last._id } }],
  }, { $unset: { adminUnread: '' } });
  if (result.modifiedCount) req.app.get('supportRealtime')?.to('support:admins').emit('support:read');
  res.sendStatus(204);
}));

router.get('/admin/support/threads', adminOnly, asyncHandler(async (req, res) => {
  const page = Math.max(1, Math.min(1000, Number.parseInt(req.query.page, 10) || 1));
  const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  const filter = { lastMessageAt: { $exists: true } };
  if (query) {
    const search = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = ['userName', 'userEmail', 'userPhone'].map(field => ({ [field]: search }));
  }
  const rows = await threads().find(
    filter,
    { projection: { user: 1, userName: 1, userEmail: 1, userPhone: 1, lastMessageAt: 1, lastMessagePreview: 1, lastSenderRole: 1 } }
  ).sort({ lastMessageAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize + 1).toArray();
  const visible = rows.slice(0, pageSize);
  const counts = await messages().aggregate([
    { $match: { adminUnread: true, thread: { $in: visible.flatMap(row => [row._id, String(row._id)]) } } },
    { $group: { _id: { $toString: '$thread' }, count: { $sum: 1 } } },
  ]).toArray();
  const byThread = new Map(counts.map(row => [row._id, row.count]));
  res.json({ threads: visible.map(row => ({ ...row, unread: byThread.get(String(row._id)) || 0 })), hasMore: rows.length > pageSize });
}));

router.get('/admin/support/threads/:id', adminOnly, asyncHandler(async (req, res) => {
  const thread = await threads().findOne({ _id: objectId(req.params.id) });
  if (!thread) return res.sendStatus(404);
  const { _id, user, userName, userPhone, userEmail, lastMessageAt, lastSenderRole } = thread;
  res.json({ ...await listMessages(thread, req.query.before), thread: { _id, user, userName, userPhone, userEmail, lastMessageAt, lastSenderRole } });
}));

router.post('/admin/support/threads/:id/messages', adminOnly, sendLimit, supportUpload, asyncHandler(async (req, res) => {
  const input = messageInput(req);
  const thread = await threads().findOne({ _id: objectId(req.params.id) });
  if (!thread) return res.sendStatus(404);
  const message = await saveMessage(thread, req.user, 'admin', input);
  res.status(201).json({ message });
  const io = req.app.get('supportRealtime');
  notifySupportMessage(io, thread, 'admin');
  void alertUserOfReply(message, thread.user, io).catch(err => console.error('Support reply alert failed', err.message));
}));

async function sendAttachment(req, res, admin, next) {
  const message = await messages().findOne({ _id: objectId(req.params.id) });
  const file = attachmentFile(message);
  if (!file || (!admin && !await threads().findOne({ _id: objectId(message.thread), user: reference(req.user._id) }))) {
    return res.sendStatus(404);
  }
  if (/\.pdf$/i.test(file)) {
    if (req.path.endsWith('/image')) return res.sendStatus(404);
    res.attachment(message.attachment.fileName || 'support.pdf');
    res.type('application/octet-stream');
  }
  res.sendFile(file, { root: attachmentsRoot, dotfiles: 'deny', cacheControl: false }, error => {
    if (error && !res.headersSent) {
      if (error.status === 404) res.sendStatus(404);
      else next(error);
    }
  });
}

router.get(['/support/messages/:id/attachment', '/support/messages/:id/image'], requireAuth,
  asyncHandler((req, res, next) => sendAttachment(req, res, false, next)));
router.get(['/admin/support/messages/:id/attachment', '/admin/support/messages/:id/image'], adminOnly,
  asyncHandler((req, res, next) => sendAttachment(req, res, true, next)));

module.exports = router;
