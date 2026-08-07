# Thiết kế: App quản lý chi tiêu cá nhân (PWA + Google Sheets)

Ngày: 2026-08-07

## Mục tiêu

Một app quản lý chi tiêu cá nhân tương tự Rolly, nhưng cài được vào điện thoại mà không qua App Store. Trọng tâm: nhập một khoản chi trong dưới 5 giây, ngay tại thời điểm vừa tiêu tiền.

### Ràng buộc đã chốt

| Câu hỏi | Quyết định |
|---|---|
| Dùng ở đâu | Điện thoại, ngay lúc vừa tiêu tiền |
| Cách nhập | Gõ câu tự nhiên tiếng Việt (`cà phê 45k`) |
| Kho dữ liệu | Google Sheets |
| Hình thức | PWA cài vào màn hình chính (không phải Chrome extension, không phải app store) |
| AI | Rule-based là chính; Gemini free tier làm fallback tuỳ chọn; phân tích sâu dùng claude.ai/Claude Code |

### Hai điều đã làm rõ trong quá trình bàn

1. **PWA cài được vào điện thoại** qua Safari/Chrome — icon riêng, toàn màn hình, chạy offline. Không cần App Store.
2. **Gói Claude Pro/Max và Gemini Plus đều không cấp quyền gọi API** cho app tự viết. Đó là sản phẩm tách biệt. Vì vậy thiết kế này không phụ thuộc vào API trả tiền nào cả.

### Thế nào là thành công

- Nhập một khoản quen thuộc trong dưới 5 giây, không cần mạng.
- Sau 2 tuần dùng, parser đoán đúng danh mục ≥ 90% số lần nhập.
- Mở app lên là biết ngay tháng này tiêu bao nhiêu và có đang vượt kế hoạch không.
- Không có API key bắt buộc nào để app chạy được.

## Kiến trúc

```
┌─────────────────────────┐
│  PWA (điện thoại)       │   HTML/CSS/JS thuần, host trên GitHub Pages
│  · ô nhập + parser      │   Cài vào màn hình chính qua Safari/Chrome
│  · biểu đồ              │
│  · hàng đợi offline     │
└───────────┬─────────────┘
            │ HTTPS POST (1 URL duy nhất + shared secret)
┌───────────▼─────────────┐
│  Google Apps Script     │   Web app gắn với Sheet, chạy dưới quyền chủ sheet
│  · doPost → ghi 1 dòng  │
│  · doGet  → trả dữ liệu │
│  · (tuỳ chọn) gọi Gemini│
└───────────┬─────────────┘
            │
┌───────────▼─────────────┐
│  Google Sheet           │   Kho dữ liệu thật
└─────────────────────────┘
```

### Vì sao có Apps Script ở giữa

Gọi thẳng Google Sheets API từ trình duyệt buộc phải làm OAuth phía client: access token hết hạn sau 1 giờ, mỗi lần hết hạn lại bật popup xin quyền. Trên điện thoại việc này đủ khó chịu để người dùng bỏ app.

Apps Script publish dạng web app *execute as me* thì không có OAuth phía client: PWA chỉ biết một URL, script tự ghi vào Sheet bằng quyền của chủ sheet. Đăng nhập một lần lúc deploy, sau đó không phải đăng nhập lại.

Lợi ích phụ: khi bật fallback Gemini, API key nằm trong Script Properties của Apps Script chứ không nằm trong trình duyệt.

**Đánh đổi:** URL web app ai có cũng gọi được. Xử lý bằng một shared secret gửi kèm mỗi request; script từ chối nếu sai. Mức bảo mật này chấp nhận được cho app cá nhân — dữ liệu không nhạy cảm, và URL không được công bố ở đâu.

**Cấu hình lần đầu:** mở app lần đầu hiện một màn hình nhập hai giá trị — URL web app và shared secret. Cả hai lưu trong localStorage của trình duyệt, nhập một lần rồi thôi. Không có giá trị nào được nhúng cứng trong mã nguồn, nên repo public cũng an toàn.

### Các thành phần và ranh giới

| Thành phần | Trách nhiệm | Phụ thuộc |
|---|---|---|
| `parser.js` | Chuỗi tiếng Việt → `{loại, danhMục, sốTiền, ghiChú, độTinCậy}` | Bảng danh mục (dữ liệu thuần). Không biết gì về mạng, DOM, Sheet. |
| `store.js` | Ghi/đọc IndexedDB, quản lý hàng đợi đồng bộ | Không biết gì về UI |
| `sync.js` | Đẩy hàng đợi lên Apps Script, kéo dữ liệu về | `store.js` |
| `ui/input.js` | Màn nhập, xem trước, sửa danh mục | `parser.js`, `store.js` |
| `ui/dashboard.js` | Màn xem, biểu đồ | `store.js` |
| `Code.gs` | Apps Script: xác thực, ghi dòng, trả dữ liệu, gọi Gemini | Sheet |

`parser.js` là hàm thuần, không có tác dụng phụ — đây là phần đáng viết test nhất và cũng dễ test nhất.

## Luồng nhập liệu

Mở app → con trỏ nằm sẵn trong ô nhập, bàn phím bật lên. Gõ `cà phê 45k` → Enter.

Trong lúc gõ, một dòng xem trước cập nhật theo từng ký tự:

```
☕ Ăn uống · 45.000đ · "cà phê"
```

Danh mục là nút bấm được. Sai thì chạm để đổi.

### Parser học từ khoá khi người dùng sửa

Mỗi lần người dùng sửa danh mục, app trích từ khoá chính trong câu và ghi vào một bảng học nằm ở localStorage: `{"trà sữa": "Ăn uống"}`. Lần sau gặp từ khoá đó thì dùng bảng học trước, bảng mặc định sau.

Đây là cách cá nhân hoá parser mà không cần AI, và là lý do chính khiến app dùng được lâu dài mà không phát sinh chi phí.

### Ba việc parser phải làm

| Việc | Cách làm | Ví dụ |
|---|---|---|
| Số tiền | Regex hiểu kiểu viết tiếng Việt | `45k` → 45.000 · `1tr2` → 1.200.000 · `250.000` → 250.000 · `45` → 45.000 |
| Danh mục | Bảng từ khoá, bỏ dấu trước khi so khớp để `ca phe` cũng khớp `cà phê` | `cà phê\|trà sữa\|ăn\|cơm` → Ăn uống |
| Thu hay chi | Từ khoá thu nhập; mặc định là chi | `lương\|thưởng\|nhận\|bán` → Thu |

Phần văn bản còn lại sau khi bóc số tiền trở thành ghi chú.

**Quy tắc số trần (không có `k`/`tr`):** số ≤ 3 chữ số được nhân 1.000 (`45` → 45.000), số ≥ 4 chữ số giữ nguyên (`250000` → 250.000). Đây là thói quen viết phổ biến trong tiếng Việt. Đặt thành tuỳ chọn tắt được.

**Khi không khớp danh mục nào:** xếp vào "Khác", đánh dấu `độTinCậy = thấp`. Đây là điểm móc cho fallback Gemini.

## Cấu trúc dữ liệu trên Sheet

### Tab `Giao dịch`

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Thời điểm | datetime | Lúc ghi nhận |
| Ngày | date | Tách riêng để pivot theo ngày dễ |
| Loại | `Chi` \| `Thu` | |
| Danh mục | text | |
| Số tiền | number | Đơn vị đồng, không định dạng |
| Ghi chú | text | |
| Nguồn | `rule` \| `ai` \| `sửa tay` | Để đo độ chính xác parser |
| Câu gốc | text | Nguyên văn người dùng gõ |

**`Câu gốc` là cột quan trọng nhất mà đa số app bỏ qua.** Giữ nguyên văn cho phép: (a) truy ra parser sai ở đâu, (b) cải thiện bảng từ khoá dựa trên dữ liệu thật, (c) khi đưa cho AI phân tích thì nó đọc được ngữ cảnh chứ không chỉ con số.

### Tab `Danh mục`

| Cột | Ghi chú |
|---|---|
| Tên | |
| Từ khoá | Ngăn cách bằng dấu phẩy |
| Icon | Emoji |
| Ngân sách tháng | Để trống nếu không đặt |

Sửa trực tiếp trên Sheet, app đọc theo. Thêm danh mục = thêm dòng, không phải sửa code.

### Tab `Tổng hợp`

Vài công thức Sheets sẵn: tổng theo tháng, tổng theo danh mục. Để mở Sheet trên máy tính là thấy số liệu ngay mà không cần qua app.

## Màn hình và biểu đồ

Hai màn hình, vuốt ngang qua lại: **Nhập** và **Xem**.

Màn Xem, từ trên xuống:

### Số lớn dẫn đầu

Tổng chi tháng này, cỡ chữ ≥ 48px. Bên dưới một dòng nhỏ: so với tháng trước (`↑ 12%`) và số còn lại trong ngân sách.

Đây là con số người dùng mở app ra để xem, nên nó là một *hero figure*, không phải biểu đồ — biểu đồ một cột thì vô nghĩa.

### Chi theo danh mục — thanh ngang

```
Ăn uống      ████████████████████  2.450.000
Di chuyển    ████████              980.000
Mua sắm      █████                 620.000
Hoá đơn      ███                   410.000
```

**Không dùng biểu đồ tròn.** Câu hỏi người đọc đang hỏi là "tôi tiêu nhiều nhất vào đâu, hơn cái thứ hai bao nhiêu" — mắt người so sánh độ dài chính xác, so sánh diện tích các múi thì kém. Thanh ngang cũng hợp màn hình dọc: tên danh mục đọc thẳng bên trái, không cần xoay chữ.

**Dùng một màu (sequential), đậm nhạt theo giá trị**, không phải mỗi danh mục một màu. Ở đây thứ tự lớn-nhỏ mới là nội dung, không phải danh tính từng danh mục. Việc này cũng tránh luôn bài toán chọn 8 màu phân biệt được với người mù màu.

Sắp xếp giảm dần. Quá 8 danh mục thì gộp phần đuôi thành "Khác".

### Tiến độ ngân sách — meter

Mỗi danh mục có đặt ngân sách thì hiện một thanh tiến độ kèm số tuyệt đối. Vượt ngưỡng thì đổi sang màu cảnh báo **kèm nhãn chữ** — không bao giờ chỉ dựa vào màu.

### Nhịp chi tiêu — đường

Đường chi tích luỹ từ đầu tháng, vẽ cùng một đường thẳng "nếu tiêu đều theo ngân sách". Nằm trên đường kia nghĩa là đang tiêu nhanh hơn kế hoạch.

Cả hai đường cùng đơn vị (đồng) nên dùng **một trục y duy nhất**. Không bao giờ dùng biểu đồ hai trục.

Biểu đồ này trả lời câu hỏi thật sự quan trọng — *còn 10 ngày nữa hết tháng, tôi có ổn không* — mà biểu đồ cột từng ngày không trả lời được.

### Tương tác

Chạm vào thanh hoặc điểm bất kỳ hiện chi tiết (danh mục, số tiền, số giao dịch). Trên điện thoại là chạm, không phải hover. Vùng chạm rộng hơn nét vẽ.

### Yêu cầu chung cho mọi biểu đồ

- Nét vẽ mảnh, lưới và trục nhạt hơn dữ liệu.
- Bo góc 4px ở đầu thanh, neo vào đường gốc.
- Khoảng hở 2px giữa các mảng màu liền nhau.
- Không dán số lên mọi điểm — chỉ nhãn có chọn lọc.
- Có chế độ tối, chọn màu riêng cho nền tối chứ không đảo tự động.
- Có chế độ xem dạng bảng.
- Chạy validator màu trước khi chốt bảng màu.

## Ba tầng AI

| Tầng | Chạy khi nào | Dùng gì | Chi phí |
|---|---|---|---|
| Rule | Mọi lần nhập | JS chạy trong máy | 0đ, 0ms |
| Gemini fallback | Rule không đoán ra danh mục | Gọi qua Apps Script, key trong Script Properties | Free tier |
| Phân tích | Người dùng chủ động, cuối tuần/tháng | claude.ai hoặc Claude Code đọc Sheet | Subscription sẵn có |

**Tầng 2 mặc định tắt.** App chạy đủ tốt không cần nó. Bật bằng cách đặt Script Property `GEMINI_API_KEY`; không có key thì Apps Script bỏ qua bước này và trả về "Khác".

**Tầng 3 không cần code gì.** Dữ liệu đã nằm trên Sheet; người dùng hỏi trực tiếp "tháng này có khoản nào bất thường không", "so với 3 tháng trước tôi tiêu khác chỗ nào". Loại phân tích này cần đọc hiểu ngữ cảnh, và mỗi tháng chỉ dùng vài lần — không đáng để dựng hạ tầng riêng.

## Offline và đồng bộ

Gõ xong là hiện ngay trên màn hình và ghi vào IndexedDB — **không chờ mạng**. Một hàng đợi ngầm đẩy lên Apps Script khi có kết nối, với chỉ báo nhỏ "đang đồng bộ / đã đồng bộ".

Mỗi giao dịch mang một `id` sinh phía client. Apps Script bỏ qua `id` đã tồn tại, nên thử lại nhiều lần cũng không tạo dòng trùng.

Service worker cache toàn bộ app shell, nên mở lần thứ hai trở đi là bật tức thì.

Dữ liệu đọc (tháng hiện tại) cache trong IndexedDB, làm mới khi mở app và khi đồng bộ xong.

## Xử lý lỗi

| Tình huống | Hành vi |
|---|---|
| Không có mạng lúc nhập | Ghi local, xếp hàng đợi, hiện chỉ báo. Không báo lỗi. |
| Apps Script trả lỗi | Giữ trong hàng đợi, thử lại theo backoff. Sau 3 lần hiện cảnh báo. |
| Sai shared secret | Hiện màn hình cấu hình lại, không xoá hàng đợi. |
| Parser không ra số tiền | Không cho lưu, gợi ý "cần có số tiền, ví dụ: cà phê 45k". |
| Parser không ra danh mục | Lưu vào "Khác", đánh dấu để xem lại. Không chặn. |
| Gemini fallback lỗi/hết quota | Im lặng bỏ qua, dùng kết quả rule. Không bao giờ chặn việc lưu. |

Nguyên tắc: **không bao giờ để lỗi mạng hay lỗi AI chặn việc ghi nhận một khoản chi.**

## Kiểm thử

| Phần | Cách test |
|---|---|
| `parser.js` | Unit test với bộ câu tiếng Việt thật, gồm cả trường hợp biên (`1tr2`, `250.000`, số trần, câu không có số) |
| Bảng học từ khoá | Test: sửa danh mục → lần sau đoán đúng |
| Hàng đợi đồng bộ | Test: nhập offline → online → đúng số dòng, không trùng khi thử lại |
| `Code.gs` | Test thủ công qua Apps Script editor: sai secret, id trùng, thiếu trường |
| Biểu đồ | Chạy validator bảng màu; xem thật trên màn hình điện thoại để bắt lỗi chồng chữ, tràn khung |

Bộ test parser là phần đáng đầu tư nhất — nó là nơi phần lớn lỗi sẽ nằm, và nó test được hoàn toàn không cần mạng hay trình duyệt.

## Ngoài phạm vi

Những thứ cố ý **không** làm ở phiên bản đầu:

- Nhập bằng giọng nói, chụp hoá đơn.
- Nhiều loại tiền tệ.
- Ví chung / chia sẻ với người khác.
- Giao dịch định kỳ tự động.
- Đồng bộ ngân hàng.
- Tài khoản người dùng (app này một người dùng, một Sheet).

Có thể thêm sau; đưa vào bây giờ sẽ làm hỏng mục tiêu "nhập trong 5 giây".
