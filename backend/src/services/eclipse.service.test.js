const { test } = require('node:test');
const assert = require('node:assert/strict');
const { upcomingEclipses } = require('./eclipse.service');

test('global dates match NASA and Jaipur displays the lunar event on its local calendar day', () => {
  const info = upcomingEclipses({ lat: 26.9, lng: 75.79 }, new Date('2026-11-19T00:00:00Z'));
  assert.equal(info.timeZone, 'Asia/Kolkata');
  assert.equal(info.solar.date, '2027-02-06');
  assert.equal(info.solar.globalKind, 'annular');
  assert.ok(Math.abs(Date.parse(info.solar.globalMaximum.utc) - Date.parse('2027-02-06T15:59:32Z')) < 30_000);
  assert.equal(info.solar.visible, false);
  assert.equal(info.solar.contacts, null);
  assert.equal(info.solar.sutak, null);
  assert.equal(info.lunar.date, '2027-02-21');
  assert.equal(info.lunar.globalMaximum.utc.slice(0, 10), '2027-02-20');
  assert.ok(Math.abs(Date.parse(info.lunar.globalMaximum.utc) - Date.parse('2027-02-20T23:12:50Z')) < 60_000);
  assert.equal(info.lunar.localKind, 'penumbral');
  assert.equal(info.lunar.sutak, null);
});

test('Dallas solar contacts match the published minute and use local daylight saving time', () => {
  const { timeZone, solar } = upcomingEclipses({ lat: 32.7767, lng: -96.7970 }, new Date('2024-04-07T12:00:00Z'));
  assert.equal(timeZone, 'America/Chicago');
  assert.equal(solar.localKind, 'total');
  assert.equal(solar.date, '2024-04-08');
  assert.ok(Math.abs(Date.parse(solar.contacts.start.utc) - Date.parse('2024-04-08T17:23:00Z')) < 120_000);
  assert.ok(Math.abs(Date.parse(solar.contacts.maximum.utc) - Date.parse('2024-04-08T18:42:00Z')) < 120_000);
  assert.equal(Date.parse(solar.contacts.start.utc) - Date.parse(solar.sutak.start.utc), 12 * 3_600_000);
  assert.equal(solar.sutak.end.utc, solar.contacts.end.utc);
});

test('locally visible umbral lunar eclipses have nine-hour Sutak while invisible ones have no contacts', () => {
  const from = new Date('2025-09-01T00:00:00Z');
  const { lunar } = upcomingEclipses({ lat: 26.9, lng: 75.79 }, from);
  assert.equal(lunar.localKind, 'total');
  assert.equal(Date.parse(lunar.contacts.start.utc) - Date.parse(lunar.sutak.start.utc), 9 * 3_600_000);
  assert.equal(lunar.sutak.end.utc, lunar.contacts.end.utc);
  const { lunar: otherCity } = upcomingEclipses({ lat: 34.05, lng: -118.24 }, from);
  assert.equal(otherCity.visible, false);
  assert.equal(otherCity.contacts, null);
  assert.equal(otherCity.sutak, null);
});
