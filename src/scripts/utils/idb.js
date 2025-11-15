import { openDB as openIdbDB, deleteDB } from "idb";

const DB_NAME = "stories-db";
const DB_VERSION = 1;
const STORE_STORIES = "stories";
const STORE_OUTBOX = "outbox";

let _dbPromise = null;
function getDB() {
  if (!_dbPromise) {
    _dbPromise = openIdbDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_STORIES)) {
          db.createObjectStore(STORE_STORIES, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
          db.createObjectStore(STORE_OUTBOX, { keyPath: "id" });
        }
      },
    });
  }
  return _dbPromise;
}

export async function saveStories(stories = []) {
  if (!Array.isArray(stories)) return;
  const db = await getDB();
  const tx = db.transaction(STORE_STORIES, "readwrite");
  const store = tx.objectStore(STORE_STORIES);
  for (const s of stories) {
    const id = s.id || s._id || s.storyId || String(Date.now()) + Math.random();
    const copy = Object.assign({}, s, { id });
    store.put(copy);
  }
  await tx.done;
  return true;
}

export async function getAllStories() {
  const db = await getDB();
  return db.getAll(STORE_STORIES || STORE_STORIES);
}

export async function deleteStory(id) {
  if (!id) return;
  const db = await getDB();
  await db.delete(STORE_STORIES, id);
  return true;
}

// Outbox helpers
export async function saveOutbox(item) {
  if (!item) return;
  const db = await getDB();
  const id = item.id || String(Date.now()) + Math.random();
  await db.put(STORE_OUTBOX, Object.assign({}, item, { id }));
  return id;
}

export async function getOutbox() {
  const db = await getDB();
  return db.getAll(STORE_OUTBOX);
}

export async function deleteOutbox(id) {
  if (!id) return;
  const db = await getDB();
  await db.delete(STORE_OUTBOX, id);
  return true;
}

export async function clearAllStores() {
  const db = await getDB();
  const tx = db.transaction([STORE_STORIES, STORE_OUTBOX], "readwrite");
  tx.objectStore(STORE_STORIES).clear();
  tx.objectStore(STORE_OUTBOX).clear();
  await tx.done;
  return true;
}

export async function dropDatabase() {
  _dbPromise = null;
  await deleteDB(DB_NAME);
}

export default {
  getDB,
  saveStories,
  getAllStories,
  deleteStory,
  saveOutbox,
  getOutbox,
  deleteOutbox,
  clearAllStores,
  dropDatabase,
};
