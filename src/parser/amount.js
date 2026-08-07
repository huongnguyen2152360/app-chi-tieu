// Các matcher xếp theo thứ tự ưu tiên. Matcher đầu tiên khớp sẽ thắng,
// nên "1tr2" phải được thử trước "1" (số trần).
const MATCHERS = [
  // 1tr, 1tr2, 1tr25, 15 triệu, 15 trieu
  {
    re: /(\d+)\s*(?:tr(?!\p{L})|triệu|trieu)\s*(\d+)?/iu,
    value: (m) => {
      const whole = Number(m[1]) * 1_000_000;
      if (!m[2]) return whole;
      // "2" trong "1tr2" là phần mười triệu; "25" là phần trăm triệu.
      const frac = Number(m[2]) * (1_000_000 / 10 ** m[2].length);
      return whole + frac;
    },
  },
  // 45k, 45 K, 45 nghìn, 45 ngàn, 4,5k
  {
    re: /(\d+(?:[.,]\d+)?)\s*(?:k|nghìn|nghin|ngàn|ngan)\b/i,
    value: (m) => Math.round(Number(m[1].replace(',', '.')) * 1000),
  },
  // 250.000 / 250,000 / 1.250.000 — có dấu ngăn cách nhóm ba chữ số
  {
    re: /(\d{1,3}(?:[.,]\d{3})+)/,
    value: (m) => Number(m[1].replace(/[.,]/g, '')),
  },
  // Số trần: ≤ 3 chữ số hiểu là nghìn, ≥ 4 chữ số hiểu là đồng
  {
    re: /(\d+)/,
    value: (m) => (m[1].length <= 3 ? Number(m[1]) * 1000 : Number(m[1])),
  },
];

export function parseAmount(text) {
  if (!text) return null;
  for (const { re, value } of MATCHERS) {
    const m = re.exec(text);
    if (m) {
      return {
        value: Math.round(value(m)),
        start: m.index,
        end: m.index + m[0].length,
      };
    }
  }
  return null;
}
