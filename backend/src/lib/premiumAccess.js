function isManualPremiumActive(user, now = new Date()) {
  const grant = user?.manualPremium;
  if (!grant?.enabled) return false;
  if (!grant.expiresAt) return true;
  const expiry = new Date(grant.expiresAt).getTime();
  return Number.isFinite(expiry) && expiry > now.getTime();
}

function isPaidPremiumActive(user, now = new Date()) {
  const subscription = user?.subscription;
  if (subscription?.entitlementActive !== true || !subscription.accessUntil) return false;
  const expiry = new Date(subscription.accessUntil).getTime();
  return Number.isFinite(expiry) && expiry > now.getTime();
}

function getPremiumAccess(user, now = new Date()) {
  if (isManualPremiumActive(user, now)) {
    return { active: true, source: 'manual', expiresAt: user.manualPremium.expiresAt || null };
  }
  if (isPaidPremiumActive(user, now)) {
    return {
      active: true,
      source: user.subscription.initialPeriodType === 'trial' && user.subscription.status === 'authenticated' ? 'trial' : 'paid',
      expiresAt: user.subscription.accessUntil,
    };
  }
  return { active: false, source: 'none', expiresAt: null };
}

module.exports = { isManualPremiumActive, isPaidPremiumActive, getPremiumAccess };
