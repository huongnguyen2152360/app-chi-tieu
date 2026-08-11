import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createDb } from '../../src/data/db.js';

let db;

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

beforeEach(async () => {
  // Mỗi test một IndexedDB sạch.
  db = createDb(new IDBFactory());
  await db.ready;
});

describe('createDb', () => {
  it('thêm rồi đọc lại được giao dịch', async () => {
    const r = record();
    await db.add(r);
    const all = await db.all();
    expect(all).toHaveLength(1);
    expect(all[0].note).toBe('cà phê');
  });

  it('giao dịch mới mặc định là chưa đồng bộ', async () => {
    await db.add(record());
    expect(await db.pending()).toHaveLength(1);
  });

  it('markSynced gỡ giao dịch khỏi hàng đợi', async () => {
    const r = record();
    await db.add(r);
    await db.markSynced([r.id]);
    expect(await db.pending()).toHaveLength(0);
    expect(await db.all()).toHaveLength(1);
  });

  it('thêm cùng một id hai lần không tạo bản ghi trùng', async () => {
    const r = record();
    await db.add(r);
    await db.add(r);
    expect(await db.all()).toHaveLength(1);
  });

  it('byMonth chỉ trả về giao dịch của tháng đó', async () => {
    await db.add(record({ month: '2026-08', date: '2026-08-07' }));
    await db.add(record({ month: '2026-07', date: '2026-07-20' }));
    const august = await db.byMonth('2026-08');
    expect(august).toHaveLength(1);
    expect(august[0].date).toBe('2026-08-07');
  });

  it('pending trả về theo thứ tự thêm vào', async () => {
    const a = record({ note: 'đầu tiên' });
    const b = record({ note: 'thứ hai' });
    await db.add(a);
    await db.add(b);
    const queue = await db.pending();
    expect(queue.map((r) => r.note)).toEqual(['đầu tiên', 'thứ hai']);
  });

  it('clear xoá sạch', async () => {
    await db.add(record());
    await db.clear();
    expect(await db.all()).toHaveLength(0);
  });

  it('seq không trùng sau khi tải lại app (createDb mới trên cùng factory)', async () => {
    const factory = new IDBFactory();

    const db1 = createDb(factory);
    await db1.ready;
    await db1.add(record({ note: 'phiên 1' }));

    // Giả lập tải lại trang: một createDb() mới, cùng dữ liệu bên dưới.
    const db2 = createDb(factory);
    await db2.ready;
    await db2.add(record({ note: 'phiên 2' }));

    const queue = await db2.pending();
    expect(queue.map((r) => r.note)).toEqual(['phiên 1', 'phiên 2']);
  });

  it('markSynced chỉ đổi trạng thái synced, giữ nguyên các trường khác', async () => {
    const r = record({ note: 'giữ nguyên', amount: 99000 });
    await db.add(r);
    await db.markSynced([r.id]);
    const [saved] = await db.all();
    expect(saved.note).toBe('giữ nguyên');
    expect(saved.amount).toBe(99000);
    expect(saved.synced).toBe(true);
  });
});
