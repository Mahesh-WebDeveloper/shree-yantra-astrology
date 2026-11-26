const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const asyncHandler = require('../middleware/asyncHandler');
const auth = require('../services/auth.service');
const { purgeUserData } = require('../services/userPurge.service');
const { getOpsStatus } = require('../services/ai.service');
const AiCache = require('../models/AiCache');
const Kundli = require('../models/Kundli');
const User = require('../models/User');
const { getPremiumAccess, isManualPremiumActive } = require('../lib/premiumAccess');

function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function notFound(message) {
  return Object.assign(new Error(message), { status: 404 });
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parsePage(query) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  return { page, limit, skip: (page - 1) * limit };
}

function parseSort(sort, allowed, fallback = { createdAt: -1 }) {
  if (!sort) return fallback;
  const [field, dir = 'desc'] = String(sort).split(':');
  if (!allowed.includes(field)) return fallback;
  return { [field]: dir === 'asc' ? 1 : -1 };
}

function ensureObjectId(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) throw badRequest('Invalid id');
}

function publicUser(user) {
  const data = user.toPublic ? user.toPublic() : user;
  return {
    ...data,
    id: String(data.id || user._id),
    updatedAt: user.updatedAt,
    lastLoginAt: user.lastLoginAt,
    manualPremium: user.manualPremium ? {
      enabled: !!user.manualPremium.enabled,
      active: isManualPremiumActive(user),
      expiresAt: user.manualPremium.expiresAt || null,
      note: user.manualPremium.note || '',
      grantedAt: user.manualPremium.grantedAt || null,
      grantedBy: user.manualPremium.grantedBy || null,
      revokedAt: user.manualPremium.revokedAt || null,
    } : null,
  };
}

function setManualPremium(user, grant, adminId) {
  if (!grant || typeof grant !== 'object' || Array.isArray(grant) || typeof grant.enabled !== 'boolean') {
    throw badRequest('manualPremium.enabled boolean hona chahiye');
  }
  if (grant.enabled) {
    let expiresAt = null;
    if (grant.expiresAt !== undefined && grant.expiresAt !== null && grant.expiresAt !== '') {
      expiresAt = new Date(grant.expiresAt);
      if (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date()) {
        throw badRequest('Manual premium expiry future date honi chahiye');
      }
    }
    const note = grant.note == null ? '' : String(grant.note).trim();
    if (note.length > 300) throw badRequest('Note 300 characters se chhota hona chahiye');
    user.manualPremium = {
      enabled: true, expiresAt, note,
      grantedAt: new Date(), grantedBy: adminId,
      revokedAt: null, revokedBy: null,
    };
  } else {
    user.manualPremium = {
      ...(user.manualPremium?.toObject?.() || {}),
      enabled: false, revokedAt: new Date(), revokedBy: adminId,
    };
  }
  user.plan = getPremiumAccess(user).active ? 'premium' : 'free';
}

exports.login = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw badRequest('Valid email zaroori hai');
  if (!password) throw badRequest('Password zaroori hai');

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !user.passwordHash || user.role !== 'admin') {
    return res.status(401).json({ error: 'Invalid admin credentials' });
  }
  if (user.blocked) return res.status(401).json({ error: 'Admin account blocked hai' });

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Invalid admin credentials' });

  user.lastLoginAt = new Date();
  await user.save();

  res.json({ token: auth.signToken(user), admin: publicUser(user) });
});

exports.stats = asyncHandler(async (req, res) => {
  const now = new Date();
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(now.getDate() - 7);

  const chartStart = new Date(now);
  chartStart.setDate(now.getDate() - 13);
  chartStart.setHours(0, 0, 0, 0);

  const [
    totalUsers,
    newUsersLast7Days,
    planRows,
    signupRows,
    providerRows,
    cachedKundliCount,
    aiCacheCount,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
    User.aggregate([{ $group: { _id: '$plan', count: { $sum: 1 } } }]),
    User.aggregate([
      { $match: { createdAt: { $gte: chartStart } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    User.aggregate([
      { $project: { providers: { $ifNull: ['$providers', []] } } },
      { $unwind: { path: '$providers', preserveNullAndEmptyArrays: true } },
      { $group: { _id: { $ifNull: ['$providers', 'none'] }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Kundli.countDocuments(),
    AiCache.countDocuments(),
  ]);

  const planCounts = planRows.reduce((acc, row) => {
    acc[row._id || 'free'] = row.count;
    return acc;
  }, {});

  const signupMap = signupRows.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});
  const signups = [];
  for (let i = 0; i < 14; i += 1) {
    const d = new Date(chartStart);
    d.setDate(chartStart.getDate() + i);
    const day = d.toISOString().slice(0, 10);
    signups.push({ date: day, count: signupMap[day] || 0 });
  }

  res.json({
    totalUsers,
    newUsersLast7Days,
    premiumUsers: planCounts.premium || 0,
    freeUsers: planCounts.free || 0,
    signups,
    providers: providerRows.map((row) => ({ provider: row._id || 'none', count: row.count })),
    cachedKundliCount,
    aiCacheCount,
  });
});

exports.listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const filter = {};
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(req.query.search), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  if (['free', 'premium'].includes(req.query.plan)) filter.plan = req.query.plan;
  if (['user', 'admin'].includes(req.query.role)) filter.role = req.query.role;
  if (req.query.status === 'blocked') filter.blocked = true;
  if (req.query.status === 'active') filter.blocked = { $ne: true };

  const sort = parseSort(req.query.sort, ['createdAt', 'updatedAt', 'name', 'email', 'plan', 'role', 'lastLoginAt']);
  const [items, total] = await Promise.all([
    User.find(filter).sort(sort).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  res.json({
    users: items.map(publicUser),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  });
});

exports.getUser = asyncHandler(async (req, res) => {
  ensureObjectId(req.params.id);
  const user = await User.findById(req.params.id);
  if (!user) throw notFound('User not found');
  res.json({ user: publicUser(user) });
});

exports.updateUser = asyncHandler(async (req, res) => {
  ensureObjectId(req.params.id);
  const user = await User.findById(req.params.id);
  if (!user) throw notFound('User not found');

  const isSelf = String(user._id) === String(req.user._id);
  const { name, plan, role, blocked, manualPremium } = req.body;

  if (typeof name === 'string' && name.trim()) user.name = name.trim();
  if (plan !== undefined) {
    if (!['free', 'premium'].includes(plan)) throw badRequest('plan free ya premium hona chahiye');
    // Older admin builds still send plan. Treat changes as a manual grant/revoke;
    // changing the display field alone must never bypass the entitlement gate.
    if (manualPremium === undefined && plan !== user.toPublic().plan) {
      setManualPremium(user, { enabled: plan === 'premium' }, req.user._id);
    }
  }
  if (manualPremium !== undefined) setManualPremium(user, manualPremium, req.user._id);
  if (role !== undefined) {
    if (!['user', 'admin'].includes(role)) throw badRequest('role user ya admin hona chahiye');
    if (isSelf && role !== 'admin') throw badRequest('Apna admin role remove nahi kar sakte');
    user.role = role;
  }
  if (blocked !== undefined) {
    if (typeof blocked !== 'boolean') throw badRequest('blocked boolean hona chahiye');
    if (isSelf && blocked) throw badRequest('Apne account ko block nahi kar sakte');
    user.blocked = blocked;
  }

  await user.save();
  res.json({ user: publicUser(user) });
});

exports.deleteUser = asyncHandler(async (req, res) => {
  ensureObjectId(req.params.id);
  if (String(req.params.id) === String(req.user._id)) throw badRequest('Apna account delete nahi kar sakte');
  const user = await User.findById(req.params.id);
  if (!user) throw notFound('User not found');
  const purged = await purgeUserData(user._id);
  await User.findByIdAndDelete(user._id);
  res.json({ deleted: true, id: String(user._id), purged });
});

exports.bulkDeleteUsers = asyncHandler(async (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids.map(String).filter(Boolean) : [];
  if (!ids.length) throw badRequest('At least one user id is required');

  const uniqueIds = [...new Set(ids)];
  const selfId = String(req.user._id);
  const skipped = [];
  const deletable = [];

  for (const id of uniqueIds) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      skipped.push({ id, reason: 'invalid_id' });
      continue;
    }
    if (id === selfId) {
      skipped.push({ id, reason: 'self' });
      continue;
    }
    deletable.push(id);
  }

  if (!deletable.length) {
    return res.json({ deleted: 0, skipped, ids: [] });
  }

  const admins = await User.find({ _id: { $in: deletable }, role: 'admin' }).select('_id').lean();
  const adminIds = new Set(admins.map((u) => String(u._id)));
  const toDelete = deletable.filter((id) => {
    if (adminIds.has(id)) {
      skipped.push({ id, reason: 'admin' });
      return false;
    }
    return true;
  });

  if (!toDelete.length) {
    return res.json({ deleted: 0, skipped, ids: [] });
  }

  const purgeResults = await Promise.all(toDelete.map((id) => purgeUserData(id)));
  const result = await User.deleteMany({ _id: { $in: toDelete } });
  res.json({
    deleted: result.deletedCount || 0,
    skipped,
    ids: toDelete,
    purged: purgeResults.reduce((acc, row) => {
      Object.entries(row).forEach(([k, v]) => { acc[k] = (acc[k] || 0) + v; });
      return acc;
    }, {}),
  });
});

exports.uploadImage = asyncHandler(async (req, res) => {
  const file = req.files && ((req.files.image && req.files.image[0]) || (req.files.coverImage && req.files.coverImage[0]));
  if (!file) return res.status(400).json({ error: 'Koi image nahi mili (field name: image)' });
  res.status(201).json({ url: `/uploads/content/${file.filename}` });
});

exports.listAiCache = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const filter = {};
  if (req.query.type) filter.type = String(req.query.type);
  if (req.query.search) filter.cacheKey = new RegExp(escapeRegex(req.query.search), 'i');
  const [items, total] = await Promise.all([
    AiCache.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
    AiCache.countDocuments(filter),
  ]);
  res.json({ items, pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 } });
});

exports.deleteAiCache = asyncHandler(async (req, res) => {
  ensureObjectId(req.params.id);
  const deleted = await AiCache.findByIdAndDelete(req.params.id);
  if (!deleted) throw notFound('AI cache item not found');
  res.json({ deleted: true, id: String(deleted._id) });
});

exports.bulkDeleteAiCache = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.body.type) filter.type = String(req.body.type);
  if (req.body.search) filter.cacheKey = new RegExp(escapeRegex(req.body.search), 'i');
  if (!req.body.all && !req.body.type && !req.body.search) {
    throw badRequest('Specify type, search, or all=true');
  }
  const result = await AiCache.deleteMany(filter);
  res.json({ deleted: result.deletedCount || 0 });
});

exports.aiOps = asyncHandler(async (_req, res) => {
  const [cacheCount, cacheByType] = await Promise.all([
    AiCache.countDocuments(),
    AiCache.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
  ]);
  res.json({
    ...getOpsStatus(),
    cacheCount,
    cacheByType: cacheByType.map((r) => ({ type: r._id || 'unknown', count: r.count })),
  });
});
