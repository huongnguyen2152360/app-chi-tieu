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
