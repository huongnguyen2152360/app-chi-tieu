import { parseAmount } from './amount.js';
import { matchCategory, isIncome, DEFAULT_CATEGORIES } from './categories.js';

const FALLBACK = { name: 'Khác', icon: '📦' };

export function parse(text, { categories = DEFAULT_CATEGORIES, learned } = {}) {
  const raw = text ?? '';
  const amountMatch = parseAmount(raw);
  if (!amountMatch) return null;

  const note = (raw.slice(0, amountMatch.start) + ' ' + raw.slice(amountMatch.end))
    .replace(/\s+/g, ' ')
    .trim();

  // Bảng học của người dùng luôn thắng bảng từ khoá mặc định.
  const learnedName = learned ? learned.lookup(note) : null;
  let category = null;
  if (learnedName) {
    const known = categories.find((c) => c.name === learnedName);
    category = { name: learnedName, icon: known?.icon ?? FALLBACK.icon };
  } else {
    category = matchCategory(note, categories);
  }

  return {
    amount: amountMatch.value,
    type: isIncome(note) ? 'Thu' : 'Chi',
    category: (category ?? FALLBACK).name,
    icon: (category ?? FALLBACK).icon,
    note,
    confidence: category ? 'cao' : 'thấp',
    raw,
  };
}
