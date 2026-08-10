import { normalize } from './normalize.js';

export const DEFAULT_CATEGORIES = [
  {
    name: 'Ăn uống',
    icon: '🍜',
    keywords: [
      'ăn sáng', 'ăn trưa', 'ăn tối', 'ăn vặt', 'ăn',
      'cơm', 'phở', 'bún', 'bánh mì', 'bánh',
      'cà phê', 'cafe', 'trà sữa', 'trà', 'sinh tố',
      'nhậu', 'bia',
    ],
  },
  {
    name: 'Di chuyển',
    icon: '🛵',
    keywords: ['grab', 'taxi', 'xe ôm', 'xăng', 'gửi xe', 'vé xe', 'vé máy bay', 'bus'],
  },
  {
    name: 'Mua sắm',
    icon: '🛍️',
    keywords: ['mua', 'quần', 'áo', 'giày', 'sách', 'shopee', 'lazada', 'tiki', 'mỹ phẩm'],
  },
  {
    name: 'Hoá đơn',
    icon: '🧾',
    keywords: ['tiền điện', 'tiền nước', 'internet', 'wifi', 'thuê nhà', 'tiền trọ', 'cước'],
  },
  {
    name: 'Sức khoẻ',
    icon: '💊',
    keywords: ['thuốc', 'khám', 'bệnh viện', 'nha khoa', 'phòng gym', 'gym'],
  },
  {
    name: 'Giải trí',
    icon: '🎬',
    keywords: ['phim', 'rạp', 'game', 'netflix', 'spotify', 'du lịch'],
  },
  { name: 'Khác', icon: '📦', keywords: [] },
];

export const INCOME_KEYWORDS = ['lương', 'thưởng', 'nhận', 'bán', 'hoàn tiền', 'lãi'];

// Dựng sẵn danh sách phẳng đã chuẩn hoá thành các token (âm tiết),
// sắp theo số âm tiết (nhiều hơn = cụ thể hơn), rồi độ dài để
// từ khoá cụ thể hơn ("trà sữa") luôn được thử trước từ khoá chung ("trà").
function buildIndex(categories) {
  const entries = [];
  for (const cat of categories) {
    for (const kw of cat.keywords) {
      const tokens = normalize(kw).split(' ').filter(Boolean);
      if (tokens.length === 0) continue;
      entries.push({ tokens, name: cat.name, icon: cat.icon });
    }
  }
  // Nhiều âm tiết hơn = cụ thể hơn, thử trước. Cùng số âm tiết thì từ dài hơn thắng.
  return entries.sort(
    (a, b) => b.tokens.length - a.tokens.length || b.tokens.join(' ').length - a.tokens.join(' ').length
  );
}

// Kiểm tra xem hayTokens có chứa toàn bộ keyTokens liên tiếp không.
function containsSyllables(hayTokens, keyTokens) {
  for (let i = 0; i + keyTokens.length <= hayTokens.length; i++) {
    let hit = true;
    for (let j = 0; j < keyTokens.length; j++) {
      if (hayTokens[i + j] !== keyTokens[j]) { hit = false; break; }
    }
    if (hit) return true;
  }
  return false;
}

export function matchCategory(text, categories = DEFAULT_CATEGORIES) {
  const hayTokens = normalize(text).split(' ').filter(Boolean);
  if (hayTokens.length === 0) return null;

  const index = buildIndex(categories);
  for (const entry of index) {
    if (containsSyllables(hayTokens, entry.tokens)) {
      return { name: entry.name, icon: entry.icon };
    }
  }
  return null;
}

// Xây dựng index của các từ khoá thu nhập một lần.
const INCOME_INDEX = INCOME_KEYWORDS.map((kw) => normalize(kw).split(' ').filter(Boolean));

export function isIncome(text) {
  const hayTokens = normalize(text).split(' ').filter(Boolean);
  if (hayTokens.length === 0) return false;
  return INCOME_INDEX.some((keyTokens) => containsSyllables(hayTokens, keyTokens));
}
