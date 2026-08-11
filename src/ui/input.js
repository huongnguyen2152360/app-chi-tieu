import { parse } from '../parser/parse.js';
import { formatVND } from '../format.js';
import { escapeXml } from '../charts/bars.js';
import { readImageAsBase64 } from './imageCapture.js';

function todayString() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function photoErrorMessage(error) {
  if (error === 'unauthorized' || error === 'not_configured') {
    return 'Configuration error — check the URL/secret';
  }
  if (error === 'gemini_not_configured') {
    return 'Add a GEMINI_API_KEY in Apps Script first — see docs/SETUP.md';
  }
  return 'Could not read the photo — try again';
}

export function mountInput(root, { db, sync, learned, categories, onSaved }) {
  root.innerHTML = `
    <div class="card">
      <div class="entry-row">
        <input class="entry" id="entry" placeholder="cà phê 45k" autocomplete="off" autocapitalize="off" enterkeyhint="done">
        <button type="button" class="btn-photo" id="photo-btn" aria-label="Add from photo">📷</button>
        <input type="file" id="photo-input" accept="image/*" capture="environment" hidden>
      </div>
      <div class="preview" id="preview"></div>
      <div class="picker" id="picker" hidden></div>
      <div class="sync" id="sync"></div>
    </div>
  `;

  const entry = root.querySelector('#entry');
  const preview = root.querySelector('#preview');
  const picker = root.querySelector('#picker');
  const syncEl = root.querySelector('#sync');
  const photoBtn = root.querySelector('#photo-btn');
  const photoInput = root.querySelector('#photo-input');

  let current = null;
  let overrideCategory = null;
  // Khoản chi đọc được từ ảnh — còn hiệu lực cho tới khi người dùng gõ lại
  // vào ô nhập, lúc đó quay về chế độ phân tích văn bản như cũ.
  let imageResult = null;

  function render() {
    current = imageResult ? { ...imageResult } : parse(entry.value, { categories, learned });

    if (!current) {
      preview.className = 'preview invalid';
      preview.textContent = entry.value.trim()
        ? 'Amount required, e.g.: cà phê 45k'
        : '';
      picker.hidden = true;
      return;
    }
    if (overrideCategory) {
      current = { ...current, category: overrideCategory.name, icon: overrideCategory.icon };
    }
    preview.className = 'preview';
    preview.textContent = `${current.icon} ${current.category} · ${formatVND(current.amount)}${current.note ? ' · ' + current.note : ''}`;
    renderPicker();
  }

  function renderPicker() {
    picker.hidden = false;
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
    imageResult = null;
    overrideCategory = null;
    render();
  });

  entry.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter' || !current) return;
    e.preventDefault();
    await save();
  });

  photoBtn.addEventListener('click', () => photoInput.click());

  photoInput.addEventListener('change', async () => {
    const file = photoInput.files[0];
    photoInput.value = '';
    if (file) await handlePhoto(file);
  });

  async function handlePhoto(file) {
    overrideCategory = null;
    imageResult = null;
    entry.value = '';
    preview.className = 'preview';
    preview.textContent = '';
    picker.hidden = true;
    syncEl.textContent = 'Reading photo…';

    try {
      const { base64, mimeType } = await readImageAsBase64(file);
      const res = await sync.parseImage(base64, mimeType);
      if (!res.ok) {
        syncEl.textContent = photoErrorMessage(res.error);
        return;
      }

      const r = res.result || {};
      if (typeof r.amount !== 'number' || r.amount <= 0) {
        syncEl.textContent = "Couldn't find an amount in that photo — try typing it instead";
        return;
      }

      const known = categories.find((c) => c.name === r.category);
      imageResult = {
        amount: r.amount,
        type: r.type === 'Thu' ? 'Thu' : 'Chi',
        category: known ? known.name : categories[categories.length - 1]?.name || 'Khác',
        icon: known ? known.icon : '📦',
        note: [r.method, r.note].filter(Boolean).join(' · '),
        raw: '',
        date: r.date || null,
      };
      syncEl.textContent = '';
      render();
    } catch {
      syncEl.textContent = 'Could not read the photo — try again';
    }
  }

  async function save() {
    const date = current.date || todayString();

    // Cả thân hàm nằm trong try/catch: IndexedDB (db.add) hay localStorage
    // (learned.learn) hỏng thì trước đây lời hứa bị treo im lặng — ô nhập
    // không xoá, không một dòng báo, người dùng tưởng đã lưu.
    try {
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
        source: overrideCategory ? 'sửa tay' : imageResult ? 'ai_image' : 'rule',
        raw: current.raw,
      });
    } catch {
      syncEl.textContent = 'Could not save locally — try again';
      return;
    }

    entry.value = '';
    overrideCategory = null;
    imageResult = null;
    render();
    entry.focus();
    if (onSaved) onSaved();

    // Đồng bộ chạy ngầm — không bao giờ chặn việc lưu.
    syncEl.textContent = 'Syncing…';
    const result = await sync.push();
    if (result.ok) {
      syncEl.textContent = 'Synced';
    } else if (result.error === 'unauthorized' || result.error === 'not_configured') {
      // Gõ nhầm secret lúc cài đặt trông y hệt mất mạng: hàng đợi cứ dài ra
      // mãi mà không bao giờ lên Sheet. Phải tách hẳn ra khỏi lỗi mạng.
      syncEl.textContent = 'Configuration error — check the URL/secret';
    } else {
      syncEl.textContent = 'Will sync when back online';
    }
  }

  entry.focus();
  render();
}
