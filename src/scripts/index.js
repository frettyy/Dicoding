// src/scripts/index.js
import "../styles/styles.css";
import App from "./pages/app";
import { getOutbox, deleteOutbox, saveStories } from "./utils/idb";
import { subscribePush, unsubscribePush } from "./utils/push.js";

const DEFAULT_API = "https://story-api.dicoding.dev/v1";

document.getElementById("btn-debug-subscribe")
  ?.addEventListener("click", async () => {
    const result = await subscribePush();
    alert(result ? "Subscribed!" : "Failed to subscribe");
  });

document.getElementById("btn-debug-unsubscribe")
  ?.addEventListener("click", async () => {
    await unsubscribePush();
    alert("Unsubscribed!");
  });

document.addEventListener("DOMContentLoaded", async () => {
  // Ensure API base is set (fallback to default)
  window.APP_API_BASE = window.APP_API_BASE || DEFAULT_API;

  // Initialize app UI
  const app = new App({
    content: document.querySelector("#main-content"),
    drawerButton: document.querySelector("#drawer-button"),
    navigationDrawer: document.querySelector("#navigation-drawer"),
  });
  console.log("App initializing...");
  try {
    await app.renderPage();
  } catch (err) {
    console.error("app.renderPage failed:", err);
    try {
      const main = document.querySelector("#main-content");
      if (main)
        main.innerHTML = `<pre style="color:red">Error loading page: ${String(
          err && err.message ? err.message : err
        )}</pre>`;
    } catch (e) {}
  }
  window.addEventListener("hashchange", async () => {
    await app.renderPage();
  });

  // Register service worker and keep registration available
  if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service-worker.js");
  });
}


  async function subscribeToPushServer() {
    try {
      if (!window.__sw_registration) return null;

      // Ask our app server for the VAPID public key (server will hold the
      // Dicoding API details and forward requests). This keeps API calls out
      // of the client UI code as you requested.
      const vapidRes = await fetch("/api/vapidPublicKey");
      if (!vapidRes.ok) {
        console.warn(
          "Failed to fetch VAPID key from app server",
          vapidRes.status
        );
        return null;
      }
      const { publicKey } = await vapidRes.json();
      if (!publicKey) return null;

      function urlBase64ToUint8Array(base64String) {
        const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
        const base64 = (base64String + padding)
          .replace(/-/g, "+")
          .replace(/_/g, "/");
        const rawData = atob(base64);
        const outputArray = new Uint8Array(rawData.length);
        for (let i = 0; i < rawData.length; ++i)
          outputArray[i] = rawData.charCodeAt(i);
        return outputArray;
      }

      const sub = await window.__sw_registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      // send subscription to our app server which will forward to Dicoding API
      try {
        const token =
          (window.localStorage &&
            localStorage.getItem("dicoding_story_token")) ||
          null;
        const body = sub && sub.toJSON ? sub.toJSON() : sub;
        const payload = { endpoint: body.endpoint, keys: body.keys || {} };
        const res = await fetch("/api/notifications/subscribe", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(payload),
        });
        if (!res.ok) console.warn("App server subscribe failed", res.status);
      } catch (e) {
        console.warn("Failed to register subscription with app server", e);
      }

      return sub;
    } catch (e) {
      console.warn("subscribeToPushServer failed", e);
      return null;
    }
  }

  // Push toggle UI
  const btnPushToggle = document.getElementById("btn-push-toggle");
  function supportsPush() {
    return (
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window
    );
  }

  // Ensure notification permission (ask only when needed)
  async function ensureNotificationPermission() {
    if (!("Notification" in window)) return false;
    if (Notification.permission === "granted") return true;
    if (Notification.permission === "denied") return false;
    try {
      const p = await Notification.requestPermission();
      return p === "granted";
    } catch (e) {
      return false;
    }
  }

  const pushStatusEl = document.getElementById("push-status");
  async function updatePushStatusUI() {
    if (!pushStatusEl) return;
    const perm =
      typeof Notification !== "undefined"
        ? Notification.permission
        : "unsupported";
    let sub = null;
    try {
      sub = window.__sw_registration
        ? await window.__sw_registration.pushManager.getSubscription()
        : null;
    } catch (e) {
      sub = null;
    }
    if (!("Notification" in window)) {
      pushStatusEl.textContent = "Push: unsupported";
      return;
    }
    let label = `Push: ${perm}`;
    if (sub) {
      const endpoint =
        sub.endpoint || (sub.toJSON ? sub.toJSON().endpoint : "");
      const short = endpoint
        ? endpoint.replace(/https?:\/\//, "").slice(0, 60) +
          (endpoint.length > 60 ? "..." : "")
        : "";
      label += ` - subscribed (${short})`;
    } else {
      label += " - not subscribed";
    }
    pushStatusEl.textContent = label;
  }

  async function getExistingSubscription() {
    if (!window.__sw_registration) return null;
    try {
      return await window.__sw_registration.pushManager.getSubscription();
    } catch (e) {
      return null;
    }
  }

  async function updatePushToggleUI() {
    if (!btnPushToggle) return;
    if (!supportsPush()) {
      btnPushToggle.style.display = "none";
      return;
    }
    btnPushToggle.style.display = "";
    const sub = await getExistingSubscription();
    if (sub) {
      btnPushToggle.textContent = "Disable Push";
      btnPushToggle.setAttribute("aria-pressed", "true");
    } else {
      btnPushToggle.textContent = "Enable Push";
      btnPushToggle.setAttribute("aria-pressed", "false");
    }
  }

  async function subscribePush() {
    try {
      const allowed = await ensureNotificationPermission();
      if (!allowed) return false;
      const sub = await subscribeToPushServer();
      await updatePushToggleUI();
      await updatePushStatusUI();
      try {
        await startPollingIfNeeded();
      } catch (e) {}
      return !!sub;
    } catch (e) {
      return false;
    }
  }

  async function unsubscribePush() {
    if (!window.__sw_registration) return false;
    try {
      const sub = await window.__sw_registration.pushManager.getSubscription();
      if (!sub) return true;
      // ask server to remove subscription
      try {
        const token =
          (window.localStorage &&
            localStorage.getItem("dicoding_story_token")) ||
          null;
        await fetch(`${window.APP_API_BASE}/notifications/subscribe`, {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
      } catch (e) {
        // ignore server errors
      }
      await sub.unsubscribe();
      await updatePushToggleUI();
      await updatePushStatusUI();
      try {
        await startPollingIfNeeded();
      } catch (e) {}
      return true;
    } catch (e) {
      return false;
    }
  }

  if (btnPushToggle) {
    btnPushToggle.addEventListener("click", async () => {
      const pressed = btnPushToggle.getAttribute("aria-pressed") === "true";
      if (pressed) {
        await unsubscribePush();
      } else {
        await subscribePush();
      }
    });
  }

  // initialize push toggle state
  updatePushToggleUI();
  updatePushStatusUI();

  // Debug panel wiring
  const debugPanel = document.getElementById("push-debug");
  const debugInfo = document.getElementById("push-debug-info");
  const btnDebugSubscribe = document.getElementById("btn-debug-subscribe");
  const btnDebugUnsubscribe = document.getElementById("btn-debug-unsubscribe");
  const btnDebugRefresh = document.getElementById("btn-debug-refresh");
  const btnDebugTrigger = document.getElementById("btn-debug-trigger");

  async function refreshDebug() {
    if (!debugPanel) return;
    debugPanel.style.display = "";
    const perm =
      typeof Notification !== "undefined" ? Notification.permission : "n/a";
    let sub = null;
    try {
      sub = window.__sw_registration
        ? await window.__sw_registration.pushManager.getSubscription()
        : null;
    } catch (e) {
      sub = null;
    }
    const subJson = sub && sub.toJSON ? sub.toJSON() : null;
    let serverSubs = "Dicoding API";
    try {
      // Simple reachability check for the configured API base
      const r = await fetch(`${window.APP_API_BASE}/`);
      if (r.ok) serverSubs = `OK (${r.status})`;
      else serverSubs = `error ${r.status}`;
    } catch (e) {
      serverSubs = "unreachable";
    }
    debugInfo.innerText = `Permission: ${perm}\nSubscription: ${
      subJson ? JSON.stringify(subJson) : "none"
    }\nServer: ${
      typeof serverSubs === "string" ? serverSubs : JSON.stringify(serverSubs)
    }`;
    try {
      await updatePushStatusUI();
    } catch (e) {}
  }

  if (btnDebugSubscribe)
    btnDebugSubscribe.addEventListener("click", async () => {
      const ok = await subscribeToPushServer();
      console.log("debug subscribe", ok);
      refreshDebug();
    });
  if (btnDebugUnsubscribe)
    btnDebugUnsubscribe.addEventListener("click", async () => {
      const ok = await unsubscribePush();
      console.log("debug unsubscribe", ok);
      refreshDebug();
    });
  if (btnDebugRefresh)
    btnDebugRefresh.addEventListener("click", () => refreshDebug());
  if (btnDebugTrigger)
    btnDebugTrigger.addEventListener("click", async () => {
      // For development: simulate a push-style notification locally using the
      // service worker so you can see a desktop-style notification without
      // requiring the remote backend to send a push.
      try {
        const sample = {
          title: "Simulated: New story",
          body: "This is a simulated push notification for testing.",
          icon: "/icons/icon-192.svg",
          data: { url: "/#/", storyId: null },
        };
        if (
          window.__sw_registration &&
          window.__sw_registration.showNotification
        ) {
          await window.__sw_registration.showNotification(sample.title, {
            body: sample.body,
            icon: sample.icon,
            data: sample.data,
            actions: [{ action: "view", title: "Open" }],
          });
        } else if (
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          new Notification(sample.title, {
            body: sample.body,
            icon: sample.icon,
            data: sample.data,
          });
        } else {
          alert("Notifications not permitted — allow notifications first.");
        }
      } catch (e) {
        alert("Simulation failed: " + (e && e.message));
      }
    });

  // show debug panel initially
  setTimeout(refreshDebug, 800);

  async function showStoryNotification(story) {
    if (!story) return;
    const title = `New story by ${story.name || "Someone"}`;
    const body =
      (story.description || "").slice(0, 120) || "New story published";
    const icon = story.photoUrl || story.photo || undefined;
    const id = story.id || story._id || story.storyId || story.uuid || null;
    const data = {
      url: id ? `/#/detail/${encodeURIComponent(id)}` : "/",
      storyId: id,
    };

    try {
      if (
        window.__sw_registration &&
        window.__sw_registration.showNotification
      ) {
        await window.__sw_registration.showNotification(title, {
          body,
          icon,
          data,
        });
      } else if (
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        // fallback to in-window Notification
        new Notification(title, { body, icon, data });
      }
    } catch (e) {
      // ignore notification errors
    }
  }

  // Poll API for new stories and notify when a new story appears.
  async function pollForNewStories() {
    if (!window.APP_API_BASE) return;
    const allowed = await ensureNotificationPermission();
    if (!allowed) return; // don't poll if no permission

    try {
      const size = 5;
      const res = await fetch(`${window.APP_API_BASE}/stories?size=${size}`);
      if (!res.ok) return;
      const data = await res.json();
      const list = data.listStory || data.stories || data;
      if (!Array.isArray(list) || list.length === 0) return;
      // assume list is ordered newest first; take first
      const latest = list[0];
      const latestId =
        latest.id ||
        latest._id ||
        latest.storyId ||
        latest.uuid ||
        latest.createdAt ||
        latest.created_at ||
        latest.created ||
        JSON.stringify(latest).slice(0, 64);
      const lastSeen = localStorage.getItem("last_story_id");
      if (lastSeen !== latestId) {
        // update and notify
        localStorage.setItem("last_story_id", latestId);
        await showStoryNotification(latest);
      }
    } catch (e) {
      // ignore polling errors
    }
  }

  // Start polling on an interval (only when page active)
  const POLL_INTERVAL = 30 * 1000; // 30s
  // run polling only if there's no active push subscription. If users are
  // subscribed to push, the server will push notifications so polling is
  // unnecessary and may duplicate notifications.
  let _pollingHandle = null;
  async function startPollingIfNeeded() {
    try {
      const pushSupported = supportsPush();
      let hasSub = false;
      if (pushSupported) {
        const s = await getExistingSubscription();
        hasSub = !!s;
      }
      if (!hasSub) {
        // start polling
        pollForNewStories();
        if (!_pollingHandle)
          _pollingHandle = setInterval(pollForNewStories, POLL_INTERVAL);
      } else {
        // stop polling if running
        if (_pollingHandle) {
          clearInterval(_pollingHandle);
          _pollingHandle = null;
        }
      }
    } catch (e) {
      // fallback to polling
      if (!_pollingHandle)
        _pollingHandle = setInterval(pollForNewStories, POLL_INTERVAL);
    }
  }

  // initialize polling decision
  startPollingIfNeeded();

  // Install prompt handling (show install button when available)
  let deferredInstallPrompt = null;
  const installBtn = document.getElementById("btn-install");
  const btnDownloadStories = document.getElementById("btn-download-stories");
  window.addEventListener("beforeinstallprompt", (e) => {
    // Prevent the mini-infobar from appearing on mobile
    e.preventDefault();
    deferredInstallPrompt = e;
    if (installBtn) {
      installBtn.style.display = "";
      installBtn.addEventListener("click", async () => {
        installBtn.style.display = "none";
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        const { outcome } = await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
      });
    }
    // show download stories button when install prompt is available as additional affordance
    if (btnDownloadStories) btnDownloadStories.style.display = "";
  });

  window.addEventListener("appinstalled", () => {
    // App was installed
    if (installBtn) installBtn.style.display = "none";
    deferredInstallPrompt = null;
  });

  // Download stories (save for offline)
  if (btnDownloadStories) {
    btnDownloadStories.addEventListener("click", async () => {
      try {
        if (!window.APP_API_BASE) {
          alert("API base not configured");
          return;
        }
        btnDownloadStories.disabled = true;
        btnDownloadStories.textContent = "Downloading...";
        const res = await fetch(`${window.APP_API_BASE}/stories?size=50`);
        if (!res.ok) throw new Error("Failed to fetch stories: " + res.status);
        const j = await res.json();
        const list = j.listStory || j.stories || j.list || [];
        if (Array.isArray(list) && list.length > 0) {
          await saveStories(list);
          // also cache the response in caches for network fallback
          try {
            const cache = await caches.open("api-cache-v1");
            cache
              .put(`${window.APP_API_BASE}/stories?size=50`, res.clone())
              .catch(() => {});
          } catch (e) {}
          alert(`Saved ${list.length} stories for offline use.`);
        } else {
          alert("No stories returned to save.");
        }
      } catch (e) {
        console.error(e);
        alert("Download failed: " + (e && e.message));
      } finally {
        btnDownloadStories.disabled = false;
        btnDownloadStories.textContent = "Download Stories (Offline)";
      }
    });
  }

  // Process outbox (pending posts saved to IndexedDB) when online
  async function dataURLtoBlob(dataurl) {
    const arr = dataurl.split(",");
    const mime = arr[0].match(/:(.*?);/)[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) u8arr[n] = bstr.charCodeAt(n);
    return new Blob([u8arr], { type: mime });
  }

  async function processOutbox() {
    if (!window.APP_API_BASE) return;
    const out = await getOutbox();
    if (!out || out.length === 0) return;
    try {
      const token =
        (window.localStorage && localStorage.getItem("dicoding_story_token")) ||
        null;
      for (const item of out) {
        try {
          const fd = new FormData();
          // convert imageData to blob
          if (item.imageData) {
            const blob = await dataURLtoBlob(item.imageData);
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
          if (token) headers["Authorization"] = `Bearer ${token}`;
          const res = await fetch(`${window.APP_API_BASE}/stories`, {
            method: "POST",
            headers,
            body: fd,
          });
          if (res && res.ok) {
            await deleteOutbox(item.id);
          }
        } catch (e) {
          // keep the item for later
          console.error("Outbox item sync failed", e);
        }
      }
    } catch (e) {
      // ignore top-level
      console.error("Process outbox failed", e);
    }
  }

  // Try processing outbox now and whenever the client goes online
  processOutbox();
  window.addEventListener("online", () => processOutbox());

  // Listen to SW messages for background sync triggers
  if (navigator.serviceWorker && navigator.serviceWorker.addEventListener) {
    navigator.serviceWorker.addEventListener("message", (ev) => {
      try {
        if (ev && ev.data && ev.data.type === "sync-new-stories")
          processOutbox();
        // When SW notifies of a new story via push, fetch latest stories and save to IndexedDB
        if (ev && ev.data && ev.data.type === "new-story") {
          (async () => {
            try {
              if (!window.APP_API_BASE) return;
              // fetch a small list of recent stories and update IDB
              const res = await fetch(`${window.APP_API_BASE}/stories?size=10`);
              if (!res.ok) return;
              const j = await res.json();
              const list = j.listStory || j.stories || j.list || [];
              if (Array.isArray(list) && list.length > 0) {
                await saveStories(list);
                // If user is on home, re-render to show new stories
                try {
                  const currentHash = location.hash || "#/";
                  if (
                    currentHash === "#/" ||
                    currentHash === "" ||
                    currentHash === "#"
                  ) {
                    await app.renderPage();
                  }
                } catch (e) {
                  // ignore render errors
                }
              }
            } catch (e) {
              // ignore
            }
          })();
        }
      } catch (e) {}
    });
  }
});
