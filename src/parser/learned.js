import { normalize, tokenize, containsSyllables } from './normalize.js';

const KEY = 'chitieu.learned';
const MIN_KEYWORD_LENGTH = 2;

export function createLearnedStore(storage) {
  let map = {};
  try {
    map = JSON.parse(storage.getItem(KEY) || '{}');
    if (typeof map !== 'object' || map === null) map = {};
  } catch {
    // Dữ liệu hỏng thì coi như chưa học gì — không được để vỡ app.
    map = {};
  }

  function persist() {
    storage.setItem(KEY, JSON.stringify(map));
  }

  return {
    lookup(text) {
      const hayTokens = tokenize(text);
      if (hayTokens.length === 0) return null;

      let best = null;
      let bestTokens = null;
      for (const key of Object.keys(map)) {
        const keyTokens = tokenize(key);
        if (keyTokens.length === 0) continue;
        if (!containsSyllables(hayTokens, keyTokens)) continue;
        // Từ khoá dài hơn (nhiều âm tiết hơn, rồi nhiều ký tự hơn) thắng —
        // cùng thứ tự ưu tiên với categories.js.
        if (
          !best ||
          keyTokens.length > bestTokens.length ||
          (keyTokens.length === bestTokens.length && key.length > best.length)
        ) {
          best = key;
          bestTokens = keyTokens;
        }
      }
      return best ? map[best] : null;
    },

    learn(note, categoryName) {
      const key = normalize(note);
      if (key.length < MIN_KEYWORD_LENGTH) return;
      map[key] = categoryName;
      persist();
    },

    all() {
      return { ...map };
    },
  };
}
