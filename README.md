# Open Maps, prototipe browser

Potret gedung beruntun. Tiap foto dicocokkan sendiri ke gedung di denah OpenStreetMap, lalu gedung itu jadi balok 3D dengan foto di dindingnya. Tebakan yang ragu berwarna kuning di peta dan bisa dibenerin belakangan. Semuanya rumus geometri di browser. Tidak ada AI, tidak ada layanan Google, tidak ada server sendiri.

## Menjalankan

- **Di komputer:** `python3 -m http.server 8000` dari folder ini, lalu buka `http://localhost:8000`.
- **Di HP:** harus lewat alamat HTTPS, karena kamera, GPS, dan kompas ditolak browser tanpa itu. Isi folder ini statis dan alamat filenya relatif, jadi bisa langsung dipasang di hosting statis seperti GitHub Pages.
- **Uji rumus:** `npm test`

## Cara kerjanya

1. **Potret** (`js/sensor.js`): simpan foto, posisi GPS, arah kompas, dan kemiringan. Kamera langsung siap lagi.
2. **Antrean** (`js/app.js`, `js/pekerja.js`): foto diproses satu per satu di Web Worker. Antrean disimpan, jadi lanjut lagi kalau halaman ditutup.
3. **Tebak dan cocokkan** (`js/cocok.js`): beberapa gedung di sekitar arah kamera dicoba. Baloknya digambar di atas foto, lalu posisi, arah, dan tingginya digeser sampai garis atap, garis tegak, dan batas langitnya pas dengan garis di foto. Gedung dengan nilai tertinggi menang.
4. **Tandai yang ragu** (`js/olah.js`, `BATAS`): kalau nilainya rendah, dua gedung hampir seri, atau GPS jelek, gedungnya berwarna kuning.
5. **Luruskan foto** (`luruskan`): tiap dinding yang terlihat dipotong dari foto dan diluruskan. Dinding yang tertutup gedung lain dilewati.
6. **Benerin belakangan:** pindah gedung mencocokkan ulang fotonya ke gedung yang dipilih. Rapikan sudut memakai empat titik yang digeser sendiri.
7. **Gabungkan** (`fotoTerbaik`): satu dinding dengan banyak foto memakai yang yakin dan paling lurus. File peta orang lain bisa digabung lewat Menu.

Kalau WebGL mati, petanya dilukis di kanvas biasa (`js/pelukis.js`).

## Seberapa tepat

Diuji di 180 foto buatan komputer dari empat kota acak yang tidak dipakai saat menyetel, dengan GPS meleset 4 m per sumbu, kompas 8°, kemiringan 1°, dan bidang pandang 3% (simpangan baku).

| | Sensor saja | Dicocokkan otomatis |
| --- | --- | --- |
| Gedung tebakan benar | 86% | 91% |
| Letak foto di dinding meleset (median) | 35% lebar dinding | 5% lebar dinding |
| Tinggi meleset (median) | tidak dihitung | 5,3% |

29% foto ditandai ragu. Dari yang tidak ditandai, 3% tetap salah gedung. Foto buatan lebih bersih daripada foto asli, jadi angka di lapangan kemungkinan lebih jelek.

## Batasnya

- Denah harus sudah ada di OpenStreetMap, dan lebar gedungnya harus benar.
- Gedung dianggap berdinding tegak dan beratap datar. Lubang di tengah gedung diabaikan.
- Atap harus masuk foto supaya tingginya ketemu. Pohon besar di depan gedung bisa mengecoh.
- Browser tidak memberi tahu bidang pandang kamera, jadi dipakai 67 derajat. Bisa diubah di Menu.
- Denah diambil dari server Overpass umum, yang bisa penuh sewaktu-waktu. Kalau dipakai banyak orang, siapkan data denah sendiri.

## Kredit

Denah: © Kontributor OpenStreetMap, ODbL. Three.js r170, MIT. Nunito, Inter, IBM Plex Mono, SIL OFL.
