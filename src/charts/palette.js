// Ramp sequential một màu (xanh dương), nhạt → đậm.
// Dùng cho biểu đồ thanh danh mục: ở đây thứ tự lớn-nhỏ là nội dung,
// không phải danh tính từng danh mục, nên KHÔNG dùng bảng màu categorical.
export const SEQUENTIAL = ['#BFDBFE', '#93C5FD', '#60A5FA', '#3B82F6', '#1D4ED8'];

// Màu trạng thái, chỉ dùng cho ngân sách. Không bao giờ tái sử dụng làm
// màu series, và luôn đi kèm nhãn chữ.
// warning/critical are one step off the brief's literal values (amber-700→
// amber-600, red-700→red-800) — the palette validator FAILs the literal pair
// on CVD/normal-vision separation; these neighboring steps on the same two
// scales clear it (ALL CHECKS PASS, exit 0), leaning on the "always paired
// with a text label" rule above for the residual CVD warn-band overlap.
export const STATUS = {
  ok: '#15803D',
  warning: '#D97706',
  critical: '#991B1B',
};

export const SURFACE = {
  light: '#FFFFFF',
  dark: '#0F172A',
};

export const INK = {
  primary: '#0F172A',
  secondary: '#475569',
  muted: '#94A3B8',
  grid: '#E2E8F0',
};

export function rampColor(value, max) {
  if (!max || max <= 0) return SEQUENTIAL[0];
  const ratio = Math.min(Math.max(value / max, 0), 1);
  const index = Math.round(ratio * (SEQUENTIAL.length - 1));
  return SEQUENTIAL[index];
}
