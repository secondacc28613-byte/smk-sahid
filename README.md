# Portal SPMB Online — SMK Sahid Jakarta (TP 2027/2028)

Sistem Penerimaan Murid Baru (SPMB) Online SMK Sahid Jakarta berbasis web statis (`index.html` + `app.js`) yang terhubung secara real-time ke **Google Sheets** melalui **Google Apps Script Web App**.

## Struktur Berkas
- `index.html` — Antarmuka lengkap portal SPMB (Beranda dengan kuota kursi real-time, Informasi & Jadwal, 4 Program Keahlian, Formulir Pendaftaran 5 Tahap dengan auto-save draf, Cek Status & Cetak Kartu Bukti ber-QR Code, serta Panel Administrator 5 Tab).
- `app.js` — Mesin aplikasi JavaScript yang mengelola validasi 5 tahap, auto-save draf, generator QR SVG deterministik, serta komunikasi API (`GET` & `POST` anti-CORS) dengan Google Apps Script.
- `README.md` — Dokumentasi repositori dan panduan deployment GitHub Pages.

## Fitur Utama
1. **Sinkronisasi Real-Time Google Sheets:** Kuota kursi per jurusan, status buka/tutup pendaftaran, jadwal gelombang, dan informasi biaya ditarik langsung dari Google Sheets saat halaman dimuat.
2. **Formulir Pendaftaran Online 5 Tahap:** Dilengkapi validasi NISN (10 digit) & NIK (16 digit), penyimpanan draf otomatis di browser, dan penerbitan Nomor Pendaftaran resmi (`SPMB27-XXXX`) dari server.
3. **Cek Status & Cetak Kartu Bukti QR:** Calon murid dapat memantau status verifikasi 5 berkas fisik, jadwal wawancara, catatan panitia, serta mencetak atau menyimpan Kartu Bukti Pendaftaran sebagai PDF.
4. **Panel Administrator 5 Tab:** Ringkasan statistik keterisian kuota, verifikasi 5 berkas fisik, input pendaftar offline sekretariat, pengaturan jadwal/gelombang, manajemen kuota jurusan, ekspor Excel (`.CSV`), dan backup/restore `.JSON`.

## Cara Deploy ke GitHub & GitHub Pages
1. Pastikan `API_URL` pada baris ke-6 file `app.js` sudah mengarah ke URL Web App (`/exec`) Google Apps Script yang aktif.
2. Unggah/push `index.html`, `app.js`, dan `README.md` ke branch `main` repositori GitHub.
3. Buka **Settings → Pages** pada repositori GitHub, pilih **Source: Deploy from a branch**, pilih branch `main` dan folder `/ (root)`, lalu klik **Save**.
