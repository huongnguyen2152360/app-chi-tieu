// Mạng chậm/treo không được giữ giao diện lại — 5s rồi bỏ, hàng đợi vẫn còn
// nên lần sau thử lại là xong.
const TIMEOUT_MS = 5000;

const CACHE_PREFIX = 'chitieu.cache.';

function timeoutSignal() {
  // AbortSignal.timeout không có trên Safari cũ; thiếu nó thì chỉ mất phần
  // giới hạn thời gian, không được làm hỏng cả lần gọi.
  return typeof AbortSignal !== 'undefined' && AbortSignal.timeout
    ? AbortSignal.timeout(TIMEOUT_MS)
    : undefined;
}

export function createSync({ db, config, fetchFn = globalThis.fetch, storage = globalThis.localStorage }) {
  // Cache chỉ để đọc khi offline — hỏng, đầy hay bị chặn (Safari private mode)
  // đều phải im lặng bỏ qua, không bao giờ làm vỡ pull().
  function readCache(month) {
    try {
      const raw = storage.getItem(CACHE_PREFIX + month);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.transactions) || !Array.isArray(parsed.categories)) {
        return null;
      }
      return { transactions: parsed.transactions, categories: parsed.categories };
    } catch {
      return null;
    }
  }

  function writeCache(month, data) {
    try {
      storage.setItem(CACHE_PREFIX + month, JSON.stringify(data));
    } catch {
      // Không còn chỗ trống hoặc storage bị chặn — bỏ qua.
    }
  }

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
          // Hết giờ thì fetch reject bằng AbortError, rơi vào catch sẵn có.
          signal: timeoutSignal(),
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

    async parseImage(base64, mimeType) {
      const cfg = config.get();
      if (!cfg) return { ok: false, error: 'not_configured' };

      try {
        const res = await fetchFn(cfg.url, {
          method: 'POST',
          // Cùng lý do với push(): text/plain để tránh preflight OPTIONS mà
          // Apps Script không xử lý.
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ secret: cfg.secret, action: 'parse_image', image: base64, mimeType }),
          redirect: 'follow',
          signal: timeoutSignal(),
        });
        const body = await res.json();
        if (!body.ok) return { ok: false, error: body.error || 'server' };
        return { ok: true, result: body.result };
      } catch {
        return { ok: false, error: 'network' };
      }
    },

    async pull(month) {
      const cfg = config.get();
      if (!cfg) return { transactions: [], categories: [], ok: false };

      // Kéo hụt thì trả bản cache lần trước (nếu có) và coi như thành công:
      // offline vẫn thấy dữ liệu từ thiết bị khác, và nhất là vẫn giữ đúng
      // bảng danh mục lấy từ Sheet thay vì tụt về bảng mặc định.
      const fallback = () => {
        const cached = readCache(month);
        return cached ? { ...cached, ok: true } : { transactions: [], categories: [], ok: false };
      };

      const url = `${cfg.url}?secret=${encodeURIComponent(cfg.secret)}&month=${encodeURIComponent(month)}`;
      try {
        const res = await fetchFn(url, { redirect: 'follow', signal: timeoutSignal() });
        const body = await res.json();
        if (!body.ok) return fallback();
        const data = {
          transactions: body.transactions || [],
          categories: body.categories || [],
        };
        writeCache(month, data);
        return { ...data, ok: true };
      } catch {
        return fallback();
      }
    },
  };
}
