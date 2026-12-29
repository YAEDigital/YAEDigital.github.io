// Waterfall: each row is one step from the customer's price down to what is left.
const SVG = 'http://www.w3.org/2000/svg';
const ROW_HEIGHT = 30;
const BAR_HEIGHT = 18;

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

export function renderWaterfall(container, tooltip, rows, { money, price }) {
  container.querySelector('svg')?.remove();
  const width = Math.max(300, container.clientWidth);
  const narrow = width < 520;
  const labelWidth = narrow ? 0 : 190;
  const valueWidth = 72;
  const rowHeight = narrow ? ROW_HEIGHT + 18 : ROW_HEIGHT;
  const height = rows.length * rowHeight + 6;
  const plotLeft = labelWidth + 2;
  const plotWidth = width - plotLeft - valueWidth;

  // Running totals can go below zero when a product loses money, so the scale covers both sides.
  let running = 0;
  const spans = rows.map((row) => {
    if (row.kind === 'total') {
      running = row.value;
      return { from: 0, to: row.value };
    }
    const from = running;
    running += row.value;
    return { from, to: running };
  });
  const low = Math.min(0, ...spans.flatMap((s) => [s.from, s.to]));
  const high = Math.max(1, ...spans.flatMap((s) => [s.from, s.to]));
  const xAt = (value) => plotLeft + ((value - low) / (high - low)) * plotWidth;

  const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img',
    'aria-label': rows.map((row) => `${row.label} ${money(row.value)}`).join(', ') });
  container.appendChild(root);

  const hits = rows.map((row, index) => {
    const top = index * rowHeight;
    const hit = svg('rect', { class: 'row-hit', x: 0, y: top, width, height: rowHeight }, root);
    const barTop = top + rowHeight - BAR_HEIGHT - (ROW_HEIGHT - BAR_HEIGHT) / 2;
    const textY = narrow ? top + 13 : barTop + BAR_HEIGHT - 5;
    text(root, row.label, { x: 0, y: textY, class: row.kind === 'total' ? 'total-label' : '' });
    const { from, to } = spans[index];
    const left = xAt(Math.min(from, to));
    const barWidth = Math.max(row.value === 0 ? 0 : 2, Math.abs(xAt(to) - xAt(from)));
    if (barWidth > 0) {
      const keeps = row.kind === 'total' && row.value >= 0;
      svg('rect', { class: keeps ? 'bar-keep' : 'bar-cut', x: left.toFixed(1), y: barTop, width: barWidth.toFixed(1), height: BAR_HEIGHT, rx: 2 }, root);
    }
    text(root, money(row.value), { class: 'value', x: width, y: barTop + BAR_HEIGHT - 5, 'text-anchor': 'end' });
    if (index < rows.length - 1 && row.kind !== 'total') {
      const x = xAt(to).toFixed(1);
      svg('line', { class: 'connector', x1: x, x2: x, y1: barTop + BAR_HEIGHT, y2: barTop + rowHeight }, root);
    }
    return hit;
  });
  const zero = xAt(0).toFixed(1);
  svg('line', { class: 'baseline', x1: zero, x2: zero, y1: 0, y2: height }, root);

  let active = null;
  const clear = () => {
    active?.classList.remove('active');
    active = null;
    tooltip.hidden = true;
  };
  rows.forEach((row, index) => {
    const show = () => {
      active?.classList.remove('active');
      active = hits[index];
      active.classList.add('active');
      const share = price > 0 ? ` (${(Math.abs(row.value) / price * 100).toFixed(1)}% of the price)` : '';
      tooltip.textContent = `${row.label}: ${money(row.value)}${share}`;
      tooltip.hidden = false;
      const scale = root.getBoundingClientRect().width / width;
      tooltip.style.left = `${Math.min(Math.max(plotLeft, 8), width - 250) * scale}px`;
      tooltip.style.top = `${(index + 1) * rowHeight * scale + 2}px`;
    };
    hits[index].addEventListener('pointerenter', show);
    hits[index].addEventListener('pointerdown', show);
  });
  root.addEventListener('pointerleave', clear);
  clear();
}
