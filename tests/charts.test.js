import test from 'node:test';
import assert from 'node:assert/strict';
import { scalePoints, buildAreaPath, buildBarRects } from '../charts.js';

test('empty readings produce no chart points', () => {
  assert.deepEqual(scalePoints([], 300, 80, 'energyWh'), []);
  assert.equal(buildAreaPath([], 80), '');
  assert.deepEqual(buildBarRects([], 300, 80, 'intervalWh'), []);
});

test('area points span the full width and rise with value', () => {
  const readings = [{ energyWh: 1000 }, { energyWh: 1500 }, { energyWh: 2000 }];
  const points = scalePoints(readings, 300, 80, 'energyWh');
  assert.equal(points.length, 3);
  assert.equal(points[0].x, 0);
  assert.equal(points[2].x, 300);
  assert.ok(points[0].y > points[1].y);
  assert.ok(points[1].y > points[2].y);
});

test('area path closes to the baseline', () => {
  const points = scalePoints([{ energyWh: 1000 }, { energyWh: 1500 }], 300, 80, 'energyWh');
  const path = buildAreaPath(points, 80);
  assert.ok(path.startsWith('M'));
  assert.ok(path.includes(' L '));
  assert.ok(path.endsWith('Z'));
});

test('bar rectangles stay inside the plot area', () => {
  const readings = [{ intervalWh: 120 }, { intervalWh: 150 }, { intervalWh: 180 }];
  const bars = buildBarRects(readings, 300, 80, 'intervalWh');
  assert.equal(bars.length, 3);
  for (const bar of bars) {
    assert.ok(bar.x >= 0);
    assert.ok(bar.w > 0);
    assert.ok(bar.y + bar.h <= 80);
  }
});
