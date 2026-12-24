// Rumus murni: tidak menyentuh halaman, jadi bisa diuji di Node.
// Koordinat lokal dalam meter: x = timur, y = utara, z = atas.

const RAD = Math.PI / 180;
export const rad = d => d * RAD;
export const deg = r => r / RAD;
export const norm360 = d => ((d % 360) + 360) % 360;
export const selisihSudut = (a, b) => ((a - b + 540) % 360 + 360) % 360 - 180;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(...a);

// ---------- Lintang/bujur <-> meter ----------
const M_LINTANG = 111320;
export function keMeter(asal, lat, lon) {
  return [(lon - asal.lon) * M_LINTANG * Math.cos(rad(asal.lat)), (lat - asal.lat) * M_LINTANG];
}
export function keLatLon(asal, x, y) {
  return { lat: asal.lat + y / M_LINTANG, lon: asal.lon + x / (M_LINTANG * Math.cos(rad(asal.lat))) };
}

// ---------- Arah kamera ----------
// pose: arah (0 = utara, searah jarum jam), dongak (+ = ke atas), miring (+ = HP berputar searah jarum jam)
export function basis({ arah, dongak, miring = 0 }) {
  const h = rad(arah), p = rad(dongak), r = rad(miring);
  const maju = [Math.sin(h) * Math.cos(p), Math.cos(h) * Math.cos(p), Math.sin(p)];
  const kanan0 = [Math.cos(h), -Math.sin(h), 0];
  const atas0 = [-Math.sin(h) * Math.sin(p), -Math.cos(h) * Math.sin(p), Math.cos(p)];
  const c = Math.cos(r), s = Math.sin(r);
  return {
    maju,
    kanan: kanan0.map((v, i) => c * v - s * atas0[i]),
    atas: kanan0.map((v, i) => s * v + c * atas0[i]),
  };
}

// Sudut dari browser (Z-X'-Y'', spesifikasi W3C Device Orientation) menjadi arah kamera belakang.
export function poseDariSensor(alpha, beta, gamma, sudutLayar = 0) {
  const cA = Math.cos(rad(alpha)), sA = Math.sin(rad(alpha));
  const cB = Math.cos(rad(beta)), sB = Math.sin(rad(beta));
  const cG = Math.cos(rad(gamma)), sG = Math.sin(rad(gamma));
  const R = [
    [cA * cG - sA * sB * sG, -cB * sA, cG * sA * sB + cA * sG],
    [cG * sA + cA * sB * sG, cA * cB, sA * sG - cA * cG * sB],
    [-cB * sG, sB, cB * cG],
  ];
  const maju = R.map(b => -b[2]);
  const t = rad(sudutLayar);
  const atas = R.map(b => b[0] * Math.sin(t) + b[1] * Math.cos(t));
  const dongak = deg(Math.asin(Math.max(-1, Math.min(1, maju[2]))));
  const arah = norm360(deg(Math.atan2(maju[0], maju[1])));
  const b0 = basis({ arah, dongak, miring: 0 });
  return { arah, dongak, miring: deg(Math.atan2(dot(atas, b0.kanan), dot(atas, b0.atas))) };
}

// ---------- Kamera lubang jarum ----------
export const fokus = (w, h, fovPanjang) => Math.max(w, h) / 2 / Math.tan(rad(fovPanjang) / 2);

export function pikselKeArah(px, py, foto, b) {
  const x = (px - foto.w / 2) / foto.f, y = (foto.h / 2 - py) / foto.f;
  const v = b.maju.map((m, i) => m + x * b.kanan[i] + y * b.atas[i]);
  const l = len(v);
  return v.map(c => c / l);
}
export function duniaKePiksel(titik, mata, foto, b) {
  const d = titik.map((c, i) => c - mata[i]);
  const z = dot(d, b.maju);
  if (z < 0.5) return null;
  return [foto.w / 2 + foto.f * dot(d, b.kanan) / z, foto.h / 2 - foto.f * dot(d, b.atas) / z];
}

// ---------- Denah ----------
export function luas(ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    s += x1 * y2 - x2 * y1;
  }
  return s / 2;
}
// Buang titik ganda dan titik yang hampir segaris, lalu putar berlawanan jarum jam.
export function rapikan(ring, toleransi = 0.35) {
  let r = ring.filter((p, i) => {
    const q = ring[(i + 1) % ring.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05;
  });
  for (let ubah = true; ubah && r.length > 3;) {
    ubah = false;
    for (let i = 0; i < r.length && r.length > 3; i++) {
      const a = r[(i + r.length - 1) % r.length], b = r[i], c = r[(i + 1) % r.length];
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const jarak = L < 0.05 ? 0 : Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / L;
      if (jarak < toleransi) { r.splice(i, 1); ubah = true; i--; }
    }
  }
  if (r.length < 3) return null;
  return luas(r) < 0 ? r.reverse() : r;
}
export function didalam(ring, [x, y]) {
  let d = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) d = !d;
  }
  return d;
}
export function pusat(ring) {
  let a = 0, x = 0, y = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], c = p[0] * q[1] - q[0] * p[1];
    a += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c;
  }
  return Math.abs(a) < 1e-9 ? ring[0] : [x / (3 * a), y / (3 * a)];
}
// Dinding ke-i. Dilihat dari luar, a selalu di kiri dan b di kanan.
export function dinding(ring, i) {
  const a = ring[i], b = ring[(i + 1) % ring.length];
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  return { i, a, b, lebar: L, normal: [dy / L, -dx / L], tengah: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
}
// Seberapa lurus dinding menghadap titik ini: 1 = tegak lurus, <= 0 = membelakangi.
export function keLurusan(d, dari) {
  const v = [dari[0] - d.tengah[0], dari[1] - d.tengah[1]], L = Math.hypot(...v) || 1;
  return (v[0] * d.normal[0] + v[1] * d.normal[1]) / L;
}
export function dindingTerlihat(ring, dari) {
  return ring.map((_, i) => dinding(ring, i)).filter(d => {
    const v = [dari[0] - d.a[0], dari[1] - d.a[1]];
    return v[0] * d.normal[0] + v[1] * d.normal[1] > 0.05;
  });
}

// ---------- Tebak gedung: tarik garis dari HP ke arah foto ----------
export function garisKena(gedung, dari, arah, maks = 250) {
  const d = [Math.sin(rad(arah)), Math.cos(rad(arah))];
  let hasil = null;
  for (const g of gedung) for (let i = 0; i < g.ring.length; i++) {
    const w = dinding(g.ring, i);
    if (d[0] * w.normal[0] + d[1] * w.normal[1] >= 0) continue; // hanya sisi luar
    const ex = w.b[0] - w.a[0], ey = w.b[1] - w.a[1];
    const det = ex * d[1] - ey * d[0];
    if (Math.abs(det) < 1e-9) continue;
    const ax = w.a[0] - dari[0], ay = w.a[1] - dari[1];
    const t = (ex * ay - ey * ax) / det, s = (d[0] * ay - d[1] * ax) / det;
    if (t > 0.3 && t < maks && s >= 0 && s <= 1 && (!hasil || t < hasil.jarak)) hasil = { gedung: g, dinding: i, jarak: t };
  }
  return hasil;
}
// Garis tengah dulu. Kalau meleset, geser sedikit ke kiri dan kanan.
export function tebakGedung(gedung, dari, arah, lebarSapu = 20) {
  const urut = [], sudah = new Set();
  for (let g = 0; g <= lebarSapu; g += 2) for (const s of g ? [-g, g] : [0]) {
    const k = garisKena(gedung, dari, arah + s);
    if (k && !sudah.has(k.gedung.id)) { sudah.add(k.gedung.id); urut.push({ ...k, geser: s }); }
  }
  return urut;
}

// ---------- Meluruskan foto ----------
// Matriks dari kotak satuan (u ke kanan, v ke bawah) ke empat titik foto: kiri-atas, kanan-atas, kanan-bawah, kiri-bawah.
export function homografi([p0, p1, p2, p3]) {
  const sx = p0[0] - p1[0] + p2[0] - p3[0], sy = p0[1] - p1[1] + p2[1] - p3[1];
  const dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0], dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1];
  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) < 1e-6) return null;
  const g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  return [
    [p1[0] - p0[0] + g * p1[0], p3[0] - p0[0] + h * p3[0], p0[0]],
    [p1[1] - p0[1] + g * p1[1], p3[1] - p0[1] + h * p3[1], p0[1]],
    [g, h, 1],
  ];
}
export function petakan(H, u, v) {
  const w = H[2][0] * u + H[2][1] * v + H[2][2];
  return [(H[0][0] * u + H[0][1] * v + H[0][2]) / w, (H[1][0] * u + H[1][1] * v + H[1][2]) / w];
}
export function cembung(q) {
  let tanda = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
    const s = Math.sign((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]));
    if (!s || (tanda && s !== tanda)) return false;
    tanda = s;
  }
  return tanda > 0;
}
// src dan hasil berbentuk ImageData. Bagian dinding di luar bingkai foto diisi warna polos.
export function luruskan(src, sudut, W, H, hasil, polos = [218, 218, 211]) {
  const M = homografi(sudut), o = hasil.data, s = src.data, sw = src.width, sh = src.height;
  let luar = 0;
  for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) {
    const [px, py] = petakan(M, (x + 0.5) / W, (y + 0.5) / H);
    const fx = px - 0.5, fy = py - 0.5;
    o[k + 3] = 255;
    if (!(fx >= -0.5 && fy >= -0.5 && fx <= sw - 0.5 && fy <= sh - 0.5)) {
      o[k] = polos[0]; o[k + 1] = polos[1]; o[k + 2] = polos[2]; luar++; continue;
    }
    const x0 = Math.max(0, Math.min(sw - 1, Math.floor(fx))), y0 = Math.max(0, Math.min(sh - 1, Math.floor(fy)));
    const x1 = Math.min(sw - 1, x0 + 1), y1 = Math.min(sh - 1, y0 + 1);
    const a = Math.max(0, fx - x0), b = Math.max(0, fy - y0);
    const i00 = (y0 * sw + x0) * 4, i10 = (y0 * sw + x1) * 4, i01 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4;
    for (let c = 0; c < 3; c++)
      o[k + c] = (s[i00 + c] * (1 - a) + s[i10 + c] * a) * (1 - b) + (s[i01 + c] * (1 - a) + s[i11 + c] * a) * b;
  }
  return { luar: luar / (W * H) };
}

// ---------- Tinggi gedung ----------
// Cara 1, dari sensor: jarak x (tan sudut ke atap - tan sudut ke kaki dinding).
// Selisih dua sudut dipakai supaya tinggi badan dan melesetnya sensor kemiringan ikut terhapus.
export function tinggiSensor(sudut, w, dari, foto, b) {
  const miring = p => { const v = pikselKeArah(p[0], p[1], foto, b); const m = Math.hypot(v[0], v[1]); return m < 0.05 ? NaN : v[2] / m; };
  const jA = Math.hypot(w.a[0] - dari[0], w.a[1] - dari[1]), jB = Math.hypot(w.b[0] - dari[0], w.b[1] - dari[1]);
  const kiri = jA * (miring(sudut[0]) - miring(sudut[3])), kanan = jB * (miring(sudut[1]) - miring(sudut[2]));
  const t = (kiri + kanan) / 2;
  return t > 0.5 && t < 700 ? t : null;
}
// Cara 2, dari bentuk dinding di foto: lebar dinding dari denah x perbandingan tinggi dan lebarnya
// setelah perspektif dihitung. Tidak memakai GPS maupun kompas.
export function tinggiBentuk(sudut, lebar, foto) {
  const H = homografi(sudut.map(p => [p[0] - foto.w / 2, p[1] - foto.h / 2]));
  if (!H) return null;
  const n = k => Math.hypot(H[0][k] / foto.f, H[1][k] / foto.f, H[2][k]);
  const t = lebar * n(1) / n(0);
  return t > 0.5 && t < 700 ? t : null;
}
export const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };

// Satu dinding bisa punya banyak foto: pakai yang paling lurus. Kalau hampir sama, yang terbaru.
export function fotoTerbaik(daftar) {
  return daftar.reduce((a, b) => !a ? b : Math.abs(a.lurus - b.lurus) < 0.05 ? (b.waktu > a.waktu ? b : a) : (b.lurus > a.lurus ? b : a), null);
}
const MATA_ANGIN = ['utara', 'timur laut', 'timur', 'tenggara', 'selatan', 'barat daya', 'barat', 'barat laut'];
export const namaArah = d => MATA_ANGIN[Math.round(norm360(d) / 45) % 8];
