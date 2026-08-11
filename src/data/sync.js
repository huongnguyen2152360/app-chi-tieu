export function createSync({ db, config, fetchFn = globalThis.fetch }) {
  return {
    async push() {
      const cfg = config.get();
      if (!cfg) return { pushed: 0, ok: false, error: 'not_configured' };

      // Toàn bộ thân hàm (kể cả các lệnh gọi IndexedDB) nằm trong try/catch:
      // push() không bao giờ được ném lỗi, kể cả khi db.pending()/markSynced()
      // thất bại (quota, transaction bị abort khi đóng tab, Safari private mode...).
      try {
        const queue = await db.pending();
        if (queue.length === 0) return { pushed: 0, ok: true };

        const payload = {
          secret: cfg.secret,
          transactions: queue.map((r) => ({
            id: r.id,
            date: r.date,
            type: r.type,
            category: r.category,
            amount: r.amount,
            note: r.note,
            source: r.source,
            raw: r.raw,
          })),
        };

        const res = await fetchFn(cfg.url, {
          method: 'POST',
          // text/plain là "simple request" nên trình duyệt không gửi preflight.
          // Apps Script không xử lý OPTIONS, dùng application/json sẽ hỏng.
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload),
          redirect: 'follow',
        });
        const body = await res.json();

        if (!body.ok) {
          return { pushed: 0, ok: false, error: body.error || 'server' };
        }

        // Id bị bỏ qua vì trùng cũng coi như đã nằm trên Sheet — gỡ khỏi hàng đợi,
        // nếu không nó sẽ được gửi lại mãi mãi.
        const done = [...(body.saved || []), ...(body.skipped || [])];
        await db.markSynced(done);
        return { pushed: done.length, ok: true };
      } catch {
        return { pushed: 0, ok: false, error: 'network' };
      }
    },

    async pull(month) {
      const cfg = config.get();
      if (!cfg) return { transactions: [], categories: [], ok: false };

      const url = `${cfg.url}?secret=${encodeURIComponent(cfg.secret)}&month=${encodeURIComponent(month)}`;
      try {
        const res = await fetchFn(url, { redirect: 'follow' });
        const body = await res.json();
        if (!body.ok) return { transactions: [], categories: [], ok: false };
        return {
          transactions: body.transactions || [],
          categories: body.categories || [],
          ok: true,
        };
      } catch {
        return { transactions: [], categories: [], ok: false };
      }
    },
  };
}
