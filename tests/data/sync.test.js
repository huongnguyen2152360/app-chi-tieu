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

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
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

  it('lưu cache sau khi pull thành công', async () => {
    const storage = memoryStorage();
    const fetchFn = vi.fn(() =>
      okResponse({ ok: true, transactions: [{ id: 'a' }], categories: [{ name: 'Ăn uống' }] })
    );
    await createSync({ db, config, fetchFn, storage }).pull('2026-08');
    expect(storage.getItem('chitieu.cache.2026-08')).toBeTruthy();
  });

  it('đọc từ cache khi mất mạng nhưng đã có cache trước đó', async () => {
    const storage = memoryStorage();
    const okFetch = vi.fn(() =>
      okResponse({ ok: true, transactions: [{ id: 'a' }], categories: [{ name: 'Ăn uống' }] })
    );
    await createSync({ db, config, fetchFn: okFetch, storage }).pull('2026-08');

    const offlineFetch = vi.fn(() => Promise.reject(new Error('offline')));
    const out = await createSync({ db, config, fetchFn: offlineFetch, storage }).pull('2026-08');

    expect(out.ok).toBe(true);
    expect(out.categories[0].name).toBe('Ăn uống');
    expect(out.transactions[0].id).toBe('a');
  });

  it('đọc từ cache cả khi server trả về ok:false', async () => {
    const storage = memoryStorage();
    const okFetch = vi.fn(() =>
      okResponse({ ok: true, transactions: [{ id: 'a' }], categories: [{ name: 'Ăn uống' }] })
    );
    await createSync({ db, config, fetchFn: okFetch, storage }).pull('2026-08');

    const badFetch = vi.fn(() => okResponse({ ok: false, error: 'unauthorized' }));
    const out = await createSync({ db, config, fetchFn: badFetch, storage }).pull('2026-08');

    expect(out.ok).toBe(true);
    expect(out.categories[0].name).toBe('Ăn uống');
  });

  it('cache theo từng tháng, không lẫn sang tháng khác', async () => {
    const storage = memoryStorage();
    const okFetch = vi.fn(() =>
      okResponse({ ok: true, transactions: [{ id: 'a' }], categories: [{ name: 'Ăn uống' }] })
    );
    await createSync({ db, config, fetchFn: okFetch, storage }).pull('2026-08');

    const offlineFetch = vi.fn(() => Promise.reject(new Error('offline')));
    const out = await createSync({ db, config, fetchFn: offlineFetch, storage }).pull('2026-07');

    expect(out).toEqual({ transactions: [], categories: [], ok: false });
  });

  it('trả về rỗng khi mất mạng và chưa từng có cache', async () => {
    const storage = memoryStorage();
    const fetchFn = vi.fn(() => Promise.reject(new Error('offline')));
    const out = await createSync({ db, config, fetchFn, storage }).pull('2026-08');
    expect(out).toEqual({ transactions: [], categories: [], ok: false });
  });

  it('không vỡ khi cache chứa JSON hỏng', async () => {
    const storage = memoryStorage();
    storage.setItem('chitieu.cache.2026-08', 'không phải json');
    const fetchFn = vi.fn(() => Promise.reject(new Error('offline')));
    const out = await createSync({ db, config, fetchFn, storage }).pull('2026-08');
    expect(out).toEqual({ transactions: [], categories: [], ok: false });
  });

  it('không vỡ khi cache đúng JSON nhưng sai hình dạng', async () => {
    const storage = memoryStorage();
    storage.setItem('chitieu.cache.2026-08', JSON.stringify({ transactions: 'x' }));
    const fetchFn = vi.fn(() => Promise.reject(new Error('offline')));
    const out = await createSync({ db, config, fetchFn, storage }).pull('2026-08');
    expect(out).toEqual({ transactions: [], categories: [], ok: false });
  });

  it('không vỡ khi storage từ chối ghi', async () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    const fetchFn = vi.fn(() =>
      okResponse({ ok: true, transactions: [{ id: 'a' }], categories: [] })
    );
    const out = await createSync({ db, config, fetchFn, storage }).pull('2026-08');
    expect(out.ok).toBe(true);
    expect(out.transactions).toHaveLength(1);
  });
});

describe('parseImage', () => {
  it('gửi ảnh và trả về kết quả đọc được', async () => {
    const result = { date: '2026-08-10', amount: 45000, type: 'Chi', method: 'Apple Pay', category: 'Ăn uống', note: 'cà phê' };
    const fetchFn = vi.fn(() => okResponse({ ok: true, result }));

    const out = await createSync({ db, config, fetchFn }).parseImage('base64data', 'image/jpeg');

    expect(out).toEqual({ ok: true, result });
  });

  it('gửi Content-Type text/plain và action parse_image', async () => {
    const fetchFn = vi.fn(() => okResponse({ ok: true, result: {} }));

    await createSync({ db, config, fetchFn }).parseImage('base64data', 'image/jpeg');

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://example.test/exec');
    expect(init.headers['Content-Type']).toBe('text/plain;charset=utf-8');
    const sent = JSON.parse(init.body);
    expect(sent.action).toBe('parse_image');
    expect(sent.image).toBe('base64data');
    expect(sent.mimeType).toBe('image/jpeg');
    expect(sent.secret).toBe('s3cret');
  });

  it('trả về lỗi khi chưa cấu hình', async () => {
    const fetchFn = vi.fn();
    const emptyConfig = { get: () => null };
    const out = await createSync({ db, config: emptyConfig, fetchFn }).parseImage('x', 'image/jpeg');
    expect(fetchFn).not.toHaveBeenCalled();
    expect(out).toEqual({ ok: false, error: 'not_configured' });
  });

  it('trả về lỗi server nguyên văn (vd: gemini_not_configured)', async () => {
    const fetchFn = vi.fn(() => okResponse({ ok: false, error: 'gemini_not_configured' }));
    const out = await createSync({ db, config, fetchFn }).parseImage('x', 'image/jpeg');
    expect(out).toEqual({ ok: false, error: 'gemini_not_configured' });
  });

  it('trả về lỗi mạng thay vì ném lỗi', async () => {
    const fetchFn = vi.fn(() => Promise.reject(new Error('offline')));
    const out = await createSync({ db, config, fetchFn }).parseImage('x', 'image/jpeg');
    expect(out).toEqual({ ok: false, error: 'network' });
  });

  it('gửi kèm signal để không treo vô hạn', async () => {
    const fetchFn = vi.fn(() => okResponse({ ok: true, result: {} }));
    await createSync({ db, config, fetchFn }).parseImage('x', 'image/jpeg');
    const [, init] = fetchFn.mock.calls[0];
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
});

describe('hết giờ chờ mạng', () => {
  it('push gửi kèm signal để không treo vô hạn', async () => {
    await db.add(record());
    const fetchFn = vi.fn(() => okResponse({ ok: true, saved: [], skipped: [] }));

    await createSync({ db, config, fetchFn }).push();

    const [, init] = fetchFn.mock.calls[0];
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('pull gửi kèm signal để không treo vô hạn', async () => {
    const fetchFn = vi.fn(() => okResponse({ ok: true, transactions: [], categories: [] }));

    await createSync({ db, config, fetchFn, storage: memoryStorage() }).pull('2026-08');

    const [, init] = fetchFn.mock.calls[0];
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('push không đụng tới storage', async () => {
    await db.add(record());
    const storage = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    };
    const fetchFn = vi.fn(() => okResponse({ ok: true, saved: [], skipped: [] }));

    await createSync({ db, config, fetchFn, storage }).push();

    expect(storage.getItem).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});
