// Potongan bentuk 3D yang dipakai peta dan dunia contoh.
// Dunia Three.js: X = timur, Y = atas, Z = selatan. Satu satuan = satu meter.
import * as THREE from '../lib/three.module.min.js';
import { dinding } from './geo.js';

export const ke3 = (x, y, z = 0) => new THREE.Vector3(x, z, -y);

export function bentukDinding(w, tinggi) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    w.a[0], 0, -w.a[1], w.b[0], 0, -w.b[1], w.b[0], tinggi, -w.b[1], w.a[0], tinggi, -w.a[1]], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}
export function bentukAtap(ring, tinggi) {
  const muka = THREE.ShapeUtils.triangulateShape(ring.map(p => new THREE.Vector2(...p)), []);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(ring.flatMap(p => [p[0], tinggi, -p[1]]), 3));
  g.setIndex(muka.flat());
  g.computeVertexNormals();
  return g;
}
export function garisTepi(ring, tinggi) {
  const t = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    t.push(p[0], tinggi, -p[1], q[0], tinggi, -q[1], p[0], 0, -p[1], p[0], tinggi, -p[1]);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3));
  return g;
}
// bahan(i) memberi bahan untuk dinding ke-i.
export function balok(ring, tinggi, bahan, bahanAtap, bahanGaris) {
  const grup = new THREE.Group();
  ring.forEach((_, i) => grup.add(new THREE.Mesh(bentukDinding(dinding(ring, i), tinggi), bahan(i))));
  grup.add(new THREE.Mesh(bentukAtap(ring, tinggi), bahanAtap));
  if (bahanGaris) grup.add(new THREE.LineSegments(garisTepi(ring, tinggi), bahanGaris));
  return grup;
}
export function buang(obj, denganTekstur = false) {
  obj.traverse(o => {
    o.geometry?.dispose();
    if (denganTekstur) [o.material].flat().forEach(m => { m?.map?.dispose(); m?.dispose(); });
  });
}
