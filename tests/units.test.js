import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertTemperature,
  convertEnergy,
  formatNumber,
  formatValue,
  formatEnergy,
  formatTemperature,
} from '../units.js';

test('temperature converts Celsius to Fahrenheit and keeps Celsius', () => {
  assert.equal(convertTemperature(25.5, 'F'), 77.9);
  assert.equal(convertTemperature(0, 'C'), 0);
});

test('energy converts watt-hours to kilowatt-hours', () => {
  assert.equal(convertEnergy(1050, 'kWh'), 1.05);
});

test('numbers use a thousands separator', () => {
  assert.equal(formatNumber(1050), '1,050');
});

test('missing values never become zero', () => {
  assert.equal(formatValue(null), 'غير متاح');
  assert.equal(formatValue(undefined), 'غير متاح');
  assert.equal(formatValue(Number.NaN), 'غير متاح');
});

test('energy and temperature formats include the unit', () => {
  assert.equal(formatEnergy(1050, 'Wh'), '1,050 Wh');
  assert.equal(formatEnergy(1050, 'kWh'), '1.05 kWh');
  assert.equal(formatTemperature(25.5, 'C'), '25.5 °C');
});

test('unknown units fall back to the base unit', () => {
  assert.equal(formatTemperature(25.5, 'X'), '25.5 °C');
  assert.equal(formatEnergy(1050, 'X'), '1,050 Wh');
});
