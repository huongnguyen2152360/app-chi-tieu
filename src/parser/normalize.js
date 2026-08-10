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

// Chuẩn hoá rồi tách thành các âm tiết (token). Dùng chung cho mọi nơi
// cần so khớp theo âm tiết thay vì chuỗi con thô.
export function tokenize(s) {
  return normalize(s).split(' ').filter(Boolean);
}

// Kiểm tra xem hayTokens có chứa toàn bộ keyTokens liên tiếp không.
export function containsSyllables(hayTokens, keyTokens) {
  for (let i = 0; i + keyTokens.length <= hayTokens.length; i++) {
    let hit = true;
    for (let j = 0; j < keyTokens.length; j++) {
      if (hayTokens[i + j] !== keyTokens[j]) { hit = false; break; }
    }
    if (hit) return true;
  }
  return false;
}
