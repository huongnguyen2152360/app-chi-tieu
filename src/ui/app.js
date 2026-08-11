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

  let db;
  try {
    // createDb() gọi indexedDB.open() ngay, và lệnh này ném lỗi đồng bộ khi
    // trình duyệt chặn storage — nên nó phải nằm trong try cùng db.ready.
    db = createDb();
    await db.ready;
  } catch {
    // IndexedDB có thể hỏng hẳn (Safari private mode, hết quota, profile lỗi).
    // Phải nói ra — trước đây lỗi ở đây để lại <div id="app"> trống vĩnh viễn
    // vì index.html gọi mountApp() không kèm .catch().
    root.innerHTML = '<p class="sync">Could not open local storage. Try reloading the page.</p>';
    return;
  }

  const sync = createSync({ db, config });
  const learned = createLearnedStore(localStorage);

  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  // Bảng danh mục lấy từ Sheet nếu kéo về được; không thì dùng bảng mặc định
  // để app vẫn chạy khi offline. Biến thay đổi được (không phải const) vì màn
  // hình phải đọc bảng mới nhất, kể cả khi mạng về sau lúc vẽ lần đầu.
  let categories = DEFAULT_CATEGORIES;

  root.innerHTML = `
    <div class="tabs">
      <button id="tab-input" aria-selected="true">Add</button>
      <button id="tab-view" aria-selected="false">Overview</button>
    </div>
    <div id="screen"></div>
  `;

  const screen = root.querySelector('#screen');
  const tabInput = root.querySelector('#tab-input');
  const tabView = root.querySelector('#tab-view');

  // Màn hình đang mở, để vẽ lại được khi danh mục từ Sheet về sau.
  let showCurrent = showInput;

  function showInput() {
    showCurrent = showInput;
    tabInput.setAttribute('aria-selected', 'true');
    tabView.setAttribute('aria-selected', 'false');
    mountInput(screen, { db, sync, learned, categories });
  }

  function showDashboard() {
    showCurrent = showDashboard;
    tabInput.setAttribute('aria-selected', 'false');
    tabView.setAttribute('aria-selected', 'true');
    mountDashboard(screen, { db, sync, categories, month });
  }

  tabInput.addEventListener('click', showInput);
  tabView.addEventListener('click', showDashboard);
  showInput();

  // Kéo danh mục ở NỀN. Màn hình nhập phải gõ được ngay sau khi mở IndexedDB;
  // chờ một vòng mạng ở đây từng làm app trắng trang khi sóng yếu.
  sync
    .pull(month)
    .then((remote) => {
      if (!remote.categories || remote.categories.length === 0) return;
      categories = remote.categories;
      // Đang gõ dở thì đừng vẽ lại — sẽ mất chữ. Lần mở màn hình sau đã dùng
      // bảng mới, vì showInput/showDashboard đọc biến categories mỗi lần gọi.
      const entry = screen.querySelector('#entry');
      if (entry && entry.value.trim()) return;
      showCurrent();
    })
    .catch(() => {
      // pull() tự nuốt lỗi rồi; catch này chỉ để không có promise treo lơ lửng.
    });

  // Có mạng trở lại thì đẩy hàng đợi ngay.
  window.addEventListener('online', () => sync.push());
}
