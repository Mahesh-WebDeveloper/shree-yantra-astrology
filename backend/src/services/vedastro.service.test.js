'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const Kundli = require('../models/Kundli');
const Settings = require('../models/Settings');
const { getKundli } = require('./vedastro.service');
const logger = require('../lib/observability/logger');

const birth = { lat: 26.9124, lng: 75.7873, dob: '01-01-2000', tob: '06:42', tz: '+05:30' };
const positions = {
  Sun: ['Sagittarius', 255], Moon: ['Libra', 194], Mars: ['Aquarius', 304],
  Mercury: ['Sagittarius', 246], Jupiter: ['Aries', 3], Venus: ['Scorpio', 217],
  Saturn: ['Aries', 17], Rahu: ['Cancer', 101], Ketu: ['Capricorn', 281],
};
const planets = Object.entries(positions).map(([planet, [sign, nirayanaLongitude]]) => (
  { planet, sign, nirayanaLongitude }
));
const validData = { ascendant: 'Sagittarius', planets };
const invalidData = {
  ascendant: 'Aquarius',
  planets: planets.map(({ planet }) => ({ planet, sign: 'Libra', nirayanaLongitude: '189.9025', house: 'House9' })),
};

function mockCache(t, data) {
  const record = { _id: 'cached', updatedAt: new Date(), data };
  t.mock.method(Kundli, 'findOne', async () => ({ ...record, toObject: () => record }));
  return record;
}

function mockProvider(t, duplicate) {
  t.mock.method(logger, 'info', () => {});
  t.mock.method(Settings, 'getGlobal', async () => ({ vedastroTier: 'free' }));
  return t.mock.method(global, 'fetch', async (url, options) => {
    let payload;
    if (url.endsWith('/AllPlanetData')) {
      const { PlanetName } = JSON.parse(options.body);
      const [sign, longitude] = duplicate ? ['Libra', '189.9025'] : positions[PlanetName.Name];
      payload = { AllPlanetData: { PlanetRasiD1Sign: { Name: sign }, PlanetNirayanaLongitude: { TotalDegrees: longitude } } };
    } else if (url.endsWith('/AllHouseRasiSigns')) {
      payload = { AllHouseRasiSigns: [{ House: 'House1', AllHouseRasiSigns: 'Sagittarius: 14' }] };
    } else {
      payload = [];
    }
    return new Response(JSON.stringify({ Payload: payload }));
  });
}

test('serves valid cached charts, including planets sharing a sign', async (t) => {
  mockCache(t, validData);
  const fetch = mockProvider(t, false);
  const response = await getKundli(birth);
  assert.equal(response.cached, true);
  assert.deepEqual(response.data, validData);
  assert.equal(fetch.mock.callCount(), 0);
});

test('rejects duplicated longitudes in both cached and fresh charts', async (t) => {
  mockCache(t, invalidData);
  mockProvider(t, true);
  const write = t.mock.method(Kundli, 'findOneAndUpdate', async () => ({}));
  const create = t.mock.method(Kundli, 'create', async () => ({}));

  const response = await getKundli(birth);
  assert.equal(response.source, 'local-fallback');
  assert.equal(response.cached, false);
  assert.equal(response.data.planets.length, planets.length);
  assert.equal(new Set(response.data.planets.map((p) => p.nirayanaLongitude)).size, planets.length);
  assert(new Set(response.data.planets.map((p) => p.house)).size > 1);
  const rahu = response.data.planets.find((p) => p.planet === 'Rahu');
  const ketu = response.data.planets.find((p) => p.planet === 'Ketu');
  assert(Math.abs(Math.abs(rahu.nirayanaLongitude - ketu.nirayanaLongitude) - 180) < 0.00001);
  assert.equal(write.mock.callCount(), 0);
  assert.equal(create.mock.callCount(), 0);
});

test('replaces an invalid cache entry when fresh placements pass validation', async (t) => {
  const old = mockCache(t, invalidData);
  mockProvider(t, false);
  const write = t.mock.method(Kundli, 'findOneAndUpdate', async (filter, update) => {
    assert.deepEqual(filter, { _id: old._id, updatedAt: old.updatedAt });
    return { toObject: () => ({ data: update.$set.data }) };
  });

  const response = await getKundli(birth);
  assert.equal(response.saved, true);
  assert.equal(write.mock.callCount(), 1);
  assert.deepEqual(response.data.planets.map((p) => p.sign), planets.map((p) => p.sign));
  assert.equal(response.data.planets.find((p) => p.planet === 'Moon').house, 'House11');
});
