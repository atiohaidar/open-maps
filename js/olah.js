// Satu foto dari awal sampai jadi: tebak gedung, cocokkan, luruskan tiap dinding yang terlihat.
// Dipakai di Web Worker supaya kamera tetap lancar, atau langsung kalau Worker tidak ada.
import * as G from './geo.js';
import { pasangOtomatis, SISI } from './cocok.js';

export const BATAS = { skor: 1, selisih: 0.45, gps: 25 }; // di bawah ini tebakannya ditandai ragu

export function kecilkan({ data, width: W, height: H }, sisi = SISI) {
  const s = Math.min(1, sisi / Math.max(W, H)), w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s)), o = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.floor(x * W / w), x1 = Math.max(x0 + 1, Math.floor((x + 1) * W / w)), y0 = Math.floor(y * H / h), y1 = Math.max(y0 + 1, Math.floor((y + 1) * H / h)); let r = 0, g = 0, b = 0, n = 0;
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const k = (j * W + i) * 4; r += data[k]; g += data[k + 1]; b += data[k + 2]; n++; }
    const k = (y * w + x) * 4; o[k] = r / n; o[k + 1] = g / n; o[k + 2] = b / n; o[k + 3] = 255;
  }
  return { data: o, width: w, height: h };
}
export const sudutDinding = (w, tinggi, posisi, pose, foto) => {
  const b = G.basis(pose), m = [...posisi, 1.6];
  return [[...w.a, tinggi], [...w.b, tinggi], [...w.b, 0], [...w.a, 0]].map(p => G.duniaKePiksel(p, m, foto, b));
};
export function potong(gambar, sudut, lebar, tinggi, maks = 768) {
  const p = (i, j) => Math.hypot(sudut[i][0] - sudut[j][0], sudut[i][1] - sudut[j][1]);
  const s = Math.min(maks, Math.max(200, p(2, 3) * 1.1, p(3, 0) * 1.1, p(1, 2) * 1.1)) / Math.max(lebar, tinggi), w = Math.max(8, Math.round(lebar * s)), h = Math.max(8, Math.round(tinggi * s)), hasil = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  return { ...hasil, ...G.luruskan(gambar, sudut, w, h, hasil) };
}
export function olahFoto({ gambar, foto, pose, posisi, akurasi, gedung, paksa }) {
  const h = pasangOtomatis({ kecil: kecilkan(gambar), foto, pose, posisi, akurasi, gedung, paksa });
  if (!h) return null;
  const g = gedung.find(x => x.id === h.gedung), dinding = [];
  for (const w of G.dindingTerlihat(g.ring, h.posisi)) {
    const lurus = G.keLurusan(w, h.posisi); if (lurus < 0.2 || w.lebar < 1.5) continue;
    const q = sudutDinding(w, h.tinggi, h.posisi, h.pose, foto); if (!q.every(Boolean) || !G.cembung(q)) continue;
    const kiri = Math.max(0, Math.min(q[0][0], q[3][0])), kanan = Math.min(foto.w, Math.max(q[1][0], q[2][0])); if (kanan - kiri < foto.w * 0.07) continue;
    // Lewati dinding yang tertutup gedung lain.
    const k = G.garisKena(gedung, h.posisi, G.deg(Math.atan2(w.tengah[0] - h.posisi[0], w.tengah[1] - h.posisi[1]))); if (!k || k.gedung.id !== g.id || k.dinding !== w.i) continue;
    const t = potong(gambar, q, w.lebar, h.tinggi); if (t.luar > 0.5) continue;
    dinding.push({ i: w.i, lurus: +(lurus * (1 - t.luar * 0.6)).toFixed(3), gambar: { width: t.width, height: t.height, data: t.data } });
  }
  const alasan = h.lawan && h.selisih < BATAS.selisih ? 'lawan' : akurasi > BATAS.gps ? 'gps' : h.skor < BATAS.skor ? (h.atapMasuk < 0.5 ? 'atap' : 'garis') : !dinding.length ? 'dinding' : '';
  return { gedung: h.gedung, tinggi: +h.tinggi.toFixed(2), pose: h.pose, posisi: h.posisi, skor: h.skor, lawan: h.lawan, alasan, dinding };
}
