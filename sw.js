// Service worker: la app abre rápido y sin conexión muestra la última versión.
// Los datos (Supabase) nunca se guardan en caché.
const CACHE = "5amclub-v50";
const SHELL = ["./", "index.html", "css/app.css", "js/config.js", "js/rules.js", "js/api-supabase.js", "js/api-demo.js", "js/frases.js", "js/app.js",
  "manifest.webmanifest", "icons/logo-96.png", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.hostname.endsWith("supabase.co")) return;
  // Red primero (para recibir actualizaciones), caché si no hay conexión
  e.respondWith(
    fetch(url.origin === location.origin ? new Request(e.request, { cache: "no-cache" }) : e.request).then(res => {
      if (res.ok && (url.origin === location.origin || url.hostname.includes("jsdelivr") || url.hostname.includes("gstatic") || url.hostname.includes("googleapis"))) {
        const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match("index.html")))
  );
});
