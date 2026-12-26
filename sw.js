"use strict";

/* PromptForge offline app shell.
   Required shell files must precache or installation fails loudly in
   testing; optional icons are cached best-effort one by one, so a single
   missing/renamed icon can never veto the whole offline app (the old
   single atomic add-all precache was all-or-nothing: one 404 meant no service
   worker at all and offline never worked). Bump CACHE_NAME whenever any
   shell file changes. */
const CACHE_NAME = "promptforge-v14";
const REQUIRED_SHELL = [
  "./",
  "./index.html",
  "./style.css",
  "./core.js",
  "./app.js",
  "./guide.js",
  "./locale-en.js",
  "./manifest.json",
];
const OPTIONAL_SHELL = [
  "./icon.svg",
  "./icon.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png",
  "./favicon.ico",
  "./arj-home.webp",
  "./arj-donate.webp",
];

function precache(cache, url) {
  // cache:"reload" bypasses a stale HTTP cache so a version bump really
  // ships the new shell instead of re-caching the previous files.
  return cache.add(new Request(url, { cache: "reload" }));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(REQUIRED_SHELL.map((url) => precache(cache, url)));
      await Promise.allSettled(OPTIONAL_SHELL.map((url) => precache(cache, url)));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        // Only PromptForge caches are ours to delete. Other apps on the
        // same origin (for example other A.R.J apps on GitHub Pages)
        // keep their Cache Storage untouched.
        Promise.all(
          keys
            .filter((key) => key.startsWith("promptforge-") && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function offlineResponse() {
  return new Response("PromptForge is offline and this file is not cached yet.", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

async function cachedIndex() {
  // Match inside our own cache only: the global cache match searches every
  // cache on the origin and could serve another app's index page.
  const cache = await caches.open(CACHE_NAME);
  return (await cache.match("./index.html", { ignoreSearch: true })) ||
    (await cache.match("./", { ignoreSearch: true }));
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  if (request.headers.has("range")) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const scopePath = new URL(self.registration.scope).pathname;
  const isAppNavigation = url.pathname === scopePath ||
    url.pathname === scopePath + "index.html";
  if (request.mode === "navigate" && isAppNavigation) {
    // Cache-first navigation: an offline reload must never wait on (or
    // fail with) the network when the shell is already cached. A fresh
    // copy is fetched in the background for the next visit; the app
    // also toasts when a new service worker version is ready.
    const network = fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put("./index.html", copy));
        }
        return response;
      })
      .catch(() => null);
    event.waitUntil(network);
    event.respondWith(
      cachedIndex().then(async (cached) => cached || (await network) || offlineResponse())
    );
    return;
  }

  // Stale-while-revalidate for shell assets: instant offline loads, fresh
  // copies picked up in the background for the next visit.
  const shellPaths = new Set(
    [...REQUIRED_SHELL, ...OPTIONAL_SHELL].map((entry) =>
      new URL(entry, self.registration.scope).pathname
    )
  );
  const isShell = shellPaths.has(url.pathname);
  event.respondWith(
    caches.open(CACHE_NAME)
      .then((cache) => cache.match(request, { ignoreSearch: true }))
      .then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (isShell && response.ok && response.type === "basic" && !response.redirected) {
            const copy = response.clone();
            return caches.open(CACHE_NAME)
              .then((cache) => cache.put(request, copy))
              .then(() => response);
          }
          return response;
        })
        .catch(() => cached || offlineResponse());
      // Keep the worker alive until revalidation/cache-put finishes.
      event.waitUntil(network.catch(() => null));
      return cached || network;
    })
  );
});
