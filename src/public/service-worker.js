// Simple Service Worker to support showing notifications and handling clicks.
// Note: This SW does not implement Push API server-side subscription.

const CACHE_NAME = "app-shell-v1";
const CACHE_API = "api-cache-v1";
const ASSETS_TO_CACHE = [
  "/",
  "/index.html",
  "/styles/styles.css",
  "/scripts/index.js",
  "/manifest.json",
  "/offline.html",
  "/icons/icon-192.svg",
  "/icons/icon-512.svg",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS_TO_CACHE))
      .catch(() => {})
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Handle notification click: focus an existing client or open the app root
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/";

  event.waitUntil(
    clients.matchAll({ type: "window" }).then((windows) => {
      for (const client of windows) {
        if (client.url.includes(self.location.origin)) return client.focus();
      }
      return clients.openWindow(target);
    })
  );

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        // If action 'view' clicked, try to open/focus the specific url
        if (event.action === "view") {
          for (const client of clients) {
            if (client.url === target || client.url === target + "#/") {
              return client.focus();
            }
          }
          return self.clients.openWindow(target);
        }

        for (const client of clients) {
          if (client.url === target || client.url === target + "#/") {
            return client.focus();
          }
        }
        return self.clients.openWindow(target);
      })
  );
});

// Optional push handler placeholder (requires server push to use)
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch (e) {
    console.log("Push data error", e);
  }

  const title = data.title || "Notifikasi Baru";
  const options = {
    body: data.body || "Ada pembaruan baru!",
    icon: "/icons/icon-192.svg",
    data: {
      url: data.url || "/",
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});


// Fetch handler: cache-first for assets, network-first for API, navigation fallback to offline
self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Ignore non-GET
  if (req.method !== "GET") return;

  // If request looks like API stories (could be cross-origin), attempt network-first with cache fallback
  try {
    const pathname = url.pathname || "";
    if (pathname.includes("/stories")) {
      event.respondWith(
        fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches
                .open(CACHE_API)
                .then((c) => c.put(req, copy))
                .catch(() => {});
            }
            return res;
          })
          .catch(() =>
            caches.match(req).then((r) => r || caches.match("/offline.html"))
          )
      );
      return;
    }
  } catch (e) {
    // continue to regular handlers
  }

  // Handle navigation requests (SPA) - try network, fall back to cache, then offline page
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // update cache for index
          const copy = res.clone();
          caches
            .open(CACHE_NAME)
            .then((c) => c.put("/index.html", copy))
            .catch(() => {});
          return res;
        })
        .catch(() =>
          caches
            .match("/index.html")
            .then((r) => r || caches.match("/offline.html"))
            .then(
              (resp) =>
                resp ||
                new Response("Offline", { status: 503, statusText: "Offline" })
            )
        )
    );
    return;
  }

  // For same-origin assets, serve from cache first
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((res) => {
            // optionally cache fetched asset
            if (res && res.status === 200) {
              const copy = res.clone();
              caches
                .open(CACHE_NAME)
                .then((c) => c.put(req, copy))
                .catch(() => {});
            }
            return res;
          })
          .catch(() => {
            // fallback to offline page for html requests
            if (
              req.headers.get("accept") &&
              req.headers.get("accept").includes("text/html")
            ) {
              return caches.match("/offline.html").then(
                (r) =>
                  r ||
                  new Response("Offline", {
                    status: 503,
                    statusText: "Offline",
                  })
              );
            }
            // for non-html requests return a generic 503 response
            return new Response("Service Unavailable", {
              status: 503,
              statusText: "Service Unavailable",
            });
          });
      })
    );
  }
});

// Background Sync message relay: when sync event fires, notify clients to process outbox
self.addEventListener("sync", (event) => {
  if (!event.tag) return;
  if (event.tag === "sync-new-stories") {
    // Try to process outbox directly in SW (can work if outbox items include token)
    event.waitUntil(
      (async () => {
        try {
          await processOutboxInSW();
        } catch (e) {
          // fallback: notify clients to process outbox
          try {
            const clients = await self.clients.matchAll({
              includeUncontrolled: true,
              type: "window",
            });
            for (const client of clients) {
              try {
                client.postMessage({ type: "sync-new-stories" });
              } catch (e) {}
            }
          } catch (e) {}
        }
      })()
    );
  }
});

// --- IndexedDB helpers (minimal, used by SW to read outbox) ---
const DB_NAME = "stories-db";
const DB_VERSION = 1;
function openIDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("outbox"))
        db.createObjectStore("outbox", { keyPath: "id" });
      if (!db.objectStoreNames.contains("stories"))
        db.createObjectStore("stories", { keyPath: "id" });
    };
  });
}

async function getAllOutbox() {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("outbox", "readonly");
    const store = tx.objectStore("outbox");
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function deleteOutboxInSW(id) {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("outbox", "readwrite");
    const store = tx.objectStore("outbox");
    const req = store.delete(id);
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

async function processOutboxInSW() {
  const items = await getAllOutbox();
  if (!items || items.length === 0) return;
  const DEFAULT_API = "https://story-api.dicoding.dev/v1";
  for (const item of items) {
    try {
      const fd = new FormData();
      if (item.imageData) {
        // convert dataURL to blob
        const parts = item.imageData.split(",");
        const mime = parts[0].match(/:(.*?);/)[1];
        const bstr = atob(parts[1]);
        let n = bstr.length;
        const u8 = new Uint8Array(n);
        while (n--) u8[n] = bstr.charCodeAt(n);
        const blob = new Blob([u8], { type: mime });
        fd.append("photo", blob, "photo.jpg");
      }
      if (item.description) fd.append("description", item.description);
      if (item.coords) {
        const [lat, lon] = item.coords.split(",");
        if (lat && lon) {
          fd.append("lat", lat);
          fd.append("lon", lon);
        }
      }
      const headers = {};
      if (item.token) headers["Authorization"] = "Bearer " + item.token;
      const res = await fetch(DEFAULT_API + "/stories", {
        method: "POST",
        headers,
        body: fd,
      });
      if (res && res.ok) {
        await deleteOutboxInSW(item.id);
      }
    } catch (e) {
      // Keep item for later
      console.error("SW outbox send failed", e);
    }
  }
}
