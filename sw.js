// 離線快取：讓 APP 在第一次連網開啟後，沒有網路也能使用
const CACHE = 'ledger-v6';
const FILES = ['./', './index.html', './manifest.json', './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png'];
const NETWORK_TIMEOUT = 3000;   // 網路 3 秒沒回應就改用快取（避免「有連 Wi-Fi 但沒網路」時一直卡住）

self.addEventListener('install', e => {
  // 逐一快取：某個檔案抓不到（例如漏傳圖示）也不會讓整個離線快取失敗
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(FILES.map(f => c.add(new Request(f, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function fromNetwork(req) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), NETWORK_TIMEOUT);
    fetch(req).then(res => {
      clearTimeout(timer);
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      resolve(res);
    }, err => { clearTimeout(timer); reject(err); });
  });
}

// 先抓網路（取得最新版），失敗或逾時改用快取；開啟頁面時找不到對應快取，就用快取的 index.html
self.addEventListener('fetch', e => {
  const req = e.request;
  // 只處理本站檔案；Google Sheet 同步請求直接走網路
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fromNetwork(req).catch(async () => {
      const cached = await caches.match(req, { ignoreSearch: true });
      if (cached) return cached;
      if (req.mode === 'navigate') {
        const page = await caches.match('./index.html') || await caches.match('./');
        if (page) return page;
      }
      return new Response('離線中，且尚未快取此檔案', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    })
  );
});
