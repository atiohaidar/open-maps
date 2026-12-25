import { olahFoto } from './olah.js';
self.onmessage = ({ data: { nomor, tugas } }) => {
  try { const h = olahFoto(tugas); self.postMessage({ nomor, hasil: h }, h ? h.dinding.map(d => d.gambar.data.buffer) : []); }
  catch (e) { self.postMessage({ nomor, galat: String(e?.message ?? e) }); }
};
self.postMessage({ siap: true });
