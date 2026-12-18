# Ular Tangga Islami — SDN NAGREG 05

Situs statis (HTML + CSS + JS). Seluruh situs ada di folder `public/`. Fitur online memakai Firebase (opsional).

## Deploy ke Cloudflare
- **Dashboard:** Workers & Pages → Create → Pages → *Upload assets* → unggah isi folder `public/`.
- **CLI:** `npm install` lalu `npm run deploy` (memakai `wrangler.jsonc`), atau `npx wrangler pages deploy public`.
- **Git:** hubungkan repo; build command kosong, output directory `public`.

## Soal
- Soal bawaan: `public/soal.js`. Ganti lewat ⚙️ Pengaturan: impor CSV, **tambah soal cepat**, **editor soal**, atau **pembuat prompt AI**.
- Format CSV (pemisah kolom `\`): `jenis\soal\opsi\jawaban`
  - `pg\Pertanyaan?\A|B|C|D\A`
  - `bs\Pernyataan\Benar|Salah\Benar`
  - **Anagram otomatis** — cukup kata jawaban: `anagram\SHOLAT`
    atau dengan petunjuk: `anagram\Ibadah wajib lima waktu\SHOLAT`. Huruf diacak sistem setiap kali soal tampil.

## Main online (opsional) — setup Firebase sekali saja
1. Firebase Console → **Authentication → Sign-in method**: aktifkan **Google** dan **Anonymous**.
2. **Authentication → Settings → Authorized domains**: tambahkan domain situs Cloudflare Anda.
3. **Realtime Database → Rules**: tempel isi `database.rules.json` → Publish.
4. Uji: buka situs → 🌐 → *Masuk Admin dengan Google* → *Buat Link*, lalu buka link di HP lain.

> Panduan setup ini khusus pengelola situs dan sengaja tidak ditampilkan di aplikasi. Guru dan siswa melihat 📖 *Petunjuk* di dalam game.

Alur: admin masuk dengan Google → isi nama regu → **Buat Link** → bagikan (ada tombol WhatsApp). Murid membuka link, memilih regu, mengisi nama; pemain pertama menentukan jumlah pion lalu menekan **Mulai**. Admin memantau skor & mengunduh laporan dari dialog yang sama.

Memakai proyek Firebase sendiri: ganti isi `public/firebase-config.js`.

## Struktur
Default identitas: **SDN NAGREG 05** (logo `assets/logo.webp`, konstanta `DEFAULT_BRAND` di `app.js`). Guru dapat mengubah nama persembahan dan logo di ⚙️ Pengaturan → Identitas; tersimpan di perangkat dan ikut tampil di link online.

`index.html` `style.css` `app.js` `soal.js` · `online.js` + `firebase-config.js` (dimuat hanya saat dipakai) · `assets/` · `_headers` · `database.rules.json`
