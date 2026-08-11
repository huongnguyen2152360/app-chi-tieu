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
