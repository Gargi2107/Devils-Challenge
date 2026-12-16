const CACHE = "devils-challenge-v54";
const ASSETS = ["./", "./index.html", "./styles.css", "./app.mjs?v=54", "./engine.mjs?v=54", "./manifest.webmanifest", "./icon.svg", "./opening-scene.jpg",
  "./audio_effects/before_dashboard.mp3", "./audio_effects/dashboard.mp3",
  "./audio_effects/correct_answer.mp3", "./audio_effects/stage_correct_answer.mp3",
  "./audio_effects/playing_arena.mp3",
  "./audio_effects/Epic_final-round_rea_%231-1795210359973.mp3", "./audio_effects/elimination.mp3"];
const assetUrls = new Set(ASSETS.map(asset => new URL(asset, self.location.href).href));

self.addEventListener("install", event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener("activate", event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => key.startsWith("devils-challenge-") && key !== CACHE).map(key => caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || !assetUrls.has(request.url) || request.headers.has("Range")) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (request.destination === "audio") return (await cache.match(request)) ?? fetch(request);
    try { return await fetch(request, { cache: "no-cache" }); }
    catch { return (await cache.match(request)) ?? Response.error(); }
  })());
});
