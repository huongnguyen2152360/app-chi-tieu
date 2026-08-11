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

  it('gộp Khác nằm đúng thứ hạng và không tràn khung khi tổng phần đuôi lớn hơn vài mục ở đầu', () => {
    const dataOverflow = [
      { label: 'A', value: 12000, icon: '🥇' },
      { label: 'B', value: 9000, icon: '🥈' },
      { label: 'C', value: 500, icon: '📦' },
      { label: 'D', value: 400, icon: '📦' },
      { label: 'E', value: 300, icon: '📦' },
      { label: 'F', value: 200, icon: '📦' },
      { label: 'G', value: 100, icon: '📦' },
      { label: 'H', value: 1000, icon: '📦' },
      { label: 'I', value: 1000, icon: '📦' },
      { label: 'J', value: 1000, icon: '📦' },
      { label: 'K', value: 1000, icon: '📦' },
      { label: 'L', value: 1000, icon: '📦' },
    ];
    // Tail (H..L) tổng = 5000, lớn hơn C..G (500,400,300,200,100) nhưng
    // nhỏ hơn A (12000) và B (9000) — Khác phải xếp ở vị trí thứ 3.
    const svg = barChart({ data: dataOverflow, width: 360 });
    const labels = [...svg.matchAll(/class="label"[^>]*>([^<]+)</g)].map((m) => m[1]);
    const widths = [...svg.matchAll(/class="bar"[^>]*width="([\d.]+)"/g)].map((m) => Number(m[1]));

    expect(labels[2]).toContain('Khác');
    for (let i = 1; i < widths.length; i++) {
      expect(widths[i]).toBeLessThanOrEqual(widths[i - 1]);
    }
    // Không thanh nào rộng hơn thanh lớn nhất (tức không tràn khung vẽ).
    widths.forEach((w) => expect(w).toBeLessThanOrEqual(widths[0]));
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
