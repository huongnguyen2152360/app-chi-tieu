# Chi Tiêu PWA — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Một PWA cài được vào điện thoại, cho phép nhập một khoản chi bằng tiếng Việt tự nhiên trong dưới 5 giây (kể cả khi mất mạng), lưu vào Google Sheet, và hiển thị biểu đồ chi tiêu.

**Architecture:** PWA tĩnh (ES modules, không bundler) gọi một Google Apps Script web app duy nhất; Apps Script ghi vào Google Sheet bằng quyền chủ sheet. Parser tiếng Việt chạy hoàn toàn phía client bằng rule, không gọi AI. Mọi giao dịch ghi vào IndexedDB trước rồi mới đồng bộ ngầm.

**Tech Stack:** Vanilla JavaScript (ES modules), Vitest + fake-indexeddb cho test, SVG viết tay cho biểu đồ (không dùng thư viện chart), Google Apps Script, Google Sheets.

## Global Constraints

- **Không có API key bắt buộc.** App phải chạy đầy đủ khi không cấu hình Gemini.
- **Không hardcode bí mật.** URL web app và shared secret chỉ nằm trong `localStorage`, nhập ở màn hình cấu hình lần đầu. Repo phải an toàn khi để public.
- **Không bao giờ để lỗi mạng hoặc lỗi AI chặn việc ghi nhận một khoản chi.** Ghi local trước, đồng bộ sau.
- **Mỗi giao dịch mang một `id` sinh phía client** (`crypto.randomUUID()`). Apps Script bỏ qua `id` đã tồn tại.
- **Biểu đồ: một trục y duy nhất.** Không bao giờ dùng biểu đồ hai trục.
- **Không dùng biểu đồ tròn** cho phân bổ danh mục — dùng thanh ngang sắp xếp giảm dần.
- **Thanh danh mục dùng một màu (sequential ramp), đậm nhạt theo giá trị** — không phải mỗi danh mục một màu.
- **Trạng thái vượt ngân sách phải có nhãn chữ**, không bao giờ chỉ dựa vào màu.
- **Không dùng thư viện chart.** SVG viết tay, để kiểm soát được nét mảnh, bo góc 4px ở đầu thanh, khoảng hở 2px giữa các mảng.
- **Đơn vị tiền là đồng, số nguyên.** Không dùng số thực cho tiền.
- Node ≥ 20 (cần `crypto.randomUUID` và ESM native).

## File Structure

```
chi-tieu/
├── index.html                  màn hình duy nhất, mount điểm cho app
├── manifest.webmanifest        metadata PWA
├── sw.js                       service worker, cache app shell
├── package.json                chỉ devDependencies (vitest, fake-indexeddb)
├── src/
│   ├── format.js               định dạng tiền VND, ngày, phần trăm
│   ├── parser/
│   │   ├── normalize.js        bỏ dấu, lowercase
│   │   ├── amount.js           bóc số tiền khỏi câu
│   │   ├── categories.js       bảng danh mục mặc định + khớp từ khoá
│   │   ├── learned.js          bảng học từ khoá (localStorage)
│   │   └── parse.js            ghép tất cả → parse()
│   ├── data/
│   │   ├── config.js           URL + secret trong localStorage
│   │   ├── db.js               IndexedDB: đọc/ghi giao dịch
│   │   └── sync.js             đẩy hàng đợi lên Apps Script, kéo về
│   ├── charts/
│   │   ├── palette.js          ramp sequential + màu trạng thái
│   │   ├── bars.js             thanh ngang theo danh mục
│   │   ├── meter.js            tiến độ ngân sách
│   │   └── cumulative.js       đường chi tích luỹ vs đường ngân sách
│   └── ui/
│       ├── app.js              điều hướng 2 màn hình
│       ├── setup.js            màn cấu hình lần đầu
│       ├── input.js            màn nhập + xem trước + sửa danh mục
│       └── dashboard.js        màn xem, lắp các biểu đồ
├── apps-script/
│   └── Code.gs                 web app: xác thực, ghi dòng, trả dữ liệu
├── tests/
│   ├── format.test.js
│   ├── parser/{amount,categories,learned,parse}.test.js
│   ├── data/{config,db,sync}.test.js
│   └── charts/{bars,meter,cumulative}.test.js
└── docs/
    └── SETUP.md                hướng dẫn deploy Sheet + Apps Script + Pages
```

**Nguyên tắc phân chia:** mọi thứ trong `src/parser/` và `src/charts/` là hàm thuần — không chạm DOM, không chạm mạng, không chạm `localStorage` (trừ `learned.js`, nơi truy cập được tiêm vào). Đây là lý do chúng test được dễ và là nơi đáng đầu tư test nhất.

---

### Task 1: Scaffold dự án + định dạng tiền tệ

**Files:**
- Create: `package.json`, `vitest.config.js`, `.gitignore`
- Create: `src/format.js`
- Test: `tests/format.test.js`

**Interfaces:**
- Consumes: (không có — task đầu tiên)
- Produces:
  - `formatVND(amount: number): string` — `45000` → `"45.000đ"`
  - `formatCompact(amount: number): string` — `2450000` → `"2,45tr"`, `45000` → `"45k"`
  - `formatDate(d: Date): string` — → `"2026-08-07"`
  - `monthKey(d: Date): string` — → `"2026-08"`
  - `parseVNDate(s: string): Date`

- [ ] **Step 1: Tạo package.json**

```json
{
  "name": "chi-tieu",
  "version": "0.1.0",
  "type": "module",
  "private": true,
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "serve": "python3 -m http.server 8080"
  },
  "devDependencies": {
    "vitest": "^3.0.0",
    "fake-indexeddb": "^6.0.0"
  }
}
```

- [ ] **Step 2: Tạo vitest.config.js và .gitignore**

`vitest.config.js`:

```js
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
});
```

`.gitignore`:

```
node_modules/
.DS_Store
```

- [ ] **Step 3: Cài dependencies**

Run: `npm install`
Expected: tạo `node_modules/` và `package-lock.json`, không có lỗi.

- [ ] **Step 4: Viết test thất bại cho format.js**

`tests/format.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { formatVND, formatCompact, formatDate, monthKey, parseVNDate } from '../src/format.js';

describe('formatVND', () => {
  it('chèn dấu chấm ngăn cách hàng nghìn', () => {
    expect(formatVND(45000)).toBe('45.000đ');
    expect(formatVND(2450000)).toBe('2.450.000đ');
  });

  it('xử lý số nhỏ và số 0', () => {
    expect(formatVND(0)).toBe('0đ');
    expect(formatVND(500)).toBe('500đ');
  });

  it('giữ dấu âm ở trước', () => {
    expect(formatVND(-45000)).toBe('-45.000đ');
  });
});

describe('formatCompact', () => {
  it('rút gọn hàng nghìn thành k', () => {
    expect(formatCompact(45000)).toBe('45k');
    expect(formatCompact(620000)).toBe('620k');
  });

  it('rút gọn hàng triệu thành tr với một chữ số thập phân', () => {
    expect(formatCompact(2450000)).toBe('2,45tr');
    expect(formatCompact(1000000)).toBe('1tr');
  });

  it('giữ nguyên số dưới 1000', () => {
    expect(formatCompact(500)).toBe('500');
  });
});

describe('formatDate và monthKey', () => {
  it('trả về chuỗi ISO ngày theo giờ địa phương', () => {
    expect(formatDate(new Date(2026, 7, 7))).toBe('2026-08-07');
  });

  it('monthKey cắt còn năm-tháng', () => {
    expect(monthKey(new Date(2026, 7, 7))).toBe('2026-08');
  });
});

describe('parseVNDate', () => {
  it('đọc lại chuỗi do formatDate sinh ra', () => {
    const d = parseVNDate('2026-08-07');
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(7);
    expect(d.getDate()).toBe(7);
  });
});
```

- [ ] **Step 5: Chạy test để xác nhận nó fail**

Run: `npm test`
Expected: FAIL — `Failed to resolve import "../src/format.js"`

- [ ] **Step 6: Viết src/format.js**

```js
const GROUP = /\B(?=(\d{3})+(?!\d))/g;

function groupDigits(n) {
  return String(n).replace(GROUP, '.');
}

export function formatVND(amount) {
  const neg = amount < 0;
  return (neg ? '-' : '') + groupDigits(Math.abs(Math.round(amount))) + 'đ';
}

export function formatCompact(amount) {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000;
    const text = millions.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
    return `${sign}${text}tr`;
  }
  if (abs >= 1000) {
    return `${sign}${Math.round(abs / 1000)}k`;
  }
  return `${sign}${abs}`;
}

function pad(n) {
  return String(n).padStart(2, '0');
}

export function formatDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function monthKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function parseVNDate(s) {
  const [y, m, day] = s.split('-').map(Number);
  return new Date(y, m - 1, day);
}
```

- [ ] **Step 7: Chạy test để xác nhận pass**

Run: `npm test`
Expected: PASS — 8 test.

- [ ] **Step 8: Commit**

```bash
git add package.json package-lock.json vitest.config.js .gitignore src/format.js tests/format.test.js
git commit -m "feat: scaffold project and add VND formatting helpers"
```

---

### Task 2: Parser — bóc số tiền

**Files:**
- Create: `src/parser/amount.js`
- Test: `tests/parser/amount.test.js`

**Interfaces:**
- Consumes: (không có)
- Produces:
  - `parseAmount(text: string): { value: number, start: number, end: number } | null`
    — `value` là số đồng (số nguyên); `start`/`end` là chỉ số ký tự của đoạn khớp trong `text` gốc, để phần gọi bóc ra khỏi ghi chú.

- [ ] **Step 1: Viết test thất bại**

`tests/parser/amount.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { parseAmount } from '../../src/parser/amount.js';

const value = (s) => parseAmount(s)?.value ?? null;

describe('parseAmount — hậu tố k', () => {
  it('45k thành 45.000', () => expect(value('cà phê 45k')).toBe(45000));
  it('chấp nhận khoảng trắng trước k', () => expect(value('cà phê 45 k')).toBe(45000));
  it('chấp nhận chữ hoa', () => expect(value('cà phê 45K')).toBe(45000));
  it('chấp nhận nghìn viết đầy đủ', () => expect(value('45 nghìn')).toBe(45000));
  it('chấp nhận ngàn', () => expect(value('45 ngàn')).toBe(45000));
});

describe('parseAmount — hậu tố triệu', () => {
  it('1tr thành 1.000.000', () => expect(value('lương 1tr')).toBe(1000000));
  it('1tr2 thành 1.200.000', () => expect(value('điện 1tr2')).toBe(1200000));
  it('1tr25 thành 1.250.000', () => expect(value('điện 1tr25')).toBe(1250000));
  it('chấp nhận triệu viết đầy đủ', () => expect(value('lương 15 triệu')).toBe(15000000));
  it('chấp nhận trieu không dấu', () => expect(value('luong 15 trieu')).toBe(15000000));
});

describe('parseAmount — số có dấu ngăn cách', () => {
  it('250.000 thành 250000', () => expect(value('mua sách 250.000')).toBe(250000));
  it('250,000 thành 250000', () => expect(value('mua sách 250,000')).toBe(250000));
  it('1.250.000 thành 1250000', () => expect(value('thuê nhà 1.250.000')).toBe(1250000));
});

describe('parseAmount — số trần', () => {
  it('số từ 3 chữ số trở xuống được nhân 1000', () => {
    expect(value('cà phê 45')).toBe(45000);
    expect(value('ăn trưa 120')).toBe(120000);
  });

  it('số từ 4 chữ số trở lên giữ nguyên', () => {
    expect(value('mua sách 250000')).toBe(250000);
  });
});

describe('parseAmount — không nhầm tr trong từ tiếng Việt', () => {
  it('trà không bị đọc thành triệu', () => expect(value('mua 2 trà sữa 70k')).toBe(70000));
  it('trứng không bị đọc thành triệu', () => expect(value('mua 5 trứng 15k')).toBe(15000));
  it('trái cây không dấu không bị đọc thành triệu', () => expect(value('an 3 trai cay 20k')).toBe(20000));
  it('trọ không bị đọc thành triệu', () => expect(value('45 trọ')).toBe(45000));
  it('triệu viết đầy đủ vẫn nhận đúng', () => expect(value('thuê trọ 3 triệu')).toBe(3000000));
});

describe('parseAmount — không tìm thấy', () => {
  it('trả về null khi không có số', () => expect(parseAmount('cà phê')).toBeNull());
  it('trả về null với chuỗi rỗng', () => expect(parseAmount('')).toBeNull());
});

describe('parseAmount — vị trí khớp', () => {
  it('báo đúng đoạn ký tự đã khớp để bóc khỏi ghi chú', () => {
    const r = parseAmount('cà phê 45k');
    expect('cà phê 45k'.slice(r.start, r.end)).toBe('45k');
  });

  it('khớp được khi số đứng đầu câu', () => {
    const r = parseAmount('35k trà sữa');
    expect(r.value).toBe(35000);
    expect('35k trà sữa'.slice(r.start, r.end)).toBe('35k');
  });
});
```

- [ ] **Step 2: Chạy test để xác nhận fail**

Run: `npx vitest run tests/parser/amount.test.js`
Expected: FAIL — không resolve được `../../src/parser/amount.js`

- [ ] **Step 3: Viết src/parser/amount.js**

```js
// Các matcher xếp theo thứ tự ưu tiên. Matcher đầu tiên khớp sẽ thắng,
// nên "1tr2" phải được thử trước "1" (số trần).
const MATCHERS = [
  // 1tr, 1tr2, 1tr25, 15 triệu, 15 trieu
  // Lookahead bắt buộc: "tr" chỉ là viết tắt của triệu khi phía sau KHÔNG phải
  // chữ cái. Thiếu nó thì "mua 2 trà sữa 70k" đọc thành 2 triệu — trà, trứng,
  // trọ, trái cây đều là từ rất thường gặp trong chính lĩnh vực này.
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
```

- [ ] **Step 4: Chạy test để xác nhận pass**

Run: `npx vitest run tests/parser/amount.test.js`
Expected: PASS — tất cả test.

- [ ] **Step 5: Commit**

```bash
git add src/parser/amount.js tests/parser/amount.test.js
git commit -m "feat(parser): parse Vietnamese money expressions"
```

---

### Task 3: Parser — chuẩn hoá chuỗi và khớp danh mục

**Files:**
- Create: `src/parser/normalize.js`, `src/parser/categories.js`
- Test: `tests/parser/categories.test.js`

**Interfaces:**
- Consumes: (không có)
- Produces:
  - `normalize(s: string): string` — bỏ dấu, `đ`→`d`, lowercase, trim
  - `DEFAULT_CATEGORIES: Array<{ name, icon, keywords: string[] }>`
  - `INCOME_KEYWORDS: string[]`
  - `matchCategory(text: string, categories = DEFAULT_CATEGORIES): { name, icon } | null`
  - `isIncome(text: string): boolean`

- [ ] **Step 1: Viết test thất bại**

`tests/parser/categories.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { normalize } from '../../src/parser/normalize.js';
import { matchCategory, isIncome, DEFAULT_CATEGORIES } from '../../src/parser/categories.js';

describe('normalize', () => {
  it('bỏ dấu tiếng Việt', () => {
    expect(normalize('Cà Phê')).toBe('ca phe');
    expect(normalize('điện thoại')).toBe('dien thoai');
  });

  it('đổi đ thành d', () => {
    expect(normalize('Đồng')).toBe('dong');
  });

  it('cắt khoảng trắng thừa', () => {
    expect(normalize('  ăn trưa  ')).toBe('an trua');
  });
});

describe('matchCategory', () => {
  it('khớp từ khoá có dấu', () => {
    expect(matchCategory('cà phê').name).toBe('Ăn uống');
  });

  it('khớp cả khi người dùng gõ không dấu', () => {
    expect(matchCategory('ca phe').name).toBe('Ăn uống');
  });

  it('khớp từ khoá nằm giữa câu', () => {
    expect(matchCategory('đi grab về nhà').name).toBe('Di chuyển');
  });

  it('ưu tiên từ khoá dài hơn khi có nhiều từ cùng khớp', () => {
    // "trà sữa" thuộc Ăn uống; nếu chỉ khớp "trà" cũng ra Ăn uống,
    // nhưng test này khoá hành vi ưu tiên độ dài cho các trường hợp sau này.
    expect(matchCategory('trà sữa').name).toBe('Ăn uống');
  });

  it('trả về null khi không khớp gì', () => {
    expect(matchCategory('xyzzy')).toBeNull();
  });

  it('nhận bảng danh mục tuỳ biến truyền vào', () => {
    const custom = [{ name: 'Mèo', icon: '🐈', keywords: ['cát vệ sinh', 'pate'] }];
    expect(matchCategory('mua pate', custom).name).toBe('Mèo');
  });
});

describe('isIncome', () => {
  it('nhận ra các từ khoá thu nhập', () => {
    expect(isIncome('lương tháng 8')).toBe(true);
    expect(isIncome('thưởng dự án')).toBe(true);
    expect(isIncome('nhan tien ban xe')).toBe(true);
  });

  it('mặc định là chi', () => {
    expect(isIncome('cà phê')).toBe(false);
  });
});

describe('DEFAULT_CATEGORIES', () => {
  it('không có từ khoá nào bị trùng giữa hai danh mục', () => {
    const seen = new Map();
    for (const cat of DEFAULT_CATEGORIES) {
      for (const kw of cat.keywords) {
        const key = normalize(kw);
        expect(seen.has(key), `từ khoá "${kw}" trùng giữa ${seen.get(key)} và ${cat.name}`).toBe(false);
        seen.set(key, cat.name);
      }
    }
  });

  it('có danh mục Khác để hứng trường hợp không khớp', () => {
    expect(DEFAULT_CATEGORIES.some((c) => c.name === 'Khác')).toBe(true);
  });
});

describe('matchCategory — không khớp chuỗi con trong từ khác', () => {
  it('lương tháng không bị xếp vào Ăn uống', () => {
    expect(matchCategory('lương tháng 8')).toBeNull();
  });

  it('áo trắng vào Mua sắm chứ không phải Ăn uống', () => {
    expect(matchCategory('áo trắng').name).toBe('Mua sắm');
  });

  it('bạn bè không kích hoạt từ khoá ăn', () => {
    expect(matchCategory('bạn bè đi chơi')).toBeNull();
  });

  // Đầu vào phải là câu mà KHÔNG từ khoá nhiều âm tiết nào thắng được, nếu
  // không thì test đi qua nhánh 'ăn trưa' chứ không phải nhánh 'ăn' đứng riêng.
  it('ăn đứng riêng một âm tiết vẫn khớp', () => {
    expect(matchCategory('ăn nhẹ buổi chiều').name).toBe('Ăn uống');
  });

  // Bảng ở đây cố ý xếp danh mục một âm tiết LÊN TRƯỚC, để chỉ có thứ tự sắp
  // xếp theo số âm tiết mới tạo ra được kết quả này. Nếu dùng DEFAULT_CATEGORIES
  // thì test vẫn pass nhờ thứ tự bảng, và một lỗi trong comparator sẽ lọt.
  it('ưu tiên từ khoá nhiều âm tiết dù bảng xếp danh mục ngắn lên trước', () => {
    const table = [
      { name: 'Mua sắm', icon: '🛍️', keywords: ['mua'] },
      { name: 'Ăn uống', icon: '🍜', keywords: ['bánh mì'] },
    ];
    expect(matchCategory('mua bánh mì kẹp thịt', table).name).toBe('Ăn uống');
  });
});

describe('matchCategory — không dùng cache cũ', () => {
  it('nhận ra từ khoá được thêm tại chỗ vào bảng đang dùng', () => {
    const table = [{ name: 'Mèo', icon: '🐈', keywords: ['pate'] }];
    expect(matchCategory('mua pate', table).name).toBe('Mèo');
    table[0].keywords.push('cát vệ sinh');
    expect(matchCategory('mua cát vệ sinh', table).name).toBe('Mèo');
  });
});
```

- [ ] **Step 2: Chạy test để xác nhận fail**

Run: `npx vitest run tests/parser/categories.test.js`
Expected: FAIL — không resolve được module.

- [ ] **Step 3: Viết src/parser/normalize.js**

```js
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
```

- [ ] **Step 4: Viết src/parser/categories.js**

```js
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
      // KHÔNG thêm 'quán': bỏ dấu xong nó thành 'quan', trùng với 'quần' của
      // Mua sắm. Câu thật ('quán ăn', 'quán cà phê') vẫn khớp qua từ khác.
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

// Khớp theo ÂM TIẾT, không phải chuỗi con. Tiếng Việt viết rời từng âm tiết,
// nên từ khoá phải trùng khít các âm tiết liền nhau. Nếu dùng includes() thì
// 'an' (của 'ăn') tìm thấy bên trong 'thang' và 'lương tháng 8' bị xếp vào
// Ăn uống; 'tra' (của 'trà') tìm thấy trong 'trang' và 'áo trắng' cũng vậy.
function buildIndex(categories) {
  const entries = [];
  for (const cat of categories) {
    for (const kw of cat.keywords) {
      const tokens = normalize(kw).split(' ').filter(Boolean);
      if (tokens.length === 0) continue;
      entries.push({ tokens, name: cat.name, icon: cat.icon });
    }
  }
  // Nhiều âm tiết hơn = cụ thể hơn, thử trước. Cùng số âm tiết thì từ dài hơn thắng.
  return entries.sort(
    (a, b) => b.tokens.length - a.tokens.length || b.tokens.join(' ').length - a.tokens.join(' ').length
  );
}

function containsSyllables(hayTokens, keyTokens) {
  for (let i = 0; i + keyTokens.length <= hayTokens.length; i++) {
    let hit = true;
    for (let j = 0; j < keyTokens.length; j++) {
      if (hayTokens[i + j] !== keyTokens[j]) { hit = false; break; }
    }
    if (hit) return true;
  }
  return false;
}

function tokenize(text) {
  return normalize(text).split(' ').filter(Boolean);
}

// Không cache chỉ mục: bảng danh mục sẽ được nạp từ Sheet và có thể bị sửa tại
// chỗ, mà cache theo danh tính mảng thì không nhận ra. Sắp xếp ~60 chuỗi ngắn
// mỗi lần gõ là vài micro giây — không đáng đổi lấy một lớp trạng thái sai âm thầm.
export function matchCategory(text, categories = DEFAULT_CATEGORIES) {
  const hayTokens = tokenize(text);
  if (hayTokens.length === 0) return null;
  for (const entry of buildIndex(categories)) {
    if (containsSyllables(hayTokens, entry.tokens)) {
      return { name: entry.name, icon: entry.icon };
    }
  }
  return null;
}

const INCOME_INDEX = INCOME_KEYWORDS.map((kw) => normalize(kw).split(' ').filter(Boolean));

// Lưu ý còn tồn tại: bỏ dấu xong 'bán' thành 'ban', trùng với 'bạn'; 'nhận'
// thành 'nhan', trùng với 'nhãn' (quả). Khớp theo âm tiết không tách được hai
// cái đó vì chúng đúng là cùng một âm tiết. Đã ghi nhận, chấp nhận.
export function isIncome(text) {
  const hayTokens = tokenize(text);
  return INCOME_INDEX.some((keyTokens) => containsSyllables(hayTokens, keyTokens));
}
```

- [ ] **Step 5: Chạy test để xác nhận pass**

Run: `npx vitest run tests/parser/categories.test.js`
Expected: PASS. Nếu test "không có từ khoá trùng" fail, sửa `DEFAULT_CATEGORIES` để bỏ từ khoá trùng — đừng sửa test.

- [ ] **Step 6: Commit**

```bash
git add src/parser/normalize.js src/parser/categories.js tests/parser/categories.test.js
git commit -m "feat(parser): normalize Vietnamese text and match categories by keyword"
```

---

### Task 4: Parser — bảng học từ khoá và hàm `parse()` hoàn chỉnh

**Files:**
- Create: `src/parser/learned.js`, `src/parser/parse.js`
- Test: `tests/parser/learned.test.js`, `tests/parser/parse.test.js`

**Interfaces:**
- Consumes: `normalize`, `matchCategory`, `isIncome`, `parseAmount`
- Produces:
  - `createLearnedStore(storage): { lookup(text): string|null, learn(note, categoryName): void, all(): object }`
    — `storage` là đối tượng kiểu `localStorage` (có `getItem`/`setItem`), tiêm vào để test được.
  - `parse(text, { categories, learned }): ParseResult | null`
    ```
    ParseResult = {
      amount: number,       // đồng
      type: 'Chi' | 'Thu',
      category: string,     // tên danh mục
      icon: string,
      note: string,         // phần còn lại sau khi bóc số tiền
      confidence: 'cao' | 'thấp',
      raw: string,          // nguyên văn đầu vào
    }
    ```
    Trả về `null` khi không tìm được số tiền.

- [ ] **Step 1: Viết test thất bại cho learned.js**

`tests/parser/learned.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { createLearnedStore } from '../../src/parser/learned.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
  };
}

describe('createLearnedStore', () => {
  it('trả về null khi chưa học gì', () => {
    const store = createLearnedStore(memoryStorage());
    expect(store.lookup('trà sữa')).toBeNull();
  });

  it('nhớ danh mục sau khi học', () => {
    const store = createLearnedStore(memoryStorage());
    store.learn('trà sữa', 'Ăn uống');
    expect(store.lookup('trà sữa')).toBe('Ăn uống');
  });

  it('khớp không phụ thuộc dấu và hoa thường', () => {
    const store = createLearnedStore(memoryStorage());
    store.learn('Trà Sữa', 'Ăn uống');
    expect(store.lookup('tra sua')).toBe('Ăn uống');
  });

  it('khớp khi từ đã học nằm trong câu dài hơn', () => {
    const store = createLearnedStore(memoryStorage());
    store.learn('trà sữa', 'Ăn uống');
    expect(store.lookup('trà sữa với em gái')).toBe('Ăn uống');
  });

  it('chọn từ khoá đã học dài nhất khi có nhiều từ cùng khớp', () => {
    const store = createLearnedStore(memoryStorage());
    store.learn('trà', 'Giải trí');
    store.learn('trà sữa', 'Ăn uống');
    expect(store.lookup('trà sữa')).toBe('Ăn uống');
  });

  it('bỏ qua ghi chú quá ngắn', () => {
    const store = createLearnedStore(memoryStorage());
    store.learn('a', 'Ăn uống');
    expect(store.lookup('a')).toBeNull();
  });

  it('giữ lại dữ liệu đã học qua các lần khởi tạo', () => {
    const storage = memoryStorage();
    createLearnedStore(storage).learn('trà sữa', 'Ăn uống');
    expect(createLearnedStore(storage).lookup('trà sữa')).toBe('Ăn uống');
  });

  it('không vỡ khi storage chứa JSON hỏng', () => {
    const storage = memoryStorage();
    storage.setItem('chitieu.learned', '{ hỏng');
    const store = createLearnedStore(storage);
    expect(store.lookup('bất kỳ')).toBeNull();
  });
});
```

- [ ] **Step 2: Chạy test để xác nhận fail**

Run: `npx vitest run tests/parser/learned.test.js`
Expected: FAIL — không resolve được module.

- [ ] **Step 3: Viết src/parser/learned.js**

```js
// tokenize và containsSyllables nằm trong normalize.js vì cả categories.js lẫn
// learned.js đều cần chúng — chúng là nguyên hàm xử lý chuỗi, không thuộc riêng
// bảng danh mục.
import { tokenize, containsSyllables } from './normalize.js';

const KEY = 'chitieu.learned';
const MIN_KEYWORD_LENGTH = 2;

export function createLearnedStore(storage) {
  let map = {};
  try {
    map = JSON.parse(storage.getItem(KEY) || '{}');
    if (typeof map !== 'object' || map === null) map = {};
  } catch {
    // Dữ liệu hỏng thì coi như chưa học gì — không được để vỡ app.
    map = {};
  }

  function persist() {
    storage.setItem(KEY, JSON.stringify(map));
  }

  return {
    // Khớp theo âm tiết, giống matchCategory — nếu dùng includes() thì một từ
    // đã học ngắn như 'an' sẽ khớp bên trong 'lương tháng'. Dài nhất thắng, với
    // "dài" nghĩa là nhiều âm tiết trước, rồi mới đến nhiều ký tự.
    lookup(text) {
      const hayTokens = tokenize(text);
      if (hayTokens.length === 0) return null;
      let best = null;
      let bestTokens = null;
      for (const key of Object.keys(map)) {
        const keyTokens = tokenize(key);
        if (!containsSyllables(hayTokens, keyTokens)) continue;
        const better =
          !bestTokens ||
          keyTokens.length > bestTokens.length ||
          (keyTokens.length === bestTokens.length && key.length > best.length);
        if (better) {
          best = key;
          bestTokens = keyTokens;
        }
      }
      return best ? map[best] : null;
    },

    learn(note, categoryName) {
      const key = normalize(note);
      if (key.length < MIN_KEYWORD_LENGTH) return;
      map[key] = categoryName;
      persist();
    },

    all() {
      return { ...map };
    },
  };
}
```

- [ ] **Step 4: Chạy test learned để xác nhận pass**

Run: `npx vitest run tests/parser/learned.test.js`
Expected: PASS — 8 test.

- [ ] **Step 5: Viết test thất bại cho parse.js**

`tests/parser/parse.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { parse } from '../../src/parser/parse.js';
import { createLearnedStore } from '../../src/parser/learned.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
  };
}

const emptyLearned = () => createLearnedStore(memoryStorage());

describe('parse — trường hợp thường gặp', () => {
  it('bóc đủ số tiền, danh mục và ghi chú', () => {
    const r = parse('cà phê 45k', { learned: emptyLearned() });
    expect(r.amount).toBe(45000);
    expect(r.category).toBe('Ăn uống');
    expect(r.note).toBe('cà phê');
    expect(r.type).toBe('Chi');
    expect(r.confidence).toBe('cao');
  });

  it('giữ nguyên văn đầu vào ở trường raw', () => {
    expect(parse('cà phê 45k', { learned: emptyLearned() }).raw).toBe('cà phê 45k');
  });

  it('xử lý được khi số tiền đứng đầu câu', () => {
    const r = parse('35k trà sữa', { learned: emptyLearned() });
    expect(r.amount).toBe(35000);
    expect(r.note).toBe('trà sữa');
  });

  it('nhận ra khoản thu', () => {
    const r = parse('lương tháng 8 15tr', { learned: emptyLearned() });
    expect(r.type).toBe('Thu');
    expect(r.amount).toBe(15000000);
  });
});

describe('parse — không khớp danh mục', () => {
  it('rơi vào Khác và đánh dấu độ tin cậy thấp', () => {
    const r = parse('xyzzy 45k', { learned: emptyLearned() });
    expect(r.category).toBe('Khác');
    expect(r.confidence).toBe('thấp');
  });
});

describe('parse — bảng học được ưu tiên hơn bảng mặc định', () => {
  it('dùng danh mục đã học thay vì danh mục đoán mặc định', () => {
    const learned = emptyLearned();
    learned.learn('trà sữa', 'Giải trí');
    const r = parse('trà sữa 35k', { learned });
    expect(r.category).toBe('Giải trí');
    expect(r.confidence).toBe('cao');
  });
});

describe('parse — đầu vào không hợp lệ', () => {
  it('trả về null khi không có số tiền', () => {
    expect(parse('cà phê', { learned: emptyLearned() })).toBeNull();
  });

  it('trả về null với chuỗi rỗng', () => {
    expect(parse('', { learned: emptyLearned() })).toBeNull();
  });

  it('trả về null với chuỗi chỉ có khoảng trắng', () => {
    expect(parse('   ', { learned: emptyLearned() })).toBeNull();
  });
});

describe('parse — dọn ghi chú', () => {
  it('cắt khoảng trắng thừa sau khi bóc số tiền', () => {
    expect(parse('ăn trưa  120k  với team', { learned: emptyLearned() }).note)
      .toBe('ăn trưa với team');
  });

  it('ghi chú rỗng khi câu chỉ có số tiền', () => {
    expect(parse('45k', { learned: emptyLearned() }).note).toBe('');
  });
});
```

- [ ] **Step 6: Chạy test để xác nhận fail**

Run: `npx vitest run tests/parser/parse.test.js`
Expected: FAIL — không resolve được `../../src/parser/parse.js`.

- [ ] **Step 7: Viết src/parser/parse.js**

```js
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
```

- [ ] **Step 8: Chạy toàn bộ test**

Run: `npm test`
Expected: PASS — tất cả test của Task 1–4.

- [ ] **Step 9: Commit**

```bash
git add src/parser/learned.js src/parser/parse.js tests/parser/learned.test.js tests/parser/parse.test.js
git commit -m "feat(parser): add learned-keyword store and complete parse() pipeline"
```

---

### Task 5: Cấu hình (URL web app + shared secret)

**Files:**
- Create: `src/data/config.js`
- Test: `tests/data/config.test.js`

**Interfaces:**
- Consumes: (không có)
- Produces:
  - `createConfig(storage): { get(): {url, secret} | null, set({url, secret}): void, clear(): void, isConfigured(): boolean }`

- [ ] **Step 1: Viết test thất bại**

`tests/data/config.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { createConfig } from '../../src/data/config.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
}

describe('createConfig', () => {
  it('chưa cấu hình thì get trả null', () => {
    const cfg = createConfig(memoryStorage());
    expect(cfg.get()).toBeNull();
    expect(cfg.isConfigured()).toBe(false);
  });

  it('lưu và đọc lại được', () => {
    const cfg = createConfig(memoryStorage());
    cfg.set({ url: 'https://script.google.com/x/exec', secret: 'abc123' });
    expect(cfg.get()).toEqual({ url: 'https://script.google.com/x/exec', secret: 'abc123' });
    expect(cfg.isConfigured()).toBe(true);
  });

  it('giữ dữ liệu qua các lần khởi tạo', () => {
    const storage = memoryStorage();
    createConfig(storage).set({ url: 'https://a/exec', secret: 's' });
    expect(createConfig(storage).get().url).toBe('https://a/exec');
  });

  it('clear xoá cấu hình', () => {
    const cfg = createConfig(memoryStorage());
    cfg.set({ url: 'https://a/exec', secret: 's' });
    cfg.clear();
    expect(cfg.get()).toBeNull();
  });

  it('từ chối url rỗng', () => {
    const cfg = createConfig(memoryStorage());
    expect(() => cfg.set({ url: '', secret: 's' })).toThrow(/url/i);
  });

  it('từ chối secret rỗng', () => {
    const cfg = createConfig(memoryStorage());
    expect(() => cfg.set({ url: 'https://a/exec', secret: '' })).toThrow(/secret/i);
  });

  it('không vỡ khi storage chứa JSON hỏng', () => {
    const storage = memoryStorage();
    storage.setItem('chitieu.config', 'không phải json');
    expect(createConfig(storage).get()).toBeNull();
  });

  it('từ chối url chỉ toàn khoảng trắng', () => {
    const cfg = createConfig(memoryStorage());
    expect(() => cfg.set({ url: '   ', secret: 's' })).toThrow(/url/i);
  });

  it('từ chối secret chỉ toàn khoảng trắng', () => {
    const cfg = createConfig(memoryStorage());
    expect(() => cfg.set({ url: 'https://a/exec', secret: '   ' })).toThrow(/secret/i);
  });

  it('lưu giá trị đã trim, không giữ khoảng trắng thừa', () => {
    const cfg = createConfig(memoryStorage());
    cfg.set({ url: '  https://a/exec  ', secret: '  s  ' });
    expect(cfg.get()).toEqual({ url: 'https://a/exec', secret: 's' });
  });
});
```

- [ ] **Step 2: Chạy test để xác nhận fail**

Run: `npx vitest run tests/data/config.test.js`
Expected: FAIL — không resolve được module.

- [ ] **Step 3: Viết src/data/config.js**

```js
const KEY = 'chitieu.config';

export function createConfig(storage) {
  function read() {
    try {
      const raw = storage.getItem(KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.url || !parsed.secret) return null;
      return { url: parsed.url, secret: parsed.secret };
    } catch {
      return null;
    }
  }

  return {
    get: read,

    set({ url, secret }) {
      if (typeof url !== 'string' || !url.trim()) throw new Error('Thiếu url web app');
      if (typeof secret !== 'string' || !secret.trim()) throw new Error('Thiếu secret');
      storage.setItem(KEY, JSON.stringify({ url: url.trim(), secret: secret.trim() }));
    },

    clear() {
      storage.removeItem(KEY);
    },

    isConfigured() {
      return read() !== null;
    },
  };
}
```

- [ ] **Step 4: Chạy test để xác nhận pass**

Run: `npx vitest run tests/data/config.test.js`
Expected: PASS — 7 test.

- [ ] **Step 5: Commit**

```bash
git add src/data/config.js tests/data/config.test.js
git commit -m "feat(data): store web app URL and shared secret in localStorage"
```

---

### Task 6: IndexedDB — lưu giao dịch và hàng đợi đồng bộ

**Files:**
- Create: `src/data/db.js`
- Test: `tests/data/db.test.js`

**Interfaces:**
- Consumes: `formatDate`, `monthKey` từ `src/format.js`
- Produces:
  - `openDb(name = 'chitieu'): Promise<IDBDatabase>`
  - `createDb(idbFactory): { add(tx), pending(), markSynced(ids), byMonth(key), all(), clear() }` — mọi phương thức trả `Promise`
  - Kiểu bản ghi lưu xuống:
    ```
    { id, date: 'YYYY-MM-DD', month: 'YYYY-MM', type, category, amount, note, source, raw, synced: boolean }
    ```

- [ ] **Step 1: Viết test thất bại**

`tests/data/db.test.js`:

```js
import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createDb } from '../../src/data/db.js';

let db;

function record(overrides = {}) {
  return {
    id: crypto.randomUUID(),
    date: '2026-08-07',
    month: '2026-08',
    type: 'Chi',
    category: 'Ăn uống',
    amount: 45000,
    note: 'cà phê',
    source: 'rule',
    raw: 'cà phê 45k',
    ...overrides,
  };
}

beforeEach(async () => {
  // Mỗi test một IndexedDB sạch.
  db = createDb(new IDBFactory());
  await db.ready;
});

describe('createDb', () => {
  it('thêm rồi đọc lại được giao dịch', async () => {
    const r = record();
    await db.add(r);
    const all = await db.all();
    expect(all).toHaveLength(1);
    expect(all[0].note).toBe('cà phê');
  });

  it('giao dịch mới mặc định là chưa đồng bộ', async () => {
    await db.add(record());
    expect(await db.pending()).toHaveLength(1);
  });

  it('markSynced gỡ giao dịch khỏi hàng đợi', async () => {
    const r = record();
    await db.add(r);
    await db.markSynced([r.id]);
    expect(await db.pending()).toHaveLength(0);
    expect(await db.all()).toHaveLength(1);
  });

  it('thêm cùng một id hai lần không tạo bản ghi trùng', async () => {
    const r = record();
    await db.add(r);
    await db.add(r);
    expect(await db.all()).toHaveLength(1);
  });

  it('byMonth chỉ trả về giao dịch của tháng đó', async () => {
    await db.add(record({ month: '2026-08', date: '2026-08-07' }));
    await db.add(record({ month: '2026-07', date: '2026-07-20' }));
    const august = await db.byMonth('2026-08');
    expect(august).toHaveLength(1);
    expect(august[0].date).toBe('2026-08-07');
  });

  it('pending trả về theo thứ tự thêm vào', async () => {
    const a = record({ note: 'đầu tiên' });
    const b = record({ note: 'thứ hai' });
    await db.add(a);
    await db.add(b);
    const queue = await db.pending();
    expect(queue.map((r) => r.note)).toEqual(['đầu tiên', 'thứ hai']);
  });

  it('clear xoá sạch', async () => {
    await db.add(record());
    await db.clear();
    expect(await db.all()).toHaveLength(0);
  });

  it('markSynced chỉ đổi trạng thái synced, giữ nguyên các trường khác', async () => {
    const r = record({ note: 'giữ nguyên', amount: 99000 });
    await db.add(r);
    await db.markSynced([r.id]);
    const [saved] = await db.all();
    expect(saved.note).toBe('giữ nguyên');
    expect(saved.amount).toBe(99000);
    expect(saved.synced).toBe(true);
  });

  // Giả lập tải lại trang: một createDb() mới trên cùng một IndexedDB. Nếu
  // seqCounter không được nạp lại từ dữ liệu đã lưu, giao dịch của "phiên 2"
  // sẽ trùng seq với "phiên 1" và pending() không còn giữ đúng thứ tự.
  it('seq không trùng sau khi tải lại app (createDb mới trên cùng factory)', async () => {
    const factory = new IDBFactory();

    const db1 = createDb(factory);
    await db1.ready;
    await db1.add(record({ note: 'phiên 1' }));

    const db2 = createDb(factory);
    await db2.ready;
    await db2.add(record({ note: 'phiên 2' }));

    const queue = await db2.pending();
    expect(queue.map((r) => r.note)).toEqual(['phiên 1', 'phiên 2']);
  });
});
```

- [ ] **Step 2: Chạy test để xác nhận fail**

Run: `npx vitest run tests/data/db.test.js`
Expected: FAIL — không resolve được `../../src/data/db.js`.

- [ ] **Step 3: Viết src/data/db.js**

```js
const DB_NAME = 'chitieu';
const DB_VERSION = 1;
const STORE = 'transactions';

function promisify(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function createDb(idbFactory = globalThis.indexedDB) {
  const open = idbFactory.open(DB_NAME, DB_VERSION);

  open.onupgradeneeded = () => {
    const db = open.result;
    if (!db.objectStoreNames.contains(STORE)) {
      const store = db.createObjectStore(STORE, { keyPath: 'id' });
      store.createIndex('month', 'month', { unique: false });
      // seq cho phép đọc hàng đợi đúng thứ tự thêm vào.
      store.createIndex('seq', 'seq', { unique: false });
    }
  };

  let seqCounter = 0;

  // Sau khi mở xong, đọc seq lớn nhất đã có trong kho — nếu không, mỗi lần
  // tải lại trang seqCounter lại về 0 và trùng với seq của các giao dịch
  // pending từ phiên trước, làm sai thứ tự hàng đợi.
  const ready = promisify(open).then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly');
        const index = tx.objectStore(STORE).index('seq');
        const req = index.openCursor(null, 'prev');
        req.onsuccess = () => {
          const cursor = req.result;
          seqCounter = cursor ? cursor.value.seq : 0;
          resolve(db);
        };
        req.onerror = () => reject(req.error);
      })
  );

  async function withStore(mode, fn) {
    const db = await ready;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const store = tx.objectStore(STORE);
      let result;
      try {
        result = fn(store);
      } catch (err) {
        reject(err);
        return;
      }
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  return {
    ready,

    async add(record) {
      await ready; // đảm bảo seqCounter đã được nạp trước khi tăng
      seqCounter += 1;
      const row = { synced: false, seq: seqCounter, ...record };
      // put thay vì add: cùng id ghi đè, không ném lỗi, không tạo bản ghi trùng.
      await withStore('readwrite', (store) => store.put(row));
      return row;
    },

    async all() {
      const rows = [];
      await withStore('readonly', (store) => {
        store.openCursor().onsuccess = (e) => {
          const cursor = e.target.result;
          if (cursor) {
            rows.push(cursor.value);
            cursor.continue();
          }
        };
      });
      return rows;
    },

    async pending() {
      const rows = await this.all();
      return rows.filter((r) => !r.synced).sort((a, b) => a.seq - b.seq);
    },

    async byMonth(month) {
      const rows = await this.all();
      return rows.filter((r) => r.month === month);
    },

    async markSynced(ids) {
      const set = new Set(ids);
      await withStore('readwrite', (store) => {
        store.openCursor().onsuccess = (e) => {
          const cursor = e.target.result;
          if (cursor) {
            if (set.has(cursor.value.id)) {
              cursor.update({ ...cursor.value, synced: true });
            }
            cursor.continue();
          }
        };
      });
    },

    async clear() {
      await withStore('readwrite', (store) => store.clear());
    },
  };
}
```

- [ ] **Step 4: Chạy test để xác nhận pass**

Run: `npx vitest run tests/data/db.test.js`
Expected: PASS — 7 test.

- [ ] **Step 5: Commit**

```bash
git add src/data/db.js tests/data/db.test.js
git commit -m "feat(data): persist transactions in IndexedDB with sync queue"
```

---

### Task 7: Apps Script — web app ghi vào Sheet

**Files:**
- Create: `apps-script/Code.gs`
- Create: `docs/SETUP.md`

**Interfaces:**
- Consumes: (chạy trên Google, không import gì từ `src/`)
- Produces: hợp đồng HTTP mà `src/data/sync.js` ở Task 8 phải tuân theo:
  - `POST` body (Content-Type **phải** là `text/plain;charset=utf-8`):
    ```json
    { "secret": "...", "transactions": [ { "id": "...", "date": "YYYY-MM-DD", "type": "Chi", "category": "...", "amount": 45000, "note": "...", "source": "rule", "raw": "..." } ] }
    ```
    Trả về: `{ "ok": true, "saved": ["id", ...], "skipped": ["id", ...] }`
    hoặc `{ "ok": false, "error": "unauthorized" }`
  - `GET ?secret=...&month=YYYY-MM`
    Trả về: `{ "ok": true, "transactions": [...], "categories": [ { "name", "icon", "keywords": [...], "budget": number|null } ] }`

**Ghi chú kỹ thuật quan trọng:** Apps Script web app **không xử lý CORS preflight**. Vì vậy client phải POST bằng `Content-Type: text/plain;charset=utf-8` (đây là "simple request", không sinh preflight). Gửi `application/json` sẽ hỏng và lỗi rất khó đoán.

- [ ] **Step 1: Viết apps-script/Code.gs**

```js
var SHEET_TX = 'Giao dịch';
var SHEET_CAT = 'Danh mục';

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function secretOk_(given) {
  var expected = PropertiesService.getScriptProperties().getProperty('SHARED_SECRET');
  return Boolean(expected) && given === expected;
}

function txSheet_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TX);
}

function existingIds_() {
  var sheet = txSheet_();
  var last = sheet.getLastRow();
  var ids = {};
  if (last < 2) return ids;
  // Cột 9 là "Id". Đọc một lần cho cả sheet thay vì đọc từng dòng.
  var values = sheet.getRange(2, 9, last - 1, 1).getValues();
  for (var i = 0; i < values.length; i++) {
    if (values[i][0]) ids[values[i][0]] = true;
  }
  return ids;
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'bad_json' });
  }

  if (!secretOk_(body.secret)) {
    return json_({ ok: false, error: 'unauthorized' });
  }

  var incoming = body.transactions || [];
  var seen = existingIds_();
  var rows = [];
  var saved = [];
  var skipped = [];

  for (var i = 0; i < incoming.length; i++) {
    var t = incoming[i];
    if (!t.id || seen[t.id]) {
      skipped.push(t.id);
      continue;
    }
    seen[t.id] = true;
    saved.push(t.id);
    rows.push([
      new Date(),
      t.date,
      t.type,
      t.category,
      Number(t.amount),
      t.note || '',
      t.source || 'rule',
      t.raw || '',
      t.id
    ]);
  }

  if (rows.length > 0) {
    txSheet_().getRange(txSheet_().getLastRow() + 1, 1, rows.length, 9).setValues(rows);
  }

  return json_({ ok: true, saved: saved, skipped: skipped });
}

function doGet(e) {
  var params = e.parameter || {};
  if (!secretOk_(params.secret)) {
    return json_({ ok: false, error: 'unauthorized' });
  }

  return json_({
    ok: true,
    transactions: readTransactions_(params.month),
    categories: readCategories_()
  });
}

function readTransactions_(month) {
  var sheet = txSheet_();
  var last = sheet.getLastRow();
  if (last < 2) return [];

  var values = sheet.getRange(2, 1, last - 1, 9).getValues();
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var date = row[1] instanceof Date ? Utilities.formatDate(row[1], 'GMT+7', 'yyyy-MM-dd') : String(row[1]);
    if (month && date.indexOf(month) !== 0) continue;
    out.push({
      date: date,
      type: row[2],
      category: row[3],
      amount: Number(row[4]),
      note: row[5],
      source: row[6],
      raw: row[7],
      id: row[8]
    });
  }
  return out;
}

function readCategories_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_CAT);
  // Chưa chạy setupSheets() hoặc tab bị xoá tay: đừng để doGet vỡ, trả rỗng.
  if (!sheet) return [];
  var last = sheet.getLastRow();
  if (last < 2) return [];

  var values = sheet.getRange(2, 1, last - 1, 4).getValues();
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    if (!row[0]) continue;
    out.push({
      name: row[0],
      keywords: String(row[1] || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean),
      icon: row[2] || '📦',
      budget: row[3] === '' || row[3] === null ? null : Number(row[3])
    });
  }
  return out;
}

// Chạy tay một lần từ editor để dựng sẵn hai tab và tiêu đề cột.
function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var tx = ss.getSheetByName(SHEET_TX) || ss.insertSheet(SHEET_TX);
  tx.clear();
  tx.appendRow(['Thời điểm', 'Ngày', 'Loại', 'Danh mục', 'Số tiền', 'Ghi chú', 'Nguồn', 'Câu gốc', 'Id']);
  tx.setFrozenRows(1);

  var cat = ss.getSheetByName(SHEET_CAT) || ss.insertSheet(SHEET_CAT);
  cat.clear();
  cat.appendRow(['Tên', 'Từ khoá', 'Icon', 'Ngân sách tháng']);
  cat.appendRow(['Ăn uống', 'ăn,cơm,phở,bún,cà phê,cafe,trà sữa,bánh,nhậu', '🍜', '']);
  cat.appendRow(['Di chuyển', 'grab,taxi,xe ôm,xăng,gửi xe,vé xe,bus', '🛵', '']);
  cat.appendRow(['Mua sắm', 'mua,quần,áo,giày,sách,shopee,lazada,tiki', '🛍️', '']);
  cat.appendRow(['Hoá đơn', 'tiền điện,tiền nước,internet,wifi,thuê nhà,tiền trọ', '🧾', '']);
  cat.appendRow(['Sức khoẻ', 'thuốc,khám,bệnh viện,nha khoa,gym', '💊', '']);
  cat.appendRow(['Giải trí', 'phim,rạp,game,netflix,spotify,du lịch', '🎬', '']);
  cat.appendRow(['Khác', '', '📦', '']);
  cat.setFrozenRows(1);

  // Tab tổng hợp: công thức thuần Sheets, để mở trên máy tính là thấy số ngay
  // mà không cần qua app.
  var sum = ss.getSheetByName('Tổng hợp') || ss.insertSheet('Tổng hợp');
  sum.clear();
  sum.appendRow(['Tháng', 'Tổng chi', 'Tổng thu']);
  sum.getRange('A2').setFormula(
    '=IFERROR(SORT(UNIQUE(FILTER(TEXT(\'Giao dịch\'!B2:B,"yyyy-mm"),\'Giao dịch\'!B2:B<>""))),"")'
  );
  sum.getRange('B2').setFormula(
    '=ARRAYFORMULA(IF(A2:A="","",SUMIFS(\'Giao dịch\'!E:E,\'Giao dịch\'!C:C,"Chi",\'Giao dịch\'!B:B,">="&DATEVALUE(A2:A&"-01"),\'Giao dịch\'!B:B,"<="&EOMONTH(DATEVALUE(A2:A&"-01"),0))))'
  );
  sum.getRange('C2').setFormula(
    '=ARRAYFORMULA(IF(A2:A="","",SUMIFS(\'Giao dịch\'!E:E,\'Giao dịch\'!C:C,"Thu",\'Giao dịch\'!B:B,">="&DATEVALUE(A2:A&"-01"),\'Giao dịch\'!B:B,"<="&EOMONTH(DATEVALUE(A2:A&"-01"),0))))'
  );
  sum.setFrozenRows(1);
}
```

- [ ] **Step 2: Viết docs/SETUP.md**

Lưu ý: các khối lệnh dưới đây là để người dùng copy-paste, mỗi đoạn văn một dòng, không ngắt dòng cứng.

````markdown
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
````

- [ ] **Step 3: Kiểm thử thủ công Apps Script**

Theo `docs/SETUP.md` dựng Sheet + deploy web app, sau đó chạy từng lệnh sau và đối chiếu kết quả:

Sai secret — phải trả về `unauthorized`:

```bash
curl -sL -X POST "$WEBAPP_URL" -H 'Content-Type: text/plain;charset=utf-8' -d '{"secret":"sai","transactions":[]}'
```

Ghi một giao dịch — phải trả về `saved` chứa `test-1`:

```bash
curl -sL -X POST "$WEBAPP_URL" -H 'Content-Type: text/plain;charset=utf-8' -d '{"secret":"'"$SECRET"'","transactions":[{"id":"test-1","date":"2026-08-07","type":"Chi","category":"Ăn uống","amount":45000,"note":"cà phê","source":"rule","raw":"cà phê 45k"}]}'
```

Gửi lại y hệt — phải trả về `skipped` chứa `test-1`, và Sheet vẫn chỉ có một dòng:

```bash
curl -sL -X POST "$WEBAPP_URL" -H 'Content-Type: text/plain;charset=utf-8' -d '{"secret":"'"$SECRET"'","transactions":[{"id":"test-1","date":"2026-08-07","type":"Chi","category":"Ăn uống","amount":45000,"note":"cà phê","source":"rule","raw":"cà phê 45k"}]}'
```

Đọc lại — phải trả về giao dịch vừa ghi cùng bảng danh mục:

```bash
curl -sL "$WEBAPP_URL?secret=$SECRET&month=2026-08"
```

`-L` là bắt buộc: Apps Script luôn chuyển hướng sang `script.googleusercontent.com`.

Xoá dòng `test-1` khỏi Sheet sau khi kiểm thử xong.

- [ ] **Step 4: Commit**

```bash
git add apps-script/Code.gs docs/SETUP.md
git commit -m "feat(backend): add Apps Script web app with secret auth and id dedup"
```

---

### Task 8: Đồng bộ với Apps Script

**Files:**
- Create: `src/data/sync.js`
- Test: `tests/data/sync.test.js`

**Interfaces:**
- Consumes: `createDb` (Task 6), `createConfig` (Task 5), hợp đồng HTTP ở Task 7
- Produces:
  - `createSync({ db, config, fetchFn = fetch }): { push(): Promise<{pushed: number, ok: boolean}>, pull(month): Promise<{transactions, categories}> }`

- [ ] **Step 1: Viết test thất bại**

`tests/data/sync.test.js`:

```js
import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createDb } from '../../src/data/db.js';
import { createSync } from '../../src/data/sync.js';

const config = {
  get: () => ({ url: 'https://example.test/exec', secret: 's3cret' }),
};

function record(overrides = {}) {
  return {
    id: crypto.randomUUID(),
    date: '2026-08-07',
    month: '2026-08',
    type: 'Chi',
    category: 'Ăn uống',
    amount: 45000,
    note: 'cà phê',
    source: 'rule',
    raw: 'cà phê 45k',
    ...overrides,
  };
}

function okResponse(body) {
  return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
}

let db;
beforeEach(async () => {
  db = createDb(new IDBFactory());
  await db.ready;
});

describe('push', () => {
  it('gửi các giao dịch chưa đồng bộ và đánh dấu đã đồng bộ', async () => {
    const r = record();
    await db.add(r);
    const fetchFn = vi.fn(() => okResponse({ ok: true, saved: [r.id], skipped: [] }));

    const result = await createSync({ db, config, fetchFn }).push();

    expect(result).toEqual({ pushed: 1, ok: true });
    expect(await db.pending()).toHaveLength(0);
  });

  it('gửi Content-Type text/plain để tránh CORS preflight', async () => {
    await db.add(record());
    const fetchFn = vi.fn(() => okResponse({ ok: true, saved: [], skipped: [] }));

    await createSync({ db, config, fetchFn }).push();

    const [, init] = fetchFn.mock.calls[0];
    expect(init.headers['Content-Type']).toBe('text/plain;charset=utf-8');
  });

  it('cũng đánh dấu đã đồng bộ với các id bị bỏ qua vì trùng', async () => {
    const r = record();
    await db.add(r);
    const fetchFn = vi.fn(() => okResponse({ ok: true, saved: [], skipped: [r.id] }));

    await createSync({ db, config, fetchFn }).push();

    expect(await db.pending()).toHaveLength(0);
  });

  it('giữ nguyên hàng đợi khi mạng lỗi', async () => {
    await db.add(record());
    const fetchFn = vi.fn(() => Promise.reject(new Error('offline')));

    const result = await createSync({ db, config, fetchFn }).push();

    expect(result.ok).toBe(false);
    expect(await db.pending()).toHaveLength(1);
  });

  it('giữ nguyên hàng đợi khi server trả về lỗi xác thực', async () => {
    await db.add(record());
    const fetchFn = vi.fn(() => okResponse({ ok: false, error: 'unauthorized' }));

    const result = await createSync({ db, config, fetchFn }).push();

    expect(result.ok).toBe(false);
    expect(result.error).toBe('unauthorized');
    expect(await db.pending()).toHaveLength(1);
  });

  it('không gọi mạng khi hàng đợi rỗng', async () => {
    const fetchFn = vi.fn();
    const result = await createSync({ db, config, fetchFn }).push();
    expect(fetchFn).not.toHaveBeenCalled();
    expect(result).toEqual({ pushed: 0, ok: true });
  });

  it('không gọi mạng khi chưa cấu hình', async () => {
    await db.add(record());
    const fetchFn = vi.fn();
    const emptyConfig = { get: () => null };
    const result = await createSync({ db, config: emptyConfig, fetchFn }).push();
    expect(fetchFn).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
  });

  it('không throw khi db.pending() bị lỗi', async () => {
    const brokenDb = { pending: () => Promise.reject(new Error('quota exceeded')) };
    const fetchFn = vi.fn();
    const result = await createSync({ db: brokenDb, config, fetchFn }).push();
    expect(result.ok).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('không throw khi db.markSynced() bị lỗi', async () => {
    const r = record();
    await db.add(r);
    const brokenDb = {
      pending: () => db.pending(),
      markSynced: () => Promise.reject(new Error('transaction aborted')),
    };
    const fetchFn = vi.fn(() => okResponse({ ok: true, saved: [r.id], skipped: [] }));
    const result = await createSync({ db: brokenDb, config, fetchFn }).push();
    expect(result.ok).toBe(false);
  });
});

describe('pull', () => {
  it('lấy giao dịch và danh mục của một tháng', async () => {
    const fetchFn = vi.fn(() =>
      okResponse({ ok: true, transactions: [{ id: 'a' }], categories: [{ name: 'Ăn uống' }] })
    );

    const out = await createSync({ db, config, fetchFn }).pull('2026-08');

    expect(out.transactions).toHaveLength(1);
    expect(out.categories[0].name).toBe('Ăn uống');
    expect(fetchFn.mock.calls[0][0]).toContain('month=2026-08');
  });

  it('trả về mảng rỗng khi mạng lỗi thay vì ném lỗi', async () => {
    const fetchFn = vi.fn(() => Promise.reject(new Error('offline')));
    const out = await createSync({ db, config, fetchFn }).pull('2026-08');
    expect(out).toEqual({ transactions: [], categories: [], ok: false });
  });
});
```

- [ ] **Step 2: Chạy test để xác nhận fail**

Run: `npx vitest run tests/data/sync.test.js`
Expected: FAIL — không resolve được `../../src/data/sync.js`.

- [ ] **Step 3: Viết src/data/sync.js**

```js
export function createSync({ db, config, fetchFn = globalThis.fetch }) {
  return {
    async push() {
      const cfg = config.get();
      if (!cfg) return { pushed: 0, ok: false, error: 'not_configured' };

      // Bọc cả thân hàm, không chỉ đoạn gọi fetch: nếu IndexedDB tự nó lỗi
      // (hết dung lượng, transaction bị huỷ vì tab đang đóng) thì push() vẫn
      // phải không throw — UI gọi await sync.push() mà không tự bọc try/catch.
      try {
        const queue = await db.pending();
        if (queue.length === 0) return { pushed: 0, ok: true };

        const payload = {
          secret: cfg.secret,
          transactions: queue.map((r) => ({
            id: r.id,
            date: r.date,
            type: r.type,
            category: r.category,
            amount: r.amount,
            note: r.note,
            source: r.source,
            raw: r.raw,
          })),
        };

        const res = await fetchFn(cfg.url, {
          method: 'POST',
          // text/plain là "simple request" nên trình duyệt không gửi preflight.
          // Apps Script không xử lý OPTIONS, dùng application/json sẽ hỏng.
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload),
          redirect: 'follow',
        });
        const body = await res.json();

        if (!body.ok) {
          return { pushed: 0, ok: false, error: body.error || 'server' };
        }

        // Id bị bỏ qua vì trùng cũng coi như đã nằm trên Sheet — gỡ khỏi hàng
        // đợi, nếu không nó sẽ được gửi lại mãi mãi.
        const done = [...(body.saved || []), ...(body.skipped || [])];
        await db.markSynced(done);
        return { pushed: done.length, ok: true };
      } catch {
        return { pushed: 0, ok: false, error: 'network' };
      }
    },

    async pull(month) {
      const cfg = config.get();
      if (!cfg) return { transactions: [], categories: [], ok: false };

      const url = `${cfg.url}?secret=${encodeURIComponent(cfg.secret)}&month=${encodeURIComponent(month)}`;
      try {
        const res = await fetchFn(url, { redirect: 'follow' });
        const body = await res.json();
        if (!body.ok) return { transactions: [], categories: [], ok: false };
        return {
          transactions: body.transactions || [],
          categories: body.categories || [],
          ok: true,
        };
      } catch {
        return { transactions: [], categories: [], ok: false };
      }
    },
  };
}
```

- [ ] **Step 4: Chạy test để xác nhận pass**

Run: `npx vitest run tests/data/sync.test.js`
Expected: PASS — 9 test.

- [ ] **Step 5: Commit**

```bash
git add src/data/sync.js tests/data/sync.test.js
git commit -m "feat(data): sync queue to Apps Script without blocking on failures"
```

---

### Task 9: Bảng màu và biểu đồ thanh ngang

**Files:**
- Create: `src/charts/palette.js`, `src/charts/bars.js`
- Test: `tests/charts/bars.test.js`

**Interfaces:**
- Consumes: `formatVND`, `formatCompact` từ `src/format.js`
- Produces:
  - `SEQUENTIAL: string[]` — ramp 5 bước một màu, nhạt → đậm
  - `STATUS: { ok, warning, critical }`
  - `SURFACE: { light, dark }`
  - `rampColor(value, max): string` — chọn bước trong ramp theo tỉ lệ
  - `barChart({ data, width }): string` — trả về chuỗi SVG. `data` là `[{ label, value, icon }]`.

- [ ] **Step 1: Viết test thất bại**

`tests/charts/bars.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { barChart } from '../../src/charts/bars.js';
import { rampColor, SEQUENTIAL } from '../../src/charts/palette.js';

const data = [
  { label: 'Ăn uống', value: 2450000, icon: '🍜' },
  { label: 'Di chuyển', value: 980000, icon: '🛵' },
  { label: 'Mua sắm', value: 620000, icon: '🛍️' },
];

describe('rampColor', () => {
  it('giá trị lớn nhất lấy bước đậm nhất', () => {
    expect(rampColor(100, 100)).toBe(SEQUENTIAL[SEQUENTIAL.length - 1]);
  });

  it('giá trị nhỏ nhất lấy bước nhạt nhất', () => {
    expect(rampColor(0, 100)).toBe(SEQUENTIAL[0]);
  });

  it('không vỡ khi max bằng 0', () => {
    expect(SEQUENTIAL).toContain(rampColor(0, 0));
  });
});

describe('barChart', () => {
  it('sinh ra một thẻ svg', () => {
    const svg = barChart({ data, width: 360 });
    expect(svg).toMatch(/^<svg/);
    expect(svg).toContain('</svg>');
  });

  it('vẽ đúng số thanh', () => {
    const svg = barChart({ data, width: 360 });
    expect(svg.match(/<rect[^>]*class="bar"/g)).toHaveLength(3);
  });

  it('sắp xếp giảm dần theo giá trị bất kể thứ tự truyền vào', () => {
    const shuffled = [data[2], data[0], data[1]];
    const svg = barChart({ data: shuffled, width: 360 });
    const labels = [...svg.matchAll(/class="label"[^>]*>([^<]+)</g)].map((m) => m[1]);
    expect(labels).toEqual(['🍜 Ăn uống', '🛵 Di chuyển', '🛍️ Mua sắm']);
  });

  it('thanh dài nhất chiếm hết vùng vẽ, các thanh khác theo tỉ lệ', () => {
    const svg = barChart({ data, width: 360 });
    const widths = [...svg.matchAll(/class="bar"[^>]*width="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(widths[0]).toBeGreaterThan(widths[1]);
    expect(widths[1]).toBeGreaterThan(widths[2]);
    expect(widths[1] / widths[0]).toBeCloseTo(980000 / 2450000, 2);
  });

  it('bo góc 4px ở đầu thanh', () => {
    expect(barChart({ data, width: 360 })).toContain('rx="4"');
  });

  it('hiện số tiền dạng rút gọn cạnh mỗi thanh', () => {
    const svg = barChart({ data, width: 360 });
    expect(svg).toContain('2,45tr');
    expect(svg).toContain('980k');
  });

  it('gộp phần đuôi thành Khác khi quá 8 danh mục', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      label: `DM${i}`,
      value: 1000 * (12 - i),
      icon: '📦',
    }));
    const svg = barChart({ data: many, width: 360 });
    expect(svg.match(/<rect[^>]*class="bar"/g)).toHaveLength(8);
    expect(svg).toContain('Khác');
  });

  it('trả về thông báo rỗng khi không có dữ liệu', () => {
    expect(barChart({ data: [], width: 360 })).toContain('Chưa có dữ liệu');
  });

  it('escape ký tự đặc biệt trong nhãn', () => {
    const svg = barChart({ data: [{ label: 'A & B', value: 1, icon: '' }], width: 360 });
    expect(svg).toContain('A &amp; B');
    expect(svg).not.toContain('A & B');
  });
});
```

- [ ] **Step 2: Chạy test để xác nhận fail**

Run: `npx vitest run tests/charts/bars.test.js`
Expected: FAIL — không resolve được module.

- [ ] **Step 3: Viết src/charts/palette.js**

```js
// Ramp sequential một màu (xanh dương), nhạt → đậm.
// Dùng cho biểu đồ thanh danh mục: ở đây thứ tự lớn-nhỏ là nội dung,
// không phải danh tính từng danh mục, nên KHÔNG dùng bảng màu categorical.
export const SEQUENTIAL = ['#BFDBFE', '#93C5FD', '#60A5FA', '#3B82F6', '#1D4ED8'];

// Màu trạng thái, chỉ dùng cho ngân sách. Không bao giờ tái sử dụng làm
// màu series, và luôn đi kèm nhãn chữ.
// warning/critical đã dịch sang bước liền kề trên cùng thang màu (amber-700→
// amber-600, red-700→red-800) vì bộ ba gốc không qua được validate_palette.js
// (CVD separation + normal-vision floor FAIL) — xem Step 6 bên dưới.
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
```

- [ ] **Step 4: Viết src/charts/bars.js**

```js
import { formatCompact } from '../format.js';
import { rampColor, INK } from './palette.js';

const MAX_BARS = 8;
const ROW_HEIGHT = 36;
const BAR_HEIGHT = 20;
const LABEL_WIDTH = 110;
const VALUE_WIDTH = 64;

export function escapeXml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function foldTail(data) {
  const sorted = [...data].sort((a, b) => b.value - a.value);
  if (sorted.length <= MAX_BARS) return sorted;
  const head = sorted.slice(0, MAX_BARS - 1);
  const tail = sorted.slice(MAX_BARS - 1);
  const other = tail.reduce((sum, d) => sum + d.value, 0);
  // Khác có thể lớn hơn một vài mục trong head nếu nhiều danh mục nhỏ cộng
  // lại vượt mục lớn thứ 7 — sắp lại để bảng luôn giảm dần và max ở
  // barChart() phản ánh đúng giá trị lớn nhất SAU khi gộp, không tràn khung.
  return [...head, { label: 'Khác', value: other, icon: '📦' }].sort((a, b) => b.value - a.value);
}

export function barChart({ data, width = 360 }) {
  if (!data || data.length === 0) {
    return `<svg width="${width}" height="60" role="img"><text x="8" y="34" fill="${INK.muted}" font-size="14">Chưa có dữ liệu</text></svg>`;
  }

  const rows = foldTail(data);
  const max = rows[0].value;
  const plotWidth = Math.max(width - LABEL_WIDTH - VALUE_WIDTH, 40);
  const height = rows.length * ROW_HEIGHT;

  const bars = rows
    .map((row, i) => {
      const y = i * ROW_HEIGHT;
      const barY = y + (ROW_HEIGHT - BAR_HEIGHT) / 2;
      const barWidth = max > 0 ? Math.max((row.value / max) * plotWidth, 2) : 2;
      const label = escapeXml(`${row.icon ? row.icon + ' ' : ''}${row.label}`.trim());
      return [
        `<text class="label" x="0" y="${barY + BAR_HEIGHT - 5}" fill="${INK.secondary}" font-size="13">${label}</text>`,
        // rx=4 bo góc đầu thanh; thanh neo vào cùng một đường gốc bên trái.
        `<rect class="bar" x="${LABEL_WIDTH}" y="${barY}" width="${barWidth.toFixed(1)}" height="${BAR_HEIGHT}" rx="4" fill="${rampColor(row.value, max)}"><title>${label}: ${row.value}</title></rect>`,
        `<text class="value" x="${LABEL_WIDTH + plotWidth + 6}" y="${barY + BAR_HEIGHT - 5}" fill="${INK.primary}" font-size="13">${escapeXml(formatCompact(row.value))}</text>`,
      ].join('');
    })
    .join('');

  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">${bars}</svg>`;
}
```

- [ ] **Step 5: Chạy test để xác nhận pass**

Run: `npx vitest run tests/charts/bars.test.js`
Expected: PASS — 13 test.

- [ ] **Step 6: Chạy validator bảng màu**

Run:

```bash
node /private/tmp/claude-502/bundled-skills/2.1.220/e639e8070138e80ce619389b283527cd/dataviz/scripts/validate_palette.js "#15803D,#D97706,#991B1B" --mode light
```

Expected: mọi mục PASS. Đây là ba màu trạng thái, thứ duy nhất trong app dùng màu để phân biệt danh tính. (Ramp sequential không cần kiểm tra tách biệt vì các bước không bao giờ phải phân biệt với nhau bằng mắt.) Bộ ba `#15803D,#B45309,#B91C1C` FAIL ở CVD separation và normal-vision floor; `warning`/`critical` đã được thay bằng bước liền kề cùng thang màu (`#D97706`, `#991B1B`) ở trên.

Nếu có mục FAIL, thay bước màu bị hỏng bằng bước lân cận trên cùng thang màu rồi chạy lại. Không được bỏ qua FAIL.

- [ ] **Step 7: Commit**

```bash
git add src/charts/palette.js src/charts/bars.js tests/charts/bars.test.js
git commit -m "feat(charts): sequential palette and horizontal category bar chart"
```

---

### Task 10: Thanh tiến độ ngân sách

**Files:**
- Create: `src/charts/meter.js`
- Test: `tests/charts/meter.test.js`

**Interfaces:**
- Consumes: `formatVND` từ `src/format.js`, `STATUS`/`INK` từ `src/charts/palette.js`, `escapeXml` từ `src/charts/bars.js`
- Produces:
  - `budgetStatus(spent, budget): 'ok' | 'warning' | 'critical'` — `< 80%` ok, `80–100%` warning, `> 100%` critical
  - `statusLabel(status): string` — nhãn chữ tiếng Việt
  - `meter({ label, spent, budget, width }): string` — trả về chuỗi HTML

- [ ] **Step 1: Viết test thất bại**

`tests/charts/meter.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { meter, budgetStatus, statusLabel } from '../../src/charts/meter.js';

describe('budgetStatus', () => {
  it('dưới 80 phần trăm là ok', () => expect(budgetStatus(50, 100)).toBe('ok'));
  it('từ 80 đến 100 phần trăm là cảnh báo', () => {
    expect(budgetStatus(80, 100)).toBe('warning');
    expect(budgetStatus(100, 100)).toBe('warning');
  });
  it('trên 100 phần trăm là vượt', () => expect(budgetStatus(101, 100)).toBe('critical'));
  it('ngân sách 0 hoặc null coi như ok', () => {
    expect(budgetStatus(50, 0)).toBe('ok');
    expect(budgetStatus(50, null)).toBe('ok');
  });
});

describe('statusLabel', () => {
  it('mỗi trạng thái có một nhãn chữ', () => {
    expect(statusLabel('ok')).toBeTruthy();
    expect(statusLabel('warning')).toBeTruthy();
    expect(statusLabel('critical')).toBeTruthy();
  });
});

describe('meter', () => {
  it('hiện cả số đã tiêu và ngân sách', () => {
    const html = meter({ label: 'Ăn uống', spent: 2450000, budget: 3000000, width: 360 });
    expect(html).toContain('2.450.000đ');
    expect(html).toContain('3.000.000đ');
  });

  it('kèm nhãn chữ khi vượt ngân sách, không chỉ đổi màu', () => {
    const html = meter({ label: 'Ăn uống', spent: 3500000, budget: 3000000, width: 360 });
    expect(html).toContain(statusLabel('critical'));
  });

  it('không để thanh tràn quá 100 phần trăm', () => {
    const html = meter({ label: 'Ăn uống', spent: 9000000, budget: 3000000, width: 360 });
    const pct = Number(/data-fill="([\d.]+)"/.exec(html)[1]);
    expect(pct).toBeLessThanOrEqual(100);
  });

  it('trả về chuỗi rỗng khi danh mục không đặt ngân sách', () => {
    expect(meter({ label: 'Ăn uống', spent: 100, budget: null, width: 360 })).toBe('');
  });

  it('escape ký tự đặc biệt trong nhãn', () => {
    const html = meter({ label: 'A & B', spent: 1, budget: 10, width: 360 });
    expect(html).toContain('A &amp; B');
  });
});
```

- [ ] **Step 2: Chạy test để xác nhận fail**

Run: `npx vitest run tests/charts/meter.test.js`
Expected: FAIL — không resolve được module.

- [ ] **Step 3: Viết src/charts/meter.js**

```js
import { formatVND } from '../format.js';
import { STATUS, INK } from './palette.js';
import { escapeXml } from './bars.js';

const LABELS = {
  ok: 'Trong ngân sách',
  warning: 'Sắp hết',
  critical: 'Đã vượt',
};

export function budgetStatus(spent, budget) {
  if (!budget || budget <= 0) return 'ok';
  const ratio = spent / budget;
  if (ratio > 1) return 'critical';
  if (ratio >= 0.8) return 'warning';
  return 'ok';
}

export function statusLabel(status) {
  return LABELS[status] || LABELS.ok;
}

export function meter({ label, spent, budget, width = 360 }) {
  if (!budget || budget <= 0) return '';

  const status = budgetStatus(spent, budget);
  const fill = Math.min((spent / budget) * 100, 100);
  const color = STATUS[status];

  // Trạng thái luôn đi kèm nhãn chữ — không bao giờ chỉ dựa vào màu.
  return [
    `<div class="meter" style="width:${width}px">`,
    `<div class="meter-head">`,
    `<span class="meter-label">${escapeXml(label)}</span>`,
    `<span class="meter-status" style="color:${color}">${statusLabel(status)}</span>`,
    `</div>`,
    `<div class="meter-track" role="progressbar" aria-valuenow="${Math.round(fill)}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeXml(label)}">`,
    `<div class="meter-fill" data-fill="${fill.toFixed(1)}" style="width:${fill.toFixed(1)}%;background:${color}"></div>`,
    `</div>`,
    `<div class="meter-foot" style="color:${INK.secondary}">${escapeXml(formatVND(spent))} / ${escapeXml(formatVND(budget))}</div>`,
    `</div>`,
  ].join('');
}
```

- [ ] **Step 4: Chạy test để xác nhận pass**

Run: `npx vitest run tests/charts/meter.test.js`
Expected: PASS — 9 test.

- [ ] **Step 5: Commit**

```bash
git add src/charts/meter.js tests/charts/meter.test.js
git commit -m "feat(charts): budget meter with text status labels"
```

---

### Task 11: Đường chi tích luỹ so với đường ngân sách

**Files:**
- Create: `src/charts/cumulative.js`
- Test: `tests/charts/cumulative.test.js`

**Interfaces:**
- Consumes: `INK`, `SEQUENTIAL` từ `src/charts/palette.js`
- Produces:
  - `cumulativeSeries(transactions, daysInMonth): number[]` — mảng độ dài `daysInMonth`, phần tử `i` là tổng chi tích luỹ đến hết ngày `i+1`
  - `cumulativeChart({ series, budget, daysInMonth, today, width, height }): string` — chuỗi SVG

- [ ] **Step 1: Viết test thất bại**

`tests/charts/cumulative.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { cumulativeSeries, cumulativeChart } from '../../src/charts/cumulative.js';

const tx = [
  { date: '2026-08-01', amount: 100000, type: 'Chi' },
  { date: '2026-08-01', amount: 50000, type: 'Chi' },
  { date: '2026-08-03', amount: 200000, type: 'Chi' },
  { date: '2026-08-03', amount: 900000, type: 'Thu' },
];

describe('cumulativeSeries', () => {
  it('cộng dồn theo ngày', () => {
    const s = cumulativeSeries(tx, 31);
    expect(s[0]).toBe(150000);
    expect(s[1]).toBe(150000);
    expect(s[2]).toBe(350000);
  });

  it('bỏ qua khoản thu, chỉ tính chi', () => {
    expect(cumulativeSeries(tx, 31)[30]).toBe(350000);
  });

  it('trả về mảng đúng độ dài số ngày trong tháng', () => {
    expect(cumulativeSeries(tx, 30)).toHaveLength(30);
  });

  it('không có giao dịch thì toàn số 0', () => {
    expect(cumulativeSeries([], 31).every((v) => v === 0)).toBe(true);
  });
});

describe('cumulativeChart', () => {
  const series = cumulativeSeries(tx, 31);

  it('sinh ra một thẻ svg', () => {
    const svg = cumulativeChart({ series, budget: 3000000, daysInMonth: 31, today: 3 });
    expect(svg).toMatch(/^<svg/);
  });

  it('vẽ đường chi thực tế', () => {
    const svg = cumulativeChart({ series, budget: 3000000, daysInMonth: 31, today: 3 });
    expect(svg).toContain('class="spend-line"');
  });

  it('vẽ đường ngân sách khi có ngân sách', () => {
    const svg = cumulativeChart({ series, budget: 3000000, daysInMonth: 31, today: 3 });
    expect(svg).toContain('class="budget-line"');
  });

  it('bỏ đường ngân sách khi không đặt ngân sách', () => {
    const svg = cumulativeChart({ series, budget: null, daysInMonth: 31, today: 3 });
    expect(svg).not.toContain('class="budget-line"');
  });

  it('chỉ vẽ đường chi đến ngày hôm nay, không vẽ tương lai', () => {
    const svg = cumulativeChart({ series, budget: 3000000, daysInMonth: 31, today: 3 });
    const d = /class="spend-line"[^>]*d="([^"]+)"/.exec(svg)[1];
    expect(d.match(/L/g) || []).toHaveLength(2); // 3 điểm = M + 2 lệnh L
  });

  it('dùng một trục y duy nhất — không có nhóm trục thứ hai', () => {
    const svg = cumulativeChart({ series, budget: 3000000, daysInMonth: 31, today: 3 });
    expect(svg).not.toContain('axis-right');
  });

  it('không vỡ khi mọi giá trị đều bằng 0', () => {
    const zeros = new Array(31).fill(0);
    expect(() => cumulativeChart({ series: zeros, budget: 0, daysInMonth: 31, today: 5 })).not.toThrow();
  });
});
```

- [ ] **Step 2: Chạy test để xác nhận fail**

Run: `npx vitest run tests/charts/cumulative.test.js`
Expected: FAIL — không resolve được module.

- [ ] **Step 3: Viết src/charts/cumulative.js**

```js
import { INK, SEQUENTIAL } from './palette.js';

const PAD = { top: 8, right: 8, bottom: 20, left: 8 };

export function cumulativeSeries(transactions, daysInMonth) {
  const perDay = new Array(daysInMonth).fill(0);
  for (const t of transactions) {
    if (t.type !== 'Chi') continue;
    const day = Number(String(t.date).slice(8, 10));
    if (day >= 1 && day <= daysInMonth) perDay[day - 1] += t.amount;
  }
  const out = new Array(daysInMonth);
  let running = 0;
  for (let i = 0; i < daysInMonth; i++) {
    running += perDay[i];
    out[i] = running;
  }
  return out;
}

export function cumulativeChart({
  series,
  budget,
  daysInMonth,
  today,
  width = 360,
  height = 160,
}) {
  const plotW = width - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;

  // Một trục y duy nhất, thang chung cho cả hai đường vì cùng đơn vị đồng.
  const maxValue = Math.max(series[Math.min(today, daysInMonth) - 1] || 0, budget || 0, 1);

  const x = (dayIndex) => PAD.left + (dayIndex / Math.max(daysInMonth - 1, 1)) * plotW;
  const y = (value) => PAD.top + plotH - (value / maxValue) * plotH;

  const visibleDays = Math.min(Math.max(today, 1), daysInMonth);
  const spendPath = series
    .slice(0, visibleDays)
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join('');

  const parts = [
    `<line class="baseline" x1="${PAD.left}" y1="${PAD.top + plotH}" x2="${PAD.left + plotW}" y2="${PAD.top + plotH}" stroke="${INK.grid}" stroke-width="1"/>`,
  ];

  if (budget && budget > 0) {
    // Đường "nếu tiêu đều theo ngân sách": thẳng từ 0 đến hết ngân sách.
    parts.push(
      `<path class="budget-line" d="M${x(0).toFixed(1)},${y(0).toFixed(1)}L${x(daysInMonth - 1).toFixed(1)},${y(budget).toFixed(1)}" fill="none" stroke="${INK.muted}" stroke-width="2" stroke-dasharray="4 4"/>`
    );
  }

  parts.push(
    `<path class="spend-line" d="${spendPath}" fill="none" stroke="${SEQUENTIAL[4]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`
  );

  // Điểm đánh dấu hôm nay, ≥8px để chạm được trên điện thoại.
  const lastValue = series[visibleDays - 1] || 0;
  parts.push(
    `<circle class="today-dot" cx="${x(visibleDays - 1).toFixed(1)}" cy="${y(lastValue).toFixed(1)}" r="4" fill="${SEQUENTIAL[4]}" stroke="#FFFFFF" stroke-width="2"/>`
  );

  parts.push(
    `<text x="${PAD.left}" y="${height - 4}" fill="${INK.muted}" font-size="11">ngày 1</text>`,
    `<text x="${PAD.left + plotW}" y="${height - 4}" fill="${INK.muted}" font-size="11" text-anchor="end">ngày ${daysInMonth}</text>`
  );

  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">${parts.join('')}</svg>`;
}
```

- [ ] **Step 4: Chạy test để xác nhận pass**

Run: `npx vitest run tests/charts/cumulative.test.js`
Expected: PASS — 12 test.

- [ ] **Step 5: Commit**

```bash
git add src/charts/cumulative.js tests/charts/cumulative.test.js
git commit -m "feat(charts): cumulative spend line against budget pace"
```

---

### Task 12: Giao diện — màn cấu hình và màn nhập

**Files:**
- Create: `index.html`, `src/ui/app.js`, `src/ui/setup.js`, `src/ui/input.js`, `src/styles.css`
- Test: (kiểm thử thủ công trên trình duyệt — logic thuần đã được test ở Task 1–11)

**Interfaces:**
- Consumes: `parse` (Task 4), `createLearnedStore` (Task 4), `createConfig` (Task 5), `createDb` (Task 6), `createSync` (Task 8), `DEFAULT_CATEGORIES` (Task 3), `formatVND` (Task 1)
- Produces:
  - `mountApp(root): void` — điểm vào duy nhất, gọi từ `index.html`
  - `mountSetup(root, { config, onDone })`
  - `mountInput(root, { db, sync, learned, categories })`

- [ ] **Step 1: Viết index.html**

```html
<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#1D4ED8">
<title>Chi Tiêu</title>
<link rel="manifest" href="./manifest.webmanifest">
<link rel="stylesheet" href="./src/styles.css">
</head>
<body>
<div id="app"></div>
<script type="module">
import { mountApp } from './src/ui/app.js';
mountApp(document.getElementById('app'));
</script>
</body>
</html>
```

- [ ] **Step 2: Viết src/styles.css**

```css
:root {
  --ink: #0F172A;
  --ink-2: #475569;
  --muted: #94A3B8;
  --grid: #E2E8F0;
  --surface: #FFFFFF;
  --accent: #1D4ED8;
}

@media (prefers-color-scheme: dark) {
  :root {
    --ink: #F1F5F9;
    --ink-2: #CBD5E1;
    --muted: #64748B;
    --grid: #1E293B;
    --surface: #0F172A;
    --accent: #60A5FA;
  }
}

* { box-sizing: border-box; }

body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
  background: var(--surface);
  color: var(--ink);
  padding: env(safe-area-inset-top) 16px env(safe-area-inset-bottom);
}

input, button { font: inherit; }

.entry {
  width: 100%;
  padding: 14px 16px;
  font-size: 18px;
  border: 2px solid var(--grid);
  border-radius: 12px;
  background: var(--surface);
  color: var(--ink);
}

.entry:focus { outline: none; border-color: var(--accent); }

.preview {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  margin-top: 12px;
  color: var(--ink-2);
  font-size: 15px;
}

.preview.invalid { color: var(--muted); }

.chip {
  padding: 4px 10px;
  border: 1px solid var(--grid);
  border-radius: 999px;
  background: transparent;
  color: var(--ink);
  cursor: pointer;
}

.chip[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); }

.picker { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }

.hero { font-size: 48px; font-weight: 700; letter-spacing: -1px; margin: 8px 0 0; }
.hero-sub { color: var(--ink-2); font-size: 14px; margin: 4px 0 20px; }

.meter { margin-bottom: 16px; }
.meter-head { display: flex; justify-content: space-between; font-size: 14px; }
.meter-status { font-weight: 600; }
.meter-track { height: 8px; border-radius: 4px; background: var(--grid); overflow: hidden; margin: 6px 0 4px; }
.meter-fill { height: 100%; border-radius: 4px; }
.meter-foot { font-size: 12px; }

.sync { font-size: 12px; color: var(--muted); margin-top: 8px; min-height: 16px; }

.tabs { display: flex; gap: 8px; margin: 16px 0; }
.tabs button { flex: 1; padding: 10px; border: none; border-radius: 10px; background: var(--grid); color: var(--ink); }
.tabs button[aria-selected="true"] { background: var(--accent); color: #fff; }

section h2 { font-size: 15px; color: var(--ink-2); margin: 24px 0 8px; font-weight: 600; }
```

- [ ] **Step 3: Viết src/ui/setup.js**

```js
export function mountSetup(root, { config, onDone }) {
  root.innerHTML = `
    <h1>Cấu hình lần đầu</h1>
    <p class="hero-sub">Dán vào URL ứng dụng web và chuỗi bí mật. Chỉ nhập một lần.</p>
    <label>URL ứng dụng web</label>
    <input class="entry" id="url" placeholder="https://script.google.com/.../exec" autocapitalize="off" autocorrect="off">
    <label style="display:block;margin-top:16px">Chuỗi bí mật</label>
    <input class="entry" id="secret" placeholder="SHARED_SECRET" autocapitalize="off" autocorrect="off">
    <p class="sync" id="err"></p>
    <button class="chip" id="save" style="margin-top:16px;padding:12px 20px">Lưu</button>
  `;

  const err = root.querySelector('#err');
  root.querySelector('#save').addEventListener('click', () => {
    try {
      config.set({
        url: root.querySelector('#url').value.trim(),
        secret: root.querySelector('#secret').value.trim(),
      });
      onDone();
    } catch (e) {
      err.textContent = e.message;
    }
  });
}
```

- [ ] **Step 4: Viết src/ui/input.js**

```js
import { parse } from '../parser/parse.js';
import { formatVND } from '../format.js';
import { escapeXml } from '../charts/bars.js';

export function mountInput(root, { db, sync, learned, categories, onSaved }) {
  root.innerHTML = `
    <input class="entry" id="entry" placeholder="cà phê 45k" autocomplete="off" autocapitalize="off" enterkeyhint="done">
    <div class="preview" id="preview"></div>
    <div class="picker" id="picker" hidden></div>
    <div class="sync" id="sync"></div>
  `;

  const entry = root.querySelector('#entry');
  const preview = root.querySelector('#preview');
  const picker = root.querySelector('#picker');
  const syncEl = root.querySelector('#sync');

  let current = null;
  let overrideCategory = null;

  function render() {
    current = parse(entry.value, { categories, learned });
    if (!current) {
      preview.className = 'preview invalid';
      preview.textContent = entry.value.trim()
        ? 'Cần có số tiền, ví dụ: cà phê 45k'
        : '';
      picker.hidden = true;
      return;
    }
    if (overrideCategory) {
      current = { ...current, category: overrideCategory.name, icon: overrideCategory.icon, source: 'sửa tay' };
    }
    preview.className = 'preview';
    preview.textContent = `${current.icon} ${current.category} · ${formatVND(current.amount)}${current.note ? ' · ' + current.note : ''}`;
    renderPicker();
  }

  function renderPicker() {
    picker.hidden = false;
    // Tên/icon danh mục đến từ Google Sheet — cùng loại dữ liệu mà bars.js
    // và meter.js đã phải escapeXml. Không escape thì "&" phá markup, còn
    // dấu " phá luôn data-name khiến nút bấm tra sai danh mục.
    picker.innerHTML = categories
      .map((c) => {
        const name = escapeXml(c.name);
        const icon = escapeXml(c.icon || '');
        return `<button class="chip" data-name="${name}" aria-pressed="${c.name === current.category}">${icon} ${name}</button>`;
      })
      .join('');
  }

  picker.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn || !current) return;
    overrideCategory = categories.find((c) => c.name === btn.dataset.name);
    render();
  });

  entry.addEventListener('input', () => {
    overrideCategory = null;
    render();
  });

  entry.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter' || !current) return;
    e.preventDefault();
    await save();
  });

  async function save() {
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    // Người dùng sửa danh mục → dạy cho parser nhớ từ khoá này.
    if (overrideCategory && current.note) {
      learned.learn(current.note, overrideCategory.name);
    }

    await db.add({
      id: crypto.randomUUID(),
      date,
      month: date.slice(0, 7),
      type: current.type,
      category: current.category,
      amount: current.amount,
      note: current.note,
      source: overrideCategory ? 'sửa tay' : 'rule',
      raw: current.raw,
    });

    entry.value = '';
    overrideCategory = null;
    render();
    entry.focus();
    if (onSaved) onSaved();

    // Đồng bộ chạy ngầm — không bao giờ chặn việc lưu.
    syncEl.textContent = 'Đang đồng bộ…';
    const result = await sync.push();
    syncEl.textContent = result.ok ? 'Đã đồng bộ' : 'Sẽ đồng bộ khi có mạng';
  }

  entry.focus();
  render();
}
```

- [ ] **Step 5: Viết src/ui/app.js**

```js
import { createConfig } from '../data/config.js';
import { createDb } from '../data/db.js';
import { createSync } from '../data/sync.js';
import { createLearnedStore } from '../parser/learned.js';
import { DEFAULT_CATEGORIES } from '../parser/categories.js';
import { mountSetup } from './setup.js';
import { mountInput } from './input.js';
import { mountDashboard } from './dashboard.js';

export async function mountApp(root) {
  const config = createConfig(localStorage);

  if (!config.isConfigured()) {
    mountSetup(root, { config, onDone: () => mountApp(root) });
    return;
  }

  const db = createDb();
  await db.ready;
  const sync = createSync({ db, config });
  const learned = createLearnedStore(localStorage);

  // Bảng danh mục lấy từ Sheet nếu kéo về được; không thì dùng bảng mặc định
  // để app vẫn chạy khi offline.
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const remote = await sync.pull(month);
  const categories = remote.categories.length > 0 ? remote.categories : DEFAULT_CATEGORIES;

  root.innerHTML = `
    <div class="tabs">
      <button id="tab-input" aria-selected="true">Nhập</button>
      <button id="tab-view" aria-selected="false">Xem</button>
    </div>
    <div id="screen"></div>
  `;

  const screen = root.querySelector('#screen');
  const tabInput = root.querySelector('#tab-input');
  const tabView = root.querySelector('#tab-view');

  function showInput() {
    tabInput.setAttribute('aria-selected', 'true');
    tabView.setAttribute('aria-selected', 'false');
    mountInput(screen, { db, sync, learned, categories });
  }

  function showDashboard() {
    tabInput.setAttribute('aria-selected', 'false');
    tabView.setAttribute('aria-selected', 'true');
    mountDashboard(screen, { db, sync, categories, month });
  }

  tabInput.addEventListener('click', showInput);
  tabView.addEventListener('click', showDashboard);
  showInput();

  // Có mạng trở lại thì đẩy hàng đợi ngay.
  window.addEventListener('online', () => sync.push());
}
```

- [ ] **Step 6: Kiểm thử thủ công màn nhập**

Run: `npm run serve` rồi mở `http://localhost:8080`

Đối chiếu từng mục:
1. Lần đầu hiện màn cấu hình. Bấm Lưu khi để trống → hiện lỗi, không chuyển màn.
2. Nhập URL + secret thật → chuyển sang màn nhập, con trỏ nằm sẵn trong ô.
3. Gõ `cà phê 45k` → xem trước hiện `🍜 Ăn uống · 45.000đ · cà phê`.
4. Gõ `xyzzy 20k` → hiện `📦 Khác`. Bấm chip `🍜 Ăn uống` → xem trước đổi theo.
5. Enter → ô trống lại, hiện "Đang đồng bộ…" rồi "Đã đồng bộ". Kiểm tra Sheet có dòng mới.
6. Gõ lại `xyzzy 20k` → lần này tự ra `🍜 Ăn uống` (bảng học đã nhớ).
7. Tắt mạng (DevTools → Network → Offline), nhập một khoản → vẫn lưu được, hiện "Sẽ đồng bộ khi có mạng". Bật mạng lại → dòng xuất hiện trên Sheet.

- [ ] **Step 7: Commit**

```bash
git add index.html src/styles.css src/ui/app.js src/ui/setup.js src/ui/input.js
git commit -m "feat(ui): setup screen and expense entry with live preview"
```

---

### Task 13: Giao diện — màn xem và lắp biểu đồ

**Files:**
- Create: `src/ui/dashboard.js`
- Modify: (không có — `app.js` ở Task 12 đã import sẵn `mountDashboard`)

**Interfaces:**
- Consumes: `barChart` (Task 9), `meter` (Task 10), `cumulativeSeries`/`cumulativeChart` (Task 11), `formatVND`/`formatCompact` (Task 1), `db`/`sync` (Task 6, 8)
- Produces: `mountDashboard(root, { db, sync, categories, month }): Promise<void>`

- [ ] **Step 1: Viết src/ui/dashboard.js**

```js
import { barChart, escapeXml } from '../charts/bars.js';
import { meter } from '../charts/meter.js';
import { cumulativeSeries, cumulativeChart } from '../charts/cumulative.js';
import { formatVND } from '../format.js';

function daysInMonth(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

function previousMonth(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function totalSpent(rows) {
  return rows.filter((r) => r.type === 'Chi').reduce((sum, r) => sum + r.amount, 0);
}

function byCategory(rows, categories) {
  const totals = new Map();
  for (const r of rows) {
    if (r.type !== 'Chi') continue;
    totals.set(r.category, (totals.get(r.category) || 0) + r.amount);
  }
  return [...totals.entries()].map(([name, value]) => ({
    label: name,
    value,
    icon: categories.find((c) => c.name === name)?.icon || '📦',
  }));
}

export async function mountDashboard(root, { db, sync, categories, month }) {
  root.innerHTML = '<p class="sync">Đang tải…</p>';

  // Kéo về từ Sheet để có cả dữ liệu nhập từ thiết bị khác; hỏng thì dùng
  // dữ liệu local, không để màn hình trống.
  const remote = await sync.pull(month);
  const local = await db.byMonth(month);
  const merged = new Map();
  for (const r of [...remote.transactions, ...local]) merged.set(r.id, r);
  const rows = [...merged.values()];

  const prev = await sync.pull(previousMonth(month));
  const spent = totalSpent(rows);
  const prevSpent = totalSpent(prev.transactions);

  const width = Math.min(root.clientWidth || 360, 480);
  const days = daysInMonth(month);
  const today = new Date().getDate();

  const totalBudget = categories.reduce((sum, c) => sum + (c.budget || 0), 0);
  const delta =
    prevSpent > 0
      ? `${spent >= prevSpent ? '↑' : '↓'} ${Math.abs(Math.round(((spent - prevSpent) / prevSpent) * 100))}% so với tháng trước`
      : 'Chưa có dữ liệu tháng trước';
  const remaining = totalBudget > 0 ? ` · còn ${formatVND(Math.max(totalBudget - spent, 0))}` : '';

  const meters = categories
    .map((c) => {
      const catSpent = rows
        .filter((r) => r.type === 'Chi' && r.category === c.name)
        .reduce((s, r) => s + r.amount, 0);
      return meter({ label: `${c.icon} ${c.name}`, spent: catSpent, budget: c.budget, width });
    })
    .filter(Boolean)
    .join('');

  root.innerHTML = `
    <p class="hero">${formatVND(spent)}</p>
    <p class="hero-sub">${delta}${remaining}</p>

    <section>
      <h2>Chi theo danh mục</h2>
      ${barChart({ data: byCategory(rows, categories), width })}
    </section>

    ${meters ? `<section><h2>Ngân sách</h2>${meters}</section>` : ''}

    <section>
      <h2>Nhịp chi tiêu</h2>
      ${cumulativeChart({
        series: cumulativeSeries(rows, days),
        budget: totalBudget || null,
        daysInMonth: days,
        today,
        width,
      })}
    </section>

    <section>
      <h2>Giao dịch gần đây</h2>
      <table style="width:100%;border-collapse:collapse;font-size:14px">
        ${rows
          .sort((a, b) => String(b.date).localeCompare(String(a.date)))
          .slice(0, 20)
          // r.date và r.category đến từ Sheet (qua sync.pull()) — cùng loại dữ
          // liệu đã phải escapeXml ở picker (Task 12). Không escape thì "&"/
          // "<" trong một danh mục hay một ô ngày bị sửa tay sẽ phá bảng.
          .map(
            (r) =>
              // formatVND(r.amount) không cần escape: Code.gs luôn Number(t.amount)
              // trước khi ghi, nên kết quả chỉ gồm chữ số, dấu chấm, "đ", "-".
              `<tr><td style="padding:6px 0;color:var(--ink-2)">${escapeXml(r.date)}</td><td>${escapeXml(r.category)}</td><td style="text-align:right">${formatVND(r.amount)}</td></tr>`
          )
          .join('')}
      </table>
    </section>
  `;
}
```

- [ ] **Step 2: Thêm chạm-để-xem-chi-tiết cho thanh danh mục**

`<title>` trong SVG chỉ hiện khi hover, không dùng được trên điện thoại. Thêm vào cuối `mountDashboard`, ngay trước dấu đóng hàm:

```js
  // Chạm vào một thanh → hiện các giao dịch thuộc danh mục đó.
  // Vùng chạm là cả hàng, không chỉ nét vẽ.
  const detail = document.createElement('div');
  detail.className = 'sync';
  root.querySelector('section').appendChild(detail);

  root.querySelector('svg')?.addEventListener('click', (e) => {
    const bar = e.target.closest('.bar');
    if (!bar) return;
    const name = bar.querySelector('title')?.textContent.split(':')[0].replace(/^\S+\s/, '');
    const items = rows.filter((r) => r.type === 'Chi' && r.category === name);
    detail.textContent = items.length
      ? `${name}: ${items.map((r) => `${r.note || r.category} ${formatVND(r.amount)}`).join(' · ')}`
      : '';
  });
```

- [ ] **Step 3: Kiểm thử thủ công màn xem**

Run: `npm run serve`, nhập trước ít nhất 5 giao dịch thuộc 3 danh mục khác nhau, rồi bấm tab **Xem**. Đối chiếu:

1. Số lớn ở đầu đúng bằng tổng các khoản Chi đã nhập.
2. Thanh danh mục sắp giảm dần, thanh dài nhất chạm mép phải vùng vẽ.
3. Đặt ngân sách cho một danh mục trên Sheet (cột `Ngân sách tháng`), tải lại → hiện thanh tiến độ kèm nhãn chữ.
4. Nhập vượt ngân sách danh mục đó → nhãn đổi thành "Đã vượt", màu đổi theo, **và nhãn chữ vẫn đọc được** khi bật chế độ giả lập mù màu trong DevTools.
5. Đường chi tích luỹ chỉ vẽ đến ngày hôm nay, không kéo dài đến cuối tháng.
6. Thu nhỏ cửa sổ xuống 360px → không có thanh cuộn ngang, không có nhãn chồng lên nhau.
7. Bật chế độ tối của hệ điều hành → chữ vẫn đọc được trên nền tối.
8. Chạm vào một thanh danh mục → hiện danh sách giao dịch của danh mục đó bên dưới.

- [ ] **Step 4: Commit**

```bash
git add src/ui/dashboard.js
git commit -m "feat(ui): dashboard with hero total, category bars, budget meters, and spend pace"
```

---

### Task 14: PWA shell — manifest, service worker, deploy

**Files:**
- Create: `manifest.webmanifest`, `sw.js`, `icons/icon-192.png`, `icons/icon-512.png`
- Modify: `index.html` (đăng ký service worker)
- Modify: `docs/SETUP.md` (thêm mục deploy GitHub Pages)

**Interfaces:**
- Consumes: toàn bộ file tĩnh từ Task 1–13
- Produces: app cài được vào màn hình chính, mở được khi offline

- [ ] **Step 1: Viết manifest.webmanifest**

```json
{
  "name": "Chi Tiêu",
  "short_name": "Chi Tiêu",
  "start_url": "./index.html",
  "scope": "./",
  "display": "standalone",
  "orientation": "portrait",
  "background_color": "#FFFFFF",
  "theme_color": "#1D4ED8",
  "icons": [
    { "src": "./icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any maskable" },
    { "src": "./icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable" }
  ]
}
```

- [ ] **Step 2: Tạo hai file icon**

Run:

```bash
mkdir -p icons && python3 -c "
import struct, zlib
def png(path, size, rgb):
    raw = b''.join(b'\x00' + bytes(rgb) * size for _ in range(size))
    def chunk(tag, data):
        c = tag + data
        return struct.pack('>I', len(data)) + c + struct.pack('>I', zlib.crc32(c))
    ihdr = struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b''))
png('icons/icon-192.png', 192, (29, 78, 216))
png('icons/icon-512.png', 512, (29, 78, 216))
"
```

Expected: tạo hai file PNG màu xanh đặc. Đây là icon tạm để PWA cài được; thay bằng icon thật bất cứ lúc nào.

- [ ] **Step 3: Viết sw.js**

```js
const CACHE = 'chitieu-v1';

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './src/styles.css',
  './src/format.js',
  './src/parser/normalize.js',
  './src/parser/amount.js',
  './src/parser/categories.js',
  './src/parser/learned.js',
  './src/parser/parse.js',
  './src/data/config.js',
  './src/data/db.js',
  './src/data/sync.js',
  './src/charts/palette.js',
  './src/charts/bars.js',
  './src/charts/meter.js',
  './src/charts/cumulative.js',
  './src/ui/app.js',
  './src/ui/setup.js',
  './src/ui/input.js',
  './src/ui/dashboard.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);

  // Không bao giờ cache lời gọi tới Apps Script — dữ liệu phải luôn tươi,
  // và một response cũ nằm trong cache sẽ khiến màn hình Xem hiện số sai.
  if (url.hostname.endsWith('google.com') || url.hostname.endsWith('googleusercontent.com')) {
    return;
  }

  // App shell: trả cache trước cho nhanh, đồng thời cập nhật ngầm.
  e.respondWith(
    caches.match(e.request).then((cached) => {
      const network = fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
```

- [ ] **Step 4: Đăng ký service worker trong index.html**

Thêm ngay trước `</body>`, sau khối `<script type="module">` đã có:

```html
<script>
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js'));
}
</script>
```

- [ ] **Step 5: Thêm mục deploy vào docs/SETUP.md**

Chèn vào cuối file:

````markdown
## 6. Deploy lên GitHub Pages

1. Tạo repo trên GitHub, push toàn bộ code lên:

```bash
git remote add origin git@github.com:<user>/chi-tieu.git && git push -u origin main
```

2. Trên GitHub: **Settings → Pages → Source: Deploy from a branch → Branch: main / (root)** → Save.
3. Đợi vài phút, app chạy ở `https://<user>.github.io/chi-tieu/`.

HTTPS là bắt buộc để service worker và tính năng cài vào màn hình chính hoạt động. GitHub Pages cấp HTTPS sẵn.

Repo để public cũng an toàn: URL ứng dụng web và shared secret chỉ nằm trong trình duyệt của bạn, không có trong code.
````

- [ ] **Step 6: Chạy toàn bộ test**

Run: `npm test`
Expected: PASS — toàn bộ test của Task 1–11.

- [ ] **Step 7: Kiểm thử thủ công PWA**

Deploy lên GitHub Pages rồi đối chiếu:

1. Mở URL Pages trên máy tính → DevTools → Application → Service Workers: hiện `activated and is running`.
2. Application → Manifest: không có lỗi, hiện đủ hai icon.
3. Chuyển Network sang Offline, tải lại trang → app vẫn mở được, vẫn nhập được.
4. Mở URL trên iPhone bằng Safari → Chia sẻ → Thêm vào Màn hình chính → mở từ icon: chạy toàn màn hình, không có thanh địa chỉ.
5. Trên iPhone bật Chế độ máy bay, nhập một khoản → lưu được. Tắt Chế độ máy bay, mở lại app → dòng xuất hiện trên Sheet.
6. Đo thời gian từ lúc chạm icon đến lúc gõ được ký tự đầu tiên: phải dưới 2 giây ở lần mở thứ hai trở đi.

- [ ] **Step 8: Commit**

```bash
git add manifest.webmanifest sw.js icons/ index.html docs/SETUP.md
git commit -m "feat(pwa): add manifest, offline service worker, and deploy guide"
```

---

### Task 15: Fallback Gemini cho câu không khớp danh mục (tuỳ chọn, mặc định tắt)

**Files:**
- Modify: `apps-script/Code.gs` — thêm hàm `guessCategory_` và móc vào `doPost`

**Interfaces:**
- Consumes: hợp đồng HTTP ở Task 7
- Produces: không đổi hợp đồng. Giao dịch gửi lên với `category: "Khác"` có thể được ghi xuống Sheet với danh mục khác và `Nguồn = "ai"`.

**Nguyên tắc bắt buộc:** không có `GEMINI_API_KEY` thì bỏ qua hoàn toàn. Gọi lỗi, hết quota, hay trả về rác thì giữ nguyên `"Khác"`. **Không bao giờ để bước này chặn việc ghi giao dịch.**

- [ ] **Step 1: Xác minh tên model Gemini còn dùng được**

Lấy API key miễn phí tại https://aistudio.google.com rồi chạy:

```bash
curl -s "https://generativelanguage.googleapis.com/v1beta/models?key=$GEMINI_API_KEY" | grep -o '"name": "models/[^"]*"' | head -20
```

Expected: danh sách model khả dụng. Chọn một model flash (rẻ và nhanh nhất) và ghi lại tên chính xác — dùng ở Step 2. Không đoán tên model.

- [ ] **Step 2: Thêm guessCategory_ vào apps-script/Code.gs**

Chèn vào trước hàm `doPost`:

```js
function geminiModel_() {
  var props = PropertiesService.getScriptProperties();
  // Thay giá trị mặc định bằng tên model đã xác minh ở Step 1.
  return props.getProperty('GEMINI_MODEL') || 'gemini-2.0-flash';
}

function guessCategory_(rawText, categoryNames) {
  var key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!key || !rawText) return null;

  // try bọc từ đây, kể cả phần dựng prompt — guessCategory_ phải tự nó không
  // bao giờ throw, không được dựa vào việc bên gọi luôn truyền categoryNames
  // là mảng hợp lệ. Hiện tại chỉ có một nơi gọi và nó luôn an toàn, nhưng
  // thuộc tính "không chặn việc ghi" phải nằm trong chính hàm này.
  try {
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/'
      + geminiModel_() + ':generateContent?key=' + encodeURIComponent(key);

    var prompt = 'Phân loại khoản chi tiêu sau vào đúng một danh mục.\n'
      + 'Câu: "' + rawText + '"\n'
      + 'Các danh mục hợp lệ: ' + categoryNames.join(', ') + '\n'
      + 'Chỉ trả về đúng tên danh mục, không giải thích, không dấu câu.';

    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      muteHttpExceptions: true,
      payload: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 20 }
      })
    });

    if (res.getResponseCode() !== 200) return null;

    var body = JSON.parse(res.getContentText());
    var text = body.candidates
      && body.candidates[0]
      && body.candidates[0].content
      && body.candidates[0].content.parts
      && body.candidates[0].content.parts[0]
      && body.candidates[0].content.parts[0].text;
    if (!text) return null;

    var answer = String(text).trim();
    // Chỉ chấp nhận nếu model trả về đúng một tên có trong danh sách.
    for (var i = 0; i < categoryNames.length; i++) {
      if (categoryNames[i].toLowerCase() === answer.toLowerCase()) return categoryNames[i];
    }
    return null;
  } catch (err) {
    // Mọi lỗi đều nuốt: hết quota, mất mạng, JSON hỏng.
    return null;
  }
}
```

- [ ] **Step 3: Móc vào doPost**

Trong `doPost`, thay khối dựng `rows.push(...)` bằng:

```js
    var category = t.category;
    var source = t.source || 'rule';

    // Chỉ hỏi Gemini khi rule đã bó tay. Không có key thì trả null ngay.
    if (category === 'Khác') {
      var names = readCategories_().map(function (c) { return c.name; });
      var guessed = guessCategory_(t.raw, names);
      if (guessed && guessed !== 'Khác') {
        category = guessed;
        source = 'ai';
      }
    }

    rows.push([
      new Date(),
      t.date,
      t.type,
      category,
      Number(t.amount),
      t.note || '',
      source,
      t.raw || '',
      t.id
    ]);
```

- [ ] **Step 4: Kiểm thử — chưa đặt key thì phải im lặng bỏ qua**

Đảm bảo Script Property `GEMINI_API_KEY` **chưa** tồn tại, triển khai lại web app, rồi chạy:

```bash
curl -sL -X POST "$WEBAPP_URL" -H 'Content-Type: text/plain;charset=utf-8' -d '{"secret":"'"$SECRET"'","transactions":[{"id":"gem-1","date":"2026-08-07","type":"Chi","category":"Khác","amount":20000,"note":"xyzzy","source":"rule","raw":"xyzzy 20k"}]}'
```

Expected: `{"ok":true,"saved":["gem-1"],...}`, Sheet có dòng với Danh mục = `Khác`, Nguồn = `rule`. Không có lỗi, không chậm.

- [ ] **Step 5: Kiểm thử — có key thì phân loại được**

Thêm Script Property `GEMINI_API_KEY` (và `GEMINI_MODEL` nếu tên model khác mặc định), triển khai lại, rồi chạy:

```bash
curl -sL -X POST "$WEBAPP_URL" -H 'Content-Type: text/plain;charset=utf-8' -d '{"secret":"'"$SECRET"'","transactions":[{"id":"gem-2","date":"2026-08-07","type":"Chi","category":"Khác","amount":85000,"note":"cắt tóc","source":"rule","raw":"cắt tóc 85k"}]}'
```

Expected: Sheet có dòng với Nguồn = `ai` và một danh mục hợp lệ (không nhất thiết phải là danh mục bạn nghĩ — chỉ cần nằm trong bảng `Danh mục`).

- [ ] **Step 6: Kiểm thử — key sai vẫn không làm hỏng gì**

Đổi `GEMINI_API_KEY` thành `sai-be-bet`, triển khai lại, gửi lại lệnh ở Step 5 với `id` mới.

Expected: vẫn `ok:true`, dòng vẫn được ghi với Danh mục `Khác` và Nguồn `rule`. Đây là kiểm thử quan trọng nhất của task này — nó chứng minh lỗi AI không chặn việc ghi nhận chi tiêu.

Xoá các dòng `gem-*` khỏi Sheet sau khi kiểm thử xong.

- [ ] **Step 7: Commit**

```bash
git add apps-script/Code.gs
git commit -m "feat(backend): optional Gemini fallback for uncategorised entries"
```

---

## Kiểm tra sau khi hoàn thành

Chạy các lệnh sau, tất cả phải xanh:

```bash
npm test
```

Đối chiếu với tiêu chí thành công trong spec:

- [ ] Nhập một khoản quen thuộc trong dưới 5 giây, không cần mạng.
- [ ] Sửa danh mục một lần → lần sau parser đoán đúng.
- [ ] Mở app lên thấy ngay tổng chi tháng này và tình trạng ngân sách.
- [ ] Không cần API key nào để app chạy được.
- [ ] Repo để public an toàn — không có URL hay secret trong code.
