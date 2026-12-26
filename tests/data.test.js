import test from 'node:test';
import assert from 'node:assert/strict';
import { getDevices, getReadings, getAlerts, getHealth } from '../data.js';

test('devices declare battery support explicitly', () => {
  const devices = getDevices();
  assert.equal(devices.length, 2);
  assert.equal(devices[0].id, 'solar_001');
  assert.equal(devices[0].hasBattery, true);
  assert.equal(devices[1].id, 'solar_002');
  assert.equal(devices[1].hasBattery, false);
});

test('24h readings mirror the Flutter demo formulas', () => {
  const readings = getReadings('solar_001', '24h');
  assert.equal(readings.length, 8);
  assert.equal(readings[0].energyWh, 1000);
  assert.equal(readings[7].energyWh, 2050);
  assert.equal(readings[0].powerW, 2400);
  assert.equal(readings[7].powerW, 300);
  assert.equal(readings[0].batteryPct, 80);
  assert.equal(readings[7].batteryPct, 10);
});

test('unsupported device readings keep battery null', () => {
  const readings = getReadings('solar_002', '24h');
  assert.equal(readings.length, 8);
  assert.ok(readings.every((reading) => reading.batteryPct === null));
});

test('7d and 30d ranges are deterministic and cumulative', () => {
  const week = getReadings('solar_001', '7d');
  const month = getReadings('solar_001', '30d');
  assert.equal(week.length, 56);
  assert.equal(month.length, 240);
  for (const series of [week, month]) {
    for (let i = 1; i < series.length; i += 1) {
      assert.ok(series[i].energyWh > series[i - 1].energyWh);
    }
    assert.deepEqual(series.map((r) => r.intervalWh), getReadings('solar_001', week === series ? '7d' : '30d').map((r) => r.intervalWh));
  }
});

test('unknown range throws RangeError', () => {
  assert.throws(() => getReadings('solar_001', 'bogus'), RangeError);
});

test('alerts belong to the active device and are labelled demo', () => {
  const first = getAlerts('solar_001');
  const warning = getAlerts('solar_001', 'warning');
  const second = getAlerts('solar_002');
  assert.equal(first.length, 2);
  assert.ok(first.every((alert) => alert.isDemo === true));
  assert.equal(warning.length, 1);
  assert.equal(second.length, 2);
  assert.notDeepEqual(second.map((a) => a.id), first.map((a) => a.id));
});

test('health reports no battery for solar_002', () => {
  assert.equal(getHealth('solar_002').battery, null);
});
