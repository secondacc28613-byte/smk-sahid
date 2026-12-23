# Portal SPMB Online — SMK Sahid Jakarta (TP 2027/2028)

Sistem Penerimaan Murid Baru (SPMB) Online SMK Sahid Jakarta berbasis web statis (`index.html` + `app.js`) yang terhubung secara real-time ke **Google Sheets** melalui **Google Apps Script Web App**.

## Struktur Berkas
- `index.html` — Antarmuka lengkap portal SPMB (Beranda kuota real-time, Informasi & Jadwal, Konsentrasi Keahlian, Formulir Pendaftaran 5 Tahap responsif + upload pas foto, Cek Status & Kartu Bukti QR, serta Panel Administrator berbasis Sidebar).
- `css/styles.css` — Gaya kustom, scrollbar, dan aturan cetak (`@media print`) untuk Kartu Bukti Pendaftaran.
- `js/` — Modul JavaScript terstruktur:
  - `config.js` — Konfigurasi `API_URL`, storage keys, dan data fallback awal.
  - `api.js` — Klien API Google Apps Script (`GET` & `POST`), normalisasi data, dan sinkronisasi state.
  - `utils.js` — Utilitas UI (toast, modal konfirmasi, sanitasi HTML).
  - `public-views.js` — Navigasi halaman dan render tampilan publik.
  - `registration.js` — Wizard formulir 5 tahap, kompresi/upload pas foto, auto-save draf, dan submit pendaftaran.
  - `status-card.js` — Pencarian status pendaftar, generator QR (`qrcode-generator`), dan unduh ringkasan `.TXT`.
  - `admin-auth.js` — Autentikasi admin in-memory, auto-logout saat refresh / 15 menit idle, dan proteksi brute-force.
  - `admin-dashboard.js` — Sidebar navigasi admin, statistik, verifikasi berkas, pendaftar offline, pengaturan, jurusan, dan keamanan/backup.
  - `admin-export.js` — Ekspor data pendaftar ke Excel (`.XLSX`), PDF (`.PDF`), Cetak Laporan, dan `.CSV`.
  - `main.js` — Inisialisasi aplikasi saat `DOMContentLoaded`.
- `apps-script/Code.gs` — Backend Google Apps Script (sumber kebenaran untuk validasi server, autentikasi admin, dan penulisan ke Google Sheets). **Salin file ini ke editor Apps Script yang terhubung ke spreadsheet.**
- `apps-script/test/code.test.js` — Uji logika backend memakai spreadsheet tiruan (tanpa akun Google). Jalankan dengan `node apps-script/test/code.test.js`.
- `assets/` — Logo dan poster resmi.

## Fitur Utama
1. **Sinkronisasi Real-Time Google Sheets:** Kuota kursi per jurusan, status buka/tutup pendaftaran, jadwal gelombang, informasi biaya, serta konten FAQ/dokumen ditarik langsung dari Google Sheets saat halaman dimuat.
2. **Formulir Pendaftaran Online 5 Tahap:** Dilengkapi validasi NISN (10 digit) & NIK (16 digit), penyimpanan draf otomatis di browser, upload pas foto terkompresi, dan penerbitan Nomor Pendaftaran resmi (`SPMB27-XXXX`) dari server.
3. **Cek Status & Cetak Kartu Bukti QR:** Calon murid dapat memantau status verifikasi 5 berkas fisik, jadwal wawancara, catatan panitia, serta mencetak atau menyimpan Kartu Bukti Pendaftaran sebagai PDF. QR pada kartu berisi tautan `?cek=SPMB27-XXXX` yang membuka halaman Cek Status (NISN tetap wajib dimasukkan).
4. **Panel Administrator 5 Tab:** Ringkasan statistik keterisian kuota, verifikasi 5 berkas fisik, input pendaftar offline sekretariat, pengaturan konten/jadwal/FAQ/dokumen, manajemen jurusan (tambah/edit/hapus) & kuota, ekspor Excel/PDF/CSV, serta salinan data lokal JSON.

## Keamanan & Privasi — WAJIB DIBACA
- **Spreadsheet harus privat.** Jangan pernah membagikan spreadsheet berisi data pendaftar dengan mode *Anyone with the link*. Spreadsheet berisi NIK, NISN, alamat, nomor WA, foto, dan kredensial admin (sheet `Pengaturan`).
- Jika spreadsheet pernah terbuka untuk publik, **segera ubah Share → Restricted dan ganti password admin** melalui Panel Administrator. Kredensial admin yang sudah pernah terekspos harus dianggap bocor.
- `cek_status` di backend mewajibkan **Nomor Pendaftaran + NISN yang cocok**; NISN tidak lagi hanya divalidasi di browser.
- Login admin dibatasi di server (5 percobaan gagal / 5 menit per username) selain pembatasan di browser.
- Semua input pendaftar divalidasi di server dan dilindungi dari formula injection sebelum ditulis ke Google Sheets.
- Foto pas foto disimpan sebagai data URL JPEG terkompresi di kolom `Foto` (maksimal ±45.000 karakter agar aman di bawah batas sel Google Sheets 50.000 karakter). Foto tidak dikembalikan oleh endpoint publik `doGet`.

## Setup & Deploy Google Apps Script
1. Buka spreadsheet → **Extensions → Apps Script**.
2. Ganti seluruh isi `Code.gs` dengan isi `apps-script/Code.gs`.
3. Pastikan ada 3 sheet: `Pengaturan`, `Pendaftar`, `Jurusan`.
   - Sheet `Pendaftar` menggunakan 18 kolom lama; kolom ke-19 (`Foto`) dan header-nya ditambahkan otomatis saat pendaftaran online pertama.
   - Sheet `Jurusan` 5 kolom (Kode, Nama, Kuota, Deskripsi, Prospek); kolom ke-6 (`Fasilitas`) dan header-nya ditambahkan otomatis saat admin menyimpan jurusan.
   - Sheet `Pengaturan` berisi baris `Key | Value`. Baris `Hero_Title`, `Dokumen_JSON`, dan `FAQ_JSON` dibuat otomatis saat admin pertama kali menyimpan pengaturan. `Admin_User` dan `Admin_Pass` harus tersedia (atau dibuat lewat simpan kredensial).
4. **Deploy → Manage deployments → Edit (ikon pensil) → Version: New version → Deploy** agar URL `/exec` yang sudah dipakai `app.js` tidak berubah.
5. Pastikan opsi deployment: **Execute as: Me** dan **Who has access: Anyone**.
6. URL Web App (`https://script.google.com/macros/s/.../exec`) ada di baris ke-6 `app.js` (`API_URL`). Jangan dibagikan sebagai data sensitif, tetapi memang bersifat publik sebagai endpoint situs.

## Urutan Deploy
1. Deploy backend (`apps-script/Code.gs`) menjadi versi baru.
2. Push `index.html`, `app.js`, `README.md` ke branch `main`.
3. Aktifkan GitHub Pages: **Settings → Pages → Source: Deploy from a branch → main / (root)**.
4. Lakukan *hard refresh* pada browser pengguna agar `app.js` versi baru termuat. Frontend lama yang masih tersimpan di cache akan gagal di Cek Status sampai di-refresh karena backend baru mewajibkan NISN.

## Catatan Maintenance
- **Backup JSON di Panel Admin bersifat lokal** (snapshot data yang sedang dimuat di browser) dan tidak menimpa/menulis ulang Google Sheets. Google Sheets tetap sumber data utama; gunakan Versi Riwayat Google Sheets atau ekspor spreadsheet untuk cadangan resmi.
- **Reset Cache Browser** hanya menghapus localStorage browser, bukan data server.
- Prioritas pengembangan berikutnya: pemulihan database penuh dari file JSON ke Google Sheets (dengan konfirmasi ganda), serta migrasi kredensial admin ke Script Properties/hash bila diperlukan.
