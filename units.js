const MISSING = 'غير متاح';

const numberFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const energyFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

function isMissing(value) {
  return value === null || value === undefined || Number.isNaN(value);
}

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function resolveUnit(unit, allowed) {
  return allowed.includes(unit) ? unit : allowed[0];
}

export function convertTemperature(celsius, unit = 'C') {
  if (isMissing(celsius)) return null;
  const scale = resolveUnit(unit, ['C', 'F']);
  const value = scale === 'F' ? celsius * 1.8 + 32 : celsius;
  return round(value, 1);
}

export function convertEnergy(wh, unit = 'Wh') {
  if (isMissing(wh)) return null;
  const scale = resolveUnit(unit, ['Wh', 'kWh']);
  return scale === 'kWh' ? round(wh / 1000, 2) : round(wh, 0);
}

export function formatNumber(value) {
  if (isMissing(value)) return MISSING;
  return numberFormatter.format(value);
}

export function formatValue(value) {
  return isMissing(value) ? MISSING : formatNumber(value);
}

export function formatEnergy(wh, unit = 'Wh') {
  if (isMissing(wh)) return MISSING;
  const scale = resolveUnit(unit, ['Wh', 'kWh']);
  const value = convertEnergy(wh, scale);
  const text = scale === 'kWh' ? energyFormatter.format(value) : numberFormatter.format(value);
  return `${text} ${scale}`;
}

export function formatTemperature(celsius, unit = 'C') {
  if (isMissing(celsius)) return MISSING;
  const scale = resolveUnit(unit, ['C', 'F']);
  return `${numberFormatter.format(convertTemperature(celsius, scale))} °${scale}`;
}
