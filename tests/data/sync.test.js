import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createDb } from '../../src/data/db.js';
import { createSync } from '../../src/data/sync.js';

const config = {
  get: () => ({ url: 'https://example.test/exec', secret: 's3cret' }),
};

function record(overrides = {}) {
  return {
    id: crypto.randomUUID(),
    date: '2026-08-07',
    month: '2026-08',
    type: 'Chi',
    category: 'Ăn uống',
    amount: 45000,
    note: 'cà phê',
    source: 'rule',
    raw: 'cà phê 45k',
    ...overrides,
  };
}

function okResponse(body) {
  return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
}

let db;
beforeEach(async () => {
  db = createDb(new IDBFactory());
  await db.ready;
});

describe('push', () => {
  it('gửi các giao dịch chưa đồng bộ và đánh dấu đã đồng bộ', async () => {
    const r = record();
    await db.add(r);
    const fetchFn = vi.fn(() => okResponse({ ok: true, saved: [r.id], skipped: [] }));

    const result = await createSync({ db, config, fetchFn }).push();

    expect(result).toEqual({ pushed: 1, ok: true });
    expect(await db.pending()).toHaveLength(0);
  });

  it('gửi Content-Type text/plain để tránh CORS preflight', async () => {
    await db.add(record());
    const fetchFn = vi.fn(() => okResponse({ ok: true, saved: [], skipped: [] }));

    await createSync({ db, config, fetchFn }).push();

    const [, init] = fetchFn.mock.calls[0];
    expect(init.headers['Content-Type']).toBe('text/plain;charset=utf-8');
  });

  it('cũng đánh dấu đã đồng bộ với các id bị bỏ qua vì trùng', async () => {
    const r = record();
    await db.add(r);
    const fetchFn = vi.fn(() => okResponse({ ok: true, saved: [], skipped: [r.id] }));

    await createSync({ db, config, fetchFn }).push();

    expect(await db.pending()).toHaveLength(0);
  });

  it('giữ nguyên hàng đợi khi mạng lỗi', async () => {
    await db.add(record());
    const fetchFn = vi.fn(() => Promise.reject(new Error('offline')));

    const result = await createSync({ db, config, fetchFn }).push();

    expect(result.ok).toBe(false);
    expect(await db.pending()).toHaveLength(1);
  });

  it('giữ nguyên hàng đợi khi server trả về lỗi xác thực', async () => {
    await db.add(record());
    const fetchFn = vi.fn(() => okResponse({ ok: false, error: 'unauthorized' }));

    const result = await createSync({ db, config, fetchFn }).push();

    expect(result.ok).toBe(false);
    expect(result.error).toBe('unauthorized');
    expect(await db.pending()).toHaveLength(1);
  });

  it('không gọi mạng khi hàng đợi rỗng', async () => {
    const fetchFn = vi.fn();
    const result = await createSync({ db, config, fetchFn }).push();
    expect(fetchFn).not.toHaveBeenCalled();
    expect(result).toEqual({ pushed: 0, ok: true });
  });

  it('không gọi mạng khi chưa cấu hình', async () => {
    await db.add(record());
    const fetchFn = vi.fn();
    const emptyConfig = { get: () => null };
    const result = await createSync({ db, config: emptyConfig, fetchFn }).push();
    expect(fetchFn).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
  });

  it('không throw khi db.pending() bị lỗi', async () => {
    const brokenDb = { pending: () => Promise.reject(new Error('quota exceeded')) };
    const fetchFn = vi.fn();
    const result = await createSync({ db: brokenDb, config, fetchFn }).push();
    expect(result.ok).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('không throw khi db.markSynced() bị lỗi', async () => {
    const r = record();
    await db.add(r);
    const brokenDb = {
      pending: () => db.pending(),
      markSynced: () => Promise.reject(new Error('transaction aborted')),
    };
    const fetchFn = vi.fn(() => okResponse({ ok: true, saved: [r.id], skipped: [] }));
    const result = await createSync({ db: brokenDb, config, fetchFn }).push();
    expect(result.ok).toBe(false);
  });
});

describe('pull', () => {
  it('lấy giao dịch và danh mục của một tháng', async () => {
    const fetchFn = vi.fn(() =>
      okResponse({ ok: true, transactions: [{ id: 'a' }], categories: [{ name: 'Ăn uống' }] })
    );

    const out = await createSync({ db, config, fetchFn }).pull('2026-08');

    expect(out.transactions).toHaveLength(1);
    expect(out.categories[0].name).toBe('Ăn uống');
    expect(fetchFn.mock.calls[0][0]).toContain('month=2026-08');
  });

  it('trả về mảng rỗng khi mạng lỗi thay vì ném lỗi', async () => {
    const fetchFn = vi.fn(() => Promise.reject(new Error('offline')));
    const out = await createSync({ db, config, fetchFn }).pull('2026-08');
    expect(out).toEqual({ transactions: [], categories: [], ok: false });
  });
});
