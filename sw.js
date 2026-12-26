/* Shop Ledger: makes the app start without internet.
   - The page: newest version from the net; the stored one if the net is missing or slow.
   - Everything else (icons, text recognition): stored copy first.
   The entries are not kept here but in the browser's storage. */
const APP = "shop-ledger-app-3", PAGE = "./index.html";
const FILES = [PAGE, "./manifest.json", "./icon-180.png", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP);
    await cache.add(new Request(PAGE, { cache: "reload" }));
    // A missing icon must not prevent the installation.
    await Promise.all(FILES.slice(1).map((f) => cache.add(new Request(f, { cache: "reload" })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // Only own old versions: other apps under the same address keep their caches.
    for (const name of await caches.keys()) if (name.startsWith("shop-ledger-app-") && name !== APP) await caches.delete(name);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode !== "navigate") { event.respondWith(stored(request)); return; }
  const fresh = freshPage();
  event.respondWith(page(fresh));
  // Must be called right here: later, Safari may refuse it.
  event.waitUntil(fresh.catch(() => {}));
});

async function freshPage() {
  const response = await fetch(PAGE, { cache: "no-cache" });
  if (!response.ok) throw new Error("status " + response.status);
  const cache = await caches.open(APP);
  await cache.put(PAGE, response.clone()).catch(() => {}); // storage full: still show the page
  return response;
}

/** The newest page; the stored one if the net is missing, answers with an error or takes over 3 s. */
async function page(fresh) {
  const old = await (await caches.open(APP)).match(PAGE);
  if (!old) return fresh;
  const slow = new Promise((resolve) => setTimeout(resolve, 3000, old));
  return Promise.race([fresh.catch(() => old), slow]);
}

async function stored(request) {
  return (await caches.match(request)) || fetch(request);
}
