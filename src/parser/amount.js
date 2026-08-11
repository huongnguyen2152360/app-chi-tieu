// Số viết theo lối ngăn nhóm ba chữ số: "250.000", "1.234". Dùng để phân biệt
// với số thập phân ("4,5") khi cả hai đứng trước cùng một hậu tố.
const GROUPED = /^\d{1,3}(?:[.,]\d{3})+$/;

// Các matcher xếp theo thứ tự ưu tiên. Matcher đầu tiên khớp sẽ thắng,
// nên "1tr2" phải được thử trước "1" (số trần).
const MATCHERS = [
  // 1tr, 1tr2, 1tr25, 1,5tr, 2,5 triệu, 15 triệu, 15 trieu
  {
    re: /(\d+(?:[.,]\d+)?)\s*(?:tr(?!\p{L})|triệu|trieu)\s*(\d+)?/iu,
    value: (m) => {
      if (m[1].includes('.') || m[1].includes(',')) {
        // "1,5tr" / "2.5 triệu" — phẩy/chấm là dấu thập phân ở đây vì đứng
        // ngay trước hậu tố triệu, không phải dấu ngăn nhóm ba chữ số.
        return Math.round(Number(m[1].replace(',', '.')) * 1_000_000);
      }
      const whole = Number(m[1]) * 1_000_000;
      if (!m[2]) return whole;
      // "2" trong "1tr2" là phần mười triệu; "25" là phần trăm triệu.
      const frac = Number(m[2]) * (1_000_000 / 10 ** m[2].length);
      return whole + frac;
    },
  },
  // 45k, 45 K, 45 nghìn, 45 ngàn, 4,5k, 1.234k
  {
    // Hai dạng số, thử dạng ngăn nhóm ba chữ số TRƯỚC: "1.234k" là 1.234
    // nghìn (1.234.000), không phải 234 nghìn. Dạng thập phân chỉ nhận tối đa
    // 2 chữ số sau dấu ("4,5k") nên không nuốt nhầm một nhóm ba chữ số.
    re: /(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d{1,2})?)\s*(?:k|nghìn|nghin|ngàn|ngan)\b/i,
    value: (m) =>
      GROUPED.test(m[1])
        ? Number(m[1].replace(/[.,]/g, '')) * 1000
        : Math.round(Number(m[1].replace(',', '.')) * 1000),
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
