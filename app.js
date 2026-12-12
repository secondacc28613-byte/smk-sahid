const API_URL = 'https://script.google.com/macros/s/AKfycbxjTIPO3J0_uk1h5ZgMWpcCukZAfk0mkHVlq3Vaqkq8tdACm_ecjG4zMbVKICv46idB/exec';

let appState = {
  settings: {},
  jurusan: [],
  adminAuth: null,
  adminPendaftar: []
};

// NAVIGASI TAB UTAMA
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
  });
});

// KOMUNIKASI API GOOGLE SHEETS (ANTI-CORS)
async function apiPost(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  return await res.json();
}

// MUAT DATA PUBLIK & KUOTA REAL-TIME
async function loadInitialData() {
  try {
    const res = await fetch(API_URL);
    const json = await res.json();
    if (!json.success) return;

    appState.settings = json.settings || {};
    appState.jurusan = json.jurusan || [];

    const s = appState.settings;
    document.getElementById('navSubtitle').innerText = 'SPMB Tahun Pelajaran ' + (s.Tahun_Pelajaran || '2027/2028');
    document.getElementById('heroStatus').innerText = 'SPMB TP ' + (s.Tahun_Pelajaran || '2027/2028') + ' • STATUS: ' + (s.Status_SPMB || 'DIBUKA');
    document.getElementById('heroAnnouncement').innerText = s.Pengumuman || '';
    document.getElementById('heroWave').innerText = 'Jadwal: ' + (s.Gelombang_Aktif || '-');
    document.getElementById('heroFee').innerText = 'Info: ' + (s.Info_Biaya || '-');
    if (s.WA_Panitia) {
      document.getElementById('waHelpLink').href = 'https://wa.me/' + s.WA_Panitia;
    }

    renderQuotaCards();
    populateJurusanSelects();
  } catch (err) {
    document.getElementById('heroAnnouncement').innerText = 'Gagal terhubung ke server. Pastikan API_URL di app.js sudah diisi dengan URL Web App Google Apps Script.';
  }
}

function renderQuotaCards() {
  const grid = document.getElementById('quotaGrid');
  grid.innerHTML = appState.jurusan.map(j => {
    const pct = j.kuota > 0 ? Math.min(100, Math.round((j.terisi / j.kuota) * 100)) : 0;
    return `
      <div class="quota-card">
        <h3>${j.nama}</h3>
        <p>${j.deskripsi}</p>
        <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
        <div class="quota-nums">
          <span>Terisi: ${j.terisi} / ${j.kuota} Kursi</span>
          <span>Sisa: ${j.sisa} Kursi</span>
        </div>
      </div>
    `;
  }).join('');
}

function populateJurusanSelects() {
  const opts = '<option value="">-- Pilih Kompetensi Keahlian --</option>' +
    appState.jurusan.map(j => `<option value="${j.nama}">${j.nama} (Sisa Kuota: ${j.sisa})</option>`).join('');
  document.getElementById('f_jurusan1').innerHTML = opts;
  document.getElementById('f_jurusan2').innerHTML = opts;

  const filterOpts = '<option value="">Semua Jurusan</option>' +
    appState.jurusan.map(j => `<option value="${j.nama}">${j.nama}</option>`).join('');
  document.getElementById('filterJurusan').innerHTML = filterOpts;
}

// AUTO-SAVE DRAF FORMULIR SEBELUM DIKIRIM
const DRAFT_FIELDS = ['f_nama','f_nisn','f_nik','f_jk','f_tempatLahir','f_tanggalLahir','f_asalSekolah','f_jalur','f_namaOrtu','f_noWa','f_alamat'];
DRAFT_FIELDS.forEach(id => {
  const el = document.getElementById(id);
  const saved = localStorage.getItem('draft_' + id);
  if (saved) el.value = saved;
  el.addEventListener('input', () => {
    localStorage.setItem('draft_' + id, el.value);
  });
});

function clearFormDraft() {
  DRAFT_FIELDS.forEach(id => {
    localStorage.removeItem('draft_' + id);
    document.getElementById(id).value = '';
  });
  document.getElementById('f_jurusan1').value = '';
  document.getElementById('f_jurusan2').value = '';
}

// KIRIM PENDAFTARAN KE GOOGLE SHEETS
document.getElementById('spmbForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const j1 = document.getElementById('f_jurusan1').value;
  const j2 = document.getElementById('f_jurusan2').value;
  const alertBox = document.getElementById('daftarAlert');

  if (j1 === j2) {
    alertBox.innerHTML = '<div class="alert alert-err">Pilihan Jurusan 1 dan Pilihan Jurusan 2 tidak boleh sama.</div>';
    return;
  }

  alertBox.innerHTML = '';
  const btn = document.getElementById('btnSubmitDaftar');
  btn.disabled = true;
  btn.innerText = 'Menyimpan Permanen ke Server...';

  try {
    const res = await apiPost({
      action: 'daftar',
      data: {
        nama: document.getElementById('f_nama').value,
        nisn: document.getElementById('f_nisn').value,
        nik: document.getElementById('f_nik').value,
        jk: document.getElementById('f_jk').value,
        tempatLahir: document.getElementById('f_tempatLahir').value,
        tanggalLahir: document.getElementById('f_tanggalLahir').value,
        asalSekolah: document.getElementById('f_asalSekolah').value,
        jalur: document.getElementById('f_jalur').value,
        jurusan1: j1,
        jurusan2: j2,
        namaOrtu: document.getElementById('f_namaOrtu').value,
        noWa: document.getElementById('f_noWa').value,
        alamat: document.getElementById('f_alamat').value
      }
    });

    if (!res.success) {
      alertBox.innerHTML = `<div class="alert alert-err">${res.message}</div>`;
    } else {
      clearFormDraft();
      document.getElementById('spmbForm').style.display = 'none';
      document.getElementById('hasilPendaftaran').innerHTML = renderKartuBukti(res.record);
      loadInitialData();
    }
  } catch (err) {
    alertBox.innerHTML = '<div class="alert alert-err">Koneksi ke server terganggu. Silakan coba beberapa saat lagi.</div>';
  } finally {
    btn.disabled = false;
    btn.innerText = 'Kirim Pendaftaran ke Server';
  }
});

// RENDER KARTU BUKTI PENDAFTARAN
function renderKartuBukti(r) {
  const statusCls = r.status.includes('Diterima') ? 'badge-Diterima' : (r.status.includes('Lengkap') ? 'badge-Lengkap' : '');
  return `
    <div class="kartu-bukti">
      <div class="kartu-header">
        <div>
          <strong style="color:#082b61;font-size:16px;">KARTU BUKTI PENDAFTARAN SPMB</strong>
          <div class="muted">SMK Sahid Jakarta • Tahun Pelajaran ${appState.settings.Tahun_Pelajaran || '2027/2028'}</div>
        </div>
        <div style="text-align:right;">
          <span class="muted">No. Pendaftaran</span><br>
          <strong style="font-size:18px;color:#082b61;">${r.noPendaftaran}</strong>
        </div>
      </div>
      <table class="kartu-table">
        <tr><td>Waktu Pendaftaran</td><td>${r.waktuDaftar} WIB</td></tr>
        <tr><td>Nama Lengkap</td><td><b>${r.nama}</b></td></tr>
        <tr><td>NISN / NIK</td><td>${r.nisn} / ${r.nik}</td></tr>
        <tr><td>Tempat, Tanggal Lahir</td><td>${r.tempatLahir}, ${r.tanggalLahir}</td></tr>
        <tr><td>Asal Sekolah</td><td>${r.asalSekolah}</td></tr>
        <tr><td>Jalur & Jurusan 1</td><td>${r.jalur} — <b>${r.jurusan1}</b></td></tr>
        <tr><td>Pilihan Jurusan 2</td><td>${r.jurusan2}</td></tr>
        <tr><td>Orang Tua / No. WA</td><td>${r.namaOrtu} (${r.noWa})</td></tr>
        <tr><td>Status Seleksi</td><td><span class="badge-status ${statusCls}">${r.status}</span></td></tr>
        <tr><td>Berkas Terverifikasi</td><td>${r.berkas || 'Belum diverifikasi fisik'}</td></tr>
        <tr><td>Catatan Panitia</td><td>${r.catatan || '-'}</td></tr>
      </table>
      <div class="form-actions no-print">
        <button class="btn btn-gold" onclick="window.print()">Cetak Kartu / Simpan PDF</button>
      </div>
    </div>
  `;
}

// CEK STATUS PENDAFTAR
async function cekStatus() {
  const kw = document.getElementById('inputCek').value.trim();
  if (!kw) return;
  const btn = document.getElementById('btnCekStatus');
  const box = document.getElementById('hasilCekStatus');
  btn.disabled = true;
  btn.innerText = 'Mencari di Server...';

  try {
    const res = await apiPost({ action: 'cek_status', keyword: kw });
    if (!res.found) {
      box.innerHTML = '<div class="alert alert-err">Data pendaftaran tidak ditemukan. Pastikan Nomor Pendaftaran atau NISN sudah benar.</div>';
    } else {
      box.innerHTML = renderKartuBukti(res.record);
    }
  } catch (err) {
    box.innerHTML = '<div class="alert alert-err">Gagal mengambil data dari server.</div>';
  } finally {
    btn.disabled = false;
    btn.innerText = 'Cari Data';
  }
}

// LOGIN ADMIN KE SERVER
document.getElementById('adminLoginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const user = document.getElementById('adm_user').value;
  const pass = document.getElementById('adm_pass').value;
  const btn = document.getElementById('btnAdminLogin');
  const alertBox = document.getElementById('adminLoginAlert');

  btn.disabled = true;
  btn.innerText = 'Memverifikasi Akun...';
  alertBox.innerHTML = '';

  try {
    const res = await apiPost({ action: 'admin_login', username: user, password: pass });
    if (!res.success) {
      alertBox.innerHTML = `<div class="alert alert-err">${res.message}</div>`;
    } else {
      appState.adminAuth = { username: user, password: pass };
      appState.adminPendaftar = res.pendaftar || [];
      appState.jurusan = res.jurusan || [];
      appState.settings = res.settings || {};

      document.getElementById('adminLoginBox').style.display = 'none';
      document.getElementById('adminDashboard').style.display = 'block';
      renderAdminDashboard();
    }
  } catch (err) {
    alertBox.innerHTML = '<div class="alert alert-err">Gagal terhubung ke server autentikasi.</div>';
  } finally {
    btn.disabled = false;
    btn.innerText = 'Masuk Dashboard Admin';
  }
});

async function refreshAdminData() {
  if (!appState.adminAuth) return;
  const res = await apiPost({
    action: 'admin_login',
    username: appState.adminAuth.username,
    password: appState.adminAuth.password
  });
  if (res.success) {
    appState.adminPendaftar = res.pendaftar || [];
    appState.jurusan = res.jurusan || [];
    appState.settings = res.settings || {};
    renderAdminDashboard();
    loadInitialData();
  }
}

function adminLogout() {
  appState.adminAuth = null;
  document.getElementById('adminDashboard').style.display = 'none';
  document.getElementById('adminLoginBox').style.display = 'block';
  document.getElementById('adm_pass').value = '';
}

function switchAdminSub(sub, el) {
  document.querySelectorAll('.sub-btn').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
  document.getElementById('adm-sub-pendaftar').style.display = sub === 'pendaftar' ? 'block' : 'none';
  document.getElementById('adm-sub-pengaturan').style.display = sub === 'pengaturan' ? 'block' : 'none';
}

function renderAdminDashboard() {
  const list = appState.adminPendaftar;
  const total = list.length;
  const diterima = list.filter(p => p.status === 'Diterima').length;
  const lengkap = list.filter(p => p.status === 'Berkas Lengkap').length;
  const menunggu = list.filter(p => p.status === 'Menunggu Verifikasi').length;

  document.getElementById('adminStats').innerHTML = `
    <div class="stat-card"><strong>${total}</strong><span>Total Pendaftar</span></div>
    <div class="stat-card"><strong>${menunggu}</strong><span>Menunggu Verifikasi</span></div>
    <div class="stat-card"><strong>${lengkap}</strong><span>Berkas Lengkap</span></div>
    <div class="stat-card"><strong>${diterima}</strong><span>Siswa Diterima</span></div>
  `;

  renderAdminTable();

  const s = appState.settings;
  document.getElementById('set_tahun').value = s.Tahun_Pelajaran || '';
  document.getElementById('set_status').value = s.Status_SPMB || 'DIBUKA';
  document.getElementById('set_gelombang').value = s.Gelombang_Aktif || '';
  document.getElementById('set_biaya').value = s.Info_Biaya || '';
  document.getElementById('set_wa').value = s.WA_Panitia || '';
  document.getElementById('set_pengumuman').value = s.Pengumuman || '';

  document.getElementById('adminKuotaInputs').innerHTML = appState.jurusan.map(j => `
    <div class="form-group">
      <label>Kuota ${j.nama} (Terisi: ${j.terisi})</label>
      <input type="number" class="kuota-input" data-kode="${j.kode}" value="${j.kuota}" min="1">
    </div>
  `).join('');
}

function renderAdminTable() {
  const q = document.getElementById('filterSearch').value.toLowerCase();
  const jur = document.getElementById('filterJurusan').value;
  const st = document.getElementById('filterStatus').value;

  const filtered = appState.adminPendaftar.filter(p => {
    const matchText = p.nama.toLowerCase().includes(q) || p.nisn.includes(q) || p.noPendaftaran.toLowerCase().includes(q);
    const matchJur = !jur || p.jurusan1 === jur;
    const matchSt = !st || p.status === st;
    return matchText && matchJur && matchSt;
  });

  const tbody = document.getElementById('adminTableBody');
  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">Tidak ada data pendaftar yang sesuai.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(p => `
    <tr>
      <td><b>${p.noPendaftaran}</b><br><span class="muted">${p.waktuDaftar}</span></td>
      <td><b>${p.nama}</b><br><span class="muted">NISN: ${p.nisn}</span></td>
      <td>${p.asalSekolah}</td>
      <td>${p.jurusan1}<br><span class="muted">Jalur: ${p.jalur}</span></td>
      <td><a href="https://wa.me/${p.noWa.replace(/^0/, '62')}" target="_blank">${p.noWa}</a></td>
      <td><span class="badge-status">${p.status}</span></td>
      <td><button class="btn btn-primary btn-sm" onclick="openVerifyModal('${p.noPendaftaran}')">Verifikasi</button></td>
    </tr>
  `).join('');
}

// MODAL VERIFIKASI PENDAFTAR
function openVerifyModal(noReg) {
  const p = appState.adminPendaftar.find(item => item.noPendaftaran === noReg);
  if (!p) return;

  document.getElementById('ver_noPendaftaran').value = p.noPendaftaran;
  document.getElementById('ver_status').value = p.status;
  document.getElementById('ver_catatan').value = p.catatan || '';

  document.getElementById('modalDetailInfo').innerHTML = `
    <b>${p.noPendaftaran} — ${p.nama}</b><br>
    NISN: ${p.nisn} | NIK: ${p.nik} | Asal Sekolah: ${p.asalSekolah}<br>
    Jurusan 1: <b>${p.jurusan1}</b> | Jurusan 2: ${p.jurusan2}<br>
    Orang Tua: ${p.namaOrtu} (${p.noWa}) | Alamat: ${p.alamat}
  `;

  const checkedList = (p.berkas || '').split(',').map(s => s.trim());
  document.querySelectorAll('input[name="berkas"]').forEach(cb => {
    cb.checked = checkedList.includes(cb.value);
  });

  document.getElementById('verifyModal').classList.add('open');
}

function closeModal() {
  document.getElementById('verifyModal').classList.remove('open');
}

document.getElementById('verifyForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('btnSaveVerify');
  btn.disabled = true;
  btn.innerText = 'Menyimpan...';

  const checked = Array.from(document.querySelectorAll('input[name="berkas"]:checked')).map(cb => cb.value).join(', ');

  const res = await apiPost({
    action: 'admin_update_pendaftar',
    username: appState.adminAuth.username,
    password: appState.adminAuth.password,
    noPendaftaran: document.getElementById('ver_noPendaftaran').value,
    status: document.getElementById('ver_status').value,
    berkas: checked,
    catatan: document.getElementById('ver_catatan').value
  });

  btn.disabled = false;
  btn.innerText = 'Simpan Verifikasi';

  if (res.success) {
    closeModal();
    refreshAdminData();
  } else {
    alert(res.message || 'Gagal menyimpan verifikasi.');
  }
});

async function deleteCurrentPendaftar() {
  const noReg = document.getElementById('ver_noPendaftaran').value;
  if (!confirm('Hapus permanen data pendaftar ' + noReg + ' dari Google Sheets?')) return;

  const res = await apiPost({
    action: 'admin_delete_pendaftar',
    username: appState.adminAuth.username,
    password: appState.adminAuth.password,
    noPendaftaran: noReg
  });

  if (res.success) {
    closeModal();
    refreshAdminData();
  }
}

// SIMPAN PENGATURAN & KUOTA ADMIN
document.getElementById('adminSettingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('btnSaveSettings');
  btn.disabled = true;
  btn.innerText = 'Menyimpan ke Google Sheets...';

  const newPass = document.getElementById('set_newpass').value.trim();
  const kuotaList = Array.from(document.querySelectorAll('.kuota-input')).map(inp => ({
    kode: inp.dataset.kode,
    kuota: inp.value
  }));

  const res = await apiPost({
    action: 'admin_save_settings',
    username: appState.adminAuth.username,
    password: appState.adminAuth.password,
    settings: {
      Tahun_Pelajaran: document.getElementById('set_tahun').value,
      Status_SPMB: document.getElementById('set_status').value,
      Gelombang_Aktif: document.getElementById('set_gelombang').value,
      Info_Biaya: document.getElementById('set_biaya').value,
      WA_Panitia: document.getElementById('set_wa').value,
      Pengumuman: document.getElementById('set_pengumuman').value,
      Admin_Pass: newPass
    },
    kuotaList: kuotaList
  });

  btn.disabled = false;
  btn.innerText = 'Simpan Semua Pengaturan ke Google Sheets';

  if (res.success) {
    if (newPass) {
      appState.adminAuth.password = newPass;
      document.getElementById('set_newpass').value = '';
    }
    alert('Pengaturan & Kuota berhasil diperbarui di Google Sheets!');
    refreshAdminData();
  } else {
    alert(res.message || 'Gagal menyimpan pengaturan.');
  }
});

// EXPORT CSV
function exportCSV() {
  const headers = ['No_Pendaftaran','Waktu_Daftar','Nama_Lengkap','NISN','NIK','Jenis_Kelamin','Tempat_Lahir','Tanggal_Lahir','Asal_Sekolah','Jalur','Jurusan_1','Jurusan_2','Nama_Ortu','No_WA','Alamat','Status','Berkas','Catatan'];
  const rows = appState.adminPendaftar.map(p => [
    p.noPendaftaran, p.waktuDaftar, p.nama, p.nisn, p.nik, p.jk, p.tempatLahir, p.tanggalLahir,
    p.asalSekolah, p.jalur, p.jurusan1, p.jurusan2, p.namaOrtu, p.noWa, p.alamat, p.status, p.berkas, p.catatan
  ].map(v => '"' + String(v || '').replace(/"/g, '""') + '"').join(','));

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'Rekap_SPMB_SMK_Sahid_Jakarta.csv';
  link.click();
}

// JALANKAN SAAT HALAMAN DIBUKA
loadInitialData();