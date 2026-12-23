# Portal SPMB Online — SMK Sahid Jakarta (TP 2027/2028)

Sistem Penerimaan Murid Baru (SPMB) Online SMK Sahid Jakarta berbasis web statis (`index.html` + modul `js/` dan `css/`) yang terhubung ke **Google Sheets** melalui **Google Apps Script Web App**. Berkas pendaftaran online (Akta, KK, Rapor, SKL/Ijazah, dan Pas Foto) disimpan di **Google Drive** dengan akses privat, lalu admin dapat melihatnya dari Panel Administrator.

## Struktur Berkas
- `index.html` — Antarmuka lengkap portal SPMB (Beranda, Informasi & Jadwal, Konsentrasi Keahlian, Formulir Pendaftaran 6 Tahap termasuk upload berkas, Cek Status & Kartu Bukti QR, serta Panel Administrator berbasis Sidebar).
- `css/styles.css` — Gaya kustom, sidebar admin terkunci (fixed) & dapat disembunyikan, animasi page transition & center toast, serta aturan cetak (`@media print`) untuk Kartu Bukti Pendaftaran.
- `js/` — Modul JavaScript terstruktur:
  - `config.js` — Konfigurasi `API_URL`, storage keys, batas ukuran berkas, dan data fallback awal.
  - `api.js` — Klien API Google Apps Script (`GET` & `POST`), normalisasi data (termasuk metadata berkas Drive), dan sinkronisasi state.
  - `utils.js` — Utilitas UI (toast di tengah layar, modal konfirmasi, format ukuran file, sanitasi HTML).
  - `transitions.js` — Page transition berlogo, animasi permukaan untuk tab/langkah, dan penjadwalan toast setelah transisi.
  - `public-views.js` — Navigasi halaman dan render tampilan publik.
  - `registration.js` — Wizard formulir 6 langkah, unggah 4 dokumen + pas foto, kompresi gambar, validasi ukuran, auto-save isian/pas foto, dan submit pendaftaran.
  - `status-card.js` — Pencarian status pendaftar, generator QR (`qrcode-generator`), dan unduh ringkasan `.TXT`.
  - `admin-auth.js` — Autentikasi admin in-memory, auto-logout saat refresh / 15 menit idle, proteksi brute-force, dan polling data (auto-refresh ±5 detik + sinyal instan antar-tab browser yang sama).
  - `admin-berkas.js` — Penghitung kelengkapan berkas online dan viewer berkas admin (gambar/PDF) dengan akses terautentikasi.
  - `admin-dashboard.js` — Sidebar navigasi admin, statistik, verifikasi berkas, penambahan pendaftar offline, pengaturan, jurusan, dan keamanan/backup.
  - `admin-export.js` — Ekspor data pendaftar ke Excel (`.XLSX`), PDF (`.PDF`), Cetak Laporan, dan `.CSV`.
  - `main.js` — Inisialisasi aplikasi saat `DOMContentLoaded`.
- `apps-script/Code.gs` — Backend Google Apps Script (validasi server, autentikasi admin, penulisan Google Sheets, penyimpanan berkas ke Google Drive, endpoint admin). **Salin file ini ke editor Apps Script yang terhubung ke spreadsheet.**
- `apps-script/test/code.test.js` — Uji logika backend memakai spreadsheet dan Drive tiruan (tanpa akun Google). Jalankan dengan `node apps-script/test/code.test.js`.
- `assets/` — Logo dan poster resmi.

## Fitur Utama
1. **Sinkronisasi Real-Time Google Sheets:** Kuota kursi per jurusan, status buka/tutup pendaftaran, jadwal gelombang, informasi biaya, serta konten FAQ/dokumen ditarik langsung dari Google Sheets saat halaman dimuat.
2. **Formulir Pendaftaran Online 6 Tahap:** Validasi NISN (10 digit) & NIK (16 digit), penyimpanan draf isian & pas foto otomatis di browser, unggah berkas Akta Kelahiran, Kartu Keluarga, Rapor Sem. 1–5, SKL/Ijazah, dan Pas Foto 3x4, lalu penerbitan Nomor Pendaftaran resmi (`SPMB27-XXXX`) dari server.
3. **Admin Melihat Berkas Lengkap:** Admin dapat membuka detail pendaftar dan menekan **Lihat** pada setiap berkas. Gambar tampil langsung dan PDF dapat dipratinjau, dibuka di tab baru, atau diunduh. Berkas tidak dapat diakses lewat URL publik Drive.
4. **Auto-Refresh Admin:** Panel admin mengecek perubahan data setiap ±5 detik saat sedang terbuka dan sesi admin aktif. Perubahan (pendaftar baru, status, pengaturan) otomatis dimuat. Jika pendaftaran dikirim dari tab lain di browser yang sama, sinyal lokal membuat panel langsung memeriksa data tanpa menunggu interval. Tombol **Sync Server** tetap tersedia untuk memaksa pembaruan.
5. **Motion UI / Page Transition:** Saat berpindah halaman (kecuali keluar dari halaman admin), muncul *branded page transition* dengan logo di tengah layar. Notifikasi perubahan data/tindakan admin tampil sebagai *center toast* dengan animasi pop-scale-blur. Perpindahan tab admin dan langkah formulir memakai transisi permukaan yang lebih halus.
6. **Cek Status & Cetak Kartu Bukti QR:** Calon murid dapat memantau status verifikasi 5 berkas fisik, jadwal wawancara, catatan panitia, serta mencetak atau menyimpan Kartu Bukti Pendaftaran sebagai PDF. QR pada kartu berisi tautan `?cek=SPMB27-XXXX` yang membuka halaman Cek Status (NISN tetap wajib dimasukkan).
7. **Panel Administrator 5 Tab:** Ringkasan statistik keterisian kuota, verifikasi 5 berkas fisik, input pendaftar offline sekretariat, pengaturan konten/jadwal/FAQ/dokumen, manajemen jurusan (tambah/edit/hapus) & kuota, ekspor Excel/PDF/CSV, serta salinan data lokal JSON.

## Keamanan & Privasi — WAJIB DIBACA
- **Spreadsheet dan folder Drive harus privat.** Jangan pernah membagikan spreadsheet berisi data pendaftar dengan mode *Anyone with the link*. Spreadsheet berisi NIK, NISN, alamat, nomor WA, foto, metadata berkas, dan kredensial admin (sheet `Pengaturan`).
- Jika spreadsheet pernah terbuka untuk publik, **segera ubah Share → Restricted dan ganti password admin** melalui Panel Administrator. Kredensial admin yang sudah pernah terekspos harus dianggap bocor.
- Berkas online disimpan di folder Google Drive privat milik pemilik skrip. File tidak dibuat "anyone with link". Admin mengambil isi berkas melalui endpoint `admin_get_berkas` yang mewajibkan username & password admin.
- Menghapus pendaftar dari admin juga memindahkan berkas Drive terkait ke Trash.
- `cek_status` di backend mewajibkan **Nomor Pendaftaran + NISN yang cocok**; NISN tidak lagi hanya divalidasi di browser. Metadata berkas Drive tidak dikirim ke endpoint publik.
- Login admin dibatasi di server (5 percobaan gagal / 5 menit per username) selain pembatasan di browser.
- Semua input pendaftar divalidasi di server dan dilindungi dari formula injection sebelum ditulis ke Google Sheets.
- Pas foto disimpan sebagai data URL JPEG terkompresi di kolom `Foto` (maksimal ±45.000 karakter agar aman di bawah batas sel Google Sheets 50.000 karakter). Berkas dokumen lain (maks. 5 MB/file, total 10 MB) disimpan di Drive.
- Jangan menyimpan atau membagikan password admin di tempat publik. Auto-refresh admin bersifat best-effort dan tidak menampilkan notifikasi saat keluar dari halaman admin.

## Setup & Deploy Google Apps Script
1. Buka spreadsheet → **Extensions → Apps Script**.
2. Ganti seluruh isi `Code.gs` dengan isi `apps-script/Code.gs`.
3. Pastikan ada 3 sheet: `Pengaturan`, `Pendaftar`, `Jurusan`.
   - Sheet `Pendaftar` menggunakan 18 kolom lama; kolom ke-19 (`Foto`) dan kolom ke-20 (`Berkas_Online`) beserta header-nya ditambahkan otomatis saat pendaftaran online pertama.
   - Sheet `Jurusan` 5 kolom (Kode, Nama, Kuota, Deskripsi, Prospek); kolom ke-6 (`Fasilitas`) dan header-nya ditambahkan otomatis saat admin menyimpan jurusan.
   - Sheet `Pengaturan` berisi baris `Key | Value`. Baris `Hero_Title`, `Dokumen_JSON`, dan `FAQ_JSON` dibuat otomatis saat admin pertama kali menyimpan pengaturan. `Admin_User` dan `Admin_Pass` harus tersedia (atau dibuat lewat simpan kredensial).
4. **Izin Google Drive:** Setelah menempel kode baru, jalankan salah satu fungsi dari editor Apps Script (misalnya `doGet`) dan setujui permintaan izin Drive. Ini diperlukan agar folder `SPMB SMK Sahid Jakarta 2027-2028 - Berkas Pendaftar` dapat dibuat otomatis.
5. **Deploy → Manage deployments → Edit (ikon pensil) → Version: New version → Deploy** agar URL `/exec` yang sudah dipakai situs tidak berubah.
6. Pastikan opsi deployment: **Execute as: Me** dan **Who has access: Anyone**.
7. URL Web App (`https://script.google.com/macros/s/.../exec`) ada di `js/config.js` (`API_URL`). Jangan dibagikan sebagai data sensitif, tetapi memang bersifat publik sebagai endpoint situs.

## Urutan Deploy
1. Deploy backend (`apps-script/Code.gs`) menjadi versi baru, lalu setujui izin Google Drive.
2. Push `index.html`, folder `js/`, folder `css/`, dan `README.md` ke branch `main`.
3. Lakukan *hard refresh* pada browser pengguna agar frontend versi baru termuat. Frontend lama yang masih tersimpan di cache tidak mengirim berkas dan akan ditolak backend saat pendaftaran online.
4. Jika memakai GitHub Pages, pastikan fitur Pages diaktifkan di repositori tersebut.

## Catatan Maintenance
- **Backup JSON di Panel Admin bersifat lokal** (snapshot data yang sedang dimuat di browser) dan tidak menimpa/menulis ulang Google Sheets. Google Sheets tetap sumber data utama; gunakan Versi Riwayat Google Sheets atau ekspor spreadsheet untuk cadangan resmi. Berkas Drive tidak ikut tercadangkan oleh menu JSON ini.
- **Reset Cache Browser** hanya menghapus localStorage browser, bukan data server.
- Berkas online tidak disimpan di dalam draf browser. Jika halaman di-refresh sebelum pendaftaran dikirim, calon murid perlu memilih ulang berkas dokumen (isian formulir & pas foto tetap dipulihkan).
- Auto-refresh admin bukan WebSocket; perubahan dari perangkat/browser berbeda terlihat maksimal sekitar 5 detik setelah data berubah. Untuk pendaftaran dari tab lain di browser yang sama, sinyal instan membuat panel langsung mengecek perubahan. Pastikan backend `Code.gs` versi terbaru sudah dideploy agar endpoint `admin_poll` tersedia; jika belum, panel menampilkan peringatan agar deployment diperbarui.
- Prioritas pengembangan berikutnya: pemulihan database penuh dari file JSON ke Google Sheets (dengan konfirmasi ganda), migrasi kredensial admin ke Script Properties/hash bila diperlukan, serta opsi unggah ulang berkas dari halaman Cek Status.
