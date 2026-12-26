import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePreferences,
  resolveRoute,
  createState,
  buildOverviewModel,
} from '../app.js';

const DEFAULT_UNITS = { temperature: 'C', energy: 'Wh' };

test('missing preferences fall back to safe defaults', () => {
  assert.deepEqual(parsePreferences(null), {
    deviceId: 'solar_001',
    range: '24h',
    units: DEFAULT_UNITS,
    severityFilter: 'all',
    paused: false,
  });
});

test('valid preferences are preserved', () => {
  const raw = JSON.stringify({
    deviceId: 'solar_002',
    range: '7d',
    units: { temperature: 'F', energy: 'kWh' },
    severityFilter: 'warning',
    paused: true,
  });
  assert.deepEqual(parsePreferences(raw), {
    deviceId: 'solar_002',
    range: '7d',
    units: { temperature: 'F', energy: 'kWh' },
    severityFilter: 'warning',
    paused: true,
  });
});

test('corrupt and stale preferences fall back field by field', () => {
  assert.deepEqual(parsePreferences('{bad json'), {
    deviceId: 'solar_001',
    range: '24h',
    units: DEFAULT_UNITS,
    severityFilter: 'all',
    paused: false,
  });
  assert.deepEqual(parsePreferences(JSON.stringify({
    deviceId: 'solar_999',
    range: 'bogus',
    units: { temperature: 'X', energy: 'Y' },
    severityFilter: 'critical',
    paused: 'yes',
  })), {
    deviceId: 'solar_001',
    range: '24h',
    units: DEFAULT_UNITS,
    severityFilter: 'all',
    paused: false,
  });
});

test('route resolution accepts known hashes and sends unknowns to overview', () => {
  assert.equal(resolveRoute('#/analytics'), 'analytics');
  assert.equal(resolveRoute('#/settings/'), 'settings');
  assert.equal(resolveRoute('#/nope'), 'overview');
  assert.equal(resolveRoute(''), 'overview');
});

test('state combines validated preferences with the current hash', () => {
  const state = createState('#/live', JSON.stringify({ deviceId: 'solar_002', range: '30d' }));
  assert.equal(state.route, 'live');
  assert.equal(state.deviceId, 'solar_002');
  assert.equal(state.range, '30d');
  assert.deepEqual(state.units, DEFAULT_UNITS);
});

test('overview model includes battery only for supported devices', () => {
  const supported = buildOverviewModel('solar_001', '24h', DEFAULT_UNITS);
  assert.equal(supported.kpis.length, 4);
  assert.deepEqual(supported.kpis.map((kpi) => kpi.label), [
    'إنتاج الفترة',
    'القدرة الحالية',
    'بطارية اللوحة',
    'حرارة اللوحة',
  ]);
  assert.equal(supported.kpis[0].value, '1,050 Wh');
  assert.equal(supported.kpis[2].value, '10 %');
  assert.equal(supported.kpis[3].value, '25.5 °C');

  const unsupported = buildOverviewModel('solar_002', '24h', DEFAULT_UNITS);
  assert.equal(unsupported.kpis.length, 3);
  assert.ok(unsupported.kpis.every((kpi) => !kpi.label.includes('بطارية')));
});

test('overview model applies the selected units', () => {
  const model = buildOverviewModel('solar_001', '24h', { temperature: 'F', energy: 'kWh' });
  assert.equal(model.kpis[0].value, '1.05 kWh');
  assert.equal(model.kpis[3].value, '77.9 °F');
});
