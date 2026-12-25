// Peta 3D: balok polos untuk gedung yang belum difoto, dinding berfoto untuk yang sudah.
import * as THREE from '../lib/three.module.min.js';
import { OrbitControls } from '../lib/OrbitControls.js';
import { balok, buang, ke3 } from './bentuk.js';
import { dinding, pusat } from './geo.js';

const pelan = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const warna = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

export class Peta3D {
  constructor(kanvas, label, saatTap) {
    this.kanvas = kanvas; this.label = label; this.isi = new Map(); this.gerak = []; this.tag = new Map();
    this.r = new THREE.WebGLRenderer({ canvas: kanvas, antialias: true });
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.s = new THREE.Scene();
    this.c = new THREE.PerspectiveCamera(42, 1, 1, 4000);
    this.c.position.set(-95, 95, 165);
    this.k = new OrbitControls(this.c, kanvas);
    this.k.maxPolarAngle = Math.PI / 2 - 0.03; this.k.minDistance = 12; this.k.maxDistance = 1200; this.k.screenSpacePanning = false;
    this.k.addEventListener('change', () => this.minta());
    this.k.addEventListener('start', () => { this.terbangKe = null; });
    this.s.add(new THREE.HemisphereLight('#ffffff', '#bdbbae', 2.3));
    const m = new THREE.DirectionalLight('#ffffff', 1.3); m.position.set(-70, 120, 60); this.s.add(m);
    this.polos = new THREE.MeshLambertMaterial(); this.atap = new THREE.MeshLambertMaterial(); this.kuning = new THREE.MeshLambertMaterial(); this.garis = new THREE.LineBasicMaterial();
    this.tanah = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshBasicMaterial()); this.tanah.rotation.x = -Math.PI / 2; this.tanah.position.y = -0.08; this.s.add(this.tanah);
    this.warnai();
    matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => this.warnai());
    new MutationObserver(() => this.warnai()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    let awal = null;
    kanvas.addEventListener('pointerdown', e => { awal = e.isPrimary ? [e.clientX, e.clientY, e.timeStamp] : null; });
    kanvas.addEventListener('pointerup', e => {
      if (!awal || Math.hypot(e.clientX - awal[0], e.clientY - awal[1]) > 8 || e.timeStamp - awal[2] > 600) return;
      const id = this.kena(e.clientX, e.clientY); if (id) saatTap(id);
    });
    this.pantauUkuran = new ResizeObserver(() => this.ukur()); this.pantauUkuran.observe(kanvas.parentElement); this.ukur();
  }
  warnai() {
    const g = warna('--gedung') || '#d4d3ca', b = warna('--bg') || '#F4F4F0';
    this.polos.color.set(g); this.atap.color.set(g).offsetHSL(0, 0, 0.03); this.kuning.color.set(warna('--ragu') || '#e2b653'); this.garis.color.set(warna('--tepi') || '#8f8e85');
    this.s.background = new THREE.Color(b); this.s.fog = new THREE.Fog(b, 500, 1800); this.tanah.material.color.set(b);
    if (this.kisi) { this.s.remove(this.kisi); buang(this.kisi, true); }
    this.kisi = new THREE.GridHelper(1200, 60, warna('--kisi') || '#dfdfd8', warna('--kisi') || '#dfdfd8'); this.kisi.position.y = -0.04; this.s.add(this.kisi);
    this.minta();
  }
  ukur() {
    const w = this.kanvas.parentElement.clientWidth || 1, h = this.kanvas.parentElement.clientHeight || 1;
    this.r.setSize(w, h, false); this.c.aspect = w / h; this.c.updateProjectionMatrix();
    // Kartu di bawah menutup sebagian layar HP, jadi pusat pandangan dinaikkan.
    if (w < 860 && h > w) this.c.setViewOffset(w, h, 0, h * 0.13, w, h); else this.c.clearViewOffset();
    this.minta();
  }
  minta() { this.antre ??= requestAnimationFrame(t => { this.antre = null; this.lukis(t); }); }
  lukis(t) {
    this.gerak = this.gerak.filter(g => { g.mulai ??= t; const x = Math.min(1, (t - g.mulai) / g.lama); g.jalan(1 - (1 - x) ** 3); return x < 1 && !g.batal?.(); });
    this.k.update(); this.r.render(this.s, this.c); this.tataLabel();
    this.saatPutar?.(Math.atan2(this.k.target.x - this.c.position.x, -(this.k.target.z - this.c.position.z)) * 180 / Math.PI);
    if (this.gerak.length) this.minta();
  }
  hapus(id) { const o = this.isi.get(id); if (o) { this.s.remove(o); buang(o); o.userData.bahan.forEach(b => { b.map?.dispose(); b.dispose(); }); this.isi.delete(id); } this.tag.get(id)?.el.remove(); this.tag.delete(id); }
  kosongkan() { [...this.isi.keys()].forEach(id => this.hapus(id)); this.minta(); }
  // fotoDinding: Map nomor dinding -> data URL
  taruh(g, tinggi, fotoDinding, { nama, tumbuhDari, ragu } = {}) {
    this.hapus(g.id); const polos = ragu ? this.kuning : this.polos;
    const bahan = [];
    const o = balok(g.ring, tinggi, i => {
      const url = fotoDinding?.get(i); if (!url) return polos;
      const m = new THREE.MeshBasicMaterial({ color: polos.color.clone(), side: THREE.FrontSide }); bahan.push(m);
      new THREE.TextureLoader().load(url, tex => { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; m.map = tex; m.color.set('#ffffff'); m.needsUpdate = true; this.minta(); });
      return m;
    }, ragu ? this.kuning : this.atap, this.garis);
    o.userData = { id: g.id, bahan }; this.isi.set(g.id, o); this.s.add(o);
    if (nama) {
      const el = document.createElement('span'); el.textContent = nama; el.classList.toggle('ragu', !!ragu); this.label.append(el);
      this.tag.set(g.id, { el, titik: ke3(...pusat(g.ring), tinggi + 2) });
    }
    if (tumbuhDari && !pelan()) { const a = tumbuhDari / tinggi; o.scale.y = a; this.gerak.push({ lama: 900, jalan: x => { o.scale.y = a + (1 - a) * x; } }); }
    this.minta();
  }
  tataLabel() {
    const w = this.kanvas.clientWidth, h = this.kanvas.clientHeight, v = new THREE.Vector3(), terisi = [];
    const urut = [...this.tag.values()].map(t => ({ ...t, jauh: this.c.position.distanceTo(t.titik) })).sort((a, b) => a.jauh - b.jauh);
    for (const { el, titik } of urut) {
      v.copy(titik).project(this.c);
      const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h, l = (el.lebar ??= el.offsetWidth || 90) / 2 + 4;
      const tampil = v.z < 1 && x > -l && x < w + l && y > 0 && y < h && !terisi.some(b => Math.abs(b[0] - x) < b[2] + l && Math.abs(b[1] - y) < 26);
      el.style.visibility = tampil ? 'visible' : 'hidden';
      if (tampil) { terisi.push([x, y, l]); el.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`; }
    }
  }
  kena(x, y) {
    const b = this.kanvas.getBoundingClientRect(), rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2), this.c);
    const k = rc.intersectObjects([...this.isi.values()], true).find(h => h.object.isMesh);
    return k?.object.parent.userData.id;
  }
  terbang(posisi, target) {
    const p0 = this.c.position.clone(), t0 = this.k.target.clone(), tanda = this.terbangKe = {};
    const jalan = x => { this.c.position.lerpVectors(p0, posisi, x); this.k.target.lerpVectors(t0, target, x); };
    if (pelan()) { jalan(1); this.minta(); return; }
    this.gerak.push({ lama: 1100, jalan: x => { if (this.terbangKe === tanda) jalan(x); }, batal: () => this.terbangKe !== tanda }); this.minta();
  }
  keDinding(g, i, tinggi) {
    const w = dinding(g.ring, i), j = Math.max(w.lebar, tinggi * 1.3) * (this.c.aspect < 1 ? 2.3 : 1.4) + 8, n = w.normal, s = [-n[1], n[0]];
    this.terbang(ke3(w.tengah[0] + n[0] * j + s[0] * j * 0.42, w.tengah[1] + n[1] * j + s[1] * j * 0.42, tinggi * 0.7 + j * 0.42), ke3(...w.tengah, tinggi * 0.45));
  }
  keSemua(gedung, langsung) {
    if (!gedung.length) return;
    const xs = gedung.flatMap(g => g.ring.map(p => p[0])), ys = gedung.flatMap(g => g.ring.map(p => p[1]));
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const j = Math.min(420, Math.max(x1 - x0, y1 - y0)) * (this.c.aspect < 1 ? 1.85 : 0.85) + 20, m = ke3((x0 + x1) / 2, (y0 + y1) / 2, 0), p = m.clone().add(new THREE.Vector3(-0.42 * j, 0.62 * j, 0.78 * j));
    if (langsung) { this.c.position.copy(p); this.k.target.copy(m); this.minta(); } else this.terbang(p, m);
  }
  keUtara() { const t = this.k.target, d = this.c.position.clone().sub(t), r = Math.hypot(d.x, d.z); this.terbang(new THREE.Vector3(t.x, this.c.position.y, t.z + r), t.clone()); }
}
