/* San Seminovos — service worker.
   Regra dura: nunca cachear dado autenticado (painel, chat, CRM, alertas, API).
   Só arquivos estáticos versionados e a página offline. */
const CACHE = "san-estatico-v2";
const ESTATICOS = ["/offline.html", "/icons/icone-192.png", "/icons/icone-512.png"];
const PRIVADO = ["/painel", "/mensagens", "/alertas", "/favoritos", "/visitas", "/admin", "/api", "/entrar", "/auth"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(ESTATICOS.map((u) => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((chaves) => Promise.all(chaves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (PRIVADO.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`))) return; // rede direto, sem cache
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(
      caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
        if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); }
        return r;
      })),
    );
    return;
  }
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")));
  }
});
self.addEventListener("push", (e) => {
  let dados = {};
  try { dados = e.data ? e.data.json() : {}; } catch { dados = { texto: e.data ? e.data.text() : "" }; }
  const titulo = dados.titulo || "San Seminovos";
  e.waitUntil(self.registration.showNotification(titulo, {
    body: dados.texto || "Você tem uma novidade.",
    icon: "/icons/icone-192.png",
    badge: "/icons/icone-192.png",
    tag: dados.tag || "san",
    data: { url: dados.url || "/" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const bruto = String(e.notification.data?.url || "/");
  const alvo = new URL(bruto.startsWith("/") && !bruto.startsWith("//") ? bruto : "/", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((janelas) => {
      for (const j of janelas) if (j.url === alvo && "focus" in j) return j.focus();
      return self.clients.openWindow(alvo);
    }),
  );
});
