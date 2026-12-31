const swUrl = new URL(self.location.href);
const versionTag = swUrl.searchParams.get("v") || "v19";
const CACHE_NAME = `muoviti-tuscia-${versionTag}`;

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./dati.udr6.json",
  "./punti-vendita-vt.json"
];

function buildFreshRequest(requestOrUrl) {
  if (typeof requestOrUrl === "string") {
    const u = new URL(requestOrUrl, self.location.origin);
    u.searchParams.set("_sw", versionTag);
    return new Request(u.toString(), { cache: "reload" });
  }
  const u = new URL(requestOrUrl.url);
  u.searchParams.set("_sw", versionTag);
  return new Request(u.toString(), {
    method: requestOrUrl.method,
    headers: requestOrUrl.headers,
    mode: requestOrUrl.mode === "navigate" ? "same-origin" : requestOrUrl.mode,
    credentials: requestOrUrl.credentials,
    redirect: requestOrUrl.redirect,
    referrer: requestOrUrl.referrer,
    referrerPolicy: requestOrUrl.referrerPolicy,
    cache: "reload"
  });
}

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.allSettled(
        PRECACHE_URLS.map(url =>
          fetch(buildFreshRequest(url))
            .then(res => (res && res.ok ? cache.put(url, res) : null))
            .catch(() => null)
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

function isHtmlOrJson(urlObj, request) {
  const path = urlObj.pathname.toLowerCase();
  return (
    request.mode === "navigate" ||
    path.endsWith("/") ||
    path.endsWith("/index.html") ||
    path.endsWith(".json")
  );
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (isHtmlOrJson(url, request)) {
    event.respondWith(
      fetch(buildFreshRequest(request))
        .then(networkResponse => {
          if (networkResponse && networkResponse.ok) {
            const copy = networkResponse.clone();
            const cacheKey = url.pathname.endsWith("/index.html")
              ? "./index.html"
              : url.pathname.endsWith(".json")
                ? `.${url.pathname}`
                : request;
            caches.open(CACHE_NAME).then(cache => cache.put(cacheKey, copy)).catch(() => {});
          }
          return networkResponse;
        })
        .catch(() =>
          caches.match(request, { ignoreSearch: true }).then(
            cached => cached || caches.match("./index.html") || caches.match("./")
          )
        )
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(cached => {
      const networkFetch = fetch(request).then(networkResponse => {
        if (networkResponse && networkResponse.ok) {
          const copy = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {});
        }
        return networkResponse;
      }).catch(() => cached);
      return cached || networkFetch;
    })
  );
});
