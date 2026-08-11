import { formatVND } from '../format.js';
import { STATUS, INK } from './palette.js';
import { escapeXml } from './bars.js';

const LABELS = {
  ok: 'Trong ngân sách',
  warning: 'Sắp hết',
  critical: 'Đã vượt',
};

export function budgetStatus(spent, budget) {
  if (!budget || budget <= 0) return 'ok';
  const ratio = spent / budget;
  if (ratio > 1) return 'critical';
  if (ratio >= 0.8) return 'warning';
  return 'ok';
}

export function statusLabel(status) {
  return LABELS[status] || LABELS.ok;
}

export function meter({ label, spent, budget, width = 360 }) {
  if (!budget || budget <= 0) return '';

  const status = budgetStatus(spent, budget);
  const fill = Math.min((spent / budget) * 100, 100);
  const color = STATUS[status];

  // Trạng thái luôn đi kèm nhãn chữ — không bao giờ chỉ dựa vào màu.
  return [
    `<div class="meter" style="width:${width}px">`,
    `<div class="meter-head">`,
    `<span class="meter-label">${escapeXml(label)}</span>`,
    `<span class="meter-status" style="color:${color}">${statusLabel(status)}</span>`,
    `</div>`,
    `<div class="meter-track" role="progressbar" aria-valuenow="${Math.round(fill)}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeXml(label)}">`,
    `<div class="meter-fill" data-fill="${fill.toFixed(1)}" style="width:${fill.toFixed(1)}%;background:${color}"></div>`,
    `</div>`,
    `<div class="meter-foot" style="color:${INK.secondary}">${escapeXml(formatVND(spent))} / ${escapeXml(formatVND(budget))}</div>`,
    `</div>`,
  ].join('');
}
