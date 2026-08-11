const MAX_DIM = 1280;
const JPEG_QUALITY = 0.75;

// Nén/thu nhỏ ảnh trên máy trước khi gửi: ảnh chụp màn hình điện thoại
// thường 1-3MB, gửi thẳng vừa chậm trên mạng di động vừa tốn token ảnh
// của Gemini. Chạy bằng canvas/Image — chỉ có trên trình duyệt, không
// test bằng vitest (environment: 'node'), giống các file ui/* khác.
export function readImageAsBase64(file, { maxDim = MAX_DIM, quality = JPEG_QUALITY } = {}) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);

      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      resolve({ base64, mimeType: 'image/jpeg' });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image_decode_failed'));
    };
    img.src = url;
  });
}
