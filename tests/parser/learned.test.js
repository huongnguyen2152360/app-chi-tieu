import { describe, it, expect } from 'vitest';
import { createLearnedStore } from '../../src/parser/learned.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
  };
}

describe('createLearnedStore', () => {
  it('trả về null khi chưa học gì', () => {
    const store = createLearnedStore(memoryStorage());
    expect(store.lookup('trà sữa')).toBeNull();
  });

  it('nhớ danh mục sau khi học', () => {
    const store = createLearnedStore(memoryStorage());
    store.learn('trà sữa', 'Ăn uống');
    expect(store.lookup('trà sữa')).toBe('Ăn uống');
  });

  it('khớp không phụ thuộc dấu và hoa thường', () => {
    const store = createLearnedStore(memoryStorage());
    store.learn('Trà Sữa', 'Ăn uống');
    expect(store.lookup('tra sua')).toBe('Ăn uống');
  });

  it('khớp khi từ đã học nằm trong câu dài hơn', () => {
    const store = createLearnedStore(memoryStorage());
    store.learn('trà sữa', 'Ăn uống');
    expect(store.lookup('trà sữa với em gái')).toBe('Ăn uống');
  });

  it('chọn từ khoá đã học dài nhất khi có nhiều từ cùng khớp', () => {
    const store = createLearnedStore(memoryStorage());
    store.learn('trà', 'Giải trí');
    store.learn('trà sữa', 'Ăn uống');
    expect(store.lookup('trà sữa')).toBe('Ăn uống');
  });

  it('bỏ qua ghi chú quá ngắn', () => {
    const store = createLearnedStore(memoryStorage());
    store.learn('a', 'Ăn uống');
    expect(store.lookup('a')).toBeNull();
  });

  it('giữ lại dữ liệu đã học qua các lần khởi tạo', () => {
    const storage = memoryStorage();
    createLearnedStore(storage).learn('trà sữa', 'Ăn uống');
    expect(createLearnedStore(storage).lookup('trà sữa')).toBe('Ăn uống');
  });

  it('không vỡ khi storage chứa JSON hỏng', () => {
    const storage = memoryStorage();
    storage.setItem('chitieu.learned', '{ hỏng');
    const store = createLearnedStore(storage);
    expect(store.lookup('bất kỳ')).toBeNull();
  });

  it('từ đã học không khớp khi nằm bên trong âm tiết khác', () => {
    const store = createLearnedStore(memoryStorage());
    store.learn('an', 'Ăn uống');
    // 'lương tháng 8' -> âm tiết ['luong','thang','8']; không âm tiết nào là 'an'.
    // Với cách khớp chuỗi con cũ thì 'thang' chứa 'an' và câu này bị xếp nhầm.
    expect(store.lookup('lương tháng 8')).toBeNull();
  });

  it('từ đã học vẫn khớp khi đứng riêng thành một âm tiết', () => {
    const store = createLearnedStore(memoryStorage());
    store.learn('an', 'Ăn uống');
    expect(store.lookup('an sang o nha')).toBe('Ăn uống');
  });
});
