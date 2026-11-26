const mongoose = require('mongoose');

// Mongo's unique _id arbitrates concurrent Google and OTP checkouts on one device.
module.exports = mongoose.model('DeviceTrial', new mongoose.Schema({
  _id: String,
  user: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
}, { timestamps: true }));
