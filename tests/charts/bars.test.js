import { describe, it, expect } from 'vitest';
import { barChart } from '../../src/charts/bars.js';
import { rampColor, SEQUENTIAL } from '../../src/charts/palette.js';

const data = [
  { label: 'Ăn uống', value: 2450000, icon: '🍜' },
  { label: 'Di chuyển', value: 980000, icon: '🛵' },
  { label: 'Mua sắm', value: 620000, icon: '🛍️' },
];

describe('rampColor', () => {
  it('giá trị lớn nhất lấy bước đậm nhất', () => {
    expect(rampColor(100, 100)).toBe(SEQUENTIAL[SEQUENTIAL.length - 1]);
  });

  it('giá trị nhỏ nhất lấy bước nhạt nhất', () => {
    expect(rampColor(0, 100)).toBe(SEQUENTIAL[0]);
  });

  it('không vỡ khi max bằng 0', () => {
    expect(SEQUENTIAL).toContain(rampColor(0, 0));
  });
});

describe('barChart', () => {
  it('sinh ra một thẻ svg', () => {
    const svg = barChart({ data, width: 360 });
    expect(svg).toMatch(/^<svg/);
    expect(svg).toContain('</svg>');
  });

  it('vẽ đúng số thanh', () => {
    const svg = barChart({ data, width: 360 });
    expect(svg.match(/<rect[^>]*class="bar"/g)).toHaveLength(3);
  });

  it('sắp xếp giảm dần theo giá trị bất kể thứ tự truyền vào', () => {
    const shuffled = [data[2], data[0], data[1]];
    const svg = barChart({ data: shuffled, width: 360 });
    const labels = [...svg.matchAll(/class="label"[^>]*>([^<]+)</g)].map((m) => m[1]);
    expect(labels).toEqual(['🍜 Ăn uống', '🛵 Di chuyển', '🛍️ Mua sắm']);
  });

  it('thanh dài nhất chiếm hết vùng vẽ, các thanh khác theo tỉ lệ', () => {
    const svg = barChart({ data, width: 360 });
    const widths = [...svg.matchAll(/class="bar"[^>]*width="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(widths[0]).toBeGreaterThan(widths[1]);
    expect(widths[1]).toBeGreaterThan(widths[2]);
    expect(widths[1] / widths[0]).toBeCloseTo(980000 / 2450000, 2);
  });

  it('bo góc 4px ở đầu thanh', () => {
    expect(barChart({ data, width: 360 })).toContain('rx="4"');
  });

  it('hiện số tiền dạng rút gọn cạnh mỗi thanh', () => {
    const svg = barChart({ data, width: 360 });
    expect(svg).toContain('2,45tr');
    expect(svg).toContain('980k');
  });

  it('gộp phần đuôi thành Khác khi quá 8 danh mục', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      label: `DM${i}`,
      value: 1000 * (12 - i),
      icon: '📦',
    }));
    const svg = barChart({ data: many, width: 360 });
    expect(svg.match(/<rect[^>]*class="bar"/g)).toHaveLength(8);
    expect(svg).toContain('Khác');
  });

  it('trả về thông báo rỗng khi không có dữ liệu', () => {
    expect(barChart({ data: [], width: 360 })).toContain('Chưa có dữ liệu');
  });

  it('escape ký tự đặc biệt trong nhãn', () => {
    const svg = barChart({ data: [{ label: 'A & B', value: 1, icon: '' }], width: 360 });
    expect(svg).toContain('A &amp; B');
    expect(svg).not.toContain('A & B');
  });
});
