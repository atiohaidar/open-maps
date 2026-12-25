// Mengambil denah gedung dari OpenStreetMap lewat Overpass API.
import { keMeter, rapikan, luas } from './geo.js';

// Server umum yang boleh dipakai aplikasi ringan. Yang khusus Asia dicoba dulu karena paling longgar.
const ASIA = 'https://ovp.dresel.systems/api-as/interpreter', DUNIA = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter'];
export const server = (lat, lon) => lon > 60 && lat > -11.5 ? [ASIA, ...DUNIA] : DUNIA;

export function kueri(lat, lon, radius) {
  const a = `(around:${radius},${lat},${lon})`;
  return `[out:json][timeout:25];(way["building"]${a};relation["building"]["type"="multipolygon"]${a};);out geom;`;
}

const angka = s => { const n = parseFloat(String(s ?? '').replace(',', '.')); return n > 0 && n < 900 ? n : null; };

// Tinggi awal sebelum difoto. "perkiraan" kalau OpenStreetMap tidak punya datanya.
export function tinggiTag(tag = {}) {
  const h = angka(tag.height ?? tag['building:height']);
  if (h) return { tinggi: /'|ft|feet/.test(tag.height ?? '') ? h * 0.3048 : h, asal: 'osm' };
  const l = angka(tag['building:levels']);
  if (l) return { tinggi: l * 3.3 + 0.7, asal: 'lantai' };
  return { tinggi: 6, asal: 'perkiraan' };
}

// Sambung potongan garis tepi relasi menjadi cincin tertutup.
function sambung(garis) {
  const sama = (p, q) => p.lat === q.lat && p.lon === q.lon, sisa = garis.map(g => [...g]), hasil = [];
  while (sisa.length) {
    const r = sisa.shift();
    for (let ada = true; ada && !sama(r[0], r.at(-1));) {
      ada = false;
      for (let i = 0; i < sisa.length; i++) {
        const g = sisa[i];
        if (sama(r.at(-1), g[0])) r.push(...g.slice(1));
        else if (sama(r.at(-1), g.at(-1))) r.push(...g.reverse().slice(1));
        else continue;
        sisa.splice(i, 1); ada = true; break;
      }
    }
    if (r.length > 3 && sama(r[0], r.at(-1))) hasil.push(r);
  }
  return hasil;
}

export function bacaOverpass(data, asal) {
  if (!data || !Array.isArray(data.elements)) throw new Error('Isinya bukan jawaban Overpass.');
  const gedung = [], anggota = new Set();
  const tambah = (id, titik, tag) => {
    if (tag?.building === 'roof' || tag?.building === 'no') return; // kanopi, bukan gedung
    const ring = rapikan(titik.map(p => keMeter(asal, p.lat, p.lon)));
    if (!ring || luas(ring) < 6) return;
    gedung.push({ id, nama: String(tag?.name || tag?.['addr:housename'] || '').slice(0, 80), ring, ...tinggiTag(tag) });
  };
  for (const e of data.elements) if (e.type === 'relation') {
    const luar = (e.members ?? []).filter(m => m.type === 'way' && m.role !== 'inner' && Array.isArray(m.geometry));
    luar.forEach(m => anggota.add(m.ref));
    sambung(luar.map(m => m.geometry.filter(Boolean))).forEach((r, i) => tambah(`r${Number(e.id)}${i ? '-' + i : ''}`, r, e.tags));
  }
  for (const e of data.elements)
    if (e.type === 'way' && Array.isArray(e.geometry) && !anggota.has(e.id)) tambah(`w${Number(e.id)}`, e.geometry.filter(Boolean), e.tags);
  return gedung;
}

export async function ambilDenah(lat, lon, asal = { lat, lon }, radius = 300) {
  // Titik dibulatkan sekitar 100 meter, jadi server tidak menerima posisi persis.
  const la = +lat.toFixed(3), lo = +lon.toFixed(3);
  let salah;
  for (const url of server(la, lo)) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 28000);
    try {
      const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: kueri(la, lo, radius) }), signal: stop.signal });
      if (!r.ok) throw new Error(`Server menjawab ${r.status}`);
      return bacaOverpass(await r.json(), asal);
    } catch (e) { salah = e; } finally { clearTimeout(t); }
  }
  throw salah;
}
