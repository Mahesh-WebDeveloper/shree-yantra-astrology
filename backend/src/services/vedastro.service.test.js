'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const Kundli = require('../models/Kundli');
const Settings = require('../models/Settings');
require('../config/env').vedastro.verify = true;
const { getKundli, getGochar, clearVedastroCooldown } = require('./vedastro.service');
const eph = require('../utils/localEphemeris');
const logger = require('../lib/observability/logger');

const birth = { lat: 26.9124, lng: 75.7873, dob: '01-01-2000', tob: '06:42', tz: '+05:30' };
const atBirth = new Date('2000-01-01T06:42:00+05:30');
const local = eph.SIGNS;
const names = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
const asc = eph.localAscendant(atBirth, birth.lat, birth.lng);
const planets = names.map(name => {
  const p = eph.localPlanet(name, atBirth);
  const offset = (local.indexOf(p.sign) - local.indexOf(asc.sign) + 12) % 12;
  return { ...p, house: 'House' + (offset + 1) };
});
const validData = { verification: 'cross-checked', ascendant: asc.sign, moonSign: planets[1].sign, planets };
const invalidData = {
  ascendant: 'Aquarius',
  planets: planets.map(({ planet }) => ({ planet, sign: 'Libra', nirayanaLongitude: '189.9025', house: 'House9' })),
};

function positionsAt(date) {
  return names.map(name => {
    const p = eph.localPlanet(name, date);
    return { Planet: name, AllPlanetRasiSigns: p.sign + ': ' + (p.nirayanaLongitude % 30) };
  });
}

function mockCache(t, data) {
  const record = { _id: 'cached', updatedAt: new Date(), data };
  t.mock.method(Kundli, 'findOne', async () => ({ ...record, toObject: () => record }));
  return record;
}

test('a well-formed but wrong upstream transit cannot determine Saturn’s house or Dhaiya', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-27T08:00:00Z') });
  const sample = { dob: '19-04-2005', tob: '22:00', tz: '+05:30', lat: 26.285, lng: 72.635 };
  const dt = new Date('2005-04-19T22:00:00+05:30');
  const ascent = eph.localAscendant(dt, sample.lat, sample.lng);
  const natal = names.map(name => {
    const p = eph.localPlanet(name, dt);
    return { ...p, house: 'House' + ((local.indexOf(p.sign) - local.indexOf(ascent.sign) + 12) % 12 + 1) };
  });
  mockCache(t, { verification: 'cross-checked', planets: natal, moonSign: 'Leo', ascendant: ascent.sign });
  t.mock.method(logger, 'info', () => {});
  t.mock.method(Settings, 'getGlobal', async () => ({ vedastroTier: 'free' }));
  clearVedastroCooldown();
  t.after(clearVedastroCooldown);
  const upstream = t.mock.method(global, 'fetch', async () => {
    const rows = positionsAt(new Date());
    rows.find(row => row.Planet === 'Saturn').AllPlanetRasiSigns = 'Libra: 9.9';
    return Response.json({ Status: 'Pass', Payload: { AllPlanetRasiSigns: rows } });
  });
  const g = await getGochar(sample);
  assert.ok(upstream.mock.callCount());
  const sat = g.transits.find(p => p.planet === 'Saturn');
  assert.equal(sat.sign, 'Pisces');
  assert.equal(sat.houseFromMoon, 8);
  assert.equal(sat.isRetrograde, true);
  assert.equal(g.sadeSati.active, false);
  assert.equal(g.sadeSati.dhaiya, true);
});

function mockProvider(t, { duplicate = false, wrongMoon = false, wrongLagna = false } = {}) {
  t.mock.method(logger, 'info', () => {});
  t.mock.method(Settings, 'getGlobal', async () => ({ vedastroTier: 'free' }));
  clearVedastroCooldown();
  return t.mock.method(global, 'fetch', async url => {
    let Payload;
    if (url.includes('/AllPlanetRasiSigns/')) {
      const rows = positionsAt(atBirth);
      if (duplicate) for (const row of rows) row.AllPlanetRasiSigns = 'Libra: 9.9025';
      if (wrongMoon) rows.find(row => row.Planet === 'Moon').AllPlanetRasiSigns = 'Libra: 9.9025';
      Payload = { AllPlanetRasiSigns: rows };
    } else if (url.includes('/AllHouseRasiSigns/')) {
      const value = wrongLagna ? 'Aquarius: 2.62' : asc.sign + ': ' + asc.degreeInSign;
      Payload = { AllHouseRasiSigns: [{ House: 'House1', AllHouseRasiSigns: value }] };
    } else {
      Payload = [];
    }
    return Response.json({ Status: 'Pass', Payload });
  });
}

test('serves valid cached charts, including planets sharing a sign', async (t) => {
  mockCache(t, validData);
  const fetch = mockProvider(t);
  const response = await getKundli(birth);
  assert.equal(response.cached, true);
  assert.deepEqual(response.data, validData);
  assert.equal(fetch.mock.callCount(), 0);
});

test('rejects duplicated longitudes in both cached and fresh charts', async (t) => {
  mockCache(t, invalidData);
  mockProvider(t, { duplicate: true });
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

test('a same-sign but wrong Moon and a valid-looking wrong Lagna cannot enter the durable cache', async t => {
  mockCache(t, { ...validData, verification: undefined });
  const fetch = mockProvider(t, { wrongMoon: true, wrongLagna: true });
  const write = t.mock.method(Kundli, 'findOneAndUpdate', async () => { throw Error('Unverified cache write'); });
  const sample = { ...birth, lat: birth.lat + 0.0001 };
  const first = await getKundli(sample);
  const second = await getKundli(sample);
  assert.equal(first.data.verification, 'provider-mismatch');
  assert.equal(first.data.ascendant, asc.sign);
  assert.equal(first.data.planets.find(p => p.planet === 'Moon').nirayanaLongitude, planets[1].nirayanaLongitude);
  assert.equal(second, first);
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(write.mock.callCount(), 0);
});

test('replaces an invalid cache entry when fresh placements pass validation', async (t) => {
  const old = mockCache(t, invalidData);
  mockProvider(t);
  const write = t.mock.method(Kundli, 'findOneAndUpdate', async (filter, update) => {
    assert.deepEqual(filter, { _id: old._id, updatedAt: old.updatedAt });
    return { toObject: () => ({ data: update.$set.data }) };
  });

  const response = await getKundli({ ...birth, lat: birth.lat + 0.0002 });
  assert.equal(response.saved, true);
  assert.equal(write.mock.callCount(), 1);
  assert.deepEqual(response.data.planets.map((p) => p.sign), planets.map((p) => p.sign));
  assert.equal(response.data.planets.find((p) => p.planet === 'Moon').house, planets[1].house);
  assert.equal(response.data.verification, 'cross-checked');
});
