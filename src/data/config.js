const KEY = 'chitieu.config';

export function createConfig(storage) {
  function read() {
    try {
      const raw = storage.getItem(KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.url || !parsed.secret) return null;
      return { url: parsed.url, secret: parsed.secret };
    } catch {
      return null;
    }
  }

  return {
    get: read,

    set({ url, secret }) {
      if (typeof url !== 'string' || !url.trim()) throw new Error('Thiếu url web app');
      if (typeof secret !== 'string' || !secret.trim()) throw new Error('Thiếu secret');
      storage.setItem(KEY, JSON.stringify({ url: url.trim(), secret: secret.trim() }));
    },

    clear() {
      storage.removeItem(KEY);
    },

    isConfigured() {
      return read() !== null;
    },
  };
}
