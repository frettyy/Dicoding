import { getToken, removeToken } from "../../utils/auth";
import { saveStories, getAllStories } from "../../utils/idb";

export default class HomePage {
  async render() {
    return `
      <section class="container view" id="home-view" aria-live="polite">
        <h1>Stories</h1>
        <div style="display:flex; gap:16px; align-items:center;">
          <p id="status">Memuat stories...</p>
          <div style="margin-left:auto;">
            <button id="btn-login">Login</button>
            <button id="btn-logout" style="display:none;">Logout</button>
            <button id="btn-add">Tambah Story</button>
          </div>
        </div>

        <div id="map" role="region" aria-label="Peta lokasi"></div>

        <div style="display:flex; gap:16px; margin-top:12px; flex-wrap:wrap;">
          <ul id="items-list" aria-live="polite" class="items-list" style="flex:1; min-width:260px;"></ul>
          <div style="flex:1; min-width:300px;">
            <label for="filter-input">Filter (judul/desc)</label>
            <input id="filter-input" type="text" placeholder="ketik untuk filter..." />
          </div>
        </div>
      </section>
    `;
  }

  async afterRender() {
    const view = document.getElementById("home-view");
    if (view) {
      view.classList.add("view-enter");
      requestAnimationFrame(() => view.classList.remove("view-enter"));
    }

    const API = window.APP_API_BASE;
    const status = document.getElementById("status");
    const itemsList = document.getElementById("items-list");
    const filterInput = document.getElementById("filter-input");
    const btnLogin = document.getElementById("btn-login");
    const btnLogout = document.getElementById("btn-logout");
    const btnAdd = document.getElementById("btn-add");

    // placeholder image (data URL) used when story has no image or image fails
    const PLACEHOLDER_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80" viewBox="0 0 120 80"><rect width="120" height="80" fill="#f3f4f6"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#9ca3af" font-family="Arial, Helvetica, sans-serif" font-size="12">No image</text></svg>'
    )}`;

    // auth button visibility
    const token = getToken();
    if (token) {
      btnLogin.style.display = "none";
      btnLogout.style.display = "";
    } else {
      btnLogin.style.display = "";
      btnLogout.style.display = "none";
    }

    btnLogin.addEventListener("click", () => {
      location.hash = "#/login";
    });
    btnAdd.addEventListener("click", () => {
      location.hash = "#/add";
    });
    btnLogout.addEventListener("click", () => {
      removeToken();
      location.reload();
    });

    if (!API) {
      status.textContent = "API tidak dikonfigurasi.";
      return;
    }

    // Allow viewing public stories even when not logged in. If token exists,
    // include Authorization header; otherwise fetch publicly.

    try {
      const size = 100; // number of stories to request
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`${API}/stories?size=${size}`, { headers });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      const stories = data.listStory || data.stories || data;

      // persist fetched stories to IndexedDB for offline use
      try {
        await saveStories(Array.isArray(stories) ? stories : []);
      } catch (e) {
        // ignore idb errors
      }

      status.textContent = `Menampilkan ${
        Array.isArray(stories) ? stories.length : 0
      } stories.`;
      itemsList.innerHTML = "";

      const map = L.map("map", { preferCanvas: true }).setView([0, 0], 2);
      const osm = L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        { maxZoom: 19 }
      );
      const topo = L.tileLayer(
        "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"
      );
      const watercolor = L.tileLayer(
        "https://stamen-tiles-{s}.a.ssl.fastly.net/watercolor/{z}/{x}/{y}.jpg"
      );
      osm.addTo(map);
      L.control
        .layers({ OSM: osm, Topo: topo, Watercolor: watercolor })
        .addTo(map);

      const markers = [];

      // helper: fetch image as dataURL
      async function fetchImageDataUrl(url) {
        try {
          if (!url) return null;
          const r = await fetch(url);
          if (!r.ok) return null;
          const blob = await r.blob();
          return await new Promise((resolve) => {
            const fr = new FileReader();
            fr.onload = () => resolve(fr.result);
            fr.onerror = () => resolve(null);
            fr.readAsDataURL(blob);
          });
        } catch (e) {
          return null;
        }
      }

      async function downloadStoryFile(storyObj) {
        try {
          const id =
            storyObj.id ||
            storyObj._id ||
            storyObj.storyId ||
            String(Date.now());
          const photo = storyObj.photoUrl || storyObj.photo || null;
          const imageData = photo ? await fetchImageDataUrl(photo) : null;
          const payload = { story: storyObj, imageData };
          const blob = new Blob([JSON.stringify(payload, null, 2)], {
            type: "application/json",
          });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `story-${id}.json`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
        } catch (e) {
          console.error("Download story failed", e);
          throw e;
        }
      }

      stories.forEach((s, idx) => {
        const createdRaw = s.createdAt || s.created_at || s.created || "";
        const createdText = createdRaw
          ? new Date(createdRaw).toLocaleString()
          : "";
        const li = document.createElement("li");
        li.className = "list-item";
        li.tabIndex = 0;
        li.dataset.idx = idx;
        // Prefer embedded image data (saved JSON with `imageData`), then
        // `photoUrl`/`photo` from the API, then placeholder.
        const imageData = s.imageData || null;
        const photoUrl = s.photoUrl || s.photo || "";
        const photoSrc = imageData || photoUrl || PLACEHOLDER_SVG;
        li.innerHTML = `
          <div style="display:flex; gap:8px; align-items:flex-start;">
            <img src="${photoSrc}" alt="${
          s.name || ""
        }" style="width:72px; height:72px; object-fit:cover; border-radius:6px;" />
            <div style="flex:1;">
              <strong>${s.name || "Anonymous"}</strong><br>
              <small>${s.description || ""}</small><br>
              <small style="color:var(--muted);">${createdText}</small>
            </div>
            <div style="margin-left:auto;">
              <button class="btn-download-story" data-idx="${idx}" aria-label="Download story">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              </button>
            </div>
          </div>
        `;
        itemsList.appendChild(li);

        // ensure image fallback on error
        const imgEl = li.querySelector("img");
        if (imgEl) {
          imgEl.addEventListener("error", () => {
            if (imgEl.src !== PLACEHOLDER_SVG) imgEl.src = PLACEHOLDER_SVG;
          });
        }

        // per-story download button
        const btnDownload = li.querySelector(".btn-download-story");
        if (btnDownload) {
          btnDownload.addEventListener("click", async (e) => {
            e.stopPropagation();
            try {
              // persist locally
              await saveStories([s]);
              // cache image URL if available (do not try to cache data URLs)
              if (photoUrl) {
                try {
                  const cache = await caches.open("api-cache-v1");
                  await cache.add(photoUrl);
                } catch (err) {
                  // ignore cache errors
                }
              }
              // trigger downloadable JSON containing story + embedded image dataURL
              await downloadStoryFile(s);
            } catch (err) {
              console.error("Save/download story failed", err);
              alert(
                "Gagal menyimpan/men-download story: " + (err && err.message)
              );
            }
          });
        }

        // marker if lat/lon present
        if (s.lat && s.lon) {
          const popupContent = `
            <img src="${photoSrc}" alt="" style="width:120px;height:80px;object-fit:cover;border-radius:6px;" />
            <br>
            <strong>${s.name || "Anonymous"}</strong>
            <br>
            ${s.description || ""}
            <br>
            <small style="color:var(--muted);">${createdText}</small>
          `;
          const marker = L.marker([s.lat, s.lon])
            .addTo(map)
            .bindPopup(popupContent);
          markers.push(marker);
          marker.on("click", () => {
            document
              .querySelectorAll(".list-item")
              .forEach((x) => x.classList.remove("active"));
            li.classList.add("active");
            if (marker._icon) {
              marker._icon.classList.add("marker-highlight");
              setTimeout(
                () => marker._icon.classList.remove("marker-highlight"),
                1200
              );
            }
          });
        } else markers.push(null);

        li.addEventListener("click", () => {
          const m = markers[idx];
          if (m) {
            m.openPopup();
            map.panTo(m.getLatLng());
            if (m._icon) {
              m._icon.classList.add("marker-highlight");
              setTimeout(
                () => m._icon.classList.remove("marker-highlight"),
                1200
              );
            }
            document
              .querySelectorAll(".list-item")
              .forEach((x) => x.classList.remove("active"));
            li.classList.add("active");
          }
        });

        li.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            li.click();
          }
        });
      });

      // fit to first marker if exists
      const first = stories.find((s) => s.lat && s.lon);
      if (first) map.setView([first.lat, first.lon], 10);

      // filter
      filterInput.addEventListener("input", () => {
        const q = filterInput.value.trim().toLowerCase();
        stories.forEach((s, i) => {
          const li = document.querySelector(`.list-item[data-idx="${i}"]`);
          const m = markers[i];
          const match = ((s.name || "") + " " + (s.description || ""))
            .toLowerCase()
            .includes(q);
          if (li) li.style.display = match ? "" : "none";
          if (m) {
            if (match) {
              if (!map.hasLayer(m)) m.addTo(map);
            } else if (map.hasLayer(m)) {
              map.removeLayer(m);
            }
          }
        });
      });
    } catch (err) {
      console.error(err);
      // attempt to load cached stories from IndexedDB
      try {
        const cached = await getAllStories();
        if (cached && cached.length) {
          status.textContent = `Menampilkan ${cached.length} stories (offline)`;
          itemsList.innerHTML = "";

          // reuse existing rendering logic by copying minimal structure
          const map = L.map("map", { preferCanvas: true }).setView([0, 0], 2);
          const osm = L.tileLayer(
            "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
            { maxZoom: 19 }
          );
          osm.addTo(map);

          cached.forEach((s, idx) => {
            const createdRaw = s.createdAt || s.created_at || s.created || "";
            const createdText = createdRaw
              ? new Date(createdRaw).toLocaleString()
              : "";
            const li = document.createElement("li");
            li.className = "list-item";
            li.tabIndex = 0;
            li.dataset.idx = idx;
            const imageData = s.imageData || null;
            const photoUrl = s.photoUrl || s.photo || "";
            const photoSrc = imageData || photoUrl || PLACEHOLDER_SVG;
            li.innerHTML = `
              <div style="display:flex; gap:8px;">
                    <img src="${photoSrc}" alt="${
              s.name || ""
            }" style="width:72px; height:72px; object-fit:cover; border-radius:6px;" />
                <div>
                  <strong>${s.name || "Anonymous"}</strong><br>
                  <small>${s.description || ""}</small><br>
                  <small style="color:var(--muted);">${createdText}</small>
                        <div style="margin-top:6px;">
                          <button class="btn-download-story" data-idx="${idx}" aria-label="Download story">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                          </button>
                        </div>
                </div>
              </div>
            `;
            itemsList.appendChild(li);
            // ensure image fallback on error (offline path)
            const imgElCached = li.querySelector("img");
            if (imgElCached) {
              imgElCached.addEventListener("error", () => {
                if (imgElCached.src !== PLACEHOLDER_SVG)
                  imgElCached.src = PLACEHOLDER_SVG;
              });
            }

            // add download handler for offline items
            const btnDownloadCached = li.querySelector(".btn-download-story");
            if (btnDownloadCached) {
              btnDownloadCached.addEventListener("click", async (e) => {
                e.stopPropagation();
                try {
                  await saveStories([s]);
                  if (photoUrl) {
                    try {
                      const cache = await caches.open("api-cache-v1");
                      await cache.add(photoUrl);
                    } catch (err) {}
                  }
                  // also provide downloadable JSON with embedded image when available
                  try {
                    await (async function downloadStoryFileOffline(storyObj) {
                      const id =
                        storyObj.id ||
                        storyObj._id ||
                        storyObj.storyId ||
                        String(Date.now());
                      const photoUrl =
                        storyObj.photoUrl || storyObj.photo || null;
                      let imageData = null;
                      if (photoUrl) {
                        try {
                          const r = await fetch(photoUrl);
                          if (r.ok) {
                            const blob = await r.blob();
                            imageData = await new Promise((resolve) => {
                              const fr = new FileReader();
                              fr.onload = () => resolve(fr.result);
                              fr.onerror = () => resolve(null);
                              fr.readAsDataURL(blob);
                            });
                          }
                        } catch (e) {}
                      }
                      const payload = { story: storyObj, imageData };
                      const blob = new Blob(
                        [JSON.stringify(payload, null, 2)],
                        { type: "application/json" }
                      );
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `story-${id}.json`;
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      setTimeout(() => URL.revokeObjectURL(url), 5000);
                    })(s);
                  } catch (e) {}
                  alert("Story disimpan untuk offline.");
                } catch (err) {
                  console.error("Save story failed", err);
                  alert("Gagal menyimpan story: " + (err && err.message));
                }
              });
            }
          });
          return;
        }
      } catch (e) {
        console.error("IDB read failed", e);
      }

      status.textContent = "Gagal memuat stories: " + err.message;
    }
  }
}
