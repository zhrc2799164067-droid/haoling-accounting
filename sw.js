const CACHE_NAME = 'haoling-pwa-v50';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json?v=48',
  './favicon.ico?v=48',
  './icon-16.png?v=48',
  './icon-32.png?v=48',
  './icon-48.png?v=48',
  './icon-72.png?v=48',
  './icon-96.png?v=48',
  './icon-120.png?v=48',
  './icon-128.png?v=48',
  './icon-144.png?v=48',
  './icon-152.png?v=48',
  './icon-167.png?v=48',
  './icon-180.png?v=48',
  './icon-192.png?v=48',
  './icon-256.png?v=48',
  './icon-384.png?v=48',
  './icon-512.png?v=48'
];

// 安装时缓存静态资源，并立即跳过等待
// 用逐个 cache.add 而非 addAll：任何一个 404 都不会让整批缓存失败
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(STATIC_ASSETS.map((u) => cache.add(u))))
      .then((results) => {
        const failed = results.filter((r) => r.status === 'rejected').length;
        if (failed) console.warn('SW 预缓存有 ' + failed + ' 项失败，其余正常');
      })
      .catch((err) => {
        console.warn('Service Worker 缓存静态资源失败:', err);
      })
  );
  self.skipWaiting();
});

// 激活时清理旧缓存，立即接管所有客户端
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    }).then(() => {
      return self.clients.claim();
    })
  );
});

// 接收来自页面的消息
self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') {
    self.skipWaiting();
  }
});

// 拦截请求
self.addEventListener('fetch', (event) => {
  // 跳过非 GET 请求（POST/PUT 等云同步操作直接走网络）
  if (event.request.method !== 'GET') {
    return;
  }

  const url = new URL(event.request.url);

  // 跨域请求（如 jsonblob.com 云同步 API）直接走网络，不缓存
  if (url.origin !== self.location.origin) {
    return;
  }

  // HTML 导航请求：网络优先，确保总是拿到最新版本
  if (event.request.mode === 'navigate' || event.request.destination === 'document') {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache);
            });
          }
          return networkResponse;
        })
        .catch(() => {
          // 网络失败时返回缓存的页面
          return caches.match('./index.html');
        })
    );
    return;
  }

  // 其他静态资源：缓存优先，后台更新
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const responseToCache = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(event.request, responseToCache);
              });
            }
          })
          .catch(() => {});
        return cachedResponse;
      }

      return fetch(event.request)
        .then((networkResponse) => {
          if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
            return networkResponse;
          }
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
          return networkResponse;
        })
        .catch(() => {
          return caches.match('./index.html');
        });
    })
  );
});
