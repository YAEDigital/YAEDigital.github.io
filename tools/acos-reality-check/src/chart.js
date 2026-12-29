// SKU map: reported ACOS against direct ACOS, with the target drawn on both axes.
import { GROUPS, classify } from './engine.js';

const SVG = 'http://www.w3.org/2000/svg';
const X_MAX = 1.2;
const Y_MAX = 2;
const MAX_DOTS = 2500;
const HIT_RADIUS = 28;
const STRIP_HEIGHT = 30;
const STRIP_LABEL = 18;

function svg(tag, attributes = {}, parent) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (parent) parent.appendChild(node);
  return node;
}

function text(parent, content, attributes) {
  const node = svg('text', attributes, parent);
  node.textContent = content;
  return node;
}

export function renderChart(container, tooltip, { skus, target, minClicks, money, percent }) {
  container.querySelector('svg')?.remove();
  const width = Math.max(300, container.clientWidth - 12);
  const narrow = width < 520;
  const height = narrow ? 420 : 500;
  const margin = { top: 6 + STRIP_LABEL, right: 14, bottom: 46, left: 50 };
  const plotWidth = width - margin.left - margin.right;
  const plotTop = margin.top + STRIP_HEIGHT;
  const plotBottom = height - margin.bottom;
  const plotHeight = plotBottom - plotTop;

  const xAt = (value) => margin.left + (Math.min(value, X_MAX) / X_MAX) * plotWidth;
  const yAt = (value) => plotBottom - (Math.min(value, Y_MAX) / Y_MAX) * plotHeight;

  const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img',
    'aria-label': 'Scatter chart of reported ACOS against direct ACOS for each SKU. The table below has the same data.' });
  container.appendChild(root);

  // Halo-dependent zone: passes on reported, misses on direct.
  const targetX = xAt(target);
  const targetY = yAt(target);
  svg('rect', { class: 'strip', x: margin.left, y: margin.top, width: plotWidth, height: STRIP_HEIGHT - 4 }, root);
  svg('rect', { class: 'halo-zone', x: margin.left, y: plotTop, width: Math.max(0, targetX - margin.left), height: Math.max(0, targetY - plotTop) }, root);

  for (const tick of [0, 0.5, 1, 1.5, 2]) {
    const y = yAt(tick);
    svg('line', { class: 'grid', x1: margin.left, x2: margin.left + plotWidth, y1: y, y2: y }, root);
    text(root, `${tick * 100}%`, { x: margin.left - 7, y: y + 4, 'text-anchor': 'end' });
  }
  for (const tick of [0, 0.3, 0.6, 0.9, 1.2]) {
    const x = xAt(tick);
    svg('line', { class: 'grid', x1: x, x2: x, y1: plotBottom, y2: plotBottom + 4 }, root);
    text(root, `${Math.round(tick * 100)}%${tick === X_MAX ? '+' : ''}`, { x, y: plotBottom + 17, 'text-anchor': tick === X_MAX ? 'end' : 'middle' });
  }
  text(root, 'Over 200% or no own sales', { x: margin.left, y: margin.top - 6 });
  text(root, 'Reported ACOS', { class: 'axis-title', x: margin.left + plotWidth / 2, y: height - 8, 'text-anchor': 'middle' });
  text(root, 'Direct ACOS', { class: 'axis-title', x: 13, y: plotTop + plotHeight / 2, 'text-anchor': 'middle', transform: `rotate(-90 13 ${plotTop + plotHeight / 2})` });

  svg('line', { class: 'diagonal', x1: xAt(0), y1: yAt(0), x2: xAt(X_MAX), y2: yAt(X_MAX) }, root);

  // Largest first, so small dots stay visible on top.
  const shown = skus.slice(0, MAX_DOTS);
  const maxSpend = shown.reduce((max, s) => Math.max(max, s.spend), 1);
  const points = shown.map((s) => {
    const group = classify(s, target, minClicks);
    const inStrip = s.directAcos === null || s.directAcos > Y_MAX;
    const x = s.reportedAcos === null ? xAt(X_MAX) : xAt(s.reportedAcos);
    const y = inStrip ? margin.top + (STRIP_HEIGHT - 4) / 2 : yAt(s.directAcos);
    const r = (narrow ? 3.5 : 4) + Math.sqrt(s.spend / maxSpend) * (narrow ? 9 : 13);
    return { s, group, x, y, r: inStrip ? Math.min(r, 9) : r };
  });
  for (const point of points) {
    const cx = point.x.toFixed(1);
    const cy = point.y.toFixed(1);
    if (point.group === 'otherOnly') {
      const side = point.r * 1.6;
      point.node = svg('rect', { class: `dot ${point.group}`, x: (point.x - side / 2).toFixed(1), y: (point.y - side / 2).toFixed(1), width: side.toFixed(1), height: side.toFixed(1), transform: `rotate(45 ${cx} ${cy})` }, root);
    } else {
      point.node = svg('circle', { class: `dot ${point.group}`, cx, cy, r: point.r.toFixed(1) }, root);
    }
  }

  svg('line', { class: 'target-line', x1: targetX, x2: targetX, y1: margin.top, y2: plotBottom }, root);
  svg('line', { class: 'target-line', x1: margin.left, x2: margin.left + plotWidth, y1: targetY, y2: targetY }, root);

  text(root, GROUPS.halo.label, { class: 'region', x: margin.left + 7, y: plotTop + 17 });
  text(root, GROUPS.losing.label, { class: 'region', x: margin.left + plotWidth - 6, y: plotTop + 17, 'text-anchor': 'end' });
  if (targetX - margin.left > 130 && plotBottom - targetY > 26) {
    text(root, GROUPS.stands.label, { class: 'region', x: margin.left + 7, y: plotBottom - 8 });
  }

  // Nearest dot within reach, so small dots don't need pinpoint aim.
  let active = null;
  const clear = () => {
    active?.node.classList.remove('active');
    active = null;
    tooltip.hidden = true;
  };
  const show = (event) => {
    const box = root.getBoundingClientRect();
    const scale = width / box.width;
    const px = (event.clientX - box.left) * scale;
    const py = (event.clientY - box.top) * scale;
    let best = null;
    let bestDistance = HIT_RADIUS;
    for (const point of points) {
      const distance = Math.hypot(point.x - px, point.y - py) - point.r;
      if (distance < bestDistance) { best = point; bestDistance = distance; }
    }
    if (!best) { clear(); return; }
    if (best !== active) {
      active?.node.classList.remove('active');
      best.node.classList.add('active');
      active = best;
      const name = document.createElement('b');
      name.textContent = best.s.sku;
      const lines = [GROUPS[best.group].label, `Spend ${money(best.s.spend)}`,
        `Reported ${percent(best.s.reportedAcos)}, direct ${percent(best.s.directAcos)}`];
      tooltip.replaceChildren(name, ...lines.map((line) => {
        const row = document.createElement('div');
        row.textContent = line;
        return row;
      }));
      tooltip.hidden = false;
    }
    const left = best.x / scale + 6;
    const top = best.y / scale + 6;
    const flipLeft = left > box.width - 210;
    tooltip.style.left = flipLeft ? 'auto' : `${left + 14}px`;
    tooltip.style.right = flipLeft ? `${box.width - left + 14}px` : 'auto';
    tooltip.style.top = `${Math.min(top + 10, box.height - 90)}px`;
  };
  root.onpointermove = show;
  root.onpointerdown = show;
  root.onpointerleave = clear;
  clear();
}
