// 纯离线 Service Worker（仅用于外部域名 iOS Safari / 桌面 PWA；Capacitor 本地原生端自动清理自毁）
const CACHE_NAME = 'timebook-pwa-v2';
const IS_NATIVE_LOCALHOST =
  self.location.hostname === 'localhost' &&
  (!self.location.port || self.location.port === '443' || self.location.port === '80');

self.addEventListener('install', (event) => {
  self.skipWaiting();
  if (IS_NATIVE_LOCALHOST) {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).catch(() => {})
    );
    return;
  }
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(['./', './index.html', './manifest.webmanifest']).catch(() => {});
    })
  );
});

self.addEventListener('activate', (event) => {
  if (IS_NATIVE_LOCALHOST) {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .then(() => self.registration.unregister())
        .catch(() => {})
    );
    return;
  }
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (IS_NATIVE_LOCALHOST || event.request.method !== 'GET') return;
  // PWA 端改用 Network-First（网络优先，离线回退缓存），保证更新立即可见
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
