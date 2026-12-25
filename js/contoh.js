// Kampus rekaan untuk mencoba alurnya tanpa keluar rumah.
// Peta hanya tahu denahnya. Tinggi dan muka gedung yang asli disimpan di sini,
// lalu "difoto" oleh kamera tiruan dengan GPS dan kompas yang sengaja dibuat meleset.
import * as THREE from '../lib/three.module.min.js';
import { balok, ke3 } from './bentuk.js';
import { dinding, basis, rapikan, pusat, fokus } from './geo.js';
import { lukisDunia, mukaBalok } from './pelukis.js';

const putar = ([x, y]) => { const c = Math.cos(0.2), s = Math.sin(0.2); return [c * x - s * y, s * x + c * y]; };
const kotak = (cx, cy, l, p) => [[cx - l / 2, cy - p / 2], [cx + l / 2, cy - p / 2], [cx + l / 2, cy + p / 2], [cx - l / 2, cy + p / 2]];

const DATA = [
  ['c1', 'Gedung Rektorat', kotak(0, 48, 34, 16), 21, '#d9d2c3', '#8a5a44', 'lajur'],
  ['c2', 'Perpustakaan', kotak(-50, 18, 24, 26), 13, '#b9684f', '#efe9dc', 'lebar'],
  ['c3', 'Aula', [[36, 8], [64, 8], [64, 36], [50, 36], [50, 24], [36, 24]], 10, '#e8e4d8', '#5f7f78', 'kaca'],
  ['c4', 'Gedung Kuliah 1', kotak(-52, -30, 14, 34), 17.5, '#ece7da', '#a9713a', 'petak'],
  ['c5', 'Gedung Kuliah 2', kotak(-4, -56, 42, 14), 17.5, '#e3ddd0', '#4f6d86', 'petak'],
  ['c6', 'Laboratorium', kotak(50, -34, 22, 30), 14, '#cfd3cf', '#3f5a52', 'lebar'],
  ['c7', 'Kantin', kotak(24, -24, 14, 9), 5, '#e9c98d', '#7a3527', 'kaca'],
  ['c8', 'Musala', kotak(-86, 56, 18, 18), 9, '#f0eee6', '#2e5a4c', 'lajur'],
  ['c9', 'Asrama', kotak(92, -8, 15, 40), 26, '#d7b99a', '#5b4636', 'petak'],
  ['c10', 'Menara Kuliah', kotak(42, 66, 16, 16), 39, '#c4cbd0', '#33454f', 'kaca'],
];
export const ASLI = DATA.map(([id, nama, r, tinggi, cat, aksen, gaya]) => ({ id, nama, ring: rapikan(r.map(putar)), tinggi, cat, aksen, gaya }));
export const denahContoh = () => ASLI.map(({ id, nama, ring }) => ({ id, nama, ring, tinggi: 6, asal: 'perkiraan' }));
export const ASAL = { lat: 0, lon: 0 };

// Tempat berdiri, gedung yang dituju, dan melesetnya sensor di tempat itu.
const T = (x, y, tuju, gps, kompas, miring) => ({ posisi: putar([x, y]), tuju, gps, kompas, miring });
export const TITIK = [
  T(-2, -2, 'c1', [3.2, -2.6], 7, 0.8),
  T(0, 16, 'c2', [-2.8, 3.1], -6, -0.6),
  T(2, -3, 'c5', [4.1, 1.5], 5, 0.5),
  T(12, -8, 'c3', [-3.6, -2.2], -8, 0.9),
  T(-1, -31, 'c4', [2.4, 3.8], 6, -0.7),
  T(12, 14, 'c10', [-3, 3.4], -5, 1),
  T(10, -34, 'c6', [2.8, -3], 6, 0.6),
  T(-64, 34, 'c8', [-2.6, 2.4], -4, -0.5),
  T(-16, 76, 'c1', [3.4, 2], 7, 0.4),
  T(74, 22, 'c3', [-2.2, 3.6], 5, -0.8),
  T(52, -4, 'c9', [3, -2.4], -6, 0.7),
  T(-24, 48, 'c2', [2.5, -3.2], 4, -0.4),
];
export function arahKeTuju(titik) {
  const g = ASLI.find(a => a.id === titik.tuju), p = pusat(g.ring), d = [p[0] - titik.posisi[0], p[1] - titik.posisi[1]];
  const dekat = Math.min(...g.ring.map(q => Math.hypot(q[0] - titik.posisi[0], q[1] - titik.posisi[1])));
  return { arah: Math.atan2(d[0], d[1]) * 180 / Math.PI, dongak: Math.min(24, Math.atan2(g.tinggi / 2 - 1.6, dekat) * 180 / Math.PI) };
}

function mukaGedung(g, w, i) {
  const s = Math.min(26, 1400 / Math.max(w.lebar, g.tinggi)), W = Math.round(w.lebar * s), H = Math.round(g.tinggi * s);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), kotak = (warna, a, b, l, t) => { x.fillStyle = warna; x.fillRect(a * s, H - (b + t) * s, l * s, t * s); };
  kotak(g.cat, 0, 0, w.lebar, g.tinggi);
  const lantai = Math.max(1, Math.round((g.tinggi - 1) / 3.7)), tl = (g.tinggi - 1) / lantai;
  const jarak = g.gaya === 'lebar' ? 4.6 : g.gaya === 'kaca' ? 2.6 : 3.2, n = Math.max(1, Math.floor((w.lebar - 1) / jarak)), sisi = (w.lebar - n * jarak) / 2;
  const kaca = (a, b, l, t, k) => {
    kotak('#f6f3ea', a - 0.1, b - 0.1, l + 0.2, t + 0.2);
    kotak(['#3e4f58', '#4a5d66', '#35454d', '#586b72'][k % 4], a, b, l, t);
    x.fillStyle = 'rgba(255,255,255,.16)';
    x.beginPath(); x.moveTo(a * s, H - b * s); x.lineTo((a + l * 0.55) * s, H - (b + t) * s); x.lineTo(a * s, H - (b + t) * s); x.fill();
  };
  for (let f = 0; f < lantai; f++) {
    if (f && g.gaya !== 'kaca') kotak(g.aksen, 0, f * tl - 0.12, w.lebar, 0.28);
    for (let k = 0; k < n; k++) {
      const a = sisi + k * jarak, acak = (f * 7 + k * 5 + i * 3) % 11;
      if (g.gaya === 'lebar') kaca(a + 0.5, f * tl + 1, 3.6, 1.7, acak);
      else if (g.gaya === 'kaca') kaca(a + 0.15, f * tl + 0.5, 2.3, tl - 0.8, acak);
      else if (g.gaya === 'lajur') kaca(a + 0.9, f * tl + 0.7, 1.4, 2.3, acak);
      else kaca(a + 0.6, f * tl + 1, 2, 1.6, acak);
    }
    if (g.gaya === 'lajur') for (let k = 0; k <= n; k++) kotak(g.aksen, sisi + k * jarak - 0.2, 0, 0.4, g.tinggi - 1);
  }
  kotak(g.aksen, 0, g.tinggi - 0.9, w.lebar, 0.9);
  kotak('#8d8b82', 0, 0, w.lebar, 0.45);
  if (w.lebar > 12) {
    const m = w.lebar / 2;
    kotak('#f6f3ea', m - 1.9, 0, 3.8, 3); kotak('#2c3a40', m - 1.6, 0, 1.5, 2.7); kotak('#2c3a40', m + 0.1, 0, 1.5, 2.7);
    const t = 1.1, y = Math.min(g.tinggi - 2.6, 3.3);
    x.font = `700 ${t * s}px Nunito, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    const l = x.measureText(g.nama).width / s + 1.4;
    kotak('#fcfcfa', m - l / 2, y, l, 1.7); x.fillStyle = '#292925'; x.fillText(g.nama, m * s, H - (y + 0.8) * s);
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

const POHON = [[-26, 34], [27, 40], [-33, 42], [-34, 2], [-36, -12], [30, -4], [-31, -52], [21, -46], [34, -52], [-30, 60], [70, 14], [74, -40], [-66, -10], [-66, 30]].map(putar);

export class KameraContoh {
  // hiasan: dipakai uji untuk membuat dunia lain (gedung, langit, penghalang).
  constructor(kanvas, { gedung = ASLI, latar = null, pohon = POHON, benda = [] } = {}) {
    this.kanvas = kanvas;
    this.tekstur = new Map(); const muka = (g, i) => { const k = `${g.id}:${i}`; if (!this.tekstur.has(k)) this.tekstur.set(k, mukaGedung(g, dinding(g.ring, i), i)); return this.tekstur.get(k); };
    try { this.r = new THREE.WebGLRenderer({ canvas: kanvas, antialias: true, preserveDrawingBuffer: true }); } catch {
      // Tanpa WebGL: gedungnya dilukis di kanvas biasa, tanpa pohon.
      this.muka = gedung.flatMap(g => mukaBalok(g.ring, g.tinggi, { dinding: g.cat, atap: '#a7a49a', gambar: i => muka(g, i).image })); return;
    }
    this.r.setPixelRatio(1);
    const s = this.s = new THREE.Scene();
    s.background = latar ?? new THREE.Color('#bcd0da'); s.fog = new THREE.Fog('#d5dcdc', 90, 420);
    s.add(new THREE.HemisphereLight('#ffffff', '#a8a48f', 2.1));
    const m = new THREE.DirectionalLight('#fff3dc', 1.7); m.position.set(-60, 90, 70); s.add(m);
    const datar = (warna, l, p, x, y, z) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(l, p), new THREE.MeshLambertMaterial({ color: warna })); o.rotation.x = -Math.PI / 2; o.rotation.z = 0.2; o.position.copy(ke3(...putar([x, y]), z)); s.add(o); };
    datar('#93a27b', 1600, 1600, 0, 0, -0.06); datar('#c9c4b6', 66, 74, 0, -4, 0.01); datar('#7d7e7b', 300, 8, 0, 86, 0.02); datar('#7d7e7b', 8, 300, -72, 0, 0.02);
    for (const g of gedung) s.add(balok(g.ring, g.tinggi, i => new THREE.MeshLambertMaterial({ map: muka(g, i) }), new THREE.MeshLambertMaterial({ color: '#a7a49a' })));
    const batang = new THREE.MeshLambertMaterial({ color: '#6b533d' }), daun = [new THREE.MeshLambertMaterial({ color: '#5f7d4c' }), new THREE.MeshLambertMaterial({ color: '#6f8c55' })];
    pohon.forEach((p, i) => {
      const t = 2 + (i % 3) * 0.5, b = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, t, 7), batang), d = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7 + (i % 4) * 0.3, 1), daun[i % 2]);
      b.position.copy(ke3(...p, t / 2)); d.position.copy(ke3(...p, t + 1.2)); s.add(b, d);
    });
    for (const b of benda) { const o = new THREE.Mesh(new THREE.BoxGeometry(b.l, b.t, b.p), new THREE.MeshLambertMaterial({ color: b.warna })); o.position.copy(ke3(b.x, b.y, b.t / 2)); o.rotation.y = b.putar ?? 0; s.add(o); }
    this.c = new THREE.PerspectiveCamera(60, 1, 0.3, 700);
  }
  gambar(posisi, pose, fovPanjang, w, h) {
    if (!this.r) {
      this.kanvas.width = w; this.kanvas.height = h; const x = this.kanvas.getContext('2d'), b = basis(pose), f = fokus(w, h, fovPanjang), cakrawala = h / 2 + f * Math.tan(pose.dongak * Math.PI / 180);
      x.fillStyle = '#bcd0da'; x.fillRect(0, 0, w, h); x.fillStyle = '#a9ad8f'; x.fillRect(0, cakrawala, w, h * 3);
      lukisDunia(x, w, h, { mata: [...posisi, 1.6], basis: b, f }, this.muka.filter(m => m.atap ? false : (posisi[0] - m.tengah[0]) * m.normal[0] + (posisi[1] - m.tengah[1]) * m.normal[1] > 0)); return;
    }
    if (this.kanvas.width !== w || this.kanvas.height !== h) this.r.setSize(w, h, false);
    const t = Math.tan(fovPanjang * Math.PI / 360) * h / Math.max(w, h);
    this.c.fov = 2 * Math.atan(t) * 180 / Math.PI; this.c.aspect = w / h; this.c.updateProjectionMatrix();
    const b = basis(pose), p = [...posisi, 1.6];
    this.c.up.copy(ke3(...b.atas)); this.c.position.copy(ke3(...p)); this.c.lookAt(ke3(...p.map((v, i) => v + b.maju[i])));
    this.r.render(this.s, this.c);
  }
}
