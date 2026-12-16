/* Quaderno — funciona offline: o app vem do cache quando não há rede; as páginas já vistas também. */
const SHELL = "quaderno-app-v1";
const IMGS = "quaderno-paginas";
const FILES = ["./", "index.html", "boot.js", "sync.js", "app.js", "styles.css", "web.css", "manifest.webmanifest",
  "assets/icon-192.png", "assets/icon-512.png", "fonts/Inter-Regular.otf", "fonts/Inter-Medium.otf", "fonts/Inter-SemiBold.otf", "fonts/Lora-Variable.ttf", "fonts/Lora-Italic-Variable.ttf"];

self.addEventListener("install", (e) => { e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("quaderno-app-") && k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // app: rede primeiro (para pegar atualizações), cache quando estiver offline
    e.respondWith(fetch(req).then((r) => { if (r.ok) { const c = r.clone(); caches.open(SHELL).then((ca) => ca.put(req, c)); } return r; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match("index.html"))));
    return;
  }
  if (url.pathname.includes("/storage/v1/object/sign/conteudo/")) {
    // páginas do caderno: o endereço assinado muda, a imagem não; guarda pela parte fixa do endereço
    const key = url.origin + url.pathname;
    e.respondWith(caches.open(IMGS).then((ca) => ca.match(key).then((hit) => hit || fetch(req).then((r) => { if (r.ok) ca.put(key, r.clone()); return r; }))));
  }
});
