import * as G from '../js/geo.js'; import { olahFoto } from '../js/olah.js'; import assert from 'node:assert/strict'; import test from 'node:test';
// Foto tiruan: langit, tanah, dan satu balok. Sensornya sengaja dibuat meleset.
const kotak = (id, x, y, l, p) => ({ id, ring: G.rapikan([[x - l / 2, y - p / 2], [x + l / 2, y - p / 2], [x + l / 2, y + p / 2], [x - l / 2, y + p / 2]]), tinggi: 6 });
const gedung = [kotak('a', 0, 40, 26, 14), kotak('b', 48, 44, 22, 14), kotak('c', -50, 40, 24, 14)];
function potret(posisi, pose, tinggi, w = 480, h = 640) {
  const foto = { w, h, f: G.fokus(w, h, 67) }, b = G.basis(pose), m = [...posisi, 1.6], data = new Uint8ClampedArray(w * h * 4);
  const muka = gedung.flatMap(g => G.dindingTerlihat(g.ring, posisi).map(d => ({ q: [[...d.a, tinggi], [...d.b, tinggi], [...d.b, 0], [...d.a, 0]].map(p => G.duniaKePiksel(p, m, foto, b)), warna: 120 + 40 * d.normal[0] })).filter(x => x.q.every(Boolean)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const arah = G.pikselKeArah(x + 0.5, y + 0.5, foto, b), d = muka.find(o => G.didalam(o.q, [x + 0.5, y + 0.5])), c = d ? [d.warna, d.warna - 20, d.warna - 45] : arah[2] > 0 ? [180, 205, 225] : [135, 150, 105]; data.set([...c, 255], (y * w + x) * 4);
  }
  return { gambar: { width: w, height: h, data }, foto };
}
for (const [nama, posisi, arah, gps, kompas] of [['lurus', [0, 2], 0, [4, -3], 7], ['serong', [16, 4], -24, [-4, 4], -8], ['kompas meleset 14 derajat', [-6, 0], 8, [2, 3], 14]])
  test(`foto ${nama}: gedung dan tingginya ketemu sendiri`, () => {
    const pose = { arah, dongak: 9, miring: 0 }, h = olahFoto({ ...potret(posisi, pose, 15), pose: { arah: arah + kompas, dongak: 9.8, miring: -0.8 }, posisi: [posisi[0] + gps[0], posisi[1] + gps[1]], akurasi: 6, gedung });
    assert.equal(h.gedung, 'a'); assert.ok(Math.abs(h.tinggi / 15 - 1) < 0.12, `tinggi ${h.tinggi}`); assert.ok(h.dinding.length >= 1);
  });
test('gedung yang ditunjuk orang dipakai walau kompasnya ke arah lain', () => { const h = olahFoto({ ...potret([0, 2], { arah: 0, dongak: 9, miring: 0 }, 15), pose: { arah: 60, dongak: 9, miring: 0 }, posisi: [1, 1], akurasi: 6, gedung, paksa: 'a' }); assert.equal(h.gedung, 'a'); assert.ok(Math.abs(h.tinggi / 15 - 1) < 0.15, `tinggi ${h.tinggi}`); });
test('tanpa kompas tidak menebak', () => assert.equal(olahFoto({ ...potret([0, 2], { arah: 0, dongak: 9, miring: 0 }, 15), pose: null, posisi: [0, 2], akurasi: 6, gedung }), null));
