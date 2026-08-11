import { parse } from '../parser/parse.js';
import { formatVND } from '../format.js';
import { escapeXml } from '../charts/bars.js';

export function mountInput(root, { db, sync, learned, categories, onSaved }) {
  root.innerHTML = `
    <div class="card">
      <input class="entry" id="entry" placeholder="cà phê 45k" autocomplete="off" autocapitalize="off" enterkeyhint="done">
      <div class="preview" id="preview"></div>
      <div class="picker" id="picker" hidden></div>
      <div class="sync" id="sync"></div>
    </div>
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
        ? 'Amount required, e.g.: cà phê 45k'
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
        source: overrideCategory ? 'sửa tay' : 'rule',
        raw: current.raw,
      });
    } catch {
      syncEl.textContent = 'Could not save locally — try again';
      return;
    }

    entry.value = '';
    overrideCategory = null;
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
