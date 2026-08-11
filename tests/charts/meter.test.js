import { describe, it, expect } from 'vitest';
import { meter, budgetStatus, statusLabel } from '../../src/charts/meter.js';

describe('budgetStatus', () => {
  it('dưới 80 phần trăm là ok', () => expect(budgetStatus(50, 100)).toBe('ok'));
  it('từ 80 đến 100 phần trăm là cảnh báo', () => {
    expect(budgetStatus(80, 100)).toBe('warning');
    expect(budgetStatus(100, 100)).toBe('warning');
  });
  it('trên 100 phần trăm là vượt', () => expect(budgetStatus(101, 100)).toBe('critical'));
  it('ngân sách 0 hoặc null coi như ok', () => {
    expect(budgetStatus(50, 0)).toBe('ok');
    expect(budgetStatus(50, null)).toBe('ok');
  });
});

describe('statusLabel', () => {
  it('mỗi trạng thái có một nhãn chữ', () => {
    expect(statusLabel('ok')).toBeTruthy();
    expect(statusLabel('warning')).toBeTruthy();
    expect(statusLabel('critical')).toBeTruthy();
  });
});

describe('meter', () => {
  it('hiện cả số đã tiêu và ngân sách', () => {
    const html = meter({ label: 'Ăn uống', spent: 2450000, budget: 3000000, width: 360 });
    expect(html).toContain('2.450.000đ');
    expect(html).toContain('3.000.000đ');
  });

  it('kèm nhãn chữ khi vượt ngân sách, không chỉ đổi màu', () => {
    const html = meter({ label: 'Ăn uống', spent: 3500000, budget: 3000000, width: 360 });
    expect(html).toContain(statusLabel('critical'));
  });

  it('không để thanh tràn quá 100 phần trăm', () => {
    const html = meter({ label: 'Ăn uống', spent: 9000000, budget: 3000000, width: 360 });
    const pct = Number(/data-fill="([\d.]+)"/.exec(html)[1]);
    expect(pct).toBeLessThanOrEqual(100);
  });

  it('trả về chuỗi rỗng khi danh mục không đặt ngân sách', () => {
    expect(meter({ label: 'Ăn uống', spent: 100, budget: null, width: 360 })).toBe('');
  });

  it('escape ký tự đặc biệt trong nhãn', () => {
    const html = meter({ label: 'A & B', spent: 1, budget: 10, width: 360 });
    expect(html).toContain('A &amp; B');
  });
});
