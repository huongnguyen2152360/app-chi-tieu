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

// Dựng sẵn danh sách phẳng đã chuẩn hoá, sắp giảm dần theo độ dài để
// từ khoá cụ thể hơn ("trà sữa") luôn được thử trước từ khoá chung ("trà").
function buildIndex(categories) {
  const entries = [];
  for (const cat of categories) {
    for (const kw of cat.keywords) {
      entries.push({ key: normalize(kw), name: cat.name, icon: cat.icon });
    }
  }
  return entries.sort((a, b) => b.key.length - a.key.length);
}

let cachedSource = null;
let cachedIndex = null;

export function matchCategory(text, categories = DEFAULT_CATEGORIES) {
  if (categories !== cachedSource) {
    cachedSource = categories;
    cachedIndex = buildIndex(categories);
  }
  const hay = normalize(text);
  if (!hay) return null;
  for (const entry of cachedIndex) {
    if (hay.includes(entry.key)) {
      return { name: entry.name, icon: entry.icon };
    }
  }
  return null;
}

const INCOME_INDEX = INCOME_KEYWORDS.map(normalize);

export function isIncome(text) {
  const hay = normalize(text);
  return INCOME_INDEX.some((kw) => hay.includes(kw));
}
