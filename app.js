import { getAlerts, getDevices, getHealth, getReadings } from './data.js';
import { formatEnergy, formatNumber, formatTemperature, formatValue } from './units.js';
import { renderAreaChart, renderBarChart } from './charts.js';

const PREF_KEY = 'solar-dashboard-prefs';
const MISSING = 'غير متاح';
const ROUTES = ['overview', 'analytics', 'live', 'alerts', 'devices', 'health', 'settings'];
const RANGES = ['24h', '7d', '30d'];
const SEVERITIES = ['all', 'warning', 'info'];
const TEMPERATURE_UNITS = ['C', 'F'];
const ENERGY_UNITS = ['Wh', 'kWh'];
let liveTimer = null;

const DEFAULT_PREFERENCES = Object.freeze({
  deviceId: 'solar_001',
  range: '24h',
  units: Object.freeze({ temperature: 'C', energy: 'Wh' }),
  severityFilter: 'all',
  paused: false,
});
const ROUTE_TITLES = {
  overview: ['نظرة عامة', 'متابعة إنتاج الطاقة لحظة بلحظة'],
  analytics: ['التحليلات', 'قراءة أعمق لإنتاج الطاقة عبر الفترات'],
  live: ['مباشر', 'القراءة الحالية مع إمكانية الإيقاف المؤقت'],
  alerts: ['التنبيهات', 'الأحداث التي تحتاج إلى انتباهك'],
  devices: ['الأجهزة', 'المصفوفات المرتبطة بحسابك'],
  health: ['حالة النظام', 'جاهزية المستشعرات والاتصال'],
  settings: ['الإعدادات', 'وحدات العرض وتفضيلاتك'],
};

function defaults() {
  return {
    deviceId: DEFAULT_PREFERENCES.deviceId,
    range: DEFAULT_PREFERENCES.range,
    units: { ...DEFAULT_PREFERENCES.units },
    severityFilter: DEFAULT_PREFERENCES.severityFilter,
    paused: DEFAULT_PREFERENCES.paused,
  };
}

function includes(list, value) {
  return list.includes(value);
}

export function parsePreferences(raw) {
  const result = defaults();
  let value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return result;
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result;

  if (includes(getDevices().map((device) => device.id), value.deviceId)) {
    result.deviceId = value.deviceId;
  }
  if (includes(RANGES, value.range)) result.range = value.range;
  if (includes(SEVERITIES, value.severityFilter)) result.severityFilter = value.severityFilter;
  result.paused = value.paused === true;

  if (value.units && typeof value.units === 'object' && !Array.isArray(value.units)) {
    if (includes(TEMPERATURE_UNITS, value.units.temperature)) {
      result.units.temperature = value.units.temperature;
    }
    if (includes(ENERGY_UNITS, value.units.energy)) {
      result.units.energy = value.units.energy;
    }
  }
  return result;
}

export function resolveRoute(hash) {
  const name = String(hash ?? '')
    .replace(/^#\/?/, '')
    .split('/')[0]
    .toLowerCase();
  return includes(ROUTES, name) ? name : 'overview';
}

export function createState(hash = '', rawPreferences = null) {
  return { ...parsePreferences(rawPreferences), route: resolveRoute(hash) };
}

function withUnit(value, unit) {
  return formatValue(value) === MISSING ? MISSING : `${formatNumber(value)} ${unit}`;
}

export function buildOverviewModel(deviceId, range, units = DEFAULT_PREFERENCES.units) {
  const device = getDevices().find((item) => item.id === deviceId) ?? getDevices()[0];
  const readings = getReadings(device.id, range);
  const first = readings[0]?.energyWh ?? null;
  const last = readings[readings.length - 1]?.energyWh ?? null;
  const latest = readings[readings.length - 1] ?? {};
  const totalWh = first === null || last === null ? null : last - first;
  const kpis = [
    {
      label: 'إنتاج الفترة',
      value: formatEnergy(totalWh, units.energy),
      foot: 'من بداية البيانات المعروضة',
      tone: 'green',
    },
    {
      label: 'القدرة الحالية',
      value: withUnit(latest.powerW, 'W'),
      foot: 'القراءة الأخيرة',
      tone: 'navy',
    },
  ];
  if (device.hasBattery && latest.batteryPct !== null && latest.batteryPct !== undefined) {
    kpis.push({
      label: 'بطارية اللوحة',
      value: withUnit(latest.batteryPct, '%'),
      foot: 'مستوى الشحن المتبقي',
      tone: 'yellow',
    });
  }
  kpis.push({
    label: 'حرارة اللوحة',
    value: formatTemperature(latest.temperatureC, units.temperature),
    foot: 'قياس المستشعر الحالي',
    tone: 'navy',
  });
  return { device, readings, kpis };
}

export function resolveUnitValue(kind, value) {
  if (kind === 'temperature') return includes(TEMPERATURE_UNITS, value) ? value : null;
  if (kind === 'energy') return includes(ENERGY_UNITS, value) ? value : null;
  return null;
}

export function buildDevicesModel() {
  return getDevices();
}

export function buildAnalyticsModel(deviceId, range, units = DEFAULT_PREFERENCES.units) {
  return buildOverviewModel(deviceId, range, units);
}

export function buildLiveModel(deviceId, tick, units = DEFAULT_PREFERENCES.units) {
  const readings = getReadings(deviceId, '24h');
  const index = ((Math.trunc(tick) % readings.length) + readings.length) % readings.length;
  const reading = readings[index];
  const kpis = [
    {
      label: 'الطاقة المتراكمة',
      value: formatEnergy(reading.energyWh, units.energy),
      foot: 'من بداية اليوم',
      tone: 'green',
    },
    {
      label: 'القدرة الحالية',
      value: withUnit(reading.powerW, 'W'),
      foot: 'القراءة الحالية',
      tone: 'navy',
    },
  ];
  if (reading.batteryPct !== null && reading.batteryPct !== undefined) {
    kpis.push({
      label: 'بطارية اللوحة',
      value: withUnit(reading.batteryPct, '%'),
      foot: 'مستوى الشحن المتبقي',
      tone: 'yellow',
    });
  }
  kpis.push({
    label: 'حرارة اللوحة',
    value: formatTemperature(reading.temperatureC, units.temperature),
    foot: 'قياس المستشعر الحالي',
    tone: 'navy',
  });
  return { reading, tick: index, kpis };
}

export function buildAlertsModel(deviceId, severity = 'all') {
  const selected = includes(SEVERITIES, severity) ? severity : 'all';
  const alerts = getAlerts(deviceId, selected).map((alert) => ({
    ...alert,
    severityLabel: alert.severity === 'warning' ? 'تحذير' : 'معلومة',
    clock: formatClock(alert.timestamp),
  }));
  return { alerts, hasAlerts: alerts.length > 0 };
}

export function buildHealthModel(deviceId) {
  const health = getHealth(deviceId);
  const rows = [
    { label: 'حالة اللوحة', value: health.panel },
    { label: 'المستشعرات', value: health.sensors },
    { label: 'وحدة التحكم', value: health.esp32 },
  ];
  if (health.battery !== null && health.battery !== undefined) {
    rows.push({ label: 'البطارية', value: withUnit(health.battery, '%') });
  }
  rows.push({ label: 'آخر اتصال', value: health.lastSeen });
  return { health, rows };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]);
}

function bdo(value) {
  return `<bdo dir="ltr">${escapeHtml(value)}</bdo>`;
}

function formatClock(timestamp) {
  if (!Number.isFinite(timestamp)) return MISSING;
  const date = new Date(timestamp);
  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
}

function isolate(value) {
  return `\u2068${value}\u2069`;
}

function renderKpis(kpis) {
  return kpis.map((kpi) => `
    <article class="card">
      <div class="kpi-label">${escapeHtml(kpi.label)}</div>
      <div class="kpi-value ${escapeHtml(kpi.tone)}">${bdo(kpi.value)}</div>
      <div class="kpi-foot">${escapeHtml(kpi.foot)}</div>
    </article>
  `).join('');
}

function rangeButtons(active) {
  const labels = { '24h': ['24', 'ساعة'], '7d': ['7', 'أيام'], '30d': ['30', 'يوماً'] };
  return `
    <div class="range-switcher" role="group" aria-label="النطاق الزمني">
      ${RANGES.map((range) => `
        <button type="button" class="btn secondary ${range === active ? 'active' : ''}"
          data-range="${range}" aria-pressed="${range === active}">
          ${bdo(labels[range][0])} ${labels[range][1]}
        </button>
      `).join('')}
    </div>
  `;
}

function compactAlerts(state, device) {
  const alerts = getAlerts(device.id, state.severityFilter).slice(0, 3);
  if (alerts.length === 0) return '<p class="empty-state">لا توجد تنبيهات في هذا النطاق.</p>';
  return alerts.map((alert) => {
    const severity = alert.severity === 'warning' ? 'warning' : 'info';
    const severityLabel = severity === 'warning' ? 'تحذير' : 'معلومة';
    return `
      <div class="alert-row">
        <div class="alert-copy">
          <strong>${escapeHtml(alert.title)} <span class="demo-badge">تجريبي</span></strong>
          <span>${escapeHtml(alert.body)} · ${bdo(formatClock(alert.timestamp))}</span>
        </div>
        <span class="severity ${severity}">${severityLabel}</span>
      </div>
    `;
  }).join('');
}

function tooltipElement() {
  return document.getElementById('tooltip');
}

function showTooltip(text, event, element) {
  const tooltip = tooltipElement();
  if (!tooltip) return;
  tooltip.textContent = text;
  tooltip.hidden = false;

  let x = window.innerWidth / 2;
  let y = 72;
  if (event && Number.isFinite(event.clientX)) {
    x = event.clientX + 14;
    y = event.clientY - 12;
  } else if (element && typeof element.getBoundingClientRect === 'function') {
    const rect = element.getBoundingClientRect();
    x = rect.left + rect.width / 2;
    y = rect.top - 8;
  }
  const width = tooltip.offsetWidth || 220;
  const height = tooltip.offsetHeight || 40;
  tooltip.style.left = `${Math.max(8, Math.min(x, window.innerWidth - width - 8))}px`;
  tooltip.style.top = `${Math.max(8, Math.min(y, window.innerHeight - height - 8))}px`;
}

function hideTooltip() {
  const tooltip = tooltipElement();
  if (tooltip) tooltip.hidden = true;
}

function areaTooltip(state) {
  return (value, reading) => `الطاقة المتراكمة ${isolate(formatEnergy(value, state.units.energy))} عند ${isolate(formatClock(reading.timestamp))}`;
}

function barTooltip(state) {
  return (value, reading) => `إنتاج الفترة ${isolate(formatEnergy(value, state.units.energy))} عند ${isolate(formatClock(reading.timestamp))}`;
}

function renderOverview(state, view) {
  const model = buildOverviewModel(state.deviceId, state.range, state.units);
  view.innerHTML = `
    <div class="grid kpis">${renderKpis(model.kpis)}</div>
    <div class="grid two-col" style="margin-block-start:20px">
      <section class="card">
        <div class="card-head">
          <div>
            <h2>منحنى إنتاج الطاقة</h2>
            <p>${escapeHtml(model.device.name)} · بيانات تجريبية</p>
          </div>
          ${rangeButtons(state.range)}
        </div>
        <svg id="energy-chart" class="chart-svg" viewBox="0 0 900 320" role="img" aria-label="منحنى الطاقة المتراكمة"></svg>
        <p class="chart-note">مرّر المؤشر أو استخدم زر Tab للتنقل بين النقاط لعرض القيم.</p>
      </section>
      <section class="card">
        <div class="card-head">
          <div>
            <h2>آخر التنبيهات</h2>
            <p>عرض مختصر · تجريبي</p>
          </div>
          <span class="demo-badge">تجريبي</span>
        </div>
        ${compactAlerts(state, model.device)}
      </section>
    </div>
    <section class="card" style="margin-block-start:20px">
      <div class="card-head">
        <div>
          <h2>الإنتاج لكل فترة</h2>
          <p>الطاقة المولدة في كل فترة زمنية · تجريبي</p>
        </div>
        <span class="demo-badge">تجريبي</span>
      </div>
      <svg id="interval-chart" class="chart-svg" viewBox="0 0 900 180" role="img" aria-label="الطاقة لكل فترة"></svg>
    </section>
  `;

  renderAreaChart(view.querySelector('#energy-chart'), model.readings, {
    field: 'energyWh',
    formatTooltip: areaTooltip(state),
    onHover: (index, event, element) => showTooltip(areaTooltip(state)(model.readings[index].energyWh, model.readings[index]), event, element),
    onLeave: hideTooltip,
  });
  renderBarChart(view.querySelector('#interval-chart'), model.readings, {
    field: 'intervalWh',
    formatTooltip: barTooltip(state),
    onHover: (index, event, element) => showTooltip(barTooltip(state)(model.readings[index].intervalWh, model.readings[index]), event, element),
    onLeave: hideTooltip,
  });
}

export function analyticsMarkup(state, model) {
  return `
    <div class="section-head">
      <div>
        <h2>التحليلات</h2>
        <p>${escapeHtml(model.device.name)} · ${bdo(state.range)} · بيانات تجريبية</p>
      </div>
      ${rangeButtons(state.range)}
    </div>
    <section class="card">
      <div class="card-head">
        <div>
          <h2>الطاقة المتراكمة</h2>
          <p>منحنى الإنتاج خلال النطاق المحدد</p>
        </div>
        <span class="demo-badge">تجريبي</span>
      </div>
      <svg id="analytics-area" class="chart-svg" viewBox="0 0 900 320" role="img" aria-label="منحنى الطاقة المتراكمة"></svg>
    </section>
    <section class="card" style="margin-block-start:20px">
      <div class="card-head">
        <div>
          <h2>الإنتاج لكل فترة</h2>
          <p>تفصيل الطاقة المولدة في كل فترة</p>
        </div>
        <span class="demo-badge">تجريبي</span>
      </div>
      <svg id="analytics-interval" class="chart-svg" viewBox="0 0 900 180" role="img" aria-label="الطاقة لكل فترة"></svg>
    </section>
  `;
}

function renderAnalytics(state, view) {
  const model = buildAnalyticsModel(state.deviceId, state.range, state.units);
  view.innerHTML = analyticsMarkup(state, model);
  renderAreaChart(view.querySelector('#analytics-area'), model.readings, {
    field: 'energyWh',
    formatTooltip: areaTooltip(state),
    onHover: (index, event, element) => showTooltip(areaTooltip(state)(model.readings[index].energyWh, model.readings[index]), event, element),
    onLeave: hideTooltip,
  });
  renderBarChart(view.querySelector('#analytics-interval'), model.readings, {
    field: 'intervalWh',
    formatTooltip: barTooltip(state),
    onHover: (index, event, element) => showTooltip(barTooltip(state)(model.readings[index].intervalWh, model.readings[index]), event, element),
    onLeave: hideTooltip,
  });
}

function updateLiveValues(state) {
  const model = buildLiveModel(state.deviceId, state.tick, state.units);
  const container = document.getElementById('live-values');
  if (container) container.innerHTML = renderKpis(model.kpis);
  const clock = document.getElementById('live-clock');
  if (clock) clock.innerHTML = bdo(formatClock(model.reading.timestamp));
  const note = document.getElementById('live-note');
  if (note) {
    note.textContent = state.paused
      ? 'التحديث متوقف مؤقتاً. يمكن استئنافه متى شئت.'
      : 'تتحدث القراءات تلقائياً كل ثانية ونصف.';
  }
}

function syncLiveTimer(state) {
  if (liveTimer !== null) {
    window.clearInterval(liveTimer);
    liveTimer = null;
  }
  if (state.route !== 'live' || state.paused) return;
  liveTimer = window.setInterval(() => {
    state.tick = (state.tick + 1) % getReadings(state.deviceId, '24h').length;
    updateLiveValues(state);
  }, 1200);
}

function renderLive(state, view) {
  state.tick = Number.isFinite(state.tick) ? state.tick : 0;
  const model = buildLiveModel(state.deviceId, state.tick, state.units);
  view.innerHTML = `
    <div class="section-head">
      <div>
        <h2>مباشر</h2>
        <p>قراءات تجريبية متجددة للجهاز المحدد</p>
      </div>
      <span class="demo-badge">تجريبي</span>
    </div>
    <section class="card">
      <div class="card-head">
        <div>
          <h2>القراءة الحالية</h2>
          <p>آخر تحديث: <span id="live-clock">${bdo(formatClock(model.reading.timestamp))}</span></p>
        </div>
        <div class="toggle-group">
          <button type="button" class="btn" data-action="toggle-live" aria-pressed="${state.paused}">
            ${state.paused ? 'استئناف' : 'إيقاف مؤقت'}
          </button>
          <button type="button" class="btn secondary" data-action="step-live">تحديث الآن</button>
        </div>
      </div>
      <div id="live-values" class="grid kpis">${renderKpis(model.kpis)}</div>
      <p id="live-note" class="chart-note">${state.paused ? 'التحديث متوقف مؤقتاً. يمكن استئنافه متى شئت.' : 'تتحدث القراءات تلقائياً كل ثانية ونصف.'}</p>
    </section>
  `;
  syncLiveTimer(state);
}

function severityButtons(active) {
  const options = [['all', 'الكل'], ['warning', 'تحذيرات'], ['info', 'معلومات']];
  return `
    <div class="toggle-group" role="group" aria-label="تصفية التنبيهات">
      ${options.map(([value, label]) => `
        <button type="button" class="btn secondary ${value === active ? 'active' : ''}"
          data-severity="${value}" aria-pressed="${value === active}">${label}</button>
      `).join('')}
    </div>
  `;
}

function renderAlerts(state, view) {
  const model = buildAlertsModel(state.deviceId, state.severityFilter);
  const device = getDevices().find((item) => item.id === state.deviceId) ?? getDevices()[0];
  view.innerHTML = `
    <div class="section-head">
      <div>
        <h2>التنبيهات</h2>
        <p>${escapeHtml(device.name)} · بيانات تجريبية</p>
      </div>
      <span class="demo-badge">تجريبي</span>
    </div>
    <section class="card">
      <div class="card-head">
        <h3>سجل الأحداث</h3>
        ${severityButtons(state.severityFilter)}
      </div>
      ${model.hasAlerts ? model.alerts.map((alert) => `
        <div class="alert-row">
          <div class="alert-copy">
            <strong>${escapeHtml(alert.title)} <span class="demo-badge">تجريبي</span></strong>
            <span>${escapeHtml(alert.body)} · ${bdo(alert.clock)}</span>
          </div>
          <span class="severity ${alert.severity === 'warning' ? 'warning' : 'info'}">${alert.severityLabel}</span>
        </div>
      `).join('') : '<p class="empty-state">لا توجد تنبيهات في هذا التصنيف.</p>'}
    </section>
  `;
}

function renderDevices(state, view) {
  const devices = buildDevicesModel();
  view.innerHTML = `
    <div class="section-head">
      <div>
        <h2>الأجهزة</h2>
        <p>اختر المصفوفة التي تريد متابعتها</p>
      </div>
      <span class="demo-badge">تجريبي</span>
    </div>
    <div class="grid two-col">
      ${devices.map((device) => {
        const active = device.id === state.deviceId;
        return `
          <article class="card">
            <div class="card-head">
              <h3>${escapeHtml(device.name)}</h3>
              <span class="demo-badge">تجريبي</span>
            </div>
            <div class="device-row">
              <div class="device-copy">
                <strong>المعرّف: ${bdo(device.uniqueId)}</strong>
                <span>${escapeHtml(device.nameEn)} · ${device.hasBattery ? 'مع بطارية' : 'بدون بطارية'}</span>
              </div>
              <button type="button" class="btn ${active ? 'active' : 'secondary'}" data-device="${device.id}" aria-pressed="${active}">
                ${active ? 'نشط الآن' : 'تفعيل'}
              </button>
            </div>
          </article>
        `;
      }).join('')}
    </div>
  `;
}

export function healthMarkup(state, model) {
  return `
    <div class="section-head">
      <div>
        <h2>حالة النظام</h2>
        <p>جاهزية الجهاز والمستشعرات · بيانات تجريبية</p>
      </div>
      <span class="demo-badge">تجريبي</span>
    </div>
    <section class="card">
      <div class="card-head">
        <h3>${bdo(state.deviceId)}</h3>
        <span class="demo-badge">تجريبي</span>
      </div>
      ${model.rows.map((row) => `
        <div class="status-row">
          <span>${escapeHtml(row.label)}</span>
          <span class="status-value">${/[0-9]/.test(row.value) ? bdo(row.value) : escapeHtml(row.value)}</span>
        </div>
      `).join('')}
    </section>
  `;
}

function renderHealth(state, view) {
  view.innerHTML = healthMarkup(state, buildHealthModel(state.deviceId));
}

function unitToggle(kind, ariaLabel, options, active) {
  return `
    <div class="toggle-group" role="group" aria-label="${escapeHtml(ariaLabel)}">
      ${options.map(([value, label]) => `
        <button type="button" class="btn secondary ${value === active ? 'active' : ''}"
          data-unit-kind="${kind}" data-unit-value="${value}" aria-pressed="${value === active}">${label}</button>
      `).join('')}
    </div>
  `;
}

export function settingsMarkup(state) {
  return `
    <div class="section-head">
      <div>
        <h2>الإعدادات</h2>
        <p>تُطبَّق التفضيلات فوراً على كل الشاشات</p>
      </div>
      <span class="demo-badge">تجريبي</span>
    </div>
    <section class="card">
      <div class="card-head">
        <h3>وحدات العرض</h3>
        <span class="demo-badge">تجريبي</span>
      </div>
      <div class="field">
        <span>وحدة الحرارة</span>
        ${unitToggle('temperature', 'وحدة الحرارة', [
          ['C', `مئوي ${bdo('°C')}`],
          ['F', `فهرنهايت ${bdo('°F')}`],
        ], state.units.temperature)}
      </div>
      <div class="field">
        <span>وحدة الطاقة</span>
        ${unitToggle('energy', 'وحدة الطاقة', [
          ['Wh', `واط/ساعة ${bdo('Wh')}`],
          ['kWh', `كيلوواط/ساعة ${bdo('kWh')}`],
        ], state.units.energy)}
      </div>
      <div class="field">
        <span>اتجاه اللغة</span>
        <span class="direction-value"><bdo dir="rtl">العربية</bdo> · ${bdo('RTL')}</span>
      </div>
      <p class="chart-note">تُحفظ التفضيلات في هذا المتصفح وتُستعاد عند إعادة فتح الصفحة.</p>
    </section>
  `;
}

function renderSettings(state, view) {
  view.innerHTML = settingsMarkup(state);
}

function savePreferences(state) {
  try {
    window.localStorage.setItem(PREF_KEY, JSON.stringify({
      deviceId: state.deviceId,
      range: state.range,
      units: state.units,
      severityFilter: state.severityFilter,
      paused: state.paused,
    }));
  } catch {
    // Storage can be unavailable in private browsing; the dashboard still works.
  }
}

function syncDeviceSwitcher(state) {
  const switcher = document.getElementById('device-switcher');
  if (switcher) switcher.value = state.deviceId;
}

const ROUTE_RENDERERS = {
  overview: renderOverview,
  analytics: renderAnalytics,
  live: renderLive,
  alerts: renderAlerts,
  devices: renderDevices,
  health: renderHealth,
  settings: renderSettings,
};

function renderRoute(state) {
  const route = resolveRoute(state.route);
  state.route = route;
  if (liveTimer !== null) {
    window.clearInterval(liveTimer);
    liveTimer = null;
  }
  const [title, subtitle] = ROUTE_TITLES[route];
  document.getElementById('page-title').textContent = title;
  document.getElementById('page-subtitle').textContent = subtitle;
  for (const link of document.querySelectorAll('.nav a[data-route]')) {
    link.classList.toggle('active', link.dataset.route === route);
  }
  hideTooltip();
  ROUTE_RENDERERS[route](state, document.getElementById('view'));
}

function bindViewClicks(state) {
  const view = document.getElementById('view');
  view.addEventListener('click', (event) => {
    const rangeButton = event.target.closest('button[data-range]');
    if (rangeButton) {
      const range = rangeButton.dataset.range;
      if (!includes(RANGES, range)) return;
      state.range = range;
      savePreferences(state);
      renderRoute(state);
      return;
    }

    const severityButton = event.target.closest('button[data-severity]');
    if (severityButton) {
      const severity = severityButton.dataset.severity;
      if (!includes(SEVERITIES, severity)) return;
      state.severityFilter = severity;
      savePreferences(state);
      renderRoute(state);
      return;
    }

    const deviceButton = event.target.closest('button[data-device]');
    if (deviceButton) {
      const deviceId = deviceButton.dataset.device;
      if (!includes(getDevices().map((device) => device.id), deviceId)) return;
      state.deviceId = deviceId;
      syncDeviceSwitcher(state);
      savePreferences(state);
      renderRoute(state);
      return;
    }

    const unitButton = event.target.closest('button[data-unit-kind]');
    if (unitButton) {
      const value = resolveUnitValue(unitButton.dataset.unitKind, unitButton.dataset.unitValue);
      if (value === null) return;
      state.units[unitButton.dataset.unitKind] = value;
      savePreferences(state);
      renderRoute(state);
      return;
    }

    const actionButton = event.target.closest('button[data-action]');
    if (!actionButton) return;
    if (actionButton.dataset.action === 'toggle-live') {
      state.paused = !state.paused;
      savePreferences(state);
      renderRoute(state);
    } else if (actionButton.dataset.action === 'step-live') {
      state.tick = (state.tick + 1) % getReadings(state.deviceId, '24h').length;
      updateLiveValues(state);
    }
  });
}

export function init() {
  let stored = null;
  try {
    stored = window.localStorage.getItem(PREF_KEY);
  } catch {
    stored = null;
  }
  const state = createState(window.location.hash, stored);
  state.tick = 0;
  const switcher = document.getElementById('device-switcher');
  switcher.replaceChildren(...getDevices().map((device) => {
    const option = document.createElement('option');
    option.value = device.id;
    option.textContent = device.name;
    return option;
  }));
  switcher.value = state.deviceId;
  switcher.addEventListener('change', () => {
    if (!includes(getDevices().map((device) => device.id), switcher.value)) return;
    state.deviceId = switcher.value;
    savePreferences(state);
    renderRoute(state);
  });
  window.addEventListener('hashchange', () => {
    state.route = resolveRoute(window.location.hash);
    renderRoute(state);
  });
  bindViewClicks(state);
  renderRoute(state);
  return state;
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  init();
}
