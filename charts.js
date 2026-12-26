const SVG_NS = 'http://www.w3.org/2000/svg';
let gradientCounter = 0;

function validItems(readings, field) {
  return readings
    .map((reading, index) => ({ reading, index, value: reading?.[field] }))
    .filter((item) => typeof item.value === 'number' && Number.isFinite(item.value));
}

export function scalePoints(readings, width, height, field) {
  const items = validItems(readings, field);
  if (items.length === 0) return [];
  const values = items.map((item) => item.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const top = 8;
  const bottom = 8;
  const denominator = items.length > 1 ? items.length - 1 : 1;
  return items.map((item, position) => ({
    x: items.length === 1 ? width / 2 : (position / denominator) * width,
    y: height - bottom - ((item.value - min) / span) * (height - top - bottom),
    value: item.value,
    index: item.index,
    reading: item.reading,
  }));
}

export function buildAreaPath(points, height) {
  if (points.length === 0) return '';
  const line = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(' ');
  return `${line} L ${points[points.length - 1].x.toFixed(2)} ${height} L ${points[0].x.toFixed(2)} ${height} Z`;
}

export function buildBarRects(readings, width, height, field) {
  const items = validItems(readings, field);
  if (items.length === 0) return [];
  const max = Math.max(...items.map((item) => item.value), 1);
  const slot = width / items.length;
  const barWidth = Math.max(2, slot * 0.68);
  return items.map((item, position) => {
    const barHeight = (Math.max(0, item.value) / max) * (height - 8);
    return {
      x: position * slot + (slot - barWidth) / 2,
      y: height - barHeight,
      w: barWidth,
      h: barHeight,
      value: item.value,
      index: item.index,
      reading: item.reading,
    };
  });
}

function create(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, String(value));
  }
  return element;
}

function clear(svg) {
  if (typeof svg.replaceChildren === 'function') {
    svg.replaceChildren();
    return;
  }
  while (svg.firstChild) svg.removeChild(svg.firstChild);
}

function labelFor(options, value, reading) {
  if (typeof options.formatTooltip !== 'function') return '';
  return options.formatTooltip(value, reading);
}

function bindInteraction(element, index, options) {
  if (typeof options.onHover === 'function') {
    const hover = (event) => options.onHover(index, event, element);
    element.addEventListener('pointermove', hover);
    element.addEventListener('focus', hover);
  }
  if (typeof options.onLeave === 'function') {
    element.addEventListener('pointerleave', () => options.onLeave());
    element.addEventListener('blur', () => options.onLeave());
  }
}

export function renderAreaChart(svg, readings, options = {}) {
  clear(svg);
  const field = options.field ?? 'energyWh';
  const points = scalePoints(readings, svg.viewBox?.baseVal?.width ?? 900, svg.viewBox?.baseVal?.height ?? 320, field);
  if (points.length === 0) return points;

  gradientCounter += 1;
  const gradientId = `solar-area-gradient-${gradientCounter}`;
  const defs = create('defs');
  const gradient = create('linearGradient', { id: gradientId, x1: '0', y1: '0', x2: '0', y2: '1' });
  gradient.appendChild(create('stop', { offset: '0%', 'stop-color': '#17915C', 'stop-opacity': '0.38' }));
  gradient.appendChild(create('stop', { offset: '100%', 'stop-color': '#17915C', 'stop-opacity': '0.02' }));
  defs.appendChild(gradient);
  svg.appendChild(defs);

  svg.appendChild(create('path', { d: buildAreaPath(points, svg.viewBox?.baseVal?.height ?? 320), fill: `url(#${gradientId})`, stroke: 'none' }));
  const line = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(' ');
  svg.appendChild(create('path', { d: line, fill: 'none', stroke: '#17915C', 'stroke-width': '2.5', 'stroke-linejoin': 'round' }));

  for (const point of points) {
    svg.appendChild(create('circle', { cx: point.x, cy: point.y, r: '3.5', fill: '#fff', stroke: '#0E3A6B', 'stroke-width': '2' }));
    const hit = create('circle', {
      cx: point.x,
      cy: point.y,
      r: '16',
      fill: 'transparent',
      tabindex: '0',
      role: 'button',
      'aria-label': labelFor(options, point.value, point.reading),
    });
    bindInteraction(hit, point.index, options);
    svg.appendChild(hit);
  }
  return points;
}

export function renderBarChart(svg, readings, options = {}) {
  clear(svg);
  const field = options.field ?? 'intervalWh';
  const width = svg.viewBox?.baseVal?.width ?? 900;
  const height = svg.viewBox?.baseVal?.height ?? 180;
  const bars = buildBarRects(readings, width, height, field);
  if (bars.length === 0) return bars;

  for (const bar of bars) {
    const rect = create('rect', {
      x: bar.x,
      y: bar.y,
      width: bar.w,
      height: Math.max(1, bar.h),
      rx: '6',
      fill: '#17915C',
      opacity: '0.85',
      tabindex: '0',
      role: 'button',
      'aria-label': labelFor(options, bar.value, bar.reading),
    });
    bindInteraction(rect, bar.index, options);
    svg.appendChild(rect);
  }
  return bars;
}
