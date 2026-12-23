/**
 * Uji logika backend Apps Script tanpa akun Google.
 * Jalankan: node apps-script/test/code.test.js
 *
 * File ini memakai spreadsheet tiruan (in-memory) dan menjalankan Code.gs
 * di dalam Node VM. Tidak ada koneksi ke Google.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

class FakeRange {
  constructor(sheet, row, col, numRows, numCols) {
    if (row < 1 || col < 1 || numRows < 1 || numCols < 1) {
      throw new Error('Invalid range ' + [row, col, numRows, numCols]);
    }
    this.sheet = sheet;
    this.row = row;
    this.col = col;
    this.numRows = numRows;
    this.numCols = numCols;
  }

  getValues() {
    const out = [];
    for (let r = 0; r < this.numRows; r++) {
      const arr = [];
      for (let c = 0; c < this.numCols; c++) {
        const sourceRow = this.sheet.data[this.row - 1 + r];
        const v = sourceRow ? sourceRow[this.col - 1 + c] : undefined;
        arr.push(v === undefined ? '' : v);
      }
      out.push(arr);
    }
    return out;
  }

  getValue() {
    return this.getValues()[0][0];
  }

  setValue(v) {
    this.sheet.ensure(this.row - 1, this.col - 1);
    this.sheet.data[this.row - 1][this.col - 1] = v;
  }

  setValues(vals) {
    for (let r = 0; r < this.numRows; r++) {
      for (let c = 0; c < this.numCols; c++) {
        this.sheet.ensure(this.row - 1 + r, this.col - 1 + c);
        this.sheet.data[this.row - 1 + r][this.col - 1 + c] = vals[r][c];
      }
    }
  }
}

class FakeSheet {
  constructor(name, data) {
    this.name = name;
    this.data = data;
  }

  ensure(row, col) {
    while (this.data.length <= row) this.data.push([]);
    while (this.data[row].length <= col) this.data[row].push('');
  }

  getLastRow() {
    return this.data.length;
  }

  getRange(row, col, numRows = 1, numCols = 1) {
    return new FakeRange(this, row, col, numRows, numCols);
  }

  appendRow(values) {
    this.data.push(values.slice());
  }

  deleteRow(row) {
    this.data.splice(row - 1, 1);
  }
}

const pendaftarHeader = [
  'No_Pendaftaran', 'Waktu_Daftar', 'Nama_Lengkap', 'NISN', 'NIK', 'Jenis_Kelamin',
  'Tempat_Lahir', 'Tanggal_Lahir', 'Asal_Sekolah', 'Jalur_Pendaftaran', 'Pilihan_Jurusan_1',
  'Pilihan_Jurusan_2', 'Nama_Ortu', 'No_WA', 'Alamat', 'Status_Seleksi', 'Checklist_Berkas', 'Catatan_Panitia'
];

const sheets = {
  Pendaftar: new FakeSheet('Pendaftar', [
    pendaftarHeader,
    ['SPMB27-0001', '23/12/2026 09:00', 'Alya Putri', '0012345678', '3171012345670001', 'Perempuan', 'Jakarta', '2012-01-01', 'SMPN 115', 'Jalur Reguler', 'Perhotelan', 'Kuliner (Tata Boga)', 'Ayah: Budi | Ibu: Siti', '081234567890', 'Jl. Contoh', 'Menunggu Verifikasi', '', 'Catatan awal'],
    ['SPMB27-0002', '23/12/2026 09:05', 'Bima Pratama', '0012345679', '3171012345670002', 'Laki-laki', 'Jakarta', '2012-02-02', 'SMPN 116', 'Jalur Reguler', 'Kuliner (Tata Boga)', 'Perhotelan', 'Ayah: Andi | Ibu: Rina', '081234567891', 'Jl. Contoh 2', 'Menunggu Verifikasi', '', 'Catatan awal']
  ]),
  Pengaturan: new FakeSheet('Pengaturan', [
    ['Key', 'Value'],
    ['Tahun_Pelajaran', '2027/2028'],
    ['Status_SPMB', 'DIBUKA'],
    ['Gelombang_Aktif', 'Gelombang 1 (1 Oktober 2026 – 31 Januari 2027)'],
    ['Info_Biaya', 'Gratis Biaya Formulir'],
    ['WA_Panitia', '6281299986768'],
    ['Pengumuman', 'Pengumuman awal'],
    ['Admin_User', 'admin'],
    ['Admin_Pass', 'password123']
  ]),
  Jurusan: new FakeSheet('Jurusan', [
    ['Kode', 'Nama', 'Kuota', 'Deskripsi', 'Prospek'],
    ['PHT', 'Perhotelan', 36, 'Deskripsi PHT', 'Prospek PHT'],
    ['KUL', 'Kuliner (Tata Boga)', 72, 'Deskripsi KUL', 'Prospek KUL'],
    ['ULW', 'Usaha Layanan Wisata', 36, 'Deskripsi ULW', 'Prospek ULW'],
    ['DKV', 'Desain Komunikasi Visual (DKV)', 36, 'Deskripsi DKV', 'Prospek DKV']
  ])
};

const ss = { getSheetByName: name => sheets[name] || null };
const cacheStore = new Map();
const cache = {
  get: k => (cacheStore.has(k) ? cacheStore.get(k) : null),
  put: (k, v) => cacheStore.set(k, String(v)),
  remove: k => cacheStore.delete(k)
};

const ctx = {
  console,
  assert,
  ss,
  SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss },
  ContentService: {
    createTextOutput: text => ({ content: text, setMimeType() { return this; } }),
    MimeType: { JSON: 'application/json' }
  },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  CacheService: { getScriptCache: () => cache },
  Utilities: { formatDate: () => '23/12/2026 09:00' }
};

vm.createContext(ctx);
const code = fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8');
vm.runInContext(code, ctx);

const tests = `
  const __results = [];
  function __check(name, fn) {
    try { fn(); __results.push('PASS ' + name); }
    catch (err) { __results.push('FAIL ' + name + ' :: ' + (err && err.message ? err.message : err)); }
  }
  function __post(body) {
    return JSON.parse(doPost({ postData: { contents: JSON.stringify(body) } }).content);
  }
  function __get() { return JSON.parse(doGet({}).content); }
  const AUTH = { username: 'admin', password: 'password123' };
  let r, list;

  __check('doGet hides credentials and returns 4 majors', () => {
    r = __get();
    assert.strictEqual(r.success, true);
    assert.strictEqual(r.settings.Admin_Pass, undefined);
    assert.strictEqual(r.settings.Admin_User, undefined);
    assert.strictEqual(r.jurusan.length, 4);
    assert.strictEqual(r.jurusan.find(j => j.kode === 'PHT').terisi, 1);
  });

  __check('cek_status rejects keyword-only request', () => {
    r = __post({ action: 'cek_status', keyword: 'SPMB27-0001' });
    assert.strictEqual(r.success, false);
  });

  __check('cek_status requires matching noPendaftaran + nisn', () => {
    r = __post({ action: 'cek_status', noPendaftaran: 'SPMB27-0001', nisn: '0012345678' });
    assert.strictEqual(r.found, true);
    assert.strictEqual(r.record.nama, 'Alya Putri');
    r = __post({ action: 'cek_status', noPendaftaran: 'SPMB27-0001', nisn: '9999999999' });
    assert.strictEqual(r.found, false);
  });

  const BASE = { nama: 'Budi Santoso', nisn: '0098765432', nik: '3171012345670003', jk: 'Laki-laki', tempatLahir: 'Jakarta', tanggalLahir: '2011-05-04', asalSekolah: 'SMP Test', jalur: 'Jalur Reguler', jurusan1: 'Perhotelan', jurusan2: 'Kuliner (Tata Boga)', namaOrtu: 'Ayah: X (Y)', noWa: '081234567890', alamat: 'Jl. Test', foto: 'data:image/jpeg;base64,AAAA' };

  __check('daftar rejects invalid NIK', () => {
    r = __post({ action: 'daftar', data: Object.assign({}, BASE, { nik: '123' }) });
    assert.strictEqual(r.success, false);
  });

  __check('daftar rejects unknown major', () => {
    r = __post({ action: 'daftar', data: Object.assign({}, BASE, { jurusan1: 'Jurusan Fiktif' }) });
    assert.strictEqual(r.success, false);
  });

  __check('daftar rejects invalid photo format', () => {
    r = __post({ action: 'daftar', data: Object.assign({}, BASE, { foto: 'data:text/html;base64,AAAA' }) });
    assert.strictEqual(r.success, false);
  });

  __check('daftar stores valid applicant incl. photo', () => {
    r = __post({ action: 'daftar', data: BASE });
    assert.strictEqual(r.success, true);
    assert.strictEqual(r.record.noPendaftaran, 'SPMB27-0003');
    assert.strictEqual(r.record.foto, BASE.foto);
    const sheet = ss.getSheetByName('Pendaftar');
    const last = sheet.data[sheet.data.length - 1];
    assert.strictEqual(last[18], BASE.foto);
    assert.strictEqual(sheet.data[0][18], 'Foto');
  });

  __check('daftar rejects duplicate NISN', () => {
    r = __post({ action: 'daftar', data: BASE });
    assert.strictEqual(r.success, false);
    assert.ok(r.message.includes('sudah terdaftar'));
  });

  __check('daftar protects formula injection', () => {
    r = __post({ action: 'daftar', data: Object.assign({}, BASE, { nisn: '0098765433', nama: '=IMPORTXML("x")' }) });
    assert.strictEqual(r.success, true);
    const sheet = ss.getSheetByName('Pendaftar');
    const row = sheet.data.find(x => x[3] === "'0098765433");
    assert.ok(row, 'row with NISN found');
    assert.ok(String(row[2]).startsWith("'="), 'name prefixed with apostrophe, got ' + row[2]);
    const normalized = __post({ action: 'cek_status', noPendaftaran: r.record.noPendaftaran, nisn: '0098765433' });
    assert.strictEqual(normalized.record.nama, '=IMPORTXML("x")');
  });

  __check('daftar respects closed registration', () => {
    const setSheet = ss.getSheetByName('Pengaturan');
    const row = setSheet.data.find(x => x[0] === 'Status_SPMB');
    row[1] = 'DITUTUP';
    r = __post({ action: 'daftar', data: Object.assign({}, BASE, { nisn: '0098765434' }) });
    assert.strictEqual(r.success, false);
    row[1] = 'DIBUKA';
  });

  __check('admin_login lockout after 5 failures', () => {
    for (let i = 0; i < 5; i++) {
      r = __post({ action: 'admin_login', username: 'admin', password: 'salah' });
      assert.strictEqual(r.success, false);
    }
    r = __post({ action: 'admin_login', username: 'admin', password: 'password123' });
    assert.strictEqual(r.success, false);
    assert.ok(r.message.includes('Terlalu banyak'));
    clearLoginGuard('admin');
    r = __post({ action: 'admin_login', username: 'admin', password: 'password123' });
    assert.strictEqual(r.success, true);
    assert.ok(Array.isArray(r.pendaftar));
    assert.strictEqual(r.settings.Admin_Pass, undefined);
  });

  __check('admin_save_settings upserts FAQ/docs/hero', () => {
    r = __post({ action: 'admin_save_settings', username: AUTH.username, password: AUTH.password, settings: { Hero_Title: 'Test Hero', FAQ_JSON: JSON.stringify([{ q: 'Q', a: 'A' }]), Dokumen_JSON: JSON.stringify(['Doc 1']) } });
    assert.strictEqual(r.success, true);
    const get = __get();
    assert.strictEqual(get.settings.Hero_Title, 'Test Hero');
    assert.deepStrictEqual(JSON.parse(get.settings.FAQ_JSON), [{ q: 'Q', a: 'A' }]);
    assert.strictEqual(get.settings.Admin_Pass, undefined);
    const setSheet = ss.getSheetByName('Pengaturan');
    assert.ok(setSheet.data.some(x => x[0] === 'Hero_Title'));
  });

  __check('admin_save_settings rejects invalid FAQ JSON', () => {
    r = __post({ action: 'admin_save_settings', username: AUTH.username, password: AUTH.password, settings: { FAQ_JSON: '{invalid' } });
    assert.strictEqual(r.success, false);
  });

  __check('admin credential update works', () => {
    r = __post({ action: 'admin_save_settings', username: AUTH.username, password: AUTH.password, settings: { Admin_User: 'admin', Admin_Pass: 'passwordBaru123' } });
    assert.strictEqual(r.success, true);
    assert.strictEqual(verifyAdmin(ss, 'admin', 'passwordBaru123'), true);
    r = __post({ action: 'admin_save_settings', username: 'admin', password: 'passwordBaru123', settings: { Admin_Pass: 'password123' } });
    assert.strictEqual(r.success, true);
  });

  __check('admin kuotaList legacy updates quota', () => {
    r = __post({ action: 'admin_save_settings', username: AUTH.username, password: AUTH.password, settings: {}, kuotaList: [{ kode: 'PHT', kuota: 50 }] });
    assert.strictEqual(r.success, true);
    assert.strictEqual(__get().jurusan.find(j => j.kode === 'PHT').kuota, 50);
    __post({ action: 'admin_save_settings', username: AUTH.username, password: AUTH.password, settings: {}, kuotaList: [{ kode: 'PHT', kuota: 36 }] });
  });

  __check('admin_save_jurusan adds major with facilities', () => {
    r = __post({ action: 'admin_save_jurusan', username: AUTH.username, password: AUTH.password, oldKode: '', kode: 'TST', nama: 'Jurusan Test', kuota: 10, deskripsi: 'Desc', prospek: 'Prospek', fasilitas: 'Lab Test' });
    assert.strictEqual(r.success, true);
    const j = __get().jurusan.find(x => x.kode === 'TST');
    assert.ok(j);
    assert.strictEqual(j.fasilitas, 'Lab Test');
    assert.strictEqual(ss.getSheetByName('Jurusan').data[0][5], 'Fasilitas');
  });

  __check('admin_save_jurusan rejects duplicate code', () => {
    r = __post({ action: 'admin_save_jurusan', username: AUTH.username, password: AUTH.password, oldKode: '', kode: 'PHT', nama: 'Nama Baru', kuota: 10, deskripsi: 'D', prospek: 'P', fasilitas: 'F' });
    assert.strictEqual(r.success, false);
  });

  __check('admin_save_jurusan rename updates applicant references', () => {
    r = __post({ action: 'admin_save_jurusan', username: AUTH.username, password: AUTH.password, oldKode: 'PHT', kode: 'PHT', nama: 'Perhotelan Baru', kuota: 36, deskripsi: 'D', prospek: 'P', fasilitas: 'F' });
    assert.strictEqual(r.success, true);
    list = getAllPendaftar(ss);
    assert.ok(list.filter(x => x.jurusan1 === 'Perhotelan').length === 0);
    assert.ok(list.some(x => x.jurusan1 === 'Perhotelan Baru'));
  });

  __check('admin_delete_jurusan blocks referenced major and deletes unused one', () => {
    r = __post({ action: 'admin_delete_jurusan', username: AUTH.username, password: AUTH.password, kode: 'PHT' });
    assert.strictEqual(r.success, false);
    r = __post({ action: 'admin_delete_jurusan', username: AUTH.username, password: AUTH.password, kode: 'TST' });
    assert.strictEqual(r.success, true);
    assert.ok(!__get().jurusan.some(x => x.kode === 'TST'));
  });

  __check('admin_update_pendaftar validates status and updates', () => {
    r = __post({ action: 'admin_update_pendaftar', username: AUTH.username, password: AUTH.password, noPendaftaran: 'SPMB27-0001', status: 'Status Ngawur', berkas: '', catatan: '' });
    assert.strictEqual(r.success, false);
    r = __post({ action: 'admin_update_pendaftar', username: AUTH.username, password: AUTH.password, noPendaftaran: 'SPMB27-0001', status: 'Berkas Lengkap', berkas: 'Akta Kelahiran', catatan: 'Lengkap' });
    assert.strictEqual(r.success, true);
    list = getAllPendaftar(ss);
    assert.strictEqual(list.find(x => x.noPendaftaran === 'SPMB27-0001').status, 'Berkas Lengkap');
  });

  __check('admin_delete_pendaftar deletes row', () => {
    const before = getAllPendaftar(ss).length;
    r = __post({ action: 'admin_delete_pendaftar', username: AUTH.username, password: AUTH.password, noPendaftaran: 'SPMB27-0004' });
    assert.strictEqual(r.success, true);
    assert.strictEqual(getAllPendaftar(ss).length, before - 1);
  });

  __check('admin actions reject wrong credentials', () => {
    r = __post({ action: 'admin_delete_pendaftar', username: 'admin', password: 'wrong-password', noPendaftaran: 'SPMB27-0001' });
    assert.strictEqual(r.success, false);
  });

  console.log(__results.join('\\n'));
  const failed = __results.filter(x => x.startsWith('FAIL'));
  console.log('SUMMARY', __results.length - failed.length, 'passed,', failed.length, 'failed');
  if (failed.length > 0) throw new Error('Some tests failed');
`;

vm.runInContext(tests, ctx);
