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
