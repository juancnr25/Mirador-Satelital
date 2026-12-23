// Repositorio local en IndexedDB: guarda la última copia de ofertas, estados y ajustes para usar sin conexión.
const DB = 'empleos-jc';
let dbp;

function abrir() {
  dbp ??= new Promise((ok, mal) => {
    const r = indexedDB.open(DB, 2);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      if (!d.objectStoreNames.contains('estados')) d.createObjectStore('estados', { keyPath: 'oferta_id' });
      if (!d.objectStoreNames.contains('ruta')) d.createObjectStore('ruta', { keyPath: 'id' });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
  return dbp;
}

async function tx(store, modo, fn) {
  const d = await abrir();
  return new Promise((ok, mal) => {
    const t = d.transaction(store, modo);
    const s = t.objectStore(store);
    const res = fn(s);
    t.oncomplete = () => ok(res instanceof IDBRequest ? res.result : res);
    t.onerror = () => mal(t.error);
  });
}

export const kv = {
  get: (k) => tx('kv', 'readonly', (s) => s.get(k)),
  set: (k, v) => tx('kv', 'readwrite', (s) => s.put(v, k)),
};

export const estadosLocal = {
  todos: () => tx('estados', 'readonly', (s) => s.getAll()),
  guardar: (e) => tx('estados', 'readwrite', (s) => s.put(e)),
  borrar: (id) => tx('estados', 'readwrite', (s) => s.delete(id)),
};

export const rutaLocal = {
  todos: () => tx('ruta', 'readonly', (s) => s.getAll()),
  guardar: (r) => tx('ruta', 'readwrite', (s) => s.put(r)),
};
