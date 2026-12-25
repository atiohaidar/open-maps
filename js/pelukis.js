// Pelukis cadangan dengan kanvas biasa, untuk browser yang WebGL-nya mati.
import * as G from './geo.js';

// muka: { titik: [[x, y, z], ...], warna, gambar?, garis? }. Yang bergambar harus dinding: kiri-bawah, kanan-bawah, kanan-atas, kiri-atas.
export function lukisDunia(x, w, h, { mata, basis: b, f }, muka) {
  const foto = { w, h, f }, z = p => (p[0] - mata[0]) * b.maju[0] + (p[1] - mata[1]) * b.maju[1] + (p[2] - mata[2]) * b.maju[2], DEKAT = 0.6;
  const urut = muka.map(m => ({ m, j: m.dasar ?? Math.max(...m.titik.map(z)) * 0.35 + 0.65 * m.titik.reduce((a, p) => a + z(p), 0) / m.titik.length })).sort((a, c) => c.j - a.j);
  for (const { m } of urut) {
    const t = []; m.titik.forEach((p, i) => { const q = m.titik[(i + 1) % m.titik.length], a = z(p), c = z(q); if (a > DEKAT) t.push(p); if ((a > DEKAT) !== (c > DEKAT)) { const s = (DEKAT - a) / (c - a) * 1.0001; t.push(p.map((v, k) => v + (q[k] - v) * s)); } });
    if (t.length < 3) continue; const p = t.map(q => G.duniaKePiksel(q, mata, foto, b)); if (!p.every(Boolean)) continue;
    x.beginPath(); p.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.closePath(); x.fillStyle = m.warna; x.fill();
    if (m.gambar) lukisGambar(x, m, mata, foto, b); if (m.garis) { x.strokeStyle = m.garis; x.lineWidth = 1; x.stroke(); }
  }
}
function lukisGambar(x, { titik: [a, b0, c, d], gambar }, mata, foto, b) {
  const W = gambar.naturalWidth || gambar.width, H = gambar.naturalHeight || gambar.height, N = 24, di = (u, atas) => { const p = atas ? d : a, q = atas ? c : b0; return G.duniaKePiksel(p.map((v, i) => v + (q[i] - v) * u), mata, foto, b); }; if (!W) return;
  for (let i = 0; i < N; i++) {
    const u0 = i / N, u1 = (i + 1) / N, A = di(u0, true), B = di(u1, true), C = di(u1, false), D = di(u0, false); if (!A || !B || !C || !D || Math.abs(B[0] - A[0]) < 0.05) continue;
    x.save(); x.beginPath(); x.moveTo(A[0] - (i ? 1 : 0), A[1]); x.lineTo(B[0], B[1]); x.lineTo(C[0], C[1]); x.lineTo(D[0] - (i ? 1 : 0), D[1]); x.closePath(); x.clip();
    const lw = W / N, e = lw * 0.6, kiri = Math.min(u0 * W, e), kanan = Math.min(W - u1 * W, e); x.transform(((B[0] - A[0]) + (C[0] - D[0])) / 2 / lw, (B[1] + C[1] - A[1] - D[1]) / 2 / lw, (D[0] - A[0]) / H, (D[1] - A[1]) / H, A[0], A[1]); x.drawImage(gambar, u0 * W - kiri, 0, lw + kiri + kanan, H, -kiri, 0, lw + kiri + kanan, H); x.restore();
  }
}
export const redupkan = (warna, k) => { const n = parseInt(warna.slice(1), 16); return `rgb(${[n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(Math.max(0, Math.min(255, v * k)))).join()})`; };
export const mukaBalok = (ring, tinggi, { dinding, atap, garis, gambar }) => [
  ...ring.map((_, i) => { const w = G.dinding(ring, i); return { titik: [[...w.a, 0], [...w.b, 0], [...w.b, tinggi], [...w.a, tinggi]], warna: redupkan(dinding, 0.88 + 0.1 * w.normal[0] * -0.7 + 0.1 * w.normal[1] * -0.7), garis, gambar: gambar?.(i), normal: w.normal, tengah: w.tengah }; }),
  { titik: ring.map(p => [...p, tinggi]), warna: atap, garis, atap: true }];

// Pengganti Peta3D. Cara pakainya sama, tapi tanpa WebGL.
export class Peta2D {
  constructor(kanvas, label, saatTap) {
    this.kanvas = kanvas; this.label = label; this.isi = new Map(); this.arah = 40; this.miring = 34; this.jarak = 240; this.pusat = [0, 0];
    let s = null, lain = new Map();
    kanvas.addEventListener('pointerdown', e => { lain.set(e.pointerId, [e.clientX, e.clientY]); kanvas.setPointerCapture?.(e.pointerId); s = { x: e.clientX, y: e.clientY, a: this.arah, m: this.miring, jauh: 0 }; });
    kanvas.addEventListener('pointermove', e => {
      if (!lain.has(e.pointerId)) return; const dulu = lain.size === 2 && this.bentang(lain); lain.set(e.pointerId, [e.clientX, e.clientY]);
      if (lain.size === 2) { this.jarak = Math.max(15, Math.min(900, this.jarak * dulu / (this.bentang(lain) || 1))); s = null; return this.minta(); }
      if (!s) return; s.jauh = Math.max(s.jauh, Math.hypot(e.clientX - s.x, e.clientY - s.y)); this.arah = s.a - (e.clientX - s.x) * 0.35; this.miring = Math.max(8, Math.min(85, s.m + (e.clientY - s.y) * 0.25)); this.minta();
    });
    const lepas = e => { lain.delete(e.pointerId); if (s && s.jauh < 8 && e.type === 'pointerup') { const id = this.kena(e.clientX, e.clientY); if (id) saatTap(id); } s = null; };
    kanvas.addEventListener('pointerup', lepas); kanvas.addEventListener('pointercancel', lepas);
    kanvas.addEventListener('wheel', e => { e.preventDefault(); this.jarak = Math.max(15, Math.min(900, this.jarak * Math.exp(e.deltaY * 0.001))); this.minta(); }, { passive: false });
    new ResizeObserver(() => this.minta()).observe(kanvas.parentElement); matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => this.minta());
  }
  bentang(m) { const [a, b] = [...m.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  minta() { this.antre ??= requestAnimationFrame(() => { this.antre = null; this.lukis(); }); }
  taruh(g, tinggi, foto, { nama, ragu } = {}) {
    const lama = this.isi.get(g.id), gambar = new Map(); for (const [i, url] of foto ?? []) { const m = new Image(); m.onload = () => this.minta(); m.src = url; gambar.set(i, m); }
    lama?.el?.remove(); let el = null; if (nama) { el = document.createElement('span'); el.textContent = nama; el.classList.toggle('ragu', !!ragu); this.label.append(el); } this.isi.set(g.id, { g, tinggi, gambar, ragu, el }); this.minta();
  }
  kosongkan() { for (const o of this.isi.values()) o.el?.remove(); this.isi.clear(); this.minta(); }
  kamera(w, h) { const a = G.rad(this.arah), m = G.rad(this.miring), j = this.jarak, mata = [this.pusat[0] - Math.sin(a) * Math.cos(m) * j, this.pusat[1] - Math.cos(a) * Math.cos(m) * j, Math.sin(m) * j + 4]; return { mata, basis: G.basis({ arah: this.arah, dongak: -this.miring, miring: 0 }), f: h / 2 / Math.tan(G.rad(21)) }; }
  lukis() {
    const w = this.kanvas.parentElement.clientWidth || 1, h = this.kanvas.parentElement.clientHeight || 1, r = Math.min(devicePixelRatio || 1, 2), v = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    this.kanvas.width = w * r; this.kanvas.height = h * r; const x = this.kanvas.getContext('2d'); x.scale(r, r); x.fillStyle = v('--bg'); x.fillRect(0, 0, w, h); if (w < 860 && h > w) x.translate(0, -h * 0.13); this.naik = w < 860 && h > w ? h * 0.13 : 0;
    const k = this.kam = this.kamera(w, h), muka = [], abu = v('--gedung') || '#d4d3ca', kuning = v('--ragu') || '#e2b653', garis = v('--tepi');
    for (const { g, tinggi, gambar, ragu } of this.isi.values()) for (const m of mukaBalok(g.ring, tinggi, { dinding: ragu ? kuning : abu, atap: redupkan(ragu ? kuning : abu, 1.04), garis, gambar: i => gambar.get(i) })) if (m.atap || (k.mata[0] - m.tengah[0]) * m.normal[0] + (k.mata[1] - m.tengah[1]) * m.normal[1] > 0) muka.push({ ...m, id: g.id });
    this.muka = muka; lukisDunia(x, w, h, k, muka);
    for (const { g, tinggi, el } of this.isi.values()) if (el) { const p = G.duniaKePiksel([...G.pusat(g.ring), tinggi + 2], k.mata, { w, h, f: k.f }, k.basis); el.style.visibility = p ? 'visible' : 'hidden'; if (p) el.style.transform = `translate(${p[0]}px,${p[1] - this.naik}px) translate(-50%,-100%)`; }
    this.saatPutar?.(this.arah);
  }
  kena(cx, cy) {
    const b = this.kanvas.getBoundingClientRect(), p = [cx - b.left, cy - b.top + (this.naik || 0)], k = this.kam; if (!k) return null; let jawab = null, dekat = 1e9;
    for (const m of this.muka) { const q = m.titik.map(t => G.duniaKePiksel(t, k.mata, { w: b.width, h: b.height, f: k.f }, k.basis)); if (!q.every(Boolean) || !G.didalam(q, p)) continue; const j = m.titik.reduce((a, t) => a + Math.hypot(t[0] - k.mata[0], t[1] - k.mata[1], t[2] - k.mata[2]), 0) / m.titik.length; if (j < dekat) { dekat = j; jawab = m.id; } }
    return jawab;
  }
  keDinding(g, i, tinggi) { const w = G.dinding(g.ring, i); this.arah = G.deg(Math.atan2(-w.normal[0], -w.normal[1])) + 22; this.miring = 24; this.jarak = Math.max(w.lebar, tinggi * 1.4) * 3.3 + 12; this.pusat = w.tengah; this.minta(); }
  keSemua(gedung) { if (!gedung.length) return; const xs = gedung.flatMap(g => g.ring.map(p => p[0])), ys = gedung.flatMap(g => g.ring.map(p => p[1])), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys); this.pusat = [(a + b) / 2, (c + d) / 2]; this.jarak = Math.min(520, Math.max(b - a, d - c)) * (this.kanvas.parentElement.clientWidth < 860 ? 1.95 : 1.15) + 20; this.arah = 28; this.miring = 38; this.minta(); }
  keUtara() { this.arah = 0; this.minta(); }
}
export function mulaiPeta(Peta3D, ...a) { try { return new Peta3D(...a); } catch { return new Peta2D(...a); } }
