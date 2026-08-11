import { formatCompact } from '../format.js';
import { rampColor, INK } from './palette.js';

const MAX_BARS = 8;
const ROW_HEIGHT = 36;
const BAR_HEIGHT = 20;
const LABEL_WIDTH = 110;
const VALUE_WIDTH = 64;

export function escapeXml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function foldTail(data) {
  const sorted = [...data].sort((a, b) => b.value - a.value);
  if (sorted.length <= MAX_BARS) return sorted;
  const head = sorted.slice(0, MAX_BARS - 1);
  const tail = sorted.slice(MAX_BARS - 1);
  const other = tail.reduce((sum, d) => sum + d.value, 0);
  // Khác có thể lớn hơn một vài mục trong head nếu nhiều danh mục nhỏ cộng
  // lại vượt mục lớn thứ 7 — sắp lại để bảng luôn giảm dần và max ở
  // barChart() phản ánh đúng giá trị lớn nhất SAU khi gộp.
  return [...head, { label: 'Khác', value: other, icon: '📦' }].sort((a, b) => b.value - a.value);
}

export function barChart({ data, width = 360 }) {
  if (!data || data.length === 0) {
    return `<svg width="${width}" height="60" role="img"><text x="8" y="34" fill="${INK.muted}" font-size="14">Chưa có dữ liệu</text></svg>`;
  }

  const rows = foldTail(data);
  const max = rows[0].value;
  const plotWidth = Math.max(width - LABEL_WIDTH - VALUE_WIDTH, 40);
  const height = rows.length * ROW_HEIGHT;

  const bars = rows
    .map((row, i) => {
      const y = i * ROW_HEIGHT;
      const barY = y + (ROW_HEIGHT - BAR_HEIGHT) / 2;
      const barWidth = max > 0 ? Math.max((row.value / max) * plotWidth, 2) : 2;
      const label = escapeXml(`${row.icon ? row.icon + ' ' : ''}${row.label}`.trim());
      return [
        `<text class="label" x="0" y="${barY + BAR_HEIGHT - 5}" fill="${INK.secondary}" font-size="13">${label}</text>`,
        // rx=4 bo góc đầu thanh; thanh neo vào cùng một đường gốc bên trái.
        `<rect class="bar" x="${LABEL_WIDTH}" y="${barY}" width="${barWidth.toFixed(1)}" height="${BAR_HEIGHT}" rx="4" fill="${rampColor(row.value, max)}"><title>${label}: ${row.value}</title></rect>`,
        `<text class="value" x="${LABEL_WIDTH + plotWidth + 6}" y="${barY + BAR_HEIGHT - 5}" fill="${INK.primary}" font-size="13">${escapeXml(formatCompact(row.value))}</text>`,
      ].join('');
    })
    .join('');

  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">${bars}</svg>`;
}
