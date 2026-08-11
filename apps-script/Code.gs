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

function geminiModel_() {
  var props = PropertiesService.getScriptProperties();
  // Thay giá trị mặc định bằng tên model đã xác minh ở Step 1.
  return props.getProperty('GEMINI_MODEL') || 'gemini-2.0-flash';
}

function guessCategory_(rawText, categoryNames) {
  var key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!key || !rawText) return null;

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

function parseReceiptImage_(base64, mimeType, categoryNames) {
  var key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!key) return { ok: false, error: 'gemini_not_configured' };

  try {
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/'
      + geminiModel_() + ':generateContent?key=' + encodeURIComponent(key);

    var prompt = 'Đây là ảnh chụp màn hình một giao dịch chi tiêu hoặc thu nhập '
      + '(có thể từ app ngân hàng, Apple Pay, ví điện tử như Momo/ZaloPay, '
      + 'app gọi xe/đặt đồ ăn như Grab/ShopeeFood, hoặc một biên lai).\n'
      + 'Đọc thông tin trong ảnh và trả về đúng một object JSON, không kèm giải thích, theo schema:\n'
      + '{\n'
      + '  "date": "yyyy-MM-dd nếu đọc được, null nếu không thấy",\n'
      + '  "amount": số tiền dạng số nguyên VNĐ không có dấu chấm/phẩy (null nếu không đọc được),\n'
      + '  "type": "Chi" hoặc "Thu",\n'
      + '  "method": "phương thức thanh toán nhận diện được, ví dụ Apple Pay, Thẻ **1234, Momo, Tiền mặt (null nếu không rõ)",\n'
      + '  "category": "chọn đúng một trong các tên sau: ' + categoryNames.join(', ') + '",\n'
      + '  "note": "một câu ngắn tiếng Việt mô tả giao dịch, gồm cả tên đơn vị/app nếu đọc được"\n'
      + '}';

    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      muteHttpExceptions: true,
      payload: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType, data: base64 } }
          ]
        }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json' }
      })
    });

    if (res.getResponseCode() !== 200) return { ok: false, error: 'gemini_error' };

    var body = JSON.parse(res.getContentText());
    var text = body.candidates
      && body.candidates[0]
      && body.candidates[0].content
      && body.candidates[0].content.parts
      && body.candidates[0].content.parts[0]
      && body.candidates[0].content.parts[0].text;
    if (!text) return { ok: false, error: 'gemini_error' };

    var parsed = JSON.parse(text);

    var category = 'Khác';
    for (var i = 0; i < categoryNames.length; i++) {
      if (categoryNames[i].toLowerCase() === String(parsed.category || '').toLowerCase()) {
        category = categoryNames[i];
        break;
      }
    }

    var amount = Number(parsed.amount);
    if (!isFinite(amount) || amount < 0) amount = null;

    return {
      ok: true,
      result: {
        date: /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : null,
        amount: amount,
        type: parsed.type === 'Thu' ? 'Thu' : 'Chi',
        method: parsed.method || null,
        category: category,
        note: parsed.note || ''
      }
    };
  } catch (err) {
    // Mọi lỗi đều gói lại thành một mã lỗi rõ ràng: hết quota, mất mạng,
    // JSON hỏng — client cần phân biệt được với "chưa cấu hình key".
    return { ok: false, error: 'gemini_error' };
  }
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

  if (body.action === 'parse_image') {
    var names = readCategories_().map(function (c) { return c.name; });
    return json_(parseReceiptImage_(body.image, body.mimeType, names));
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
