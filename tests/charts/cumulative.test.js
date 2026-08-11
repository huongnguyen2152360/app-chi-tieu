import { describe, it, expect } from 'vitest';
import { cumulativeSeries, cumulativeChart } from '../../src/charts/cumulative.js';

const tx = [
  { date: '2026-08-01', amount: 100000, type: 'Chi' },
  { date: '2026-08-01', amount: 50000, type: 'Chi' },
  { date: '2026-08-03', amount: 200000, type: 'Chi' },
  { date: '2026-08-03', amount: 900000, type: 'Thu' },
];

describe('cumulativeSeries', () => {
  it('cộng dồn theo ngày', () => {
    const s = cumulativeSeries(tx, 31);
    expect(s[0]).toBe(150000);
    expect(s[1]).toBe(150000);
    expect(s[2]).toBe(350000);
  });

  it('bỏ qua khoản thu, chỉ tính chi', () => {
    expect(cumulativeSeries(tx, 31)[30]).toBe(350000);
  });

  it('trả về mảng đúng độ dài số ngày trong tháng', () => {
    expect(cumulativeSeries(tx, 30)).toHaveLength(30);
  });

  it('không có giao dịch thì toàn số 0', () => {
    expect(cumulativeSeries([], 31).every((v) => v === 0)).toBe(true);
  });
});

describe('cumulativeChart', () => {
  const series = cumulativeSeries(tx, 31);

  it('sinh ra một thẻ svg', () => {
    const svg = cumulativeChart({ series, budget: 3000000, daysInMonth: 31, today: 3 });
    expect(svg).toMatch(/^<svg/);
  });

  it('vẽ đường chi thực tế', () => {
    const svg = cumulativeChart({ series, budget: 3000000, daysInMonth: 31, today: 3 });
    expect(svg).toContain('class="spend-line"');
  });

  it('vẽ đường ngân sách khi có ngân sách', () => {
    const svg = cumulativeChart({ series, budget: 3000000, daysInMonth: 31, today: 3 });
    expect(svg).toContain('class="budget-line"');
  });

  it('bỏ đường ngân sách khi không đặt ngân sách', () => {
    const svg = cumulativeChart({ series, budget: null, daysInMonth: 31, today: 3 });
    expect(svg).not.toContain('class="budget-line"');
  });

  it('chỉ vẽ đường chi đến ngày hôm nay, không vẽ tương lai', () => {
    const svg = cumulativeChart({ series, budget: 3000000, daysInMonth: 31, today: 3 });
    const d = /class="spend-line"[^>]*d="([^"]+)"/.exec(svg)[1];
    expect(d.match(/L/g) || []).toHaveLength(2); // 3 điểm = M + 2 lệnh L
  });

  it('dùng một trục y duy nhất — không có nhóm trục thứ hai', () => {
    const svg = cumulativeChart({ series, budget: 3000000, daysInMonth: 31, today: 3 });
    expect(svg).not.toContain('axis-right');
  });

  it('không vỡ khi mọi giá trị đều bằng 0', () => {
    const zeros = new Array(31).fill(0);
    expect(() => cumulativeChart({ series: zeros, budget: 0, daysInMonth: 31, today: 5 })).not.toThrow();
  });
});
