// Penyimpanan kecil di browser ini (IndexedDB). Kalau ditolak browser, peta tetap jalan tanpa disimpan.
let janji;
const buka = () => janji ??= new Promise((ya, tidak) => {
  const r = indexedDB.open('open-maps', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('isi');
  r.onsuccess = () => ya(r.result); r.onerror = () => tidak(r.error);
});
const jalan = (mode, f) => buka().then(db => new Promise((ya, tidak) => {
  const t = db.transaction('isi', mode), q = f(t.objectStore('isi'));
  t.oncomplete = () => ya(q.result); t.onerror = t.onabort = () => tidak(t.error);
}));
export const ambil = k => jalan('readonly', s => s.get(k)).catch(() => undefined);
export const taruh = (k, v) => jalan('readwrite', s => s.put(v, k)).then(() => true, () => false);
export const buang = k => jalan('readwrite', s => s.delete(k)).then(() => true, () => false);
