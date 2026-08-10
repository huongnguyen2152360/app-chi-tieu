import { describe, it, expect } from 'vitest';
import { createConfig } from '../../src/data/config.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
}

describe('createConfig', () => {
  it('chưa cấu hình thì get trả null', () => {
    const cfg = createConfig(memoryStorage());
    expect(cfg.get()).toBeNull();
    expect(cfg.isConfigured()).toBe(false);
  });

  it('lưu và đọc lại được', () => {
    const cfg = createConfig(memoryStorage());
    cfg.set({ url: 'https://script.google.com/x/exec', secret: 'abc123' });
    expect(cfg.get()).toEqual({ url: 'https://script.google.com/x/exec', secret: 'abc123' });
    expect(cfg.isConfigured()).toBe(true);
  });

  it('giữ dữ liệu qua các lần khởi tạo', () => {
    const storage = memoryStorage();
    createConfig(storage).set({ url: 'https://a/exec', secret: 's' });
    expect(createConfig(storage).get().url).toBe('https://a/exec');
  });

  it('clear xoá cấu hình', () => {
    const cfg = createConfig(memoryStorage());
    cfg.set({ url: 'https://a/exec', secret: 's' });
    cfg.clear();
    expect(cfg.get()).toBeNull();
  });

  it('từ chối url rỗng', () => {
    const cfg = createConfig(memoryStorage());
    expect(() => cfg.set({ url: '', secret: 's' })).toThrow(/url/i);
  });

  it('từ chối secret rỗng', () => {
    const cfg = createConfig(memoryStorage());
    expect(() => cfg.set({ url: 'https://a/exec', secret: '' })).toThrow(/secret/i);
  });

  it('không vỡ khi storage chứa JSON hỏng', () => {
    const storage = memoryStorage();
    storage.setItem('chitieu.config', 'không phải json');
    expect(createConfig(storage).get()).toBeNull();
  });

  it('từ chối url chỉ toàn khoảng trắng', () => {
    const cfg = createConfig(memoryStorage());
    expect(() => cfg.set({ url: '   ', secret: 's' })).toThrow(/url/i);
  });

  it('từ chối secret chỉ toàn khoảng trắng', () => {
    const cfg = createConfig(memoryStorage());
    expect(() => cfg.set({ url: 'https://a/exec', secret: '   ' })).toThrow(/secret/i);
  });

  it('lưu giá trị đã trim, không giữ khoảng trắng thừa', () => {
    const cfg = createConfig(memoryStorage());
    cfg.set({ url: '  https://a/exec  ', secret: '  s  ' });
    expect(cfg.get()).toEqual({ url: 'https://a/exec', secret: 's' });
  });
});
