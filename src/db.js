// Repositorio IndexedDB: lugares, ajustes/valores sueltos y caché de análisis de nubes.
const DB_NAME = 'mirador-satelital';
const DB_VERSION = 1;
let dbPromise;

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('places')) db.createObjectStore('places', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('clouds')) db.createObjectStore('clouds');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function run(store, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const placesRepo = {
  all: () => run('places', 'readonly', (s) => s.getAll()),
  put: (p) => run('places', 'readwrite', (s) => s.put(p)),
  remove: (id) => run('places', 'readwrite', (s) => s.delete(id)),
};

export const kv = {
  get: (k) => run('kv', 'readonly', (s) => s.get(k)),
  set: (k, v) => run('kv', 'readwrite', (s) => s.put(v, k)),
};

export const cloudCache = {
  get: (k) => run('clouds', 'readonly', (s) => s.get(k)),
  set: (k, v) => run('clouds', 'readwrite', (s) => s.put(v, k)),
  clear: () => run('clouds', 'readwrite', (s) => s.clear()),
};
