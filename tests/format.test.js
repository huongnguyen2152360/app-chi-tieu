import { describe, it, expect } from 'vitest';
import { formatVND, formatCompact, formatDate, monthKey, parseVNDate } from '../src/format.js';

describe('formatVND', () => {
  it('chèn dấu chấm ngăn cách hàng nghìn', () => {
    expect(formatVND(45000)).toBe('45.000đ');
    expect(formatVND(2450000)).toBe('2.450.000đ');
  });

  it('xử lý số nhỏ và số 0', () => {
    expect(formatVND(0)).toBe('0đ');
    expect(formatVND(500)).toBe('500đ');
  });

  it('giữ dấu âm ở trước', () => {
    expect(formatVND(-45000)).toBe('-45.000đ');
  });
});

describe('formatCompact', () => {
  it('rút gọn hàng nghìn thành k', () => {
    expect(formatCompact(45000)).toBe('45k');
    expect(formatCompact(620000)).toBe('620k');
  });

  it('rút gọn hàng triệu thành tr với một chữ số thập phân', () => {
    expect(formatCompact(2450000)).toBe('2,45tr');
    expect(formatCompact(1000000)).toBe('1tr');
  });

  it('giữ nguyên số dưới 1000', () => {
    expect(formatCompact(500)).toBe('500');
  });
});

describe('formatDate và monthKey', () => {
  it('trả về chuỗi ISO ngày theo giờ địa phương', () => {
    expect(formatDate(new Date(2026, 7, 7))).toBe('2026-08-07');
  });

  it('monthKey cắt còn năm-tháng', () => {
    expect(monthKey(new Date(2026, 7, 7))).toBe('2026-08');
  });
});

describe('parseVNDate', () => {
  it('đọc lại chuỗi do formatDate sinh ra', () => {
    const d = parseVNDate('2026-08-07');
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(7);
    expect(d.getDate()).toBe(7);
  });
});
