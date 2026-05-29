const assert = require('node:assert').strict;
const { DateTime } = require('luxon');
const { getRateForDateTime, getNextRates, validateRates } = require('../dist/pricing.js');

const sampleRates = [
  { start: '00:00:00', end: '06:59:59', name: 'Night', weekend: 'true', weekday: 'true', price_index: '1' },
  { start: '07:00:00', end: '21:59:59', name: 'Weekend Day (Off Peak)', weekend: 'true', price_index: '2' },
  { start: '07:00:00', end: '09:29:59', name: 'Weekday Peak', weekday: 'true', price_index: '3' },
  { start: '09:30:00', end: '17:29:59', name: 'Weekday Off Peak', weekday: 'true', price_index: '2' },
  { start: '17:30:00', end: '19:59:59', name: 'Weekday Peak', weekday: 'true', price_index: '3' },
  { start: '20:00:00', end: '21:59:59', name: 'Weekday Off Peak', weekday: 'true', price_index: '2' },
  { start: '22:00:00', end: '23:59:59', name: 'Night', weekend: 'true', weekday: 'true', price_index: '1' },
];

function dateTime(sqlDateTime) {
  return DateTime.fromSQL(sqlDateTime);
}

function testGetRate(description, sqlDateTime, expectedName, expectedWeekend) {
  const rate = getRateForDateTime(dateTime(sqlDateTime), sampleRates);
  assert(rate, `${description}: expected a rate for ${sqlDateTime}`);
  assert.strictEqual(rate.name, expectedName, `${description}: expected rate name`);
  if (typeof expectedWeekend === 'boolean') {
    assert.strictEqual(rate.weekend, expectedWeekend, `${description}: expected weekend flag`);
  }
}

function testGetNextRates(description, sqlDateTime, expectedCurrent, expectedNext, expectedLater) {
  const { currentRate, nextRates } = getNextRates(dateTime(sqlDateTime), sampleRates, 2);
  assert(currentRate, `${description}: expected current rate`);
  assert.strictEqual(currentRate.name, expectedCurrent, `${description}: expected current rate name`);
  assert.strictEqual(nextRates.length, 2, `${description}: expected two next rates`);
  assert.strictEqual(nextRates[0].name, expectedNext, `${description}: expected first next rate name`);
  assert.strictEqual(nextRates[1].name, expectedLater, `${description}: expected second next rate name`);
}

console.log('Running pricing tests...');

testGetRate('weekday peak', '2026-05-05 08:00:00', 'Weekday Peak', false);
testGetRate('weekend off peak', '2026-05-03 10:00:00', 'Weekend Day (Off Peak)', true);
testGetRate('night boundary end', '2026-05-04 06:59:59', 'Night', true);
testGetRate('weekend boundary start', '2026-05-03 07:00:00', 'Weekend Day (Off Peak)', true);
testGetRate('weekday off peak last second', '2026-05-05 21:59:59', 'Weekday Off Peak', false);

// next rate sequencing
const sundayNight = getNextRates(dateTime('2026-05-03 23:00:00'), sampleRates, 2);
assert.strictEqual(sundayNight.currentRate.name, 'Night', 'Sunday night current rate');
assert.strictEqual(sundayNight.nextRates[0].name, 'Weekday Peak', 'Sunday night next rate must differ from current');
assert.strictEqual(sundayNight.nextRates[1].name, 'Weekday Off Peak', 'Sunday night later rate should differ from next rate');

const fridayLate = getNextRates(dateTime('2026-05-01 21:30:00'), sampleRates, 2);
assert.strictEqual(fridayLate.currentRate.name, 'Weekday Off Peak', 'Friday late current rate');
assert.strictEqual(fridayLate.nextRates[0].name, 'Night', 'Friday late next rate');
assert.strictEqual(fridayLate.nextRates[1].name, 'Weekend Day (Off Peak)', 'Friday late later rate must differ from next rate');

const overlappingWeekendRates = [
  { start: '04:00:00', end: '06:59:59', name: 'Weekend', weekend: 'true', price_index: '1' },
  { start: '05:00:00', end: '08:00:00', name: 'Weekend Overlap', weekend: 'true', price_index: '2' },
];
assert(validateRates(overlappingWeekendRates).length > 0, 'Expected overlapping weekend rates to fail validation');

const noApplicabilityOverlapRates = [
  { start: '04:00:00', end: '06:59:59', name: 'Weekend', weekend: 'true', price_index: '1' },
  { start: '05:00:00', end: '08:00:00', name: 'Weekday Overlap', weekday: 'true', price_index: '2' },
];
assert(validateRates(noApplicabilityOverlapRates).length === 0, 'Rates that never apply for the same day may overlap');

console.log('All pricing tests passed.');
