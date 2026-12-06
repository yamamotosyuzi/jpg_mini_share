self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  // ネットワーク優先でリクエストを処理
  event.respondWith(fetch(event.request));
});
