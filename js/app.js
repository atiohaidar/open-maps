import * as G from './geo.js';
import { Peta3D } from './peta3d.js';
import { KameraContoh, denahContoh, ASAL, TITIK, arahKeTuju, ASLI } from './contoh.js';
import { ambilDenah, bacaOverpass, kueri, SERVER } from './osm.js';
import { Sensor, posisiSekali } from './sensor.js';
import { ambil, taruh } from './simpan.js';
import { bacaExif } from './exif.js';

const $ = id => document.getElementById(id);
const angka = (n, d = 1) => n.toLocaleString('id-ID', { maximumFractionDigits: d });
const jepit = (v, a, b) => Math.max(a, Math.min(b, v));
const FOV_CONTOH = 67, TINGGI_MATA = 1.6, DI_CLAUDE = !!window.claude?.use;

const S = { mode: 'contoh', fov: 67, peta: { contoh: null, nyata: { asal: null, gedung: [], foto: [] } } };
const P = () => S.peta[S.mode];
const sensor = new Sensor();
let peta, tiruan, D = null, titik = 0, lihat = null, aliran = null, jamKamera = 0;

// ---------- Umum ----------
let jamKabar;
function kabar(teks, lama = 5000) { const k = $('kabar'); k.textContent = teks; k.hidden = false; clearTimeout(jamKabar); jamKabar = setTimeout(() => { k.hidden = true; }, lama); }
const namaGedung = g => g.nama || 'Gedung tanpa nama';
const fotoGedung = id => P().foto.filter(f => f.gedung === id);
const tinggiGedung = g => { const f = fotoGedung(g.id); return f.length ? G.median(f.map(x => x.tinggi)) : g.tinggi; };
async function simpan() { if (!await taruh(S.mode, P()) && !simpan.sudah) { simpan.sudah = true; kabar('Browser ini menolak menyimpan, jadi peta hilang saat halaman ditutup. Pakai Menu, Simpan peta ke file.', 9000); } }
function layar(id) { for (const l of ['kamera', 'yakin', 'atur']) $(l).hidden = l !== id; $('peta').inert = $('atas').inert = $('bawah').inert = !!id; if (id) $(id).querySelector('header button')?.focus({ preventScroll: true }); }
function kanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ---------- Peta ----------
function pasang(g, opsi = {}) {
  const f = fotoGedung(g.id), per = new Map();
  for (const x of f) per.set(x.dinding, G.fotoTerbaik([per.get(x.dinding), x].filter(Boolean)));
  peta.taruh(g, tinggiGedung(g), new Map([...per].map(([i, x]) => [i, x.gambar])), { nama: f.length ? namaGedung(g) : '', ...opsi });
}
function gambarPeta() { peta.kosongkan(); P().gedung.forEach(g => pasang(g)); ringkas(); }
function ringkas() {
  const p = P(), n = new Set(p.foto.map(f => f.gedung)).size, kosong = !p.gedung.length;
  $('mContoh').setAttribute('aria-pressed', S.mode === 'contoh'); $('mNyata').setAttribute('aria-pressed', S.mode === 'nyata');
  const r = $('ringkas'); r.replaceChildren();
  if (kosong) r.append(DI_CLAUDE ? 'Di halaman Claude, GPS dan unduhan denah ditutup. Kamu masih bisa menempel data denah sendiri. Versi lengkapnya jalan kalau dipasang di situs HTTPS biasa.' : 'Muat dulu denah gedung di sekitarmu dari OpenStreetMap. Butuh izin lokasi dan internet.');
  else { const b = document.createElement('b'); b.textContent = `${n} dari ${p.gedung.length} gedung`; r.append(b, S.mode === 'contoh' ? ' sudah difoto. Kampus ini rekaan, dan sensornya sengaja dibuat meleset.' : ' sudah difoto. Yang polos menunggu fotomu.'); }
  $('aksi').disabled = false; $('aksi').textContent = kosong ? (DI_CLAUDE ? 'Isi denah sendiri' : 'Muat denah di sekitarku') : 'Foto gedung';
  $('aksi2').hidden = !kosong || DI_CLAUDE;
  const a = $('atribusi'); a.replaceChildren();
  if (S.mode === 'nyata') { const t = document.createElement('a'); t.href = 'https://www.openstreetmap.org/copyright'; t.target = '_blank'; t.rel = 'noopener noreferrer'; t.textContent = '© Kontributor OpenStreetMap'; a.append('Denah: ', t); }
}
function ganti(mode) { S.mode = mode; taruh('mode', mode); gambarPeta(); peta.keSemua(P().gedung, true); }

// ---------- Denah nyata ----------
async function muatDenah(lat, lon) {
  const p = S.peta.nyata, jauh = p.asal && Math.hypot(...G.keMeter(p.asal, lat, lon)) > 5000;
  const asal = p.asal && !(jauh && !p.foto.length) ? p.asal : { lat, lon };
  terimaDenah(await ambilDenah(lat, lon, asal), asal, lat, lon);
}
function terimaDenah(baru, asal, lat, lon) {
  if (!baru.length) throw Object.assign(new Error('kosong'), { kosong: true });
  const p = S.peta.nyata; if (p.asal !== asal) { p.asal = asal; p.gedung = []; }
  const ada = new Map(p.gedung.map(g => [g.id, g])); let n = 0;
  for (const g of baru) if (!ada.has(g.id)) { p.gedung.push(g); n++; }
  S.mode = 'nyata'; S.pusat = G.keMeter(p.asal, lat, lon);
  gambarPeta(); peta.keSemua(baru); simpan(); taruh('mode', 'nyata');
  kabar(n ? `${n} gedung dimuat dari OpenStreetMap.` : 'Denah di titik ini sudah ada.');
}
const pesanGagal = e => e?.kosong ? 'Belum ada gedung di OpenStreetMap sekitar titik ini.' : DI_CLAUDE ? 'Halaman Claude menutup akses ke server denah. Buka datanya lewat tautan di bawah, lalu tempel isinya.' : e?.code === 1 ? 'Izin lokasi ditolak. Isi titiknya sendiri, atau izinkan lokasi di pengaturan browser.' : e?.code ? 'GPS belum dapat posisi. Coba di tempat terbuka, atau isi titiknya sendiri.' : 'Server denah belum menjawab. Coba lagi sebentar lagi.';
function bukaManual(pesan) { $('mPesan').textContent = pesan ?? ''; $('mPesan').hidden = !pesan; if (DI_CLAUDE) $('manual').querySelector('details').open = true; tautManual(); if (!$('manual').open) $('manual').showModal(); }
function titikManual() {
  const m = $('koordinat').value.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)$/); if (!m) return null;
  const lat = +m[1], lon = +m[2]; return Math.abs(lat) <= 85 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}
function tautManual() { const t = titikManual(), a = $('mTaut'); if (t) a.href = `${SERVER[1]}?data=${encodeURIComponent(kueri(+t.lat.toFixed(3), +t.lon.toFixed(3), 300))}`; else a.removeAttribute('href'); }
async function sibuk(tombol, teks, kerja) { const lama = tombol.textContent; tombol.disabled = true; tombol.textContent = teks; try { return await kerja(); } finally { tombol.disabled = false; if (tombol.textContent === teks) tombol.textContent = lama; } }

// ---------- Kamera ----------
const ukuranTiruan = () => innerWidth > innerHeight ? [1280, 960] : [960, 1280];
const bacaan = () => {
  if (S.mode === 'contoh') { const t = TITIK[titik]; return { posisi: [t.posisi[0] + t.gps[0], t.posisi[1] + t.gps[1]], akurasi: 6, pose: { arah: G.norm360(lihat.arah + t.kompas), dongak: lihat.dongak + t.miring, miring: 0 } }; }
  const g = sensor.gps, p = P(); return { posisi: g && p.asal ? G.keMeter(p.asal, g.lat, g.lon) : null, akurasi: g?.akurasi, pose: sensor.pose && sensor.kompas ? sensor.pose : null, dongak: sensor.pose?.dongak };
};
async function bukaKamera() {
  layar('kamera'); const contoh = S.mode === 'contoh';
  $('tiruan').hidden = $('pindah').hidden = !contoh; $('video').hidden = contoh; $('bidik').style.display = ''; $('jepret').disabled = !contoh;
  clearInterval(jamKamera); jamKamera = setInterval(segarkanHud, 200);
  if (contoh) { keTitik(titik); return; }
  if (DI_CLAUDE) await Promise.race([window.claude.use('permissions').then(p => p?.request?.(['camera', 'motion'])), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  const gerak = sensor.mulai();
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('kamera tidak ada');
    const a = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
    if ($('kamera').hidden) { a.getTracks().forEach(t => t.stop()); return; }
    aliran = a; $('video').srcObject = a; await $('video').play(); $('jepret').disabled = false;
  } catch (e) { if (!$('kamera').hidden) { $('bidik').style.display = 'none'; S.kameraGagal = e?.name === 'NotAllowedError' ? 'Kamera belum diizinkan di sini.' : 'Kamera tidak bisa dibuka di sini.'; } }
  await gerak; segarkanHud();
}
function tutupKamera() { clearInterval(jamKamera); aliran?.getTracks().forEach(t => t.stop()); aliran = null; $('video').srcObject = null; S.kameraGagal = null; sensor.henti(); }
function keTitik(i) { titik = (i + TITIK.length) % TITIK.length; lihat = arahKeTuju(TITIK[titik]); lukisTiruan(); segarkanHud(); }
function lukisTiruan() { tiruan ??= new KameraContoh($('tiruan')); tiruan.gambar(TITIK[titik].posisi, { ...lihat, miring: 0 }, FOV_CONTOH, ...ukuranTiruan()); }
function segarkanHud() {
  if ($('kamera').hidden) return;
  const b = bacaan(), h = $('hud'), isi = [
    b.posisi ? `GPS ±${Math.round(b.akurasi)} m` : sensor.galat.gps ? `GPS ${sensor.galat.gps}` : 'GPS dicari…',
    b.pose ? `${Math.round(b.pose.arah) % 360}° ${G.namaArah(b.pose.arah)}` : 'Kompas belum ada',
    b.pose ? `miring ${b.pose.dongak >= 0 ? '+' : '−'}${Math.abs(Math.round(b.pose.dongak))}°` : null].filter(Boolean);
  if (h.dataset.isi !== isi.join('|')) { h.dataset.isi = isi.join('|'); h.replaceChildren(...isi.map(t => Object.assign(document.createElement('span'), { textContent: t }))); }
  const k = b.pose && b.posisi ? G.tebakGedung(P().gedung, b.posisi, b.pose.arah)[0] : null;
  const jauhDenah = S.mode === 'nyata' && b.posisi && !P().gedung.some(g => Math.hypot(g.ring[0][0] - b.posisi[0], g.ring[0][1] - b.posisi[1]) < 200);
  const teks = S.kameraGagal ? `${S.kameraGagal} Pilih foto dari galeri saja.` : jauhDenah ? 'Denah di sini belum dimuat. Tutup kamera, lalu buka Menu, Muat denah di tempat lain.' : k ? `Mengarah ke ${namaGedung(k.gedung)}, sekitar ${Math.round(k.jarak)} meter. Masukkan atap dan kaki gedung.` : S.mode === 'contoh' ? 'Geser gambar untuk mengarahkan kamera ke gedung.' : 'Arahkan ke gedung. Kalau sensornya belum ada, gedungnya dipilih sendiri setelah memotret.';
  if ($('tebakan').textContent !== teks) $('tebakan').textContent = teks;
}
function salinFoto(sumber, w, h) { const s = Math.min(1, 1600 / Math.max(w, h)), c = kanvas(Math.round(w * s), Math.round(h * s)); c.getContext('2d', { willReadFrequently: true }).drawImage(sumber, 0, 0, c.width, c.height); return c; }
function mulaiDraf(gambar, b, fov) {
  tutupKamera();
  D = { gambar, foto: { w: gambar.width, h: gambar.height, f: G.fokus(gambar.width, gambar.height, fov) }, pose: b.pose, adaPosisi: !!b.posisi, posisi: b.posisi ?? S.pusat ?? tengahPeta(), akurasi: b.akurasi ?? 0, gedung: null, manual: false };
  const m = kanvas(116, 116), s = Math.min(gambar.width, gambar.height); m.getContext('2d').drawImage(gambar, (gambar.width - s) / 2, (gambar.height - s) / 2, s, s, 0, 0, 116, 116); $('mini').src = m.toDataURL('image/jpeg', 0.8);
  tebak(); aturPandang(); layar('yakin'); lukisDenah();
}
const tengahPeta = () => { const g = P().gedung.map(x => G.pusat(x.ring)); return [G.median(g.map(p => p[0])), G.median(g.map(p => p[1]))]; };

async function dariGaleri(berkas) {
  try {
    const ex = bacaExif(await berkas.slice(0, 262144).arrayBuffer()), bmp = await createImageBitmap(berkas), c = salinFoto(bmp, bmp.width, bmp.height); bmp.close?.();
    const p = P(), pos = S.mode === 'nyata' && ex.lat != null && p.asal ? G.keMeter(p.asal, ex.lat, ex.lon) : null;
    const dekat = pos && Math.hypot(...pos) < 20000 ? pos : null;
    // Foto galeri tidak menyimpan kemiringan, jadi tinggi dihitung dari bentuk dinding saja.
    mulaiDraf(c, { posisi: dekat, akurasi: 10, pose: dekat && ex.arah != null ? { arah: ex.arah, dongak: null, miring: 0 } : null }, ex.f35 ? 2 * G.deg(Math.atan(17.3 / ex.f35)) : S.fov);
  } catch { kabar('Foto itu tidak bisa dibaca browser. Coba format JPEG atau PNG.'); }
}

// ---------- Konfirmasi gedung ----------
const V = { x: 0, y: 0, r: 60 };
function tebak() { if (D.manual) return; const k = D.pose && G.tebakGedung(P().gedung, D.posisi, D.pose.arah)[0]; D.gedung = k ? k.gedung : null; D.w = k ? k.dinding : null; }
function dindingUtama(g) {
  const t = G.dindingTerlihat(g.ring, D.posisi); if (!t.length) return 0;
  const k = D.pose && G.garisKena([g], D.posisi, D.pose.arah); if (k) return k.dinding;
  return t.reduce((a, b) => G.keLurusan(b, D.posisi) * b.lebar > G.keLurusan(a, D.posisi) * a.lebar ? b : a).i;
}
function aturPandang() { const p = D.gedung ? G.pusat(D.gedung.ring) : D.posisi; V.x = (p[0] + D.posisi[0]) / 2; V.y = (p[1] + D.posisi[1]) / 2; V.r = Math.max(45, Math.hypot(p[0] - D.posisi[0], p[1] - D.posisi[1]) * 0.85 + 14); }
const NS = 'http://www.w3.org/2000/svg';
const el = (n, a = {}) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
function bingkaiDenah() { const s = $('denah'), w = s.clientWidth || 360, h = s.clientHeight || 420, u = V.r / Math.min(w, h) * 2; V.u = u; s.setAttribute('viewBox', `${V.x - w * u / 2} ${-V.y - h * u / 2} ${w * u} ${h * u}`); }
function lukisDenah() {
  const s = $('denah'); bingkaiDenah(); s.replaceChildren();
  const jauh = V.r * 4;
  for (const g of P().gedung) {
    const c = G.pusat(g.ring); if (Math.hypot(c[0] - V.x, c[1] - V.y) > jauh + 100) continue;
    const p = el('polygon', { points: g.ring.map(q => `${q[0]},${-q[1]}`).join(' '), 'data-id': g.id, tabindex: 0, role: 'button', 'aria-label': namaGedung(g) }); if (g === D.gedung) p.classList.add('pilih-ini'); s.append(p);
    if (g.nama) { const t = el('text', { x: c[0], y: -c[1], 'font-size': 12.5 * V.u }); t.textContent = g.nama.length > 22 ? g.nama.slice(0, 21) + '…' : g.nama; s.append(t); }
  }
  if (D.gedung) { const w = G.dinding(D.gedung.ring, D.w ?? 0); s.append(el('line', { class: 'muka', x1: w.a[0], y1: -w.a[1], x2: w.b[0], y2: -w.b[1] })); }
  const [x, y] = D.posisi, u = V.u;
  if (D.pose) {
    const a = G.rad(D.pose.arah), L = 74 * u, px = x + Math.sin(a) * L, py = y + Math.cos(a) * L;
    s.append(el('line', { class: 'sinar', x1: x, y1: -y, x2: x + Math.sin(a) * 400, y2: -y - Math.cos(a) * 400 }));
    const h = el('g', { class: 'putar' }); h.append(el('circle', { class: 's', cx: px, cy: -py, r: 24 * u }), el('circle', { class: 't', cx: px, cy: -py, r: 9 * u })); s.append(h);
  }
  const aku = el('g', { class: 'aku' }); aku.append(el('circle', { class: 's', cx: x, cy: -y, r: 26 * u }), el('circle', { class: 't', cx: x, cy: -y, r: 10 * u })); s.append(aku);
  const g = D.gedung, w = g && G.dinding(g.ring, D.w ?? 0);
  $('tanya').textContent = g ? `Ini ${namaGedung(g)}?` : 'Ini gedung yang mana?'; $('ya').disabled = !g;
  $('tanyaKet').textContent = g ? `Dinding ${G.namaArah(G.deg(Math.atan2(...w.normal)))}, ${Math.round(Math.hypot(w.tengah[0] - x, w.tengah[1] - y))} meter dari titik foto.` : D.adaPosisi ? 'Tidak ada gedung di garis fotonya. Tap gedungnya di denah.' : 'Posisi foto belum diketahui. Geser titik hitam ke tempat kamu berdiri, lalu tap gedungnya.';
}
function keDenah(e) { const r = $('denah').getBoundingClientRect(); return [V.x + (e.clientX - r.left - r.width / 2) * V.u, V.y - (e.clientY - r.top - r.height / 2) * V.u]; }
function pilihGedung(id) { const g = P().gedung.find(x => x.id === id); if (!g) return; D.gedung = g; D.manual = true; D.w = dindingUtama(g); lukisDenah(); }
{
  let seret = null; const s = $('denah');
  s.addEventListener('pointerdown', e => { if (!e.isPrimary) return; const jenis = e.target.closest?.('.aku') ? 'aku' : e.target.closest?.('.putar') ? 'putar' : 'geser'; seret = { jenis, id: e.target.dataset?.id, x: e.clientX, y: e.clientY, vx: V.x, vy: V.y, jauh: 0 }; s.setPointerCapture?.(e.pointerId); });
  s.addEventListener('pointermove', e => {
    if (!seret || !e.isPrimary) return; seret.jauh = Math.max(seret.jauh, Math.hypot(e.clientX - seret.x, e.clientY - seret.y)); if (seret.jauh < 6) return;
    if (seret.jenis === 'geser') { V.x = seret.vx - (e.clientX - seret.x) * V.u; V.y = seret.vy + (e.clientY - seret.y) * V.u; bingkaiDenah(); return; }
    const p = keDenah(e); if (seret.jenis === 'aku') { D.posisi = p; D.adaPosisi = true; } else D.pose = { ...D.pose, arah: G.norm360(G.deg(Math.atan2(p[0] - D.posisi[0], p[1] - D.posisi[1]))) };
    if (D.manual && D.gedung) D.w = dindingUtama(D.gedung); else tebak(); lukisDenah();
  });
  const lepas = e => { if (!seret || !e.isPrimary) return; const t = seret; seret = null; if (e.type === 'pointerup' && t.jauh < 6 && t.id) pilihGedung(t.id); else if (t.jenis === 'geser') lukisDenah(); };
  s.addEventListener('pointerup', lepas); s.addEventListener('pointercancel', lepas);
  s.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.id) { e.preventDefault(); const id = e.target.dataset.id; pilihGedung(id); [...s.querySelectorAll('polygon')].find(p => p.dataset.id === id)?.focus(); } });
}

// ---------- Pasang foto ke dinding ----------
const A = { cara: 'bentuk' };
function mulaiAtur() { D.dinding = G.dindingTerlihat(D.gedung.ring, D.posisi).map(d => d.i); if (!D.dinding.includes(D.w)) D.w = D.dinding.length ? dindingUtama(D.gedung) : D.w ?? 0; if (!D.dinding.length) D.dinding = D.gedung.ring.map((_, i) => i); layar('atur'); sudutAwal(); }
function sudutAwal() {
  const w = G.dinding(D.gedung.ring, D.w), f = D.foto, awal = Math.max(tinggiGedung(D.gedung), fotoGedung(D.gedung.id).length ? 0 : 12); let q = null;
  if (D.pose && D.pose.dongak != null) {
    const b = G.basis(D.pose), m = [...D.posisi, TINGGI_MATA];
    q = [[...w.a, awal], [...w.b, awal], [...w.b, 0], [...w.a, 0]].map(p => G.duniaKePiksel(p, m, f, b));
    q = q.every(Boolean) ? q.map(p => [jepit(p[0], -f.w * 0.05, f.w * 1.05), jepit(p[1], -f.h * 0.05, f.h * 1.05)]) : null;
    if (q && (!G.cembung(q) || q[1][0] - q[0][0] < f.w * 0.08 || q[2][1] - q[1][1] < f.h * 0.05 || q[3][1] - q[0][1] < f.h * 0.05)) q = null;
  }
  D.sudut = q ?? [[0.2, 0.25], [0.8, 0.25], [0.8, 0.75], [0.2, 0.75]].map(([x, y]) => [x * f.w, y * f.h]);
  D.tinggiManual = null; lukisAtur();
}
function lukisAtur() {
  const p = $('panggungAtur'), W = p.clientWidth || 360, H = p.clientHeight || 380, f = D.foto, k = Math.min(W * 0.88 / f.w, H * 0.9 / f.h), dpr = Math.min(devicePixelRatio || 1, 2);
  Object.assign(A, { k, ox: (W - f.w * k) / 2, oy: (H - f.h * k) / 2 });
  const c = $('fotoAtur'); c.width = W * dpr; c.height = H * dpr; const x = c.getContext('2d'); x.scale(dpr, dpr); x.drawImage(D.gambar, A.ox, A.oy, f.w * k, f.h * k);
  const s = $('gagang'); s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.replaceChildren(el('path', { class: 'bayang' }), el('path', { class: 'isi' }));
  ['Atap kiri', 'Atap kanan', 'Kaki kanan', 'Kaki kiri'].forEach((n, i) => { const g = el('g', { 'data-i': i, tabindex: 0, role: 'button', 'aria-label': `${n}, geser dengan tombol panah` }); g.append(el('circle', { class: 's', r: 28 }), el('circle', { class: 't', r: 10 })); const t = el('text', { 'text-anchor': i % 3 ? 'end' : 'start', x: i % 3 ? -14 : 14, y: i < 2 ? -14 : 24 }); t.textContent = n; g.append(t); s.append(g); });
  segarkanAtur();
}
function segarkanAtur() {
  const L = D.sudut.map(p => [A.ox + p[0] * A.k, A.oy + p[1] * A.k]), s = $('gagang'), d = `M${L.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}Z`;
  s.querySelectorAll('path').forEach(p => p.setAttribute('d', d)); s.querySelectorAll('g').forEach((g, i) => g.setAttribute('transform', `translate(${L[i]})`));
  const w = G.dinding(D.gedung.ring, D.w), baik = G.cembung(D.sudut);
  const tB = baik ? G.tinggiBentuk(D.sudut, w.lebar, D.foto) : null, tS = baik && D.pose?.dongak != null ? G.tinggiSensor(D.sudut, w, D.posisi, D.foto, G.basis(D.pose)) : null;
  D.hasil = { bentuk: tB, sensor: tS }; const cara = D.hasil[A.cara] != null ? A.cara : tB != null ? 'bentuk' : tS != null ? 'sensor' : null;
  for (const [id, n] of [['cBentuk', 'bentuk'], ['cSensor', 'sensor']]) { const b = $(id); b.lastElementChild.textContent = D.hasil[n] != null ? `${angka(D.hasil[n])} m` : 'tidak ada'; b.disabled = D.hasil[n] == null; b.setAttribute('aria-pressed', D.tinggiManual == null && n === cara); }
  D.tinggi = D.tinggiManual ?? (cara ? jepit(D.hasil[cara], 2, 700) : null);
  if (document.activeElement !== $('pakai') || D.tinggiManual == null) $('pakai').value = D.tinggi ? D.tinggi.toFixed(1) : '';
  $('dNama').textContent = `Dinding ${G.namaArah(G.deg(Math.atan2(...w.normal)))}, lebar ${angka(w.lebar)} m`; $('dKiri').disabled = $('dKanan').disabled = D.dinding.length < 2;
  const beda = tB && tS ? Math.abs(tB - tS) / Math.min(tB, tS) : 0, r = $('ragu');
  const pesan = !baik ? 'Titiknya bersilangan. Kembalikan ke bentuk segi empat.' : beda > 0.35 && D.tinggiManual == null ? 'Dua hitungan ini jauh berbeda. Cek lagi titik dan dindingnya, atau isi tingginya sendiri.' : '';
  r.textContent = pesan; r.hidden = !pesan; $('tempel').disabled = !baik || !(D.tinggi >= 2);
}
{
  const s = $('gagang'); let seret = null;
  const batas = p => [jepit(p[0], -A.ox / A.k + 4, D.foto.w + A.ox / A.k - 4), jepit(p[1], -A.oy / A.k + 4, D.foto.h + A.oy / A.k - 4)];
  const kaca = i => {
    const c = $('kaca'), x = c.getContext('2d'), p = D.sudut[i], z = 2.6 * A.k; c.hidden = false;
    const kiri = A.ox + p[0] * A.k < $('panggungAtur').clientWidth / 2; c.style.left = kiri ? 'auto' : '8px'; c.style.right = kiri ? '8px' : 'auto';
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#292A27'; x.fillRect(0, 0, 232, 232); x.setTransform(2 * z, 0, 0, 2 * z, 116 - p[0] * 2 * z, 116 - p[1] * 2 * z); x.drawImage(D.gambar, 0, 0);
    x.setTransform(1, 0, 0, 1, 0, 0); for (const [l, wn] of [[6, '#292925'], [2.5, '#fcfcfa']]) { x.lineWidth = l; x.strokeStyle = wn; x.beginPath(); x.moveTo(116, 86); x.lineTo(116, 146); x.moveTo(86, 116); x.lineTo(146, 116); x.stroke(); }
  };
  s.addEventListener('pointerdown', e => { if (!e.isPrimary) return; const g = e.target.closest?.('g'); if (!g && !e.target.classList?.contains('isi')) return; e.preventDefault(); seret = { i: g ? +g.dataset.i : null, x: e.clientX, y: e.clientY, q: D.sudut.map(p => [...p]) }; s.setPointerCapture?.(e.pointerId); if (g) kaca(seret.i); });
  s.addEventListener('pointermove', e => {
    if (!seret || !e.isPrimary) return; const dx = (e.clientX - seret.x) / A.k, dy = (e.clientY - seret.y) / A.k;
    D.sudut = seret.q.map((p, i) => seret.i == null || seret.i === i ? batas([p[0] + dx, p[1] + dy]) : p); D.tinggiManual = null; segarkanAtur(); if (seret.i != null) kaca(seret.i);
  });
  const lepas = () => { seret = null; $('kaca').hidden = true; };
  s.addEventListener('pointerup', lepas); s.addEventListener('pointercancel', lepas);
  s.addEventListener('keydown', e => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], g = e.target.closest?.('g'); if (!m || !g) return; e.preventDefault(); const i = +g.dataset.i, l = (e.shiftKey ? 12 : 2) / A.k; D.sudut[i] = batas([D.sudut[i][0] + m[0] * l, D.sudut[i][1] + m[1] * l]); D.tinggiManual = null; segarkanAtur(); });
}
function buatFoto({ gambar, sudut, gedung, w, tinggi, dari }) {
  const d = G.dinding(gedung.ring, w), sisi = Math.min(1024, Math.max(256, Math.hypot(sudut[2][0] - sudut[3][0], sudut[2][1] - sudut[3][1]) * 1.1, Math.hypot(sudut[3][0] - sudut[0][0], sudut[3][1] - sudut[0][1]) * 1.1)), s = sisi / Math.max(d.lebar, tinggi);
  const c = kanvas(Math.max(8, Math.round(d.lebar * s)), Math.max(8, Math.round(tinggi * s))), x = c.getContext('2d'), h = x.createImageData(c.width, c.height);
  G.luruskan(gambar.getContext('2d').getImageData(0, 0, gambar.width, gambar.height), sudut, c.width, c.height, h); x.putImageData(h, 0, 0);
  return { id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`, gedung: gedung.id, dinding: w, tinggi: +tinggi.toFixed(2), lurus: +G.keLurusan(d, dari).toFixed(3), waktu: Date.now(), gambar: c.toDataURL('image/jpeg', 0.85) };
}
function tempel() {
  const g = D.gedung, lama = tinggiGedung(g), f = buatFoto({ ...D, dari: D.posisi }); P().foto.push(f);
  const t = tinggiGedung(g); layar(null); pasang(g, { tumbuhDari: lama }); peta.keDinding(g, D.w, t); ringkas(); simpan();
  const asli = S.mode === 'contoh' && ASLI.find(a => a.id === g.id);
  kabar(`${namaGedung(g)} sekarang setinggi ${angka(t)} meter.` + (asli ? ` Tinggi rekaannya ${angka(asli.tinggi)} meter.` : ''), 7000); D = null;
  if (S.mode === 'contoh') titik = (titik + 1) % TITIK.length;
}

// ---------- Detail gedung ----------
function bukaInfo(id) {
  const g = P().gedung.find(x => x.id === id); if (!g) return; S.info = g;
  const isi = () => {
    const f = fotoGedung(id); $('iNama').textContent = namaGedung(g); $('iUbah').value = g.nama;
    $('iTinggi').textContent = `Tinggi ${angka(tinggiGedung(g))} meter, ${f.length ? `dari ${f.length} foto` : { osm: 'dari data OpenStreetMap', lantai: 'dari jumlah lantai di OpenStreetMap' }[g.asal] ?? 'masih perkiraan sampai ada yang memotret'}.`;
    $('daftar').replaceChildren(...f.map(x => {
      const d = document.createElement('div'), i = new Image(), p = document.createElement('p'), b = document.createElement('button'); i.src = x.gambar; i.alt = '';
      p.textContent = `Dinding ${G.namaArah(G.deg(Math.atan2(...G.dinding(g.ring, x.dinding).normal)))}, ${angka(x.tinggi)} m`; b.textContent = 'Hapus'; b.setAttribute('aria-label', `Hapus foto ${p.textContent}`);
      b.onclick = () => { P().foto = P().foto.filter(y => y !== x); pasang(g); ringkas(); simpan(); isi(); }; d.append(i, p, b); return d;
    }));
  };
  isi(); $('info').showModal();
}

// ---------- File peta ----------
async function unduh() {
  const p = P(), teks = JSON.stringify({ jenis: 'open-maps', versi: 1, contoh: S.mode === 'contoh', ...p }), nama = `peta-${S.mode === 'contoh' ? 'contoh' : 'sekitarku'}.json`;
  if (DI_CLAUDE) { const d = await window.claude.use('downloads').catch(() => null); if (!d) return kabar('Halaman ini tidak bisa menyimpan file.'); try { await d.save({ filename: nama, data: teks }); } catch { kabar('File belum tersimpan.'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([teks], { type: 'application/json' })); a.download = nama; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
export function gabungPeta(p, isi) {
  if (isi?.jenis !== 'open-maps' || !Array.isArray(isi.gedung) || !Array.isArray(isi.foto)) throw new Error('bukan peta');
  const num = v => typeof v === 'number' && Number.isFinite(v), id = v => typeof v === 'string' && /^[\w-]{1,64}$/.test(v);
  if (!num(isi.asal?.lat) || !num(isi.asal?.lon)) throw new Error('bukan peta');
  p.asal ??= isi.asal; const [dx, dy] = G.keMeter(p.asal, isi.asal.lat, isi.asal.lon), ada = new Map(p.gedung.map(g => [g.id, g])), fada = new Set(p.foto.map(f => f.id)); let n = 0;
  for (const g of isi.gedung) if (id(g?.id) && !ada.has(g.id) && num(g.tinggi) && g.tinggi > 0 && Array.isArray(g.ring) && g.ring.length > 2 && g.ring.every(q => Array.isArray(q) && num(q[0]) && num(q[1]))) { const b = { id: g.id, nama: String(g.nama ?? '').slice(0, 80), ring: g.ring.map(q => [q[0] + dx, q[1] + dy]), tinggi: g.tinggi, asal: String(g.asal) }; p.gedung.push(b); ada.set(b.id, b); }
  for (const f of isi.foto) if (id(f?.id) && !fada.has(f.id) && ada.has(f.gedung) && Number.isInteger(f.dinding) && f.dinding >= 0 && f.dinding < ada.get(f.gedung).ring.length && num(f.tinggi) && f.tinggi >= 2 && f.tinggi <= 700 && num(f.lurus) && num(f.waktu) && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.gambar)) { p.foto.push({ id: f.id, gedung: f.gedung, dinding: f.dinding, tinggi: f.tinggi, lurus: f.lurus, waktu: f.waktu, gambar: f.gambar }); fada.add(f.id); n++; }
  return n;
}
async function gabung(berkas) {
  try { const isi = JSON.parse(await berkas.text()), tujuan = isi.contoh ? 'contoh' : 'nyata', n = gabungPeta(S.peta[tujuan], isi); S.mode = tujuan; ganti(tujuan); simpan(); kabar(n ? `${n} foto dari file itu masuk ke peta.` : 'Tidak ada foto baru di file itu.'); } catch { kabar('File itu bukan peta Open Maps.'); }
}

// ---------- Foto contoh yang sudah terpasang di awal ----------
function isiContoh() {
  const p = S.peta.contoh = { asal: ASAL, gedung: denahContoh(), foto: [] };
  tiruan ??= new KameraContoh($('tiruan'));
  for (const [id, i, geser] of [['c10', 0, -6], ['c10', 3, 5], ['c5', 0, 8], ['c7', 3, 2]]) {
    const g = p.gedung.find(x => x.id === id), t = ASLI.find(x => x.id === id).tinggi, w = G.dinding(g.ring, i), j = Math.max(w.lebar * 1.05, t * 1.15) + 4, dari = [w.tengah[0] + w.normal[0] * j - w.normal[1] * geser, w.tengah[1] + w.normal[1] * j + w.normal[0] * geser];
    const pose = { arah: G.deg(Math.atan2(w.tengah[0] - dari[0], w.tengah[1] - dari[1])), dongak: G.deg(Math.atan2(t / 2 - TINGGI_MATA, j)), miring: 0 }, [W, H] = [1280, 960]; tiruan.gambar(dari, pose, FOV_CONTOH, W, H);
    const gambar = salinFoto($('tiruan'), W, H), foto = { w: W, h: H, f: G.fokus(W, H, FOV_CONTOH) }, b = G.basis(pose), sudut = [[...w.a, t], [...w.b, t], [...w.b, 0], [...w.a, 0]].map(q => G.duniaKePiksel(q, [...dari, TINGGI_MATA], foto, b));
    p.foto.push(buatFoto({ gambar, sudut, gedung: g, w: i, tinggi: G.tinggiBentuk(sudut, w.lebar, foto), dari }));
  }
}

// ---------- Tombol ----------
$('mContoh').onclick = () => ganti('contoh'); $('mNyata').onclick = () => ganti('nyata');
$('aksi').onclick = async () => {
  if (P().gedung.length) return bukaKamera(); if (DI_CLAUDE) return bukaManual();
  try { await sibuk($('aksi'), 'Mencari lokasi dan denah…', async () => { const g = await posisiSekali(); $('koordinat').value = `${g.lat.toFixed(5)}, ${g.lon.toFixed(5)}`; await muatDenah(g.lat, g.lon); }); } catch (e) { bukaManual(pesanGagal(e)); }
};
$('aksi2').onclick = () => bukaManual();
$('utara').onclick = () => peta.keUtara(); $('bukaMenu').onclick = () => { $('fov').value = S.fov; $('fovNilai').textContent = `${S.fov}°`; $('menu').showModal(); };
document.querySelectorAll('[data-tutup]').forEach(b => { b.onclick = () => { tutupKamera(); D = null; layar(null); }; });
document.querySelectorAll('[data-tutup-dialog]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
$('pindah').onclick = () => keTitik(titik + 1);
$('jepret').onclick = () => {
  const b = bacaan(); if (S.mode === 'contoh') { lukisTiruan(); const c = $('tiruan'); return mulaiDraf(salinFoto(c, c.width, c.height), b, FOV_CONTOH); }
  const v = $('video'); if (!v.videoWidth) return kabar('Kamera belum siap. Coba sedetik lagi.'); mulaiDraf(salinFoto(v, v.videoWidth, v.videoHeight), b, S.fov);
};
$('galeri').onclick = () => $('fFoto').click(); $('fFoto').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) dariGaleri(f); };
{
  let s = null; const c = $('tiruan');
  c.addEventListener('pointerdown', e => { if (e.isPrimary) { s = [e.clientX, e.clientY, lihat.arah, lihat.dongak]; c.setPointerCapture?.(e.pointerId); } });
  c.addEventListener('pointermove', e => { if (!s || !e.isPrimary) return; const k = FOV_CONTOH / Math.max(200, Math.min(c.clientHeight, c.clientWidth)); lihat = { arah: G.norm360(s[2] - (e.clientX - s[0]) * k), dongak: jepit(s[3] + (e.clientY - s[1]) * k, -15, 60) }; lukisTiruan(); });
  for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, () => { s = null; });
}
$('zMasuk').onclick = () => { V.r = Math.max(15, V.r / 1.4); lukisDenah(); }; $('zKeluar').onclick = () => { V.r = Math.min(400, V.r * 1.4); lukisDenah(); };
$('ya').onclick = mulaiAtur; $('balik').onclick = () => { layar('yakin'); lukisDenah(); };
const pindahDinding = n => { const i = D.dinding.indexOf(D.w); D.w = D.dinding[(i + n + D.dinding.length) % D.dinding.length]; sudutAwal(); }; $('dKiri').onclick = () => pindahDinding(-1); $('dKanan').onclick = () => pindahDinding(1);
for (const [id, n] of [['cBentuk', 'bentuk'], ['cSensor', 'sensor']]) $(id).onclick = () => { A.cara = n; D.tinggiManual = null; segarkanAtur(); };
$('pakai').oninput = e => { const v = parseFloat(e.target.value.replace(',', '.')); D.tinggiManual = v >= 2 && v <= 700 ? v : null; segarkanAtur(); }; $('tempel').onclick = tempel;
$('iUbah').onchange = e => { S.info.nama = e.target.value.trim(); $('iNama').textContent = namaGedung(S.info); pasang(S.info); simpan(); };
$('simpan').onclick = unduh; $('gabung').onclick = () => $('fPeta').click(); $('fPeta').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) { $('menu').close(); gabung(f); } };
$('denahUlang').onclick = async () => { $('menu').close(); if (DI_CLAUDE) return bukaManual(); try { const g = await posisiSekali(); $('koordinat').value = `${g.lat.toFixed(5)}, ${g.lon.toFixed(5)}`; } catch { /* diisi sendiri */ } bukaManual(); };
$('fov').oninput = e => { S.fov = +e.target.value; $('fovNilai').textContent = `${S.fov}°`; taruh('fov', S.fov); };
$('hapus').onclick = () => { const b = $('hapus'); if (!b.dataset.yakin) { b.dataset.yakin = 1; b.textContent = 'Tap sekali lagi untuk menghapus'; setTimeout(() => { delete b.dataset.yakin; b.textContent = 'Hapus semua foto di peta ini'; }, 4000); return; } P().foto = []; gambarPeta(); simpan(); $('menu').close(); };
$('koordinat').oninput = tautManual;
$('mMuat').onclick = async () => { const t = titikManual(); if (!t) return bukaManual('Tulis seperti ini: -6.9731, 107.6303'); try { await sibuk($('mMuat'), 'Memuat denah…', () => muatDenah(t.lat, t.lon)); $('manual').close(); } catch (e) { bukaManual(pesanGagal(e)); } };
$('mTempel').onclick = () => { const t = titikManual(); if (!t) return bukaManual('Isi dulu lintang dan bujurnya.'); const p = S.peta.nyata, asal = p.foto.length && p.asal ? p.asal : t; try { terimaDenah(bacaOverpass(JSON.parse($('mIsi').value), asal), asal, t.lat, t.lon); $('mIsi').value = ''; $('manual').close(); } catch (e) { bukaManual(e.kosong ? pesanGagal(e) : 'Isinya belum lengkap. Salin semuanya dari kurung kurawal pertama sampai terakhir.'); } };
addEventListener('resize', () => { if (D && !$('yakin').hidden) lukisDenah(); if (D && !$('atur').hidden) lukisAtur(); if (!$('kamera').hidden && S.mode === 'contoh') lukisTiruan(); });

// ---------- Mulai ----------
try {
  const [contoh, nyata, mode, fov] = await Promise.all(['contoh', 'nyata', 'mode', 'fov'].map(ambil));
  if (nyata?.gedung) S.peta.nyata = nyata; if (fov) S.fov = fov;
  peta = new Peta3D($('k3d'), $('label'), bukaInfo); peta.saatPutar = a => { $('utara').firstElementChild.style.transform = `rotate(${-a}deg)`; };
  if (contoh?.gedung) S.peta.contoh = contoh; else { await Promise.race([document.fonts?.load('700 20px Nunito'), new Promise(r => setTimeout(r, 1500))]).catch(() => {}); isiContoh(); taruh('contoh', S.peta.contoh); }
  S.mode = mode === 'nyata' && S.peta.nyata.gedung.length ? 'nyata' : 'contoh'; gambarPeta(); peta.keSemua(P().gedung, true);
} catch (e) { console.error(e); $('ringkas').textContent = 'Peta 3D tidak bisa dibuka. Browser ini perlu WebGL 2 yang aktif.'; }
