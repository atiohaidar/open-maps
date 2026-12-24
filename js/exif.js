// Baca posisi, arah, dan panjang fokus dari foto JPEG, kalau HP menyimpannya.
export function bacaExif(buf) {
  const d = new DataView(buf), hasil = {};
  try {
    if (d.getUint16(0) !== 0xffd8) return hasil;
    let o = 2;
    while (o + 4 < d.byteLength && d.getUint16(o) !== 0xffe1) { if ((d.getUint16(o) & 0xff00) !== 0xff00) return hasil; o += 2 + d.getUint16(o + 2); }
    if (d.getUint32(o + 4) !== 0x45786966) return hasil;
    const t = o + 10, le = d.getUint16(t) === 0x4949, u16 = p => d.getUint16(p, le), u32 = p => d.getUint32(p, le);
    const baca = p => {
      const isi = {};
      for (let i = 0, n = u16(p); i < n; i++) {
        const e = p + 2 + i * 12, jenis = u16(e + 2), jml = u32(e + 4);
        const di = jenis === 5 || (jenis === 2 && jml > 4) ? t + u32(e + 8) : e + 8;
        isi[u16(e)] = jenis === 5 ? Array.from({ length: Math.min(jml, 4) }, (_, k) => u32(di + k * 8) / (u32(di + k * 8 + 4) || 1)) : jenis === 2 ? String.fromCharCode(d.getUint8(di)) : jenis === 3 ? u16(di) : u32(di);
      }
      return isi;
    };
    const utama = baca(t + u32(t + 4));
    if (utama[0x8769]) { const f = baca(t + utama[0x8769])[0xa405]; if (f > 8 && f < 300) hasil.f35 = f; }
    if (utama[0x8825]) {
      const g = baca(t + utama[0x8825]), dms = a => a[0] + (a[1] || 0) / 60 + (a[2] || 0) / 3600;
      if (Array.isArray(g[2]) && Array.isArray(g[4])) {
        const lat = dms(g[2]) * (g[1] === 'S' ? -1 : 1), lon = dms(g[4]) * (g[3] === 'W' ? -1 : 1);
        if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon)) Object.assign(hasil, { lat, lon });
      }
      if (Array.isArray(g[17]) && g[17][0] >= 0 && g[17][0] <= 360) hasil.arah = g[17][0];
    }
  } catch { /* EXIF rusak: anggap tidak ada */ }
  return hasil;
}
