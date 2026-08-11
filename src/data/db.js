const DB_NAME = 'chitieu';
const DB_VERSION = 1;
const STORE = 'transactions';

function promisify(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function createDb(idbFactory = globalThis.indexedDB) {
  const open = idbFactory.open(DB_NAME, DB_VERSION);

  open.onupgradeneeded = () => {
    const db = open.result;
    if (!db.objectStoreNames.contains(STORE)) {
      const store = db.createObjectStore(STORE, { keyPath: 'id' });
      store.createIndex('month', 'month', { unique: false });
      // seq cho phép đọc hàng đợi đúng thứ tự thêm vào.
      store.createIndex('seq', 'seq', { unique: false });
    }
  };

  let seqCounter = 0;

  // Sau khi mở xong, đọc seq lớn nhất đã có trong kho — nếu không, mỗi lần
  // tải lại trang seqCounter lại về 0 và trùng với seq của các giao dịch
  // pending từ phiên trước, làm sai thứ tự hàng đợi.
  const ready = promisify(open).then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly');
        const index = tx.objectStore(STORE).index('seq');
        const req = index.openCursor(null, 'prev');
        req.onsuccess = () => {
          const cursor = req.result;
          seqCounter = cursor ? cursor.value.seq : 0;
          resolve(db);
        };
        req.onerror = () => reject(req.error);
      })
  );

  async function withStore(mode, fn) {
    const db = await ready;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const store = tx.objectStore(STORE);
      let result;
      try {
        result = fn(store);
      } catch (err) {
        reject(err);
        return;
      }
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  return {
    ready,

    async add(record) {
      await ready; // đảm bảo seqCounter đã được nạp trước khi tăng
      seqCounter += 1;
      const row = { synced: false, seq: seqCounter, ...record };
      // put thay vì add: cùng id ghi đè, không ném lỗi, không tạo bản ghi trùng.
      await withStore('readwrite', (store) => store.put(row));
      return row;
    },

    async all() {
      const rows = [];
      await withStore('readonly', (store) => {
        store.openCursor().onsuccess = (e) => {
          const cursor = e.target.result;
          if (cursor) {
            rows.push(cursor.value);
            cursor.continue();
          }
        };
      });
      return rows;
    },

    async pending() {
      const rows = await this.all();
      return rows.filter((r) => !r.synced).sort((a, b) => a.seq - b.seq);
    },

    async byMonth(month) {
      const rows = await this.all();
      return rows.filter((r) => r.month === month);
    },

    async markSynced(ids) {
      const set = new Set(ids);
      await withStore('readwrite', (store) => {
        store.openCursor().onsuccess = (e) => {
          const cursor = e.target.result;
          if (cursor) {
            if (set.has(cursor.value.id)) {
              cursor.update({ ...cursor.value, synced: true });
            }
            cursor.continue();
          }
        };
      });
    },

    async clear() {
      await withStore('readwrite', (store) => store.clear());
    },
  };
}
