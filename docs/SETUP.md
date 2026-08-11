# Hướng dẫn cài đặt

## 1. Tạo Google Sheet và Apps Script

1. Tạo một Google Sheet mới, đặt tên tuỳ ý.
2. Menu **Tiện ích mở rộng → Apps Script**.
3. Xoá hết nội dung `Code.gs` mặc định, dán toàn bộ nội dung file `apps-script/Code.gs` của repo này vào.
4. Trong editor, chọn hàm `setupSheets` rồi bấm **Chạy**. Cấp quyền khi Google hỏi. Việc này tạo sẵn hai tab `Giao dịch` và `Danh mục`.

## 2. Đặt shared secret

1. Sinh một chuỗi ngẫu nhiên. Trên máy chạy lệnh sau:

```bash
openssl rand -hex 24
```

2. Trong Apps Script editor: biểu tượng bánh răng (**Cài đặt dự án**) → **Thuộc tính tập lệnh** → **Thêm thuộc tính tập lệnh**.
3. Tên: `SHARED_SECRET`. Giá trị: chuỗi vừa sinh. Lưu lại.

## 3. Publish web app

1. Nút **Triển khai → Bản triển khai mới**.
2. Loại: **Ứng dụng web**.
3. **Thực thi với tư cách:** Tôi.
4. **Ai có quyền truy cập:** Bất kỳ ai.
5. Bấm **Triển khai**, copy **URL ứng dụng web** (kết thúc bằng `/exec`).

Mục 4 nghe đáng lo nhưng bắt buộc phải chọn vậy thì trình duyệt mới gọi được. Việc kiểm soát truy cập do `SHARED_SECRET` đảm nhiệm.

## 4. Cấu hình app

Mở PWA lần đầu, dán vào hai giá trị: URL ứng dụng web và `SHARED_SECRET`. Lưu trong trình duyệt, chỉ nhập một lần.

## 5. Cài vào màn hình chính

- **iPhone:** mở bằng Safari → nút Chia sẻ → Thêm vào Màn hình chính.
- **Android:** mở bằng Chrome → menu → Cài đặt ứng dụng.

## Bật fallback Gemini (tuỳ chọn)

Thêm một Thuộc tính tập lệnh nữa tên `GEMINI_API_KEY`, lấy key miễn phí tại https://aistudio.google.com. Không có key thì app vẫn chạy bình thường, chỉ là câu lạ sẽ rơi vào danh mục "Khác".
