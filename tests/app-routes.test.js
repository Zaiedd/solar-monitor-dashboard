import test from 'node:test';
import assert from 'node:assert/strict';
import * as dashboardApp from '../app.js';
import {
  buildLiveModel,
  buildHealthModel,
  buildAlertsModel,
  buildDevicesModel,
  buildAnalyticsModel,
  resolveUnitValue,
} from '../app.js';

const UNITS = { temperature: 'C', energy: 'Wh' };

test('live model cycles through deterministic readings and wraps', () => {
  const first = buildLiveModel('solar_001', 0, UNITS);
  assert.equal(first.reading.energyWh, 1000);
  assert.equal(first.kpis[0].value, '1,000 Wh');
  assert.equal(first.kpis[1].value, '2,400 W');

  const last = buildLiveModel('solar_001', 7, UNITS);
  assert.equal(last.reading.energyWh, 2050);
  assert.equal(last.kpis[1].value, '300 W');

  const wrapped = buildLiveModel('solar_001', 8, UNITS);
  assert.deepEqual(wrapped.reading, first.reading);
});

test('live model omits battery for unsupported devices', () => {
  const model = buildLiveModel('solar_002', 0, UNITS);
  assert.equal(model.reading.batteryPct, null);
  assert.ok(model.kpis.every((kpi) => !kpi.label.includes('بطارية')));
});

test('analytics model exposes the selected range', () => {
  assert.equal(buildAnalyticsModel('solar_001', '7d', UNITS).readings.length, 56);
  assert.equal(buildAnalyticsModel('solar_001', '30d', UNITS).readings.length, 240);
});

test('alerts model filters by severity and keeps demo labels', () => {
  const all = buildAlertsModel('solar_001', 'all');
  assert.equal(all.alerts.length, 2);
  assert.ok(all.alerts.every((alert) => alert.isDemo === true));
  assert.equal(buildAlertsModel('solar_001', 'warning').alerts.length, 1);
  assert.equal(buildAlertsModel('solar_001', 'warning').alerts[0].severityLabel, 'تحذير');
  assert.equal(buildAlertsModel('solar_002', 'info').alerts.length, 1);
});

test('devices model exposes stable unique ids', () => {
  const devices = buildDevicesModel();
  assert.deepEqual(devices.map((device) => device.uniqueId), ['solar_001', 'solar_002']);
  assert.deepEqual(devices.map((device) => device.id), ['solar_001', 'solar_002']);
});

test('health model omits battery for solar_002', () => {
  const supported = buildHealthModel('solar_001');
  assert.deepEqual(supported.rows.map((row) => row.label), [
    'حالة اللوحة',
    'المستشعرات',
    'وحدة التحكم',
    'البطارية',
    'آخر اتصال',
  ]);
  assert.equal(supported.rows[3].value, '78 %');

  const unsupported = buildHealthModel('solar_002');
  assert.equal(unsupported.rows.length, 4);
  assert.ok(unsupported.rows.every((row) => !row.label.includes('البطارية')));
});

test('unit values accept only supported settings', () => {
  assert.equal(resolveUnitValue('temperature', 'F'), 'F');
  assert.equal(resolveUnitValue('energy', 'kWh'), 'kWh');
  assert.equal(resolveUnitValue('temperature', 'kWh'), null);
  assert.equal(resolveUnitValue('energy', 'F'), null);
  assert.equal(resolveUnitValue('other', 'C'), null);
});

test('analytics markup isolates the range token with bdo', () => {
  assert.equal(typeof dashboardApp.analyticsMarkup, 'function');
  const state = { deviceId: 'solar_001', range: '7d', units: UNITS };
  const html = dashboardApp.analyticsMarkup(state, buildAnalyticsModel('solar_001', '7d', UNITS));
  assert.match(html, /<bdo dir="ltr">7d<\/bdo>/);
});

test('health markup isolates the device id with bdo', () => {
  assert.equal(typeof dashboardApp.healthMarkup, 'function');
  const state = { deviceId: 'solar_002' };
  const html = dashboardApp.healthMarkup(state, buildHealthModel('solar_002'));
  assert.match(html, /<bdo dir="ltr">solar_002<\/bdo>/);
});

test('settings markup displays the Arabic language direction', () => {
  assert.equal(typeof dashboardApp.settingsMarkup, 'function');
  const html = dashboardApp.settingsMarkup({ units: UNITS });
  assert.match(html, /اتجاه اللغة/);
  assert.match(html, /<bdo dir="rtl">العربية<\/bdo>/);
  assert.match(html, /<bdo dir="ltr">RTL<\/bdo>/);
});
