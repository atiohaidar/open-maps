// Memasang foto ke gedung tanpa bantuan orang dan tanpa model AI.
//
// Sensor HP hanya memberi perkiraan: GPS meleset beberapa meter, kompas beberapa derajat.
// Di sini balok gedung dari denah digambar di atas foto, lalu posisi, arah, dan tingginya digeser
// sampai garis atap, garis tegak, dan batas langitnya pas dengan garis yang ada di foto.
import * as G from './geo.js';

export const SISI = 320; // sisi panjang foto kecil yang dipakai untuk mencocokkan
export const B = { atap: 1, langit: 0.67, tegak: 1.1, kaki: 0.83, bocor: 1.6, siluet: 0.87, awal: 0.1, susut: 0.4, gKompas: 8, gDongak: 1.3, gMiring: 1.2 };
const MATA = 1.6;

// ---------- Garis dan langit di foto ----------
export function bacaFoto({ data, width: w, height: h }) {
  const n = w * h, L = new Float32Array(n), lum = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, c = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) { const b = (2 - Math.abs(dx)) * (2 - Math.abs(dy)); s += L[Y * w + X] * b; c += b; } }
    lum[y * w + x] = s / c;
  }
  const gx = new Float32Array(n), gy = new Float32Array(n); let rata = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; gx[i] = Math.abs(lum[i + 1] - lum[i - 1]); gy[i] = Math.abs(lum[i + w] - lum[i - w]); rata += gx[i] + gy[i]; }
  const t = Math.max(0.03, rata / n), H = new Float32Array(n), V = new Float32Array(n);
  for (let i = 0; i < n; i++) { V[i] = gx[i] / (gx[i] + 0.6 * gy[i] + t); H[i] = gy[i] / (gy[i] + 0.6 * gx[i] + t); }
  const lebarkan = (a, r, langkah, jml, luar, stepLuar) => { // nilai terbesar di sekitar, searah tegak lurus garisnya
    const o = new Float32Array(n);
    for (let q = 0; q < luar; q++) for (let p = 0; p < jml; p++) { let m = 0; for (let k = Math.max(0, p - r); k <= Math.min(jml - 1, p + r); k++) { const v = a[q * stepLuar + k * langkah] * (1 - 0.12 * Math.abs(k - p) * 3 / r); if (v > m) m = v; } o[q * stepLuar + p * langkah] = m; }
    return o;
  };
  return { w, h, langit: cariLangit(data, lum, gx, gy, w, h),
    kasar: { V: lebarkan(V, 5, 1, w, h, w), H: lebarkan(H, 5, w, h, w, 1) }, halus: { V: lebarkan(V, 2, 1, w, h, w), H: lebarkan(H, 2, w, h, w, 1) }, rataV: rataan(V), rataH: rataan(H) };
}
const rataan = a => { let s = 0; for (const v of a) s += v; return s / a.length; };

// Langit: daerah terang dan rata yang menyambung ke tepi atas foto.
function cariLangit(d, lum, gx, gy, w, h) {
  const m = new Uint8Array(w * h), tumpuk = [];
  const mirip = i => lum[i] > 0.42 && d[i * 4 + 2] + 14 >= d[i * 4] && gx[i] + gy[i] < 0.07;
  for (let x = 1; x < w - 1; x++) { const i = w + x; if (mirip(i)) { m[i] = 1; tumpuk.push(i); } }
  while (tumpuk.length) {
    const i = tumpuk.pop(), x = i % w;
    for (const j of [i + w, x > 1 ? i - 1 : -1, x < w - 2 ? i + 1 : -1, i - w]) {
      if (j < w || j >= w * (h - 1) || m[j] || !mirip(j)) continue;
      if (Math.abs(d[i * 4] - d[j * 4]) + Math.abs(d[i * 4 + 1] - d[j * 4 + 1]) + Math.abs(d[i * 4 + 2] - d[j * 4 + 2]) > 26) continue;
      m[j] = 1; tumpuk.push(j);
    }
  }
  let n = 0; for (let x = 0; x < w; x++) m[x] = m[x + w]; for (const v of m) n += v;
  return { m, bagian: n / (w * h) };
}

// ---------- Nilai satu dugaan ----------
// p: [geser arah, geser timur, geser utara, geser dongak, geser miring, tinggi]
function mataKamera(mulai, p) {
  const b = G.basis({ arah: mulai.pose.arah + p[0], dongak: mulai.pose.dongak + p[3], miring: (mulai.pose.miring || 0) + p[4] });
  return { b, x: mulai.posisi[0] + p[1], y: mulai.posisi[1] + p[2], z: MATA };
}
function titikFoto(k, f, X, Y, Z, o) {
  const dx = X - k.x, dy = Y - k.y, dz = Z - k.z, b = k.b, z = dx * b.maju[0] + dy * b.maju[1] + dz * b.maju[2];
  if (z < 1) return false;
  o[0] = f.w / 2 + f.f * (dx * b.kanan[0] + dy * b.kanan[1] + dz * b.kanan[2]) / z;
  o[1] = f.h / 2 - f.f * (dx * b.atas[0] + dy * b.atas[1] + dz * b.atas[2]) / z;
  return true;
}
let terakhir = 0;
const T1 = [0, 0], T2 = [0, 0], T3 = [0, 0], T4 = [0, 0];

const lebarMasuk = w => Math.max(1, Math.min(w, Math.max(T1[0], T2[0])) - Math.max(0, Math.min(T1[0], T2[0])));
// Rata-rata kekuatan garis pada bagian yang masuk foto. Garis yang sedikit terlihat dinilai lebih kecil.
function garis(peta, w, h, a, b, n, dasar) {
  let s = 0, c = 0;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = Math.round(a[0] + (b[0] - a[0]) * t), y = Math.round(a[1] + (b[1] - a[1]) * t); if (x > 0 && y > 0 && x < w - 1 && y < h - 1) { s += peta[y * w + x] - dasar; c++; } }
  terakhir = c / n; return s / (c + n * B.susut);
}
function nilaiTegak(M, f, k, q, atas, bawah, halus) {
  if (!titikFoto(k, f, q[0], q[1], atas, T1) || !titikFoto(k, f, q[0], q[1], bawah, T2)) return 0;
  return garis(halus ? M.halus.V : M.kasar.V, M.w, M.h, T1, T2, 14, M.rataV * 1.6);
}
function nilaiAtap(M, f, k, a, b, tinggi, halus) {
  if (!titikFoto(k, f, a[0], a[1], tinggi, T1) || !titikFoto(k, f, b[0], b[1], tinggi, T2)) return null;
  const n = 14, { w, h } = M, P = halus ? M.halus.H : M.kasar.H, j = halus ? 3 : 5; let tepi = 0, langit = 0, masuk = 0;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, x = Math.round(T1[0] + (T2[0] - T1[0]) * t), y = Math.round(T1[1] + (T2[1] - T1[1]) * t);
    if (x < 1 || x >= w - 1 || y < 1 || y >= h - 1) continue; masuk++;
    tepi += P[y * w + x] - M.rataH * 1.6;
    const at = M.langit.m[Math.max(0, y - j) * w + x], bw = M.langit.m[Math.min(h - 1, y + j) * w + x];
    langit += at && !bw ? 1 : at === bw ? (at ? -0.6 : -0.1) : -0.6;
  }
  const c = masuk + n * B.susut; return { tepi: tepi / c, langit: M.langit.bagian > 0.02 ? langit / c : 0, masuk: masuk / n };
}
function bocor(M, f, k, a, b, tinggi) { // bagian dinding yang ternyata langit
  if (!titikFoto(k, f, a[0], a[1], tinggi, T1) || !titikFoto(k, f, b[0], b[1], tinggi, T2) || !titikFoto(k, f, b[0], b[1], 0, T3) || !titikFoto(k, f, a[0], a[1], 0, T4)) return 0;
  let s = 0;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const u = (i + 0.5) / 4, v = (j + 0.5) / 4, x = Math.round((T1[0] * (1 - u) + T2[0] * u) * (1 - v) + (T4[0] * (1 - u) + T3[0] * u) * v), y = Math.round((T1[1] * (1 - u) + T2[1] * u) * (1 - v) + (T4[1] * (1 - u) + T3[1] * u) * v);
    if (x >= 0 && y >= 0 && x < M.w && y < M.h) s += M.langit.m[y * M.w + x];
  }
  return s / 16;
}
// Di luar tepi kiri dan kanan gedung seharusnya langit, bukan sambungan gedungnya.
function nilaiSiluet(M, f, k, q, tinggi, arah) {
  if (!titikFoto(k, f, q[0], q[1], tinggi, T1) || !titikFoto(k, f, q[0], q[1], tinggi * 0.3, T2)) return 0;
  const { w, h } = M, m = M.langit.m; let s = 0, c = 0;
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9, x = Math.round(T1[0] + (T2[0] - T1[0]) * t), y = Math.round(T1[1] + (T2[1] - T1[1]) * t), xl = x + arah * 5, xd = x - arah * 5;
    if (xl < 1 || xd < 1 || xl >= w - 1 || xd >= w - 1 || y < 1 || y >= h - 1) continue;
    c++; const l = m[y * w + xl], d = m[y * w + xd]; s += l && !d ? 1 : l === d ? (l ? -0.7 : -0.25) : -0.7;
  }
  terakhir = c / 9; return s / (c + 9 * B.susut);
}
function terlihatDari(ring, x, y) { // dinding luar yang menghadap kamera
  const t = [];
  for (let i = 0; i < ring.length; i++) { const w = G.dinding(ring, i); if ((x - w.a[0]) * w.normal[0] + (y - w.a[1]) * w.normal[1] > 0.3 && w.lebar > 1.5) t.push(w); }
  return t;
}
const awalan = (p, gps) => B.awal * ((p[0] / B.gKompas) ** 2 + (p[1] ** 2 + p[2] ** 2) / (gps * gps) + (p[3] / B.gDongak) ** 2 + (p[4] / B.gMiring) ** 2);

export function nilai(M, f, mulai, ring, p, halus = true) {
  const k = mataKamera(mulai, p), t = terlihatDari(ring, k.x, k.y); if (!t.length) return -9;
  let atap = 0, langit = 0, kaki = 0, bc = 0, L = 0, kiri = null, kanan = null, xa = 1e9, xb = -1e9; const tegak = new Map();
  for (const w of t) {
    const a = nilaiAtap(M, f, k, w.a, w.b, p[5], halus); if (!a) continue;
    if (!titikFoto(k, f, w.a[0], w.a[1], 0, T1) || !titikFoto(k, f, w.b[0], w.b[1], 0, T2)) continue;
    const l = lebarMasuk(M.w); L += l;
    if (T1[0] < xa) { xa = T1[0]; kiri = w.a; } if (T2[0] > xb) { xb = T2[0]; kanan = w.b; }
    kaki += l * garis(halus ? M.halus.H : M.kasar.H, M.w, M.h, T1, T2, 10, M.rataH * 1.6);
    atap += l * a.tepi; langit += l * a.langit; bc += l * bocor(M, f, k, w.a, w.b, p[5]);
    tegak.set(w.a, 1); tegak.set(w.b, 1);
  }
  if (!L) return -9;
  let v = 0, nv = 0; for (const q of tegak.keys()) { const x = nilaiTegak(M, f, k, q, p[5], 0, halus); if (terakhir > 0.1) { v += x; nv++; } }
  let sil = 0, ns = 0;
  if (M.langit.bagian > 0.02) for (const [q, arah] of [[kiri, -1], [kanan, 1]]) { terakhir = 0; const x = nilaiSiluet(M, f, k, q, p[5], arah); if (terakhir > 0.1) { sil += x; ns++; } }
  sil /= ns + B.susut;
  // Dinding yang tampak sangat sempit atau hampir di luar foto tidak bisa dipercaya.
  return B.atap * atap / L + B.langit * langit / L + B.kaki * kaki / L - B.bocor * bc / L + B.tegak * v / (nv + B.susut) + B.siluet * sil - awalan(p, mulai.gps) - (L < M.w * 0.08 ? 0.5 : 0);
}

// ---------- Mencari yang paling pas ----------
const TINGGI = Array.from({ length: 44 }, (_, i) => 3 * 1.075 ** i); // 3 sampai 67 meter
function cariKasar(M, f, mulai, g) {
  const p0 = G.pusat(g.ring), d = [p0[0] - mulai.posisi[0], p0[1] - mulai.posisi[1]], j = Math.hypot(...d) || 1, arah = [d[0] / j, d[1] / j], hasil = [];
  const maju = Math.min(16, mulai.gps * 2), langkah = maju / 4;
  for (let r = -4; r <= 4; r++) for (let dh = -22; dh <= 22; dh += 1) {
    let terbaik = null;
    for (const dp of [-1.6, 0, 1.6]) {
      const p = [dh, arah[0] * r * langkah, arah[1] * r * langkah, dp, 0, 10], k = mataKamera(mulai, p);
      if (G.didalam(g.ring, [k.x, k.y])) continue;
      const t = terlihatDari(g.ring, k.x, k.y); if (!t.length) continue;
      // Tinggi dicari terpisah karena garis kaki dan garis tegak tidak banyak berubah olehnya.
      for (const H of TINGGI) {
        let atap = 0, langit = 0, L = 0;
        for (const w of t) { const a = nilaiAtap(M, f, k, w.a, w.b, H, false); if (!a) continue; const l = lebarMasuk(M.w); L += l; atap += l * a.tepi; langit += l * a.langit; }
        if (!L) continue;
        const s = B.atap * atap / L + B.langit * langit / L - awalan(p, mulai.gps);
        if (!terbaik || s > terbaik.s) terbaik = { s, p: [...p.slice(0, 5), H] };
        if (s > 0.25) hasil.push({ s, p: [...p.slice(0, 5), H], pra: true });
      }
    }
    if (terbaik) hasil.push(terbaik);
  }
  hasil.sort((a, b) => b.s - a.s);
  const lengkap = hasil.slice(0, 2500).map(x => ({ p: x.p, s: nilai(M, f, mulai, g.ring, x.p, false) })).sort((a, b) => b.s - a.s), beda = [];
  for (const x of lengkap) { if (beda.length >= 12) break; if (!beda.some(y => Math.abs(y.p[0] - x.p[0]) < 2.5 && Math.abs(Math.log(y.p[5] / x.p[5])) < 0.12 && Math.hypot(y.p[1] - x.p[1], y.p[2] - x.p[2]) < 5)) beda.push(x); }
  return beda;
}
function haluskan(M, f, mulai, ring, awal) {
  let p = [...awal], s = nilai(M, f, mulai, ring, p); const langkah = [1.2, 1.8, 1.8, 0.7, 0.6, 0.08];
  for (let putaran = 0; putaran < 9; putaran++) {
    for (let i = 0; i < 6; i++) for (const t of [-1, 1]) for (let n = 0; n < 4; n++) {
      const q = [...p]; if (i === 5) q[5] *= 1 + t * langkah[5]; else q[i] += t * langkah[i];
      if (q[5] < 2.2 || q[5] > 90 || G.didalam(ring, [mulai.posisi[0] + q[1], mulai.posisi[1] + q[2]])) break;
      const v = nilai(M, f, mulai, ring, q); if (v > s + 1e-4) { p = q; s = v; } else break;
    }
    for (let i = 0; i < 6; i++) langkah[i] *= 0.68;
  }
  return { p, s };
}

// Gedung yang mungkin terfoto: yang kena garis di sekitar arah dan posisi HP.
export function calon(gedung, mulai, maks = 5) {
  const skor = new Map(), g = mulai.gps * 0.8;
  for (const [dx, dy, b] of [[0, 0, 1], [g, 0, 0.5], [-g, 0, 0.5], [0, g, 0.5], [0, -g, 0.5]]) for (let s = -18; s <= 18; s += 3) {
    const k = G.garisKena(gedung, [mulai.posisi[0] + dx, mulai.posisi[1] + dy], mulai.pose.arah + s, 180); if (!k) continue;
    skor.set(k.gedung, (skor.get(k.gedung) ?? 0) + b * Math.exp(-0.5 * (s / B.gKompas) ** 2));
  }
  const jml = [...skor.values()].reduce((a, b) => a + b, 0) || 1;
  return [...skor].map(([gedung, s]) => ({ gedung, peluang: s / jml })).sort((a, b) => b.peluang - a.peluang).slice(0, maks);
}

// foto: { w, h, f } ukuran penuh. kecil: ImageData dengan sisi panjang SISI.
// Hasil null berarti tidak ada gedung yang bisa ditebak.
export function pasangOtomatis({ kecil, foto, pose, posisi, akurasi, gedung, paksa }) {
  if (!pose || pose.dongak == null || !posisi) return null;
  const mulai = { pose, posisi, gps: Math.max(4, Math.min(20, akurasi || 8)) };
  const tujuan = paksa && gedung.find(g => g.id === paksa);
  if (tujuan) { // Orangnya sudah menunjuk gedung ini: kalau kompasnya jauh meleset, mulai dari arah ke gedung itu.
    const p = G.pusat(tujuan.ring), arah = q => G.deg(Math.atan2(q[0] - posisi[0], q[1] - posisi[1])), c = arah(p), dekat = Math.min(...tujuan.ring.map(q => Math.abs(G.selisihSudut(arah(q), pose.arah))), Math.abs(G.selisihSudut(c, pose.arah)));
    if (dekat > 12) mulai.pose = pose = { ...pose, arah: c };
  }
  const M = bacaFoto(kecil), skala = kecil.width / foto.w, f = { w: kecil.width, h: kecil.height, f: foto.f * skala };
  const daftar = paksa ? gedung.filter(g => g.id === paksa).map(g => ({ gedung: g, peluang: 1 })) : calon(gedung, mulai);
  const hasil = daftar.map(c => { let t = null; for (const a of cariKasar(M, f, mulai, c.gedung)) { const h = haluskan(M, f, mulai, c.gedung.ring, a.p); if (!t || h.s > t.s) t = h; } return t && { ...c, ...t, total: t.s + 0.5 * Math.log(c.peluang + 0.02) }; }).filter(Boolean).sort((a, b) => b.total - a.total);
  if (!hasil.length) return null;
  const h = hasil[0], k = mataKamera(mulai, h.p), dari = [k.x, k.y], lawan = hasil[1], p = h.p;
  const cocok = { arah: G.norm360(pose.arah + p[0]), dongak: pose.dongak + p[3], miring: (pose.miring || 0) + p[4] };
  const t = terlihatDari(h.gedung.ring, k.x, k.y); let lebar = 0, atap = 0, langit = 0;
  for (const w of t) { const a = nilaiAtap(M, f, k, w.a, w.b, p[5], true); if (!a) continue; const l = lebarMasuk(M.w); lebar += l; atap += l * a.masuk; langit += l * a.langit; }
  return { gedung: h.gedung.id, pose: cocok, posisi: dari, tinggi: p[5], skor: h.s, selisih: lawan ? h.total - lawan.total : 9, lawan: lawan?.gedung.id ?? null, peluang: h.peluang, atapMasuk: atap / (lebar || 1), atapLangit: langit / (lebar || 1), geser: p };
}
