const asyncHandler = require('../middleware/asyncHandler');
const payments = require('../services/payment.service');

exports.config = (req, res) => res.json(payments.getPublicConfig());

exports.createOrder = asyncHandler(async (req, res) => {
  res.status(201).json(await payments.createOrder(req.user, req.body || {}));
});

exports.verifyPayment = asyncHandler(async (req, res) => {
  res.json(await payments.verifyPayment(req.user, req.body || {}));
});

exports.createSubscription = asyncHandler(async (req, res) => {
  // Older APKs explicitly advertise a seven-day trial.
  res.status(201).json(await payments.createSubscription(req.user, req.get('X-Trial-Device'), req.body?.trialDays ?? 7));
});

exports.verify = asyncHandler(async (req, res) => {
  res.json(await payments.verifyCheckout(req.user, req.body || {}));
});

exports.status = asyncHandler(async (req, res) => {
  res.json(await payments.getStatus(req.user, { sync: true, device: req.get('X-Trial-Device') }));
});

exports.cancel = asyncHandler(async (req, res) => {
  res.json(await payments.cancelSubscription(req.user));
});

exports.webhook = asyncHandler(async (req, res) => {
  const result = await payments.handleWebhook(req.body, req.headers);
  res.status(200).json({ ok: true, duplicate: result.duplicate });
});

