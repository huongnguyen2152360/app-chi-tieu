import { describe, it, expect } from 'vitest';
import { normalize } from '../../src/parser/normalize.js';
import { matchCategory, isIncome, DEFAULT_CATEGORIES } from '../../src/parser/categories.js';

describe('normalize', () => {
  it('bỏ dấu tiếng Việt', () => {
    expect(normalize('Cà Phê')).toBe('ca phe');
    expect(normalize('điện thoại')).toBe('dien thoai');
  });

  it('đổi đ thành d', () => {
    expect(normalize('Đồng')).toBe('dong');
  });

  it('cắt khoảng trắng thừa', () => {
    expect(normalize('  ăn trưa  ')).toBe('an trua');
  });
});

describe('matchCategory', () => {
  it('khớp từ khoá có dấu', () => {
    expect(matchCategory('cà phê').name).toBe('Ăn uống');
  });

  it('khớp cả khi người dùng gõ không dấu', () => {
    expect(matchCategory('ca phe').name).toBe('Ăn uống');
  });

  it('khớp từ khoá nằm giữa câu', () => {
    expect(matchCategory('đi grab về nhà').name).toBe('Di chuyển');
  });

  it('ưu tiên từ khoá dài hơn khi có nhiều từ cùng khớp', () => {
    // "trà sữa" thuộc Ăn uống; nếu chỉ khớp "trà" cũng ra Ăn uống,
    // nhưng test này khoá hành vi ưu tiên độ dài cho các trường hợp sau này.
    expect(matchCategory('trà sữa').name).toBe('Ăn uống');
  });

  it('trả về null khi không khớp gì', () => {
    expect(matchCategory('xyzzy')).toBeNull();
  });

  it('nhận bảng danh mục tuỳ biến truyền vào', () => {
    const custom = [{ name: 'Mèo', icon: '🐈', keywords: ['cát vệ sinh', 'pate'] }];
    expect(matchCategory('mua pate', custom).name).toBe('Mèo');
  });
});

describe('isIncome', () => {
  it('nhận ra các từ khoá thu nhập', () => {
    expect(isIncome('lương tháng 8')).toBe(true);
    expect(isIncome('thưởng dự án')).toBe(true);
    expect(isIncome('nhan tien ban xe')).toBe(true);
  });

  it('mặc định là chi', () => {
    expect(isIncome('cà phê')).toBe(false);
  });
});

describe('DEFAULT_CATEGORIES', () => {
  it('không có từ khoá nào bị trùng giữa hai danh mục', () => {
    const seen = new Map();
    for (const cat of DEFAULT_CATEGORIES) {
      for (const kw of cat.keywords) {
        const key = normalize(kw);
        expect(seen.has(key), `từ khoá "${kw}" trùng giữa ${seen.get(key)} và ${cat.name}`).toBe(false);
        seen.set(key, cat.name);
      }
    }
  });

  it('có danh mục Khác để hứng trường hợp không khớp', () => {
    expect(DEFAULT_CATEGORIES.some((c) => c.name === 'Khác')).toBe(true);
  });
});

describe('matchCategory — không khớp chuỗi con trong từ khác', () => {
  it('lương tháng không bị xếp vào Ăn uống', () => {
    expect(matchCategory('lương tháng 8')).toBeNull();
  });

  it('áo trắng vào Mua sắm chứ không phải Ăn uống', () => {
    expect(matchCategory('áo trắng').name).toBe('Mua sắm');
  });

  it('bạn bè không kích hoạt từ khoá ăn', () => {
    expect(matchCategory('bạn bè đi chơi')).toBeNull();
  });

  it('ăn đứng riêng một âm tiết vẫn khớp', () => {
    expect(matchCategory('ăn nhẹ buổi chiều').name).toBe('Ăn uống');
  });

  it('ưu tiên từ khoá nhiều âm tiết dù bảng xếp danh mục ngắn lên trước', () => {
    const table = [
      { name: 'Mua sắm', icon: '🛍️', keywords: ['mua'] },
      { name: 'Ăn uống', icon: '🍜', keywords: ['bánh mì'] },
    ];
    expect(matchCategory('mua bánh mì kẹp thịt', table).name).toBe('Ăn uống');
  });
});

describe('matchCategory — không dùng cache cũ', () => {
  it('nhận ra từ khoá được thêm tại chỗ vào bảng đang dùng', () => {
    const table = [{ name: 'Mèo', icon: '🐈', keywords: ['pate'] }];
    expect(matchCategory('mua pate', table).name).toBe('Mèo');
    table[0].keywords.push('cát vệ sinh');
    expect(matchCategory('mua cát vệ sinh', table).name).toBe('Mèo');
  });
});
