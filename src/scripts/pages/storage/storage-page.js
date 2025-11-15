import {
  getAllStories,
  saveStories,
  deleteStory,
  clearAllStores,
} from "../../utils/idb";

class StoragePage {
  async render() {
    return `
      <section class="container">
        <h2>IndexedDB Storage</h2>
        <p>Kelola data yang disimpan pada IndexedDB menggunakan tombol di bawah.</p>

        <div style="margin:12px 0; display:flex; gap:8px; flex-wrap:wrap;">
          <button id="btn-add-sample">Tambah Data Sample</button>
          <button id="btn-clear-storage">Hapus Semua Data</button>
          <a href="#/" style="align-self:center; margin-left:8px;">Kembali</a>
        </div>

        <div id="storage-list">
          <p>Memuat data...</p>
        </div>
      </section>
    `;
  }

  async afterRender() {
    this.listEl = document.getElementById("storage-list");
    this.btnAdd = document.getElementById("btn-add-sample");
    this.btnClear = document.getElementById("btn-clear-storage");

    this.btnAdd.addEventListener("click", async () => {
      const title = prompt("Judul sample:", "Cerita Offline");
      const description = prompt(
        "Deskripsi:",
        "Contoh deskripsi yang disimpan ke IndexedDB."
      );
      const item = {
        id: "sample-" + Date.now(),
        name: title || "Sample",
        description: description || "",
        createdAt: new Date().toISOString(),
      };
      await saveStories([item]);
      await this.renderList();
      alert("Data sample disimpan");
    });

    this.btnClear.addEventListener("click", async () => {
      if (!confirm("Hapus semua data dari IndexedDB?")) return;
      await clearAllStores();
      await this.renderList();
      alert("Semua data dihapus");
    });

    await this.renderList();
  }

  async renderList() {
    const items = await getAllStories();
    if (!items || items.length === 0) {
      this.listEl.innerHTML = "<p>Tidak ada data tersimpan.</p>";
      return;
    }

    const rows = items
      .map(
        (it) => `
      <div class="storage-item" data-id="${
        it.id
      }" style="padding:8px; border:1px solid #eee; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center;">
        <div>
          <div style="font-weight:600">${escapeHtml(it.name || "-")}</div>
          <div style="font-size:0.9rem; color:#444">${escapeHtml(
            it.description || ""
          )}</div>
          <div style="font-size:0.8rem; color:#888">${escapeHtml(
            it.createdAt || ""
          )}</div>
        </div>
        <div>
          <button class="btn-delete-item">Hapus</button>
        </div>
      </div>`
      )
      .join("");
    this.listEl.innerHTML = rows;

    // wire delete buttons
    this.listEl.querySelectorAll(".btn-delete-item").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        const parent = e.target.closest(".storage-item");
        if (!parent) return;
        const id = parent.getAttribute("data-id");
        if (!id) return;
        if (!confirm("Hapus item ini?")) return;
        await deleteStory(id);
        await this.renderList();
        alert("Item dihapus");
      });
    });
  }
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export default StoragePage;
