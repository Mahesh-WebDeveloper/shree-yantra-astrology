const test = require('node:test');
const assert = require('node:assert/strict');
const { findMuhurat } = require('./muhurat.service');
const { getPanchang, computePanchangElements } = require('./vedastro.service');
const eph = require('../utils/localEphemeris');

function minutes(value) {
  const [, h, m, period] = /^(\d+):(\d+) (AM|PM)$/.exec(value);
  return (+h % 12 + (period === 'PM' ? 12 : 0)) * 60 + +m;
}

test('recommended city windows agree with local Choghadiya, exclusions and lunar positions', async () => {
  for (const [place, lat, lng] of [['Jodhpur', 26.24, 73.02], ['Kolkata', 22.57, 88.36], ['Mumbai', 19.08, 72.88]]) {
    const location = { place, lat, lng, tz: '+05:30' };
    const result = await findMuhurat({ ...location, category: 'vehicle', fromDate: new Date(2026, 11, 2), toDate: '09/12/2026' });
    assert.equal(result.scanned, 8);
    assert.ok(result.items.length);
    for (const item of result.items) {
      const p = await getPanchang({ ...location, date: item.dmy, includeTransitions: false, includeMoonTimes: false });
      const start = minutes(item.time.recommended.start);
      const end = minutes(item.time.recommended.end);
      assert.ok(start < end);
      assert.ok(p.dayChoghadiya.some(w => w.quality === 'Good' && w.name === item.flags.choghadiya && minutes(w.start) <= start && minutes(w.end) >= end));
      assert.ok(p.inauspicious.every(w => end <= minutes(w.start) || start >= minutes(w.end)));
      const [d, m, y] = item.dmy.split('/').map(Number);
      for (const minute of [start, end - 0.001]) {
        const at = new Date(Date.UTC(y, m - 1, d) + (minute - 330) * 60000);
        const limbs = computePanchangElements(eph.siderealLon('Sun', at), eph.siderealLon('Moon', at));
        assert.equal(item.tithi.num, limbs.tithi.num);
        assert.equal(item.nakshatra.num, limbs.nakshatra.num);
        assert.equal(item.karana.name, limbs.karana.name);
      }
    }
  }
});