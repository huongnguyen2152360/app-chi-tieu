import { SEQUENTIAL } from './palette.js';

const PAD = { top: 8, right: 8, bottom: 20, left: 8 };

export function cumulativeSeries(transactions, daysInMonth) {
  const perDay = new Array(daysInMonth).fill(0);
  for (const t of transactions) {
    if (t.type !== 'Chi') continue;
    const day = Number(String(t.date).slice(8, 10));
    if (day >= 1 && day <= daysInMonth) perDay[day - 1] += t.amount;
  }
  const out = new Array(daysInMonth);
  let running = 0;
  for (let i = 0; i < daysInMonth; i++) {
    running += perDay[i];
    out[i] = running;
  }
  return out;
}

export function cumulativeChart({
  series,
  budget,
  daysInMonth,
  today,
  width = 360,
  height = 160,
}) {
  const plotW = width - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;

  // Một trục y duy nhất, thang chung cho cả hai đường vì cùng đơn vị đồng.
  const maxValue = Math.max(series[Math.min(today, daysInMonth) - 1] || 0, budget || 0, 1);

  const x = (dayIndex) => PAD.left + (dayIndex / Math.max(daysInMonth - 1, 1)) * plotW;
  const y = (value) => PAD.top + plotH - (value / maxValue) * plotH;

  const visibleDays = Math.min(Math.max(today, 1), daysInMonth);
  const spendPath = series
    .slice(0, visibleDays)
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join('');

  const parts = [
    `<line class="baseline" x1="${PAD.left}" y1="${PAD.top + plotH}" x2="${PAD.left + plotW}" y2="${PAD.top + plotH}" stroke="var(--grid)" stroke-width="1"/>`,
  ];

  if (budget && budget > 0) {
    // Đường "nếu tiêu đều theo ngân sách": thẳng từ 0 đến hết ngân sách.
    parts.push(
      `<path class="budget-line" d="M${x(0).toFixed(1)},${y(0).toFixed(1)}L${x(daysInMonth - 1).toFixed(1)},${y(budget).toFixed(1)}" fill="none" stroke="var(--muted)" stroke-width="2" stroke-dasharray="4 4"/>`
    );
  }

  parts.push(
    `<path class="spend-line" d="${spendPath}" fill="none" stroke="${SEQUENTIAL[4]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`
  );

  // Điểm đánh dấu hôm nay, ≥8px để chạm được trên điện thoại.
  const lastValue = series[visibleDays - 1] || 0;
  parts.push(
    `<circle class="today-dot" cx="${x(visibleDays - 1).toFixed(1)}" cy="${y(lastValue).toFixed(1)}" r="4" fill="${SEQUENTIAL[4]}" stroke="var(--surface)" stroke-width="2"/>`
  );

  parts.push(
    `<text x="${PAD.left}" y="${height - 4}" fill="var(--muted)" font-size="11">ngày 1</text>`,
    `<text x="${PAD.left + plotW}" y="${height - 4}" fill="var(--muted)" font-size="11" text-anchor="end">ngày ${daysInMonth}</text>`
  );

  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">${parts.join('')}</svg>`;
}
