// ============================================================================
// SPMB SMK SAHID JAKARTA — BACKEND GOOGLE APPS SCRIPT
// Versi: 3 (hardening keamanan + berkas online di Google Drive + auto-refresh admin)
//
// CARA DEPLOY:
// 1. Buka Spreadsheet → Extensions → Apps Script, tempel file ini ke Code.gs.
// 2. Deploy → Manage deployments → Edit (ikon pensil) → Version: New version
//    → Deploy. Dengan begitu URL /exec yang lama TETAP SAMA.
// 3. Pastikan Deployment: Execute as "Me", Who has access "Anyone".
// 4. Spreadsheet WAJIB privat (jangan "Anyone with the link"), karena berisi
//    data pribadi pendaftar dan kredensial admin.
// 5. Setelah kode ini diganti, jalankan fungsi apa pun (mis. doGet) dari editor
//    untuk memberi izin Google Drive. Folder berkas dibuat otomatis.
// ============================================================================

const SPREADSHEET_ID = '1ElqTz61VRrUFmOFYBW5ilMMB-wAZyA2tTC5H5Ynw6G0';

const SHEET_PENDAFTAR = 'Pendaftar';
const SHEET_PENGATURAN = 'Pengaturan';
const SHEET_JURUSAN = 'Jurusan';

const MAX_FOTO_LENGTH = 45000;          // Batas aman sel Google Sheets (50.000 karakter)
const MAX_PAYLOAD_LENGTH = 14 * 1024 * 1024; // Maks. payload JSON (termasuk 4 berkas base64)
const MAX_BERKAS_FILE_BYTES = 5 * 1024 * 1024;
const MAX_BERKAS_TOTAL_BYTES = 10 * 1024 * 1024;
const LOGIN_MAX_FAILS = 5;
const LOGIN_LOCK_MS = 5 * 60 * 1000;
const LOGIN_CACHE_SECONDS = 900;

const DRIVE_FOLDER_NAME = 'SPMB SMK Sahid Jakarta 2027-2028 - Berkas Pendaftar';
const BERKAS_FIELDS = ['akta', 'kk', 'rapor', 'skl'];
const BERKAS_LABELS = {
  akta: 'Akta_Kelahiran',
  kk: 'Kartu_Keluarga',
  rapor: 'Rapor_Sem_1-5',
  skl: 'SKL_Ijazah'
};
const BERKAS_ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

const PUBLIC_SETTING_KEYS = [
  'Tahun_Pelajaran',
  'Status_SPMB',
  'Gelombang_Aktif',
  'Info_Biaya',
  'WA_Panitia',
  'Pengumuman',
  'Hero_Title',
  'Dokumen_JSON',
  'FAQ_JSON'
];

const EDITABLE_SETTING_KEYS = PUBLIC_SETTING_KEYS.concat(['Admin_User', 'Admin_Pass']);

const ALLOWED_JALUR = ['Jalur Reguler', 'Jalur SPMB Bersama', 'Jalur Pindahan/Mutasi'];
const ALLOWED_JK = ['Laki-laki', 'Perempuan'];
const ALLOWED_STATUS = ['Menunggu Verifikasi', 'Berkas Lengkap', 'Jadwal Wawancara', 'Diterima', 'Perlu Perbaikan'];

// ---------------------------------------------------------
// UTILITAS
// ---------------------------------------------------------

function getDB() {
  return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(SPREADSHEET_ID);
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function cleanStr(val) {
  return String(val === undefined || val === null ? '' : val).replace(/^'/, '').trim();
}

function limitedStr(val, maxLen) {
  const s = cleanStr(val);
  return maxLen && s.length > maxLen ? s.slice(0, maxLen) : s;
}

/**
 * Mencegah formula injection: nilai yang diawali = + - @ atau tab/CR diberi
 * awalan apostrof agar diperlakukan sebagai teks biasa oleh Google Sheets.
 */
function sheetSafeText(val, maxLen) {
  const s = limitedStr(val, maxLen);
  if (/^[=+\-@\t\r]/.test(s)) return "'" + s;
  return s;
}

// ---------------------------------------------------------
// PENGATURAN & AUTENTIKASI
// ---------------------------------------------------------

function getSettingsMap(ss) {
  const sheet = ss.getSheetByName(SHEET_PENGATURAN);
  const map = {};
  if (!sheet || sheet.getLastRow() < 1) return map;
  const rows = sheet.getRange(1, 1, sheet.getLastRow(), 2).getValues();
  rows.forEach(r => {
    const key = cleanStr(r[0]);
    if (key) map[key] = cleanStr(r[1]);
  });
  return map;
}

/** Hanya field pengaturan publik yang boleh keluar dari server. */
function getPublicSettings(ss) {
  const cfg = getSettingsMap(ss);
  const out = {};
  PUBLIC_SETTING_KEYS.forEach(k => {
    if (Object.prototype.hasOwnProperty.call(cfg, k)) out[k] = cfg[k];
  });
  return out;
}

function verifyAdmin(ss, username, password) {
  const cfg = getSettingsMap(ss);
  return (
    cleanStr(username) !== '' &&
    cleanStr(username) === cfg.Admin_User &&
    cleanStr(password) === cfg.Admin_Pass
  );
}

function loginGuardKey(username) {
  return 'login_guard_' + cleanStr(username).toLowerCase().slice(0, 80);
}

function getLoginGuard(username) {
  const raw = CacheService.getScriptCache().get(loginGuardKey(username));
  if (!raw) return { fails: 0, lockedUntil: 0 };
  try {
    const parsed = JSON.parse(raw);
    const fails = Number(parsed.fails) || 0;
    const lockedUntil = Number(parsed.lockedUntil) || 0;
    if (lockedUntil && Date.now() >= lockedUntil) return { fails: 0, lockedUntil: 0 };
    return { fails: fails, lockedUntil: lockedUntil };
  } catch (err) {
    return { fails: 0, lockedUntil: 0 };
  }
}

function registerLoginFailure(username) {
  const guard = getLoginGuard(username);
  const next = { fails: guard.fails + 1, lockedUntil: 0 };
  if (next.fails >= LOGIN_MAX_FAILS) next.lockedUntil = Date.now() + LOGIN_LOCK_MS;
  CacheService.getScriptCache().put(loginGuardKey(username), JSON.stringify(next), LOGIN_CACHE_SECONDS);
}

function clearLoginGuard(username) {
  CacheService.getScriptCache().remove(loginGuardKey(username));
}

// ---------------------------------------------------------
// DATA PENDAFTAR & JURUSAN
// ---------------------------------------------------------

function getAllPendaftar(ss) {
  const sheet = ss.getSheetByName(SHEET_PENDAFTAR);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 20).getValues();
  return rows.map(r => ({
    noPendaftaran: cleanStr(r[0]),
    waktuDaftar: cleanStr(r[1]),
    nama: cleanStr(r[2]),
    nisn: cleanStr(r[3]),
    nik: cleanStr(r[4]),
    jk: cleanStr(r[5]),
    tempatLahir: cleanStr(r[6]),
    tanggalLahir: cleanStr(r[7]),
    asalSekolah: cleanStr(r[8]),
    jalur: cleanStr(r[9]),
    jurusan1: cleanStr(r[10]),
    jurusan2: cleanStr(r[11]),
    namaOrtu: cleanStr(r[12]),
    noWa: cleanStr(r[13]),
    alamat: cleanStr(r[14]),
    status: cleanStr(r[15]) || 'Menunggu Verifikasi',
    berkas: cleanStr(r[16]),
    catatan: cleanStr(r[17]),
    foto: cleanStr(r[18]),
    berkasOnline: parseBerkasOnline(r[19])
  }));
}

function parseBerkasOnline(raw) {
  const text = cleanStr(raw);
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  } catch (err) {
    return {};
  }
}

/** Hitung pendaftar per jurusan tanpa membaca kolom foto (hemat waktu). */
function getCountsByMajor(ss) {
  const sheet = ss.getSheetByName(SHEET_PENDAFTAR);
  const countMap = {};
  if (!sheet || sheet.getLastRow() <= 1) return countMap;
  const rows = sheet.getRange(2, 11, sheet.getLastRow() - 1, 1).getValues();
  rows.forEach(r => {
    const nama = cleanStr(r[0]);
    if (nama) countMap[nama] = (countMap[nama] || 0) + 1;
  });
  return countMap;
}

function getJurusanNames(ss) {
  const sheet = ss.getSheetByName(SHEET_JURUSAN);
  const names = new Set();
  if (!sheet || sheet.getLastRow() <= 1) return names;
  const rows = sheet.getRange(2, 2, sheet.getLastRow() - 1, 1).getValues();
  rows.forEach(r => {
    const nama = cleanStr(r[0]);
    if (nama) names.add(nama);
  });
  return names;
}

function getJurusanWithCounts(ss) {
  const sheetJur = ss.getSheetByName(SHEET_JURUSAN);
  const countMap = getCountsByMajor(ss);

  if (!sheetJur || sheetJur.getLastRow() <= 1) return [];
  const rows = sheetJur.getRange(2, 1, sheetJur.getLastRow() - 1, 6).getValues();
  return rows.map(r => {
    const nama = cleanStr(r[1]);
    const kuota = Number(r[2]) || 0;
    const terisi = countMap[nama] || 0;
    return {
      kode: cleanStr(r[0]),
      nama: nama,
      kuota: kuota,
      terisi: terisi,
      sisa: Math.max(0, kuota - terisi),
      deskripsi: cleanStr(r[3]),
      prospek: cleanStr(r[4]),
      fasilitas: cleanStr(r[5])
    };
  });
}

function ensurePendaftarFotoHeader(sheet) {
  if (!sheet || sheet.getLastRow() < 1) return;
  if (cleanStr(sheet.getRange(1, 19).getValue()) === '') {
    sheet.getRange(1, 19).setValue('Foto');
  }
  if (cleanStr(sheet.getRange(1, 20).getValue()) === '') {
    sheet.getRange(1, 20).setValue('Berkas_Online');
  }
}

function ensureJurusanFasilitasHeader(sheet) {
  if (!sheet || sheet.getLastRow() < 1) return;
  if (cleanStr(sheet.getRange(1, 6).getValue()) === '') {
    sheet.getRange(1, 6).setValue('Fasilitas');
  }
}

/** Fingerprint ringan untuk mendeteksi perubahan data oleh polling admin. */
function getAdminFingerprint(ss) {
  const parts = [];
  const sheet = ss.getSheetByName(SHEET_PENDAFTAR);
  if (sheet && sheet.getLastRow() > 1) {
    const count = sheet.getLastRow() - 1;
    const rows = sheet.getRange(2, 1, count, 18).getValues();
    const berkas = sheet.getRange(2, 20, count, 1).getValues();
    rows.forEach((r, i) => {
      parts.push(r.map(cleanStr).join('\u001f') + '\u001f' + cleanStr(berkas[i][0]));
    });
  }
  parts.push(JSON.stringify(getPublicSettings(ss)));
  parts.push(JSON.stringify(getJurusanWithCounts(ss)));
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, parts.join('\u001e'));
  return digest.map(function(b) {
    const v = b < 0 ? b + 256 : b;
    return ('0' + v.toString(16)).slice(-2);
  }).join('');
}

// ---------------------------------------------------------
// PENYIMPANAN BERKAS KE GOOGLE DRIVE
// ---------------------------------------------------------

function normalizeBase64Input(val) {
  return String(val || '').replace(/^data:[^,]+,/, '');
}

function sanitizeDriveName(name) {
  const cleaned = String(name || '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || 'Pendaftar';
}

function getOrCreateBerkasRootFolder() {
  const folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(DRIVE_FOLDER_NAME);
}

function extFromMime(mime) {
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

function simpanBerkasPendaftar(noPendaftaran, nama, berkas) {
  const root = getOrCreateBerkasRootFolder();
  const folderName = noPendaftaran + ' - ' + sanitizeDriveName(nama);
  const existing = root.getFoldersByName(folderName);
  const folder = existing.hasNext() ? existing.next() : root.createFolder(folderName);
  const meta = {};

  try {
    BERKAS_FIELDS.forEach(function(jenis) {
      const item = berkas[jenis] || {};
      const mime = cleanStr(item.mimeType).toLowerCase();
      const bytes = Utilities.base64Decode(normalizeBase64Input(item.data).trim());
      const fileName = noPendaftaran + '_' + BERKAS_LABELS[jenis] + '.' + extFromMime(mime);
      const file = folder.createFile(Utilities.newBlob(bytes, mime, fileName));
      meta[jenis] = {
        id: file.getId(),
        name: file.getName(),
        originalName: cleanStr(item.name).slice(0, 150),
        mimeType: mime,
        size: bytes.length,
        uploadedAt: Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm')
      };
    });
  } catch (err) {
    // Jangan tinggalkan file setengah jadi jika salah satu upload gagal.
    trashBerkasOnline(meta);
    throw err;
  }

  return meta;
}

function trashBerkasOnline(berkasOnline) {
  if (!berkasOnline || typeof berkasOnline !== 'object') return;
  Object.keys(berkasOnline).forEach(function(jenis) {
    const id = berkasOnline[jenis] && berkasOnline[jenis].id;
    if (!id) return;
    try {
      const file = DriveApp.getFileById(id);
      if (!file.isTrashed()) file.setTrashed(true);
    } catch (err) {
      // abaikan berkas yang sudah tidak ada
    }
  });
}

// ---------------------------------------------------------
// VALIDASI INPUT
// ---------------------------------------------------------

function validatePendaftaran(ss, data) {
  if (!data || typeof data !== 'object') return 'Data pendaftaran tidak lengkap.';

  const nama = cleanStr(data.nama);
  const nisn = cleanStr(data.nisn);
  const nik = cleanStr(data.nik);
  const jk = cleanStr(data.jk);
  const tempatLahir = cleanStr(data.tempatLahir);
  const tanggalLahir = cleanStr(data.tanggalLahir);
  const asalSekolah = cleanStr(data.asalSekolah);
  const jalur = cleanStr(data.jalur);
  const jurusan1 = cleanStr(data.jurusan1);
  const jurusan2 = cleanStr(data.jurusan2);
  const namaOrtu = cleanStr(data.namaOrtu);
  const noWa = cleanStr(data.noWa);
  const alamat = cleanStr(data.alamat);
  const foto = cleanStr(data.foto);
  const isOnline = cleanStr(data.metode).toLowerCase() === 'online';

  if (!nama || !nisn || !nik || !jk || !tempatLahir || !tanggalLahir ||
      !asalSekolah || !jalur || !jurusan1 || !jurusan2 || !namaOrtu || !noWa || !alamat) {
    return 'Mohon lengkapi seluruh data wajib pendaftaran.';
  }

  if (!/^\d{10}$/.test(nisn)) return 'NISN harus terdiri dari tepat 10 digit angka.';
  if (!/^\d{16}$/.test(nik)) return 'NIK harus terdiri dari tepat 16 digit angka.';
  if (ALLOWED_JK.indexOf(jk) === -1) return 'Jenis kelamin tidak valid.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggalLahir)) return 'Tanggal lahir tidak valid.';
  if (ALLOWED_JALUR.indexOf(jalur) === -1) return 'Jalur pendaftaran tidak valid.';
  if (jurusan1 === jurusan2) return 'Pilihan Kompetensi Keahlian 1 dan 2 tidak boleh sama.';
  if (!/^\+?\d{9,16}$/.test(noWa)) return 'Nomor WhatsApp tidak valid.';

  const jurusanNames = getJurusanNames(ss);
  if (!jurusanNames.has(jurusan1) || !jurusanNames.has(jurusan2)) {
    return 'Pilihan kompetensi keahlian tidak terdaftar.';
  }

  const limits = {
    nama: 120,
    tempatLahir: 100,
    asalSekolah: 300,
    namaOrtu: 300,
    alamat: 700
  };
  for (const key in limits) {
    if (cleanStr(data[key]).length > limits[key]) return 'Teks ' + key + ' terlalu panjang.';
  }

  if (foto) {
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(foto)) {
      return 'Format pas foto tidak valid. Gunakan file JPG.';
    }
    if (foto.length > MAX_FOTO_LENGTH) {
      return 'Ukuran pas foto terlalu besar setelah dikompresi. Gunakan foto lain.';
    }
  }

  // Pendaftaran ONLINE wajib melampirkan 4 berkas (pas foto sudah dicek di atas).
  if (isOnline) {
    if (!foto) return 'Pas Foto 3x4 wajib diunggah untuk pendaftaran online.';
    const berkas = data.berkas;
    if (!berkas || typeof berkas !== 'object' || Array.isArray(berkas)) {
      return 'Berkas pendaftaran belum lengkap. Unggah Akta Kelahiran, Kartu Keluarga, Rapor, dan SKL/Ijazah.';
    }

    let totalBytes = 0;
    for (const jenis of BERKAS_FIELDS) {
      const item = berkas[jenis];
      if (!item || typeof item !== 'object') {
        return 'Berkas ' + BERKAS_LABELS[jenis].replace(/_/g, ' ') + ' belum diunggah.';
      }
      const mime = cleanStr(item.mimeType).toLowerCase();
      if (BERKAS_ALLOWED_MIME.indexOf(mime) === -1) {
        return 'Format berkas ' + BERKAS_LABELS[jenis].replace(/_/g, ' ') + ' tidak didukung. Gunakan JPG, PNG, WEBP, atau PDF.';
      }
      const raw = normalizeBase64Input(item.data).trim();
      if (!raw || raw.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
        return 'Data berkas ' + BERKAS_LABELS[jenis].replace(/_/g, ' ') + ' tidak valid.';
      }
      const pad = raw.endsWith('==') ? 2 : (raw.endsWith('=') ? 1 : 0);
      const bytes = Math.floor(raw.length * 3 / 4) - pad;
      if (bytes <= 0) {
        return 'Berkas ' + BERKAS_LABELS[jenis].replace(/_/g, ' ') + ' kosong.';
      }
      if (bytes > MAX_BERKAS_FILE_BYTES) {
        return 'Ukuran berkas ' + BERKAS_LABELS[jenis].replace(/_/g, ' ') + ' melebihi 5 MB.';
      }
      totalBytes += bytes;
    }
    if (totalBytes > MAX_BERKAS_TOTAL_BYTES) {
      return 'Total ukuran berkas melebihi 10 MB. Gunakan file yang lebih kecil.';
    }
  }

  return '';
}

// ---------------------------------------------------------
// ENDPOINT GET
// ---------------------------------------------------------

function doGet(e) {
  try {
    const ss = getDB();
    return jsonResponse({
      success: true,
      settings: getPublicSettings(ss),
      jurusan: getJurusanWithCounts(ss)
    });
  } catch (err) {
    console.error(err);
    return jsonResponse({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ---------------------------------------------------------
// ENDPOINT POST
// ---------------------------------------------------------

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
  } catch (lockErr) {
    return jsonResponse({ success: false, message: 'Server sedang sibuk. Silakan coba lagi sebentar.' });
  }

  try {
    if (!e || !e.postData || typeof e.postData.contents !== 'string') {
      return jsonResponse({ success: false, message: 'Permintaan tidak valid.' });
    }
    if (e.postData.contents.length > MAX_PAYLOAD_LENGTH) {
      return jsonResponse({ success: false, message: 'Data yang dikirim terlalu besar.' });
    }

    let body;
    try {
      body = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return jsonResponse({ success: false, message: 'Format data tidak valid.' });
    }
    if (!body || typeof body !== 'object') {
      return jsonResponse({ success: false, message: 'Format data tidak valid.' });
    }

    const action = cleanStr(body.action);
    const ss = getDB();

    // 1. PENDAFTARAN BARU
    if (action === 'daftar') {
      const cfg = getSettingsMap(ss);
      if (String(cleanStr(cfg.Status_SPMB)).toUpperCase() === 'DITUTUP') {
        return jsonResponse({ success: false, message: 'Maaf, pendaftaran SPMB saat ini sedang ditutup.' });
      }

      const data = body.data;
      const validationError = validatePendaftaran(ss, data);
      if (validationError) return jsonResponse({ success: false, message: validationError });

      const sheet = ss.getSheetByName(SHEET_PENDAFTAR);
      if (!sheet) return jsonResponse({ success: false, message: 'Sheet Pendaftar tidak ditemukan.' });

      const nisn = cleanStr(data.nisn);
      const existing = getAllPendaftar(ss);
      if (existing.some(p => p.nisn === nisn)) {
        return jsonResponse({
          success: false,
          message: 'NISN ' + nisn + ' sudah terdaftar. Silakan gunakan menu Cek Status Pendaftaran.'
        });
      }

      let maxNum = 0;
      existing.forEach(p => {
        const match = p.noPendaftaran.match(/SPMB27-(\d+)/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > maxNum) maxNum = num;
        }
      });

      const noPendaftaran = 'SPMB27-' + String(maxNum + 1).padStart(4, '0');
      const waktuDaftar = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm');
      const statusAwal = 'Menunggu Verifikasi';
      const catatanAwal = 'Silakan datang ke Sekretariat SPMB SMK Sahid Jakarta dengan membawa fotokopi Akta Kelahiran, KK, Rapor SMP Sem 1-5, dan Pas Foto 3x4.';
      const isOnline = cleanStr(data.metode).toLowerCase() === 'online';
      ensurePendaftarFotoHeader(sheet);

      let berkasOnline = {};
      try {
        if (isOnline) {
          berkasOnline = simpanBerkasPendaftar(noPendaftaran, data.nama, data.berkas);
        }

        sheet.appendRow([
          noPendaftaran,
          waktuDaftar,
          sheetSafeText(data.nama, 120),
          "'" + nisn,
          "'" + cleanStr(data.nik),
          sheetSafeText(data.jk, 20),
          sheetSafeText(data.tempatLahir, 100),
          sheetSafeText(data.tanggalLahir, 10),
          sheetSafeText(data.asalSekolah, 300),
          sheetSafeText(data.jalur, 60),
          sheetSafeText(data.jurusan1, 120),
          sheetSafeText(data.jurusan2, 120),
          sheetSafeText(data.namaOrtu, 300),
          "'" + cleanStr(data.noWa),
          sheetSafeText(data.alamat, 700),
          statusAwal,
          '',
          catatanAwal,
          cleanStr(data.foto),
          JSON.stringify(berkasOnline)
        ]);
      } catch (saveErr) {
        trashBerkasOnline(berkasOnline);
        throw saveErr;
      }

      return jsonResponse({
        success: true,
        record: {
          noPendaftaran: noPendaftaran,
          waktuDaftar: waktuDaftar,
          nama: cleanStr(data.nama),
          nisn: nisn,
          nik: cleanStr(data.nik),
          jk: cleanStr(data.jk),
          tempatLahir: cleanStr(data.tempatLahir),
          tanggalLahir: cleanStr(data.tanggalLahir),
          asalSekolah: cleanStr(data.asalSekolah),
          jalur: cleanStr(data.jalur),
          jurusan1: cleanStr(data.jurusan1),
          jurusan2: cleanStr(data.jurusan2),
          namaOrtu: cleanStr(data.namaOrtu),
          noWa: cleanStr(data.noWa),
          alamat: cleanStr(data.alamat),
          status: statusAwal,
          berkas: '',
          catatan: catatanAwal,
          foto: cleanStr(data.foto),
          berkasOnline: berkasOnline
        }
      });
    }

    // 2. CEK STATUS PENDAFTAR — WAJIB nomor pendaftaran + NISN yang cocok
    if (action === 'cek_status') {
      const noReg = cleanStr(body.noPendaftaran).toUpperCase();
      const nisn = cleanStr(body.nisn);
      if (!noReg || !/^\d{10}$/.test(nisn)) {
        return jsonResponse({
          success: false,
          message: 'Nomor Pendaftaran dan NISN 10 digit wajib diisi untuk melihat data.'
        });
      }
      const found = getAllPendaftar(ss).find(
        p => p.noPendaftaran.toUpperCase() === noReg && p.nisn === nisn
      );
      if (!found) {
        return jsonResponse({ success: true, found: false });
      }
      // Metadata berkas Drive tidak perlu diekspos ke halaman publik.
      const publicRecord = Object.assign({}, found);
      delete publicRecord.berkasOnline;
      return jsonResponse({ success: true, found: true, record: publicRecord });
    }

    // 3. LOGIN ADMIN & MUAT DASHBOARD
    if (action === 'admin_login') {
      const username = limitedStr(body.username, 80);
      const guard = getLoginGuard(username);
      if (guard.lockedUntil > Date.now()) {
        const remainingMinutes = Math.ceil((guard.lockedUntil - Date.now()) / 60000);
        return jsonResponse({
          success: false,
          message: 'Terlalu banyak percobaan login gagal. Coba lagi dalam ' + remainingMinutes + ' menit.'
        });
      }
      if (!verifyAdmin(ss, username, body.password)) {
        registerLoginFailure(username);
        return jsonResponse({ success: false, message: 'Username atau Password Admin salah.' });
      }
      clearLoginGuard(username);
      return jsonResponse({
        success: true,
        pendaftar: getAllPendaftar(ss),
        jurusan: getJurusanWithCounts(ss),
        settings: getPublicSettings(ss),
        fingerprint: getAdminFingerprint(ss)
      });
    }

    // 3b. CEK PERUBAHAN DATA UNTUK AUTO-REFRESH ADMIN (ringan)
    if (action === 'admin_poll') {
      if (!verifyAdmin(ss, body.username, body.password)) {
        return jsonResponse({ success: false, message: 'Sesi Admin tidak valid.' });
      }
      return jsonResponse({
        success: true,
        fingerprint: getAdminFingerprint(ss)
      });
    }

    // 3c. ADMIN LIHAT BERKAS UNGGahan (dari Google Drive)
    if (action === 'admin_get_berkas') {
      if (!verifyAdmin(ss, body.username, body.password)) {
        return jsonResponse({ success: false, message: 'Sesi Admin tidak valid.' });
      }
      const noReg = cleanStr(body.noPendaftaran);
      const jenis = cleanStr(body.jenis).toLowerCase();
      if (!noReg || BERKAS_FIELDS.indexOf(jenis) === -1) {
        return jsonResponse({ success: false, message: 'Permintaan berkas tidak valid.' });
      }

      const pendaftar = getAllPendaftar(ss).find(p => p.noPendaftaran === noReg);
      if (!pendaftar) {
        return jsonResponse({ success: false, message: 'Data pendaftar tidak ditemukan.' });
      }
      const meta = pendaftar.berkasOnline && pendaftar.berkasOnline[jenis];
      if (!meta || !meta.id) {
        return jsonResponse({ success: false, message: 'Berkas ini belum diunggah oleh pendaftar.' });
      }

      try {
        const file = DriveApp.getFileById(meta.id);
        if (file.isTrashed()) {
          return jsonResponse({ success: false, message: 'Berkas sudah dihapus dari penyimpanan.' });
        }
        const blob = file.getBlob();
        const bytes = blob.getBytes();
        return jsonResponse({
          success: true,
          jenis: jenis,
          name: cleanStr(meta.originalName) || file.getName(),
          fileName: file.getName(),
          mimeType: blob.getContentType(),
          size: bytes.length,
          data: Utilities.base64Encode(bytes)
        });
      } catch (err) {
        console.error('Gagal membaca berkas Drive:', err);
        return jsonResponse({ success: false, message: 'Berkas tidak dapat dibuka. Mungkin sudah dihapus dari Google Drive.' });
      }
    }

    // 4. ADMIN UPDATE STATUS & VERIFIKASI BERKAS
    if (action === 'admin_update_pendaftar') {
      if (!verifyAdmin(ss, body.username, body.password)) {
        return jsonResponse({ success: false, message: 'Sesi Admin tidak valid.' });
      }
      const noReg = cleanStr(body.noPendaftaran);
      const status = cleanStr(body.status);
      if (!noReg || !status || ALLOWED_STATUS.indexOf(status) === -1) {
        return jsonResponse({ success: false, message: 'Data verifikasi tidak valid.' });
      }
      if (cleanStr(body.berkas).length > 500 || cleanStr(body.catatan).length > 1500) {
        return jsonResponse({ success: false, message: 'Data catatan/berkas terlalu panjang.' });
      }
      const sheet = ss.getSheetByName(SHEET_PENDAFTAR);
      const lastRow = sheet ? sheet.getLastRow() : 0;
      if (lastRow > 1) {
        const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues().flat().map(cleanStr);
        const idx = ids.indexOf(noReg);
        if (idx !== -1) {
          const targetRow = idx + 2;
          sheet.getRange(targetRow, 16).setValue(sheetSafeText(status, 50));
          sheet.getRange(targetRow, 17).setValue(sheetSafeText(body.berkas, 500));
          sheet.getRange(targetRow, 18).setValue(sheetSafeText(body.catatan, 1500));
          return jsonResponse({ success: true });
        }
      }
      return jsonResponse({ success: false, message: 'Data pendaftar tidak ditemukan.' });
    }

    // 5. ADMIN HAPUS PENDAFTAR
    if (action === 'admin_delete_pendaftar') {
      if (!verifyAdmin(ss, body.username, body.password)) {
        return jsonResponse({ success: false, message: 'Sesi Admin tidak valid.' });
      }
      const noReg = cleanStr(body.noPendaftaran);
      const sheet = ss.getSheetByName(SHEET_PENDAFTAR);
      const lastRow = sheet ? sheet.getLastRow() : 0;
      if (lastRow > 1) {
        const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues().flat().map(cleanStr);
        const idx = ids.indexOf(noReg);
        if (idx !== -1) {
          // Hapus juga file Drive terkait agar tidak menjadi sampah data pribadi.
          let berkasOnline = {};
          try {
            berkasOnline = parseBerkasOnline(sheet.getRange(idx + 2, 20).getValue());
          } catch (err) {
            berkasOnline = {};
          }
          sheet.deleteRow(idx + 2);
          trashBerkasOnline(berkasOnline);
          return jsonResponse({ success: true });
        }
      }
      return jsonResponse({ success: false, message: 'Data tidak ditemukan.' });
    }

    // 6. ADMIN SIMPAN PENGATURAN & KUOTA
    if (action === 'admin_save_settings') {
      if (!verifyAdmin(ss, body.username, body.password)) {
        return jsonResponse({ success: false, message: 'Sesi Admin tidak valid.' });
      }
      const sheetSet = ss.getSheetByName(SHEET_PENGATURAN);
      if (!sheetSet) {
        return jsonResponse({ success: false, message: 'Sheet Pengaturan tidak ditemukan.' });
      }

      const updates = (body.settings && typeof body.settings === 'object' && !Array.isArray(body.settings))
        ? body.settings : {};
      const lastSetRow = Math.max(1, sheetSet.getLastRow());
      const rows = sheetSet.getRange(1, 1, lastSetRow, 2).getValues();
      const rowByKey = {};
      rows.forEach((r, i) => {
        const key = cleanStr(r[0]);
        if (key) rowByKey[key] = i + 1;
      });

      for (const key of EDITABLE_SETTING_KEYS) {
        if (!Object.prototype.hasOwnProperty.call(updates, key)) continue;

        const rawValue = updates[key];
        const value = cleanStr(rawValue === null || rawValue === undefined ? '' : rawValue);

        if ((key === 'Admin_User' || key === 'Admin_Pass') && value === '') continue;
        if (key === 'Admin_User' && value.length < 4) {
          return jsonResponse({ success: false, message: 'Username minimal 4 karakter.' });
        }
        if (key === 'Admin_Pass' && value.length < 8) {
          return jsonResponse({ success: false, message: 'Password minimal 8 karakter.' });
        }
        if ((key === 'Dokumen_JSON' || key === 'FAQ_JSON') && value !== '') {
          try {
            const parsed = JSON.parse(value);
            if (!Array.isArray(parsed)) throw new Error('bukan array');
          } catch (err) {
            return jsonResponse({ success: false, message: 'Format data pengaturan tidak valid.' });
          }
        }
        if (value.length > 45000) {
          return jsonResponse({ success: false, message: 'Nilai pengaturan terlalu panjang.' });
        }

        const safeValue = sheetSafeText(value, 45000);
        const rowIndex = rowByKey[key];
        if (rowIndex) {
          sheetSet.getRange(rowIndex, 2).setValue(safeValue);
        } else {
          sheetSet.appendRow([key, safeValue]);
          rowByKey[key] = sheetSet.getLastRow();
        }
      }

      // Kompatibilitas lama: daftar kuota per kode jurusan
      if (Array.isArray(body.kuotaList)) {
        const sheetJur = ss.getSheetByName(SHEET_JURUSAN);
        if (sheetJur && sheetJur.getLastRow() > 1) {
          const jurRows = sheetJur.getRange(2, 1, sheetJur.getLastRow() - 1, 3).getValues();
          body.kuotaList.forEach(item => {
            if (!item) return;
            const kode = cleanStr(item.kode).toUpperCase();
            const kuota = Number(item.kuota);
            if (!Number.isFinite(kuota) || kuota < 0 || kuota > 500) return;
            for (let j = 0; j < jurRows.length; j++) {
              if (cleanStr(jurRows[j][0]).toUpperCase() === kode) {
                sheetJur.getRange(j + 2, 3).setValue(kuota);
              }
            }
          });
        }
      }

      return jsonResponse({ success: true });
    }

    // 7. ADMIN TAMBAH / EDIT JURUSAN
    if (action === 'admin_save_jurusan') {
      if (!verifyAdmin(ss, body.username, body.password)) {
        return jsonResponse({ success: false, message: 'Sesi Admin tidak valid.' });
      }
      const sheetJur = ss.getSheetByName(SHEET_JURUSAN);
      if (!sheetJur || sheetJur.getLastRow() < 1) {
        return jsonResponse({ success: false, message: 'Sheet Jurusan tidak ditemukan.' });
      }
      ensureJurusanFasilitasHeader(sheetJur);

      const kode = cleanStr(body.kode).toUpperCase();
      const oldKode = cleanStr(body.oldKode).toUpperCase();
      const nama = cleanStr(body.nama);
      const kuota = Number(body.kuota);
      const deskripsi = cleanStr(body.deskripsi);
      const prospek = cleanStr(body.prospek);
      const fasilitas = cleanStr(body.fasilitas);

      if (!/^[A-Z0-9]{2,10}$/.test(kode)) {
        return jsonResponse({ success: false, message: 'Kode jurusan harus 2–10 huruf/angka.' });
      }
      if (nama.length < 2 || nama.length > 120) {
        return jsonResponse({ success: false, message: 'Nama jurusan tidak valid.' });
      }
      if (!Number.isInteger(kuota) || kuota < 1 || kuota > 500) {
        return jsonResponse({ success: false, message: 'Kuota harus bilangan bulat 1–500.' });
      }
      if (!deskripsi || !prospek || !fasilitas) {
        return jsonResponse({ success: false, message: 'Deskripsi, prospek, dan fasilitas wajib diisi.' });
      }
      if (deskripsi.length > 500 || prospek.length > 500 || fasilitas.length > 500) {
        return jsonResponse({ success: false, message: 'Teks jurusan terlalu panjang.' });
      }

      const lastRow = sheetJur.getLastRow();
      const rows = lastRow > 1 ? sheetJur.getRange(2, 1, lastRow - 1, 6).getValues() : [];
      let targetIndex = -1;
      if (oldKode) {
        targetIndex = rows.findIndex(r => cleanStr(r[0]).toUpperCase() === oldKode);
        if (targetIndex === -1) {
          return jsonResponse({ success: false, message: 'Data jurusan yang akan diedit tidak ditemukan.' });
        }
      }

      for (let i = 0; i < rows.length; i++) {
        if (i === targetIndex) continue;
        const rowKode = cleanStr(rows[i][0]).toUpperCase();
        const rowNama = cleanStr(rows[i][1]);
        if (rowKode === kode) {
          return jsonResponse({ success: false, message: 'Kode jurusan sudah digunakan.' });
        }
        if (rowNama.toLowerCase() === nama.toLowerCase()) {
          return jsonResponse({ success: false, message: 'Nama jurusan sudah digunakan.' });
        }
      }

      const oldName = targetIndex !== -1 ? cleanStr(rows[targetIndex][1]) : '';
      const rowValues = [
        kode,
        sheetSafeText(nama, 120),
        kuota,
        sheetSafeText(deskripsi, 500),
        sheetSafeText(prospek, 500),
        sheetSafeText(fasilitas, 500)
      ];

      if (targetIndex !== -1) {
        sheetJur.getRange(targetIndex + 2, 1, 1, 6).setValues([rowValues]);
      } else {
        sheetJur.appendRow(rowValues);
      }

      // Jika nama jurusan berubah, perbarui referensi pada data pendaftar.
      if (targetIndex !== -1 && oldName && oldName !== nama) {
        const sheetP = ss.getSheetByName(SHEET_PENDAFTAR);
        if (sheetP && sheetP.getLastRow() > 1) {
          const range = sheetP.getRange(2, 11, sheetP.getLastRow() - 1, 2);
          const values = range.getValues();
          let changed = false;
          values.forEach(row => {
            if (cleanStr(row[0]) === oldName) { row[0] = nama; changed = true; }
            if (cleanStr(row[1]) === oldName) { row[1] = nama; changed = true; }
          });
          if (changed) range.setValues(values);
        }
      }

      return jsonResponse({
        success: true,
        jurusan: getJurusanWithCounts(ss)
      });
    }

    // 8. ADMIN HAPUS JURUSAN
    if (action === 'admin_delete_jurusan') {
      if (!verifyAdmin(ss, body.username, body.password)) {
        return jsonResponse({ success: false, message: 'Sesi Admin tidak valid.' });
      }
      const sheetJur = ss.getSheetByName(SHEET_JURUSAN);
      if (!sheetJur || sheetJur.getLastRow() <= 1) {
        return jsonResponse({ success: false, message: 'Sheet Jurusan tidak ditemukan.' });
      }
      const kode = cleanStr(body.kode).toUpperCase();
      const rows = sheetJur.getRange(2, 1, sheetJur.getLastRow() - 1, 2).getValues();
      const idx = rows.findIndex(r => cleanStr(r[0]).toUpperCase() === kode);
      if (idx === -1) {
        return jsonResponse({ success: false, message: 'Jurusan tidak ditemukan.' });
      }
      if (rows.length <= 2) {
        return jsonResponse({ success: false, message: 'Minimal harus tersedia 2 kompetensi keahlian.' });
      }

      const nama = cleanStr(rows[idx][1]);
      const sheetP = ss.getSheetByName(SHEET_PENDAFTAR);
      if (sheetP && sheetP.getLastRow() > 1) {
        const values = sheetP.getRange(2, 11, sheetP.getLastRow() - 1, 2).getValues();
        const dipakai = values.some(r => cleanStr(r[0]) === nama || cleanStr(r[1]) === nama);
        if (dipakai) {
          return jsonResponse({
            success: false,
            message: 'Jurusan masih dipilih oleh pendaftar sehingga tidak dapat dihapus.'
          });
        }
      }

      sheetJur.deleteRow(idx + 2);
      return jsonResponse({ success: true, jurusan: getJurusanWithCounts(ss) });
    }

    return jsonResponse({ success: false, message: 'Aksi tidak dikenali.' });
  } catch (err) {
    console.error(err);
    return jsonResponse({ success: false, message: 'Terjadi kesalahan server. Silakan coba lagi.' });
  } finally {
    lock.releaseLock();
  }
}
