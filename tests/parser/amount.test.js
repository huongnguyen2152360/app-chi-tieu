import { describe, it, expect } from 'vitest';
import { parseAmount } from '../../src/parser/amount.js';

const value = (s) => parseAmount(s)?.value ?? null;

describe('parseAmount — hậu tố k', () => {
  it('45k thành 45.000', () => expect(value('cà phê 45k')).toBe(45000));
  it('chấp nhận khoảng trắng trước k', () => expect(value('cà phê 45 k')).toBe(45000));
  it('chấp nhận chữ hoa', () => expect(value('cà phê 45K')).toBe(45000));
  it('chấp nhận nghìn viết đầy đủ', () => expect(value('45 nghìn')).toBe(45000));
  it('chấp nhận ngàn', () => expect(value('45 ngàn')).toBe(45000));
  it('4,5k thành 4.500', () => expect(value('gửi xe 4,5k')).toBe(4500));
  it('1.234k không bị đọc thành 1234', () => expect(value('mua đồ 1.234k')).toBe(1234000));
});

describe('parseAmount — hậu tố triệu', () => {
  it('1tr thành 1.000.000', () => expect(value('lương 1tr')).toBe(1000000));
  it('1tr2 thành 1.200.000', () => expect(value('điện 1tr2')).toBe(1200000));
  it('1tr25 thành 1.250.000', () => expect(value('điện 1tr25')).toBe(1250000));
  it('chấp nhận triệu viết đầy đủ', () => expect(value('lương 15 triệu')).toBe(15000000));
  it('chấp nhận trieu không dấu', () => expect(value('luong 15 trieu')).toBe(15000000));
  it('1,5tr thành 1.500.000', () => expect(value('ăn tối 1,5tr')).toBe(1500000));
  it('2,5 triệu thành 2.500.000', () => expect(value('2,5 triệu')).toBe(2500000));
  it('1.5tr dùng dấu chấm cũng là thập phân', () => expect(value('ăn tối 1.5tr')).toBe(1500000));
});

describe('parseAmount — số có dấu ngăn cách', () => {
  it('250.000 thành 250000', () => expect(value('mua sách 250.000')).toBe(250000));
  it('250,000 thành 250000', () => expect(value('mua sách 250,000')).toBe(250000));
  it('1.250.000 thành 1250000', () => expect(value('thuê nhà 1.250.000')).toBe(1250000));
});

describe('parseAmount — số trần', () => {
  it('số từ 3 chữ số trở xuống được nhân 1000', () => {
    expect(value('cà phê 45')).toBe(45000);
    expect(value('ăn trưa 120')).toBe(120000);
  });

  it('số từ 4 chữ số trở lên giữ nguyên', () => {
    expect(value('mua sách 250000')).toBe(250000);
  });
});

describe('parseAmount — không tìm thấy', () => {
  it('trả về null khi không có số', () => expect(parseAmount('cà phê')).toBeNull());
  it('trả về null với chuỗi rỗng', () => expect(parseAmount('')).toBeNull());
});

describe('parseAmount — vị trí khớp', () => {
  it('báo đúng đoạn ký tự đã khớp để bóc khỏi ghi chú', () => {
    const r = parseAmount('cà phê 45k');
    expect('cà phê 45k'.slice(r.start, r.end)).toBe('45k');
  });

  it('khớp được khi số đứng đầu câu', () => {
    const r = parseAmount('35k trà sữa');
    expect(r.value).toBe(35000);
    expect('35k trà sữa'.slice(r.start, r.end)).toBe('35k');
  });
});

describe('parseAmount — không nhầm tr trong từ tiếng Việt', () => {
  it('trà không bị đọc thành triệu', () => expect(value('mua 2 trà sữa 70k')).toBe(70000));
  it('trứng không bị đọc thành triệu', () => expect(value('mua 5 trứng 15k')).toBe(15000));
  it('trái cây không dấu không bị đọc thành triệu', () => expect(value('an 3 trai cay 20k')).toBe(20000));
  it('trọ không bị đọc thành triệu', () => expect(value('45 trọ')).toBe(45000));
  it('triệu viết đầy đủ vẫn nhận đúng', () => expect(value('thuê trọ 3 triệu')).toBe(3000000));
});
