export function normalize(s) {
  if (!s) return '';
  return s
    .toLowerCase()
    .normalize('NFD')
    // Bỏ dấu thanh và dấu phụ. Riêng "đ" không phân rã được bằng NFD
    // nên phải thay tay ở bước sau.
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}
