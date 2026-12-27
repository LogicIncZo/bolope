const APP_VERSION = "0.0.1";
const CACHE_REV = 11;
const CACHE = `bolo-pay-v${APP_VERSION}-r${CACHE_REV}`;
const SHARE_CACHE = "bolo-pay-share-v1";
const ASSETS = [
  "./index.html",
  "./encoder.html",
  "./pay-parse.js",
  "./version.js",
  "./LICENSE",
  "./info-i18n.js",
  "./ui-i18n.js",
  "./privacy.html",
  "./upiqr.wasm",
  "./vendor/jsQR.js",
  "./capture-worklet.js",
  "./tinyasr-worker.js",
  "./vendor/tinyasr/tinyasr.wasm",
  "./vendor/tinyasr/tinyasr-relaxed.wasm",
  "./vendor/tinyasr/LICENSE",
  "./vendor/tinyasr/NOTICE-tinyasr.txt",
  "./vendor/tinyasr/LICENSE-silero-vad.txt",
  "./shruti-worker.js",
  "./vendor/shruti/needle.js",
  "./vendor/shruti/needle.wasm",
  "./vendor/shruti/LICENSE-needle.txt",
  "./vendor/shruti/LICENSE-shruti.txt",
  "./vendor/shruti/NOTICE-needle.txt",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./fonts/bricolage-grotesque-latin.woff2",
  "./audio/chime.mp3",
  "./audio/phrases/en-in/0.mp3",
  "./audio/phrases/en-in/1.mp3",
  "./audio/phrases/en-in/2.mp3",
  "./audio/phrases/en-in/3.mp3",
  "./audio/phrases/en-in/4.mp3",
  "./audio/phrases/en-in/5.mp3",
  "./audio/phrases/en-in/6.mp3",
  "./audio/phrases/hi-in/0.mp3",
  "./audio/phrases/hi-in/1.mp3",
  "./audio/phrases/hi-in/2.mp3",
  "./audio/phrases/hi-in/3.mp3",
  "./audio/phrases/hi-in/4.mp3",
  "./audio/phrases/hi-in/5.mp3",
  "./audio/phrases/hi-in/6.mp3",
  "./audio/phrases/ta-in/0.mp3",
  "./audio/phrases/ta-in/1.mp3",
  "./audio/phrases/ta-in/2.mp3",
  "./audio/phrases/ta-in/3.mp3",
  "./audio/phrases/ta-in/4.mp3",
  "./audio/phrases/ta-in/5.mp3",
  "./audio/phrases/ta-in/6.mp3",
  "./audio/phrases/te-in/0.mp3",
  "./audio/phrases/te-in/1.mp3",
  "./audio/phrases/te-in/2.mp3",
  "./audio/phrases/te-in/3.mp3",
  "./audio/phrases/te-in/4.mp3",
  "./audio/phrases/te-in/5.mp3",
  "./audio/phrases/te-in/6.mp3",
  "./audio/phrases/kn-in/0.mp3",
  "./audio/phrases/kn-in/1.mp3",
  "./audio/phrases/kn-in/2.mp3",
  "./audio/phrases/kn-in/3.mp3",
  "./audio/phrases/kn-in/4.mp3",
  "./audio/phrases/kn-in/5.mp3",
  "./audio/phrases/kn-in/6.mp3",
  "./audio/phrases/ml-in/0.mp3",
  "./audio/phrases/ml-in/1.mp3",
  "./audio/phrases/ml-in/2.mp3",
  "./audio/phrases/ml-in/3.mp3",
  "./audio/phrases/ml-in/4.mp3",
  "./audio/phrases/ml-in/5.mp3",
  "./audio/phrases/ml-in/6.mp3",
  "./audio/phrases/mr-in/0.mp3",
  "./audio/phrases/mr-in/1.mp3",
  "./audio/phrases/mr-in/2.mp3",
  "./audio/phrases/mr-in/3.mp3",
  "./audio/phrases/mr-in/4.mp3",
  "./audio/phrases/mr-in/5.mp3",
  "./audio/phrases/mr-in/6.mp3",
  "./audio/phrases/bn-in/0.mp3",
  "./audio/phrases/bn-in/1.mp3",
  "./audio/phrases/bn-in/2.mp3",
  "./audio/phrases/bn-in/3.mp3",
  "./audio/phrases/bn-in/4.mp3",
  "./audio/phrases/bn-in/5.mp3",
  "./audio/phrases/bn-in/6.mp3",
  "./audio/phrases/gu-in/0.mp3",
  "./audio/phrases/gu-in/1.mp3",
  "./audio/phrases/gu-in/2.mp3",
  "./audio/phrases/gu-in/3.mp3",
  "./audio/phrases/gu-in/4.mp3",
  "./audio/phrases/gu-in/5.mp3",
  "./audio/phrases/gu-in/6.mp3",
  "./audio/phrases/pa-in/0.mp3",
  "./audio/phrases/pa-in/1.mp3",
  "./audio/phrases/pa-in/2.mp3",
  "./audio/phrases/pa-in/3.mp3",
  "./audio/phrases/pa-in/4.mp3",
  "./audio/phrases/pa-in/5.mp3",
  "./audio/phrases/pa-in/6.mp3",
  "./audio/phrases/or-in/0.mp3",
  "./audio/phrases/or-in/1.mp3",
  "./audio/phrases/or-in/2.mp3",
  "./audio/phrases/or-in/3.mp3",
  "./audio/phrases/or-in/4.mp3",
  "./audio/phrases/or-in/5.mp3",
  "./audio/phrases/or-in/6.mp3",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => {
        const old = keys.filter((k) => k.startsWith("bolo-pay-v") && k !== CACHE);
        return Promise.all(old.map((k) => caches.delete(k))).then(() => old.length > 0);
      })
      .then((wasUpgrade) => self.clients.claim().then(() => {
        if (!wasUpgrade) return;
        return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
          for (const client of clients) {
            if ("navigate" in client) { try { client.navigate(client.url).catch(() => {}); } catch {} }
          }
        });
      }))
  );
});

function handleShare(request) {
  return (async () => {
    let meta = { text: "", title: "", url: "", ts: Date.now(), hasFile: false };
    try {
      const form = await request.formData();
      meta.text = String(form.get("text") || "");
      meta.title = String(form.get("title") || "");
      meta.url = String(form.get("url") || "");
      const f = form.get("qr");
      if (f && typeof f !== "string" && f.size) {
        meta.hasFile = true;
        meta.fileName = f.name || "shared-qr.png";
        meta.fileType = f.type || "image/png";
        const cache = await caches.open(SHARE_CACHE);
        await cache.put("./__share.file", new Response(f, { headers: { "content-type": meta.fileType } }));
      }
    } catch {}
    try {
      const cache = await caches.open(SHARE_CACHE);
      await cache.put("./__share.json", new Response(JSON.stringify(meta), { headers: { "content-type": "application/json" } }));
    } catch {}
    return Response.redirect(new URL("./?shared=1", self.location.href).href, 303);
  })();
}

self.addEventListener("fetch", (e) => {
  const reqUrl = new URL(e.request.url);
  if (e.request.method === "POST" && reqUrl.origin === location.origin && reqUrl.pathname.endsWith("/share-target")) {
    e.respondWith(handleShare(e.request));
    return;
  }
  if (e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request).then((hit) => {
      if (hit) return hit;
      return fetch(e.request).then((res) => {
        if (res.ok && new URL(e.request.url).origin === location.origin) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      }).catch(() => caches.match("./index.html"));
    })
  );
});
