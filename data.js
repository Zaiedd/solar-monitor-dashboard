export const BASE_TIME = Date.UTC(2026, 10, 26, 12, 0, 0);

const DEVICES = [
  {
    id: 'solar_001',
    uniqueId: 'solar_001',
    name: 'المصفوفة الجنوبية',
    nameEn: 'South Array',
    hasBattery: true,
  },
  {
    id: 'solar_002',
    uniqueId: 'solar_002',
    name: 'المصفوفة الشمالية',
    nameEn: 'North Array',
    hasBattery: false,
  },
];

const RANGE_CONFIG = {
  '24h': null,
  '7d': { count: 56, stepMs: 3 * 60 * 60 * 1000 },
  '30d': { count: 240, stepMs: 3 * 60 * 60 * 1000 },
};

function requireDevice(deviceId) {
  const device = DEVICES.find((item) => item.id === deviceId);
  if (!device) throw new Error(`Unknown device: ${deviceId}`);
  return device;
}

function shortSeries(device, range) {
  return Array.from({ length: 8 }, (_, i) => ({
    timestamp: BASE_TIME + i * 3 * 60 * 60 * 1000,
    powerW: 2400 - i * 300,
    energyWh: 1000 + i * 150,
    intervalWh: 150,
    temperatureC: 22 + i * 0.5,
    humidityPct: 55 + i * 2,
    batteryPct: device.hasBattery ? 80 - i * 10 : null,
  }));
}

function longSeries(device, config) {
  let energyWh = 1000;
  return Array.from({ length: config.count }, (_, i) => {
    const intervalWh = 120 + ((i * 29) % 70);
    if (i > 0) energyWh += intervalWh;
    return {
      timestamp: BASE_TIME + i * config.stepMs,
      powerW: 300 + ((i * 37) % 2101),
      energyWh,
      intervalWh,
      temperatureC: 22 + ((i * 7) % 10) * 0.5,
      humidityPct: 50 + ((i * 11) % 30),
      batteryPct: device.hasBattery ? 80 - ((i * 5) % 70) : null,
    };
  });
}

export function getDevices() {
  return DEVICES.map((device) => ({ ...device }));
}

export function getReadings(deviceId, range) {
  const device = requireDevice(deviceId);
  if (!(range in RANGE_CONFIG)) throw new RangeError(`Unknown range: ${range}`);
  const config = RANGE_CONFIG[range];
  return config ? longSeries(device, config) : shortSeries(device);
}

export function getAlerts(deviceId, severity = 'all') {
  requireDevice(deviceId);
  const suffix = deviceId === 'solar_001' ? '001' : '002';
  const alerts = [
    {
      id: `alert-${suffix}-warning`,
      deviceId,
      severity: 'warning',
      title: deviceId === 'solar_001' ? 'ارتفاع حرارة اللوحة' : 'انخفاض إنتاج اللوحة',
      body: deviceId === 'solar_001' ? 'حرارة اللوحة أعلى من المعتاد.' : 'الإنتاج أقل من المتوقع لهذا الوقت.',
      timestamp: BASE_TIME + 4 * 60 * 60 * 1000,
      isDemo: true,
    },
    {
      id: `alert-${suffix}-info`,
      deviceId,
      severity: 'info',
      title: deviceId === 'solar_001' ? 'اكتمال فحص البطارية' : 'تحديث حالة المستشعرات',
      body: deviceId === 'solar_001' ? 'فحص البطارية اكتمل بنجاح.' : 'المستشعرات تستجيب بشكل طبيعي.',
      timestamp: BASE_TIME + 6 * 60 * 60 * 1000,
      isDemo: true,
    },
  ];
  if (severity === 'all') return alerts;
  return alerts.filter((alert) => alert.severity === severity);
}

export function getHealth(deviceId) {
  const device = requireDevice(deviceId);
  return {
    deviceId,
    panel: 'ممتاز',
    sensors: 'متصل',
    esp32: 'متصل',
    battery: device.hasBattery ? 78 : null,
    lastSeen: 'منذ دقيقتين',
    isDemo: true,
  };
}
