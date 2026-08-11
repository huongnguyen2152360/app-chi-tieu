const CACHE = 'chitieu-v3';

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  // Icon nằm trong manifest chứ không nằm dưới src/ — thiếu ở đây thì bản cài
  // offline lần đầu không có icon màn hình chính.
  './icons/icon-192.png',
  './icons/icon-512.png',
  './src/styles.css',
  // Vendor bằng file tải sẵn, không qua CDN lúc chạy — nếu thiếu ở đây thì
  // lần cài offline đầu tiên mất hết token màu/bo góc/đổ bóng của Open Props.
  './src/vendor/open-props-1.7.23.min.css',
  './src/vendor/open-props-normalize-1.7.23.min.css',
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
  './src/ui/imageCapture.js',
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
