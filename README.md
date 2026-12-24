# Open Maps, prototipe browser

Foto gedung, konfirmasi gedungnya, tandai empat sudut dindingnya, lalu gedung itu jadi balok 3D dengan foto di dindingnya. Semuanya rumus geometri di browser. Tidak ada AI, tidak ada layanan Google, tidak ada server sendiri.

## Menjalankan

- **Di komputer:** `python3 -m http.server 8000` dari folder ini, lalu buka `http://localhost:8000`.
- **Di HP:** harus lewat alamat HTTPS, karena kamera, GPS, dan kompas ditolak browser tanpa itu. Isi folder ini statis dan alamat filenya relatif, jadi bisa langsung dipasang di hosting statis seperti GitHub Pages.
- **Uji rumus:** `npm test`

## Cara kerjanya

1. **Potret** (`js/sensor.js`): simpan posisi GPS, arah kompas, dan kemiringan saat foto diambil.
2. **Tebak gedung** (`js/geo.js`, `tebakGedung`): tarik garis dari posisi ke arah foto. Dinding luar pertama yang kena jadi tebakan. Kalau meleset, tap gedung lain atau geser titik dan arahnya.
3. **Luruskan foto** (`luruskan`): empat sudut dinding menentukan homografi, lalu foto diluruskan jadi persegi panjang.
4. **Hitung tinggi**, dua cara:
   - `tinggiBentuk`: lebar dinding dari denah dikali perbandingan tinggi dan lebar dinding di foto setelah perspektif dihitung. Tidak bergantung GPS dan kompas. Ini bawaannya.
   - `tinggiSensor`: jarak x (tan sudut ke atap - tan sudut ke kaki gedung).
5. **Gabungkan** (`fotoTerbaik`): satu dinding dengan banyak foto memakai yang paling lurus menghadap, atau yang terbaru kalau hampir sama. File peta dari orang lain bisa digabung lewat Menu.

## Batasnya

- Denah harus sudah ada di OpenStreetMap, dan lebar gedungnya harus benar.
- Gedung dianggap berdinding tegak dan beratap datar. Lubang di tengah gedung diabaikan.
- Satu foto untuk satu dinding, dan keempat sudutnya sebaiknya masuk foto.
- Browser tidak memberi tahu bidang pandang kamera, jadi dipakai 67 derajat. Bisa diubah di Menu.
- Server Overpass publik dipakai untuk mencoba. Kalau dipakai banyak orang, siapkan data denah sendiri.

## Kredit

Denah: © Kontributor OpenStreetMap, ODbL. Three.js r170, MIT. Nunito, Inter, IBM Plex Mono, SIL OFL.
