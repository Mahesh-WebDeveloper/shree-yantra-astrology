'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const env = require('../config/env');
const eph = require('../utils/localEphemeris');
const Kundli = require('../models/Kundli');
const api = require('./vedastro.service');
Object.assign(env.vedastro, { verify: false, apiKey: '', tier: 'free', ayanamsa: 'LAHIRI' });

const delhi = { lat: 28.6139, lng: 77.209, date: '01/01/2025', tz: '+05:30' };
const birth = { lat: 12.9716, lng: 77.5946, dob: '01-01-2000', tob: '12:00', tz: '+05:30' };

test('Lahiri mean nodes stay on the Swiss side of the 2020 ingress', () => {
  const at = new Date('2020-09-23T06:30Z');
  const node = eph.localPlanet('Rahu', at);
  assert.ok(Math.abs(node.nirayanaLongitude - 59.9971243458) < 0.0001);
  assert.equal(node.sign, 'Taurus');
  assert.equal(eph.localPlanet('Ketu', at).sign, 'Scorpio');
  assert.equal(eph.localPlanet('Rahu', new Date(+at - 86400000)).sign, 'Gemini');
});

test('local Lahiri workflow does not contact VedAstro', async t => {
  t.mock.method(Kundli, 'findOne', async () => null);
  const network = t.mock.method(global, 'fetch', async () => { throw Error('offline'); });
  const chart = await api.getKundli(birth);
  assert.equal(chart.data.verification, 'local');
  assert.equal(chart.data.planets.length, 9);
  const { yogas } = await api.getYoga(birth);
  assert.ok(yogas.some(y => y.name === 'Budhaditya Yoga' && y.nameHi && y.description));
  assert.ok((await api.getDasha(birth)).dasha.length);
  assert.equal((await api.getGochar(birth, chart)).transits.length, 9);
  assert.match((await api.getPanchang(delhi)).source, /Local/);
  const sun = await api.getSunTimes(delhi);
  assert.deepEqual(sun.sunrise, { h: 7, m: 14 });
  assert.deepEqual(sun.sunset, { h: 17, m: 36 });
  await assert.rejects(api.getSunTimes({ ...delhi, date: '31/02/2025' }), { status: 400 });
  assert.equal(network.mock.callCount(), 0);
});

test('pre-dawn Delhi uses Wednesday night and the correct night cycle', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2025-01-02T05:00:00+05:30') });
  const r = await api.getChoghadiya(delhi);
  assert.equal(r.date, '01/01/2025');
  assert.equal(r.periods.length, 16);
  assert.deepEqual(r.periods.slice(8).map(p => p.name),
    ['Udveg', 'Shubh', 'Amrit', 'Char', 'Rog', 'Kaal', 'Labh', 'Udveg']);
  assert.equal(r.periods.filter(p => p.isCurrent).length, 1);
  assert.equal(r.current.period, 'Night');
});

test('backup solar calls use the free endpoint without credentials and reject missing events', async t => {
  t.mock.method(eph, 'riseSetMinutes', () => null);
  const network = t.mock.method(global, 'fetch', async (url, opts) => {
    const method = url.split('/').pop();
    const time = method === 'SunriseTime' ? '07:18' : '17:31';
    return Response.json({ Status: 'Pass', Payload: { [method]: { StdTime: time + ' 01/01/2025 +05:30' } } });
  });
  const times = await api.getSunTimes(delhi);
  assert.equal(times.source, 'vedastro');
  assert.deepEqual(times.sunset, { h: 17, m: 31 });
  for (const { arguments: [url, opts] } of network.mock.calls) {
    assert.equal(new URL(url).hostname, 'vedastro.zaishi.net');
    assert.equal(new Headers(opts.headers).has('x-api-key'), false);
  }
  network.mock.mockImplementation(async () => Response.json({ Status: 'Pass', Payload: {} }));
  await assert.rejects(api.getSunTimes(delhi), { status: 503 });
});

test('a failed local chart can use a complete secondary chart without a durable write', async t => {
  const at = new Date('2025-01-01T06:30Z');
  const localPlanet = eph.localPlanet;
  t.mock.method(Kundli, 'findOne', async () => null);
  t.mock.method(eph, 'localPlanet', () => null);
  t.mock.method(global, 'fetch', async (url, opts) => {
    const name = JSON.parse(opts.body).PlanetName?.Name;
    if (!name) return Response.json({ Status: 'Pass', Payload: {
      AllHouseRasiSigns: [{ House: 'House1', AllHouseRasiSigns: 'Pisces : 14.16' }],
    } });
    const p = localPlanet(name, at);
    return Response.json({ Status: 'Pass', Payload: { AllPlanetData: {
      PlanetRasiD1Sign: { Name: p.sign }, PlanetNirayanaLongitude: { TotalDegrees: String(p.nirayanaLongitude) },
      PlanetConstellation: { Name: p.nakshatra, Pada: p.pada }, IsPlanetRetrograde: String(p.isRetrograde),
    } } });
  });
  const r = await api.getKundli({ ...delhi, dob: '01-01-2025', tob: '12:00' });
  assert.equal(r.source, 'vedastro');
  assert.equal(r.saved, false);
  assert.equal(r.data.ascendant, 'Pisces');
  assert.equal(r.data.moonSign, 'Capricorn');
});

test('free calls stop at the rolling limit and resume after one minute', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2100, 0, 1) });
  const network = t.mock.method(global, 'fetch', async () => Response.json({ Status: 'Pass' }));
  const call = () => api.vedastroPost('/Calculate/SunriseTime', {});
  await Promise.all(Array.from({ length: 20 }, call));
  await assert.rejects(call(), { status: 503 });
  assert.equal(network.mock.callCount(), 20);
  t.mock.timers.tick(60001);
  await call();
  assert.equal(network.mock.callCount(), 21);
});
