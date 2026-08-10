import { describe, it, expect } from 'vitest';
import { parse } from '../../src/parser/parse.js';
import { createLearnedStore } from '../../src/parser/learned.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
  };
}

const emptyLearned = () => createLearnedStore(memoryStorage());

describe('parse — trường hợp thường gặp', () => {
  it('bóc đủ số tiền, danh mục và ghi chú', () => {
    const r = parse('cà phê 45k', { learned: emptyLearned() });
    expect(r.amount).toBe(45000);
    expect(r.category).toBe('Ăn uống');
    expect(r.note).toBe('cà phê');
    expect(r.type).toBe('Chi');
    expect(r.confidence).toBe('cao');
  });

  it('giữ nguyên văn đầu vào ở trường raw', () => {
    expect(parse('cà phê 45k', { learned: emptyLearned() }).raw).toBe('cà phê 45k');
  });

  it('xử lý được khi số tiền đứng đầu câu', () => {
    const r = parse('35k trà sữa', { learned: emptyLearned() });
    expect(r.amount).toBe(35000);
    expect(r.note).toBe('trà sữa');
  });

  it('nhận ra khoản thu', () => {
    const r = parse('lương tháng 8 15tr', { learned: emptyLearned() });
    expect(r.type).toBe('Thu');
    expect(r.amount).toBe(15000000);
  });
});

describe('parse — không khớp danh mục', () => {
  it('rơi vào Khác và đánh dấu độ tin cậy thấp', () => {
    const r = parse('xyzzy 45k', { learned: emptyLearned() });
    expect(r.category).toBe('Khác');
    expect(r.confidence).toBe('thấp');
  });
});

describe('parse — bảng học được ưu tiên hơn bảng mặc định', () => {
  it('dùng danh mục đã học thay vì danh mục đoán mặc định', () => {
    const learned = emptyLearned();
    learned.learn('trà sữa', 'Giải trí');
    const r = parse('trà sữa 35k', { learned });
    expect(r.category).toBe('Giải trí');
    expect(r.confidence).toBe('cao');
  });
});

describe('parse — đầu vào không hợp lệ', () => {
  it('trả về null khi không có số tiền', () => {
    expect(parse('cà phê', { learned: emptyLearned() })).toBeNull();
  });

  it('trả về null với chuỗi rỗng', () => {
    expect(parse('', { learned: emptyLearned() })).toBeNull();
  });

  it('trả về null với chuỗi chỉ có khoảng trắng', () => {
    expect(parse('   ', { learned: emptyLearned() })).toBeNull();
  });
});

describe('parse — dọn ghi chú', () => {
  it('cắt khoảng trắng thừa sau khi bóc số tiền', () => {
    expect(parse('ăn trưa  120k  với team', { learned: emptyLearned() }).note)
      .toBe('ăn trưa với team');
  });

  it('ghi chú rỗng khi câu chỉ có số tiền', () => {
    expect(parse('45k', { learned: emptyLearned() }).note).toBe('');
  });
});
