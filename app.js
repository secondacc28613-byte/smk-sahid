// =========================================================================
// PORTAL SPMB ONLINE — SMK SAHID JAKARTA (TAHUN PELAJARAN 2027/2028)
// Terintegrasi Real-Time dengan Google Sheets via Google Apps Script Web App
// =========================================================================

const API_URL = 'https://script.google.com/macros/s/AKfycbxjTIPO3J0_uk1h5ZgMWpcCukZAfk0mkHVlq3Vaqkq8tdACm_ecjG4zMbVKICv46idB/exec';

// ---------------------------------------------------------
// 1. STORAGE KEYS & DEFAULT FALLBACK DATA
// ---------------------------------------------------------
const STORAGE_KEYS = {
  SETTINGS: 'spmb_sahid_2027_settings',
  MAJORS: 'spmb_sahid_2027_majors',
  DRAFT: 'spmb_sahid_2027_draft',
  LOGIN_GUARD: 'spmb_sahid_2027_login_guard'
};

const ADMIN_IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 menit idle auto-logout
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // Kunci 5 menit setelah 5x gagal

// Sesi admin disimpan HANYA di memori (hilang otomatis saat halaman di-refresh)
let adminSessionAuth = null;
let adminIdleTimer = null;
let lastActivityTouch = 0;

const DEFAULT_SETTINGS = {
  tahunPelajaran: '2027/2028',
  isOpen: true,
  waPanitia: '6281234567890',
  heroTitle: 'Wujudkan Karier Profesional di Industri Pariwisata, Kuliner & Ekonomi Kreatif',
  heroSubtitle: 'Bergabunglah bersama SMK Sahid Jakarta, sekolah menengah kejuruan unggulan dengan kurikulum berbasis industri perhotelan, boga, wisata, dan desain kreatif.',
  waves: [
    {
      name: 'Gelombang 1 (Early Bird)',
      period: '1 Oktober 2026 – 31 Januari 2027',
      promo: 'Gratis Biaya Formulir + Potongan Dana Pengembangan 50%',
      active: true
    },
    {
      name: 'Gelombang 2 (Reguler I)',
      period: '1 Februari 2027 – 30 April 2027',
      promo: 'Potongan Dana Pengembangan 25% + Gratis Seragam Praktik',
      active: false
    },
    {
      name: 'Gelombang 3 (Reguler II)',
      period: '1 Mei 2027 – 15 Juli 2027',
      promo: 'Pendaftaran Reguler (Selama Kuota Kursi Masih Tersedia)',
      active: false
    }
  ],
  documents: [
    'Cetak Kartu Bukti Pendaftaran Online (ber-QR Code)',
    'Fotokopi Akta Kelahiran (2 lembar)',
    'Fotokopi Kartu Keluarga / KK (2 lembar)',
    'Fotokopi Rapor SMP/MTs Semester 1–5 yang dilegalisir (1 rangkap)',
    'Pas foto berwarna ukuran 3x4 latar belakang merah (3 lembar)',
    'Surat Keterangan Lulus (SKL) / Ijazah SMP atau Surat Pindah/Mutasi (jika jalur mutasi)'
  ],
  faqs: [
    {
      q: 'Kapan pendaftaran SPMB SMK Sahid Jakarta Tahun Pelajaran 2027/2028 dibuka?',
      a: 'Pendaftaran dibuka mulai 1 Oktober 2026 melalui Gelombang 1 (Early Bird) hingga 15 Juli 2027 (Gelombang 3), atau ditutup lebih awal apabila kuota kursi tiap kompetensi keahlian telah terpenuhi.'
    },
    {
      q: 'Apakah lulusan SMK Sahid Jakarta disalurkan bekerja atau bisa melanjutkan kuliah?',
      a: 'Ya. SMK Sahid Jakarta memiliki Bursa Kerja Khusus (BKK) yang bermitra dengan jaringan Sahid Hotels & Resorts serta ratusan industri pariwisata, kuliner, dan kreatif. Lulusan juga memiliki jalur khusus untuk melanjutkan kuliah ke Universitas Sahid Jakarta.'
    },
    {
      q: 'Bagaimana cara mencetak ulang Kartu Bukti Pendaftaran jika lupa menyimpan?',
      a: 'Silakan buka menu "Cek Status Pendaftar", masukkan Nomor Pendaftaran (SPMB27-XXXX) dan NISN 10 digit Anda, lalu klik tombol "Cetak / Simpan PDF".'
    },
    {
      q: 'Apakah calon murid boleh memilih dua kompetensi keahlian?',
      a: 'Ya, setiap calon murid wajib memilih Kompetensi Keahlian 1 (utama) dan Kompetensi Keahlian 2 (cadangan) yang berbeda sebagai bahan pertimbangan saat tes pemetaan minat bakat.'
    }
  ]
};

const DEFAULT_MAJORS = [
  {
    id: 'maj-pht',
    code: 'PHT',
    name: 'Perhotelan',
    quota: 36,
    serverTerisi: 0,
    icon: 'fa-hotel',
    desc: 'Mempelajari operasional perhotelan berstandar internasional meliputi Front Office, Housekeeping, Laundry, Food & Beverage Service, serta pelayanan prima (hospitality excellence).',
    facilities: 'Mock-up Kamar Hotel Bintang 4, Front Desk Simulator, Lab Housekeeping & Laundry.',
    careers: 'Front Desk Agent, Guest Relations Officer, Housekeeping Supervisor, Staf Kapal Pesiar (Cruise Line).'
  },
  {
    id: 'maj-kul',
    code: 'KUL',
    name: 'Kuliner (Tata Boga)',
    quota: 72,
    serverTerisi: 0,
    icon: 'fa-utensils',
    desc: 'Membekali peserta didik dengan teknik pengolahan masakan Nusantara, Kontinental, Oriental, seni Pastry & Bakery, serta manajemen dapur profesional.',
    facilities: 'Main Kitchen Standar Industri, Pastry & Bakery Lab, Training Restaurant.',
    careers: 'Commis Chef, Pastry & Baker, Barista, Food Stylist, Pengusaha Kuliner & Katering.'
  },
  {
    id: 'maj-ulw',
    code: 'ULW',
    name: 'Usaha Layanan Wisata',
    quota: 36,
    serverTerisi: 0,
    icon: 'fa-plane-departure',
    desc: 'Fokus pada perencanaan paket perjalanan wisata domestik & mancanegara, reservasi tiket penerbangan (ticketing), pemanduan wisata (tour guiding), dan pengelolaan MICE.',
    facilities: 'Lab Simulasi Travel Bureau, Sistem Reservasi Tiket Terkomputerisasi, Ruang Praktik MICE.',
    careers: 'Tour Planner, Ticketing & Reservation Staff, Tour Leader/Guide, Event Organizer, Staf Maskapai.'
  },
  {
    id: 'maj-dkv',
    code: 'DKV',
    name: 'Desain Komunikasi Visual (DKV)',
    quota: 36,
    serverTerisi: 0,
    icon: 'fa-pen-nib',
    desc: 'Mengembangkan kreativitas di bidang desain grafis, fotografi komersial, videografi, ilustrasi digital, branding, dan produksi konten media sosial.',
    facilities: 'Lab Komputer Grafis Spesifikasi Tinggi, Studio Fotografi & Videografi, Perangkat Audio-Visual.',
    careers: 'Graphic Designer, UI/UX Junior Designer, Content Creator, Photographer/Videographer.'
  }
];

// ---------------------------------------------------------
// 2. STATE MANAGEMENT & GOOGLE SHEETS API CLIENT
// ---------------------------------------------------------
let appState = {
  settings: null,
  majors: [],
  applicants: [],
  currentStep: 1,
  uploadedPhotoDataUrl: '',
  activeApplicantForPrint: null,
  serverConnected: false,
  adminLoadedFromServer: false
};

async function apiGet() {
  const sep = API_URL.includes('?') ? '&' : '?';
  const res = await fetch(`${API_URL}${sep}_t=${Date.now()}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

async function apiPost(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

function guessMajorIcon(code, name) {
  const key = `${code || ''} ${name || ''}`.toLowerCase();
  if (key.includes('hotel') || key.includes('pht') || key.includes('htl')) return 'fa-hotel';
  if (key.includes('kuliner') || key.includes('boga') || key.includes('kul') || key.includes('klr')) return 'fa-utensils';
  if (key.includes('wisata') || key.includes('ulw') || key.includes('ulp')) return 'fa-plane-departure';
  if (key.includes('desain') || key.includes('dkv')) return 'fa-pen-nib';
  if (key.includes('komputer') || key.includes('tkj') || key.includes('rpl')) return 'fa-laptop-code';
  return 'fa-briefcase';
}

function guessMajorFacilities(code, name) {
  const key = `${code || ''} ${name || ''}`.toLowerCase();
  if (key.includes('hotel') || key.includes('pht')) return 'Mock-up Kamar Hotel Bintang 4, Front Desk Simulator, Lab Housekeeping & Laundry.';
  if (key.includes('kuliner') || key.includes('boga') || key.includes('kul')) return 'Main Kitchen Standar Industri, Pastry & Bakery Lab, Training Restaurant.';
  if (key.includes('wisata') || key.includes('ulw')) return 'Lab Simulasi Travel Bureau, Sistem Reservasi Tiket Terkomputerisasi, Ruang Praktik MICE.';
  if (key.includes('desain') || key.includes('dkv')) return 'Lab Komputer Grafis Spesifikasi Tinggi, Studio Fotografi & Videografi, Perangkat Audio-Visual.';
  return 'Laboratorium Praktik Standar Industri & Ruang Simulasi Kerja.';
}

/**
 * Menormalkan baris data pendaftar dari Google Sheets agar cocok
 * dengan seluruh komponen tampilan (Kartu Bukti & Tabel Verifikasi Admin).
 */
function normalizeServerRecord(r) {
  if (!r) return null;

  // Parse informasi tambahan dari kolom asalSekolah jika tersimpan dalam format terstruktur
  let asalSekolah = String(r.asalSekolah || '').trim();
  let statusSekolah = r.statusSekolah || 'Negeri';
  let tahunLulus = r.tahunLulus || '2027';
  let nilaiRapor = r.nilaiRapor || '-';
  const sekolahMatch = asalSekolah.match(/^(.*?)\s*\((Negeri|Swasta),\s*Lulus\s*(\d{4}),\s*Rapor:\s*([^)]+)\)$/i);
  if (sekolahMatch) {
    asalSekolah = sekolahMatch[1].trim();
    statusSekolah = sekolahMatch[2];
    tahunLulus = sekolahMatch[3];
    nilaiRapor = sekolahMatch[4].trim();
  }

  // Parse namaAyah & namaIbu dari kolom namaOrtu
  let namaOrtuRaw = String(r.namaOrtu || '').trim();
  let namaAyah = r.namaAyah || namaOrtuRaw || '-';
  let pekerjaanAyah = r.pekerjaanAyah || '-';
  let namaIbu = r.namaIbu || '-';
  let pekerjaanIbu = r.pekerjaanIbu || '-';
  const ortuMatch = namaOrtuRaw.match(/^Ayah:\s*(.*?)\s*(?:\(([^)]*)\))?\s*\|\s*Ibu:\s*(.*?)\s*(?:\(([^)]*)\))?$/i);
  if (ortuMatch) {
    namaAyah = ortuMatch[1].trim() || '-';
    pekerjaanAyah = (ortuMatch[2] || '-').trim();
    namaIbu = ortuMatch[3].trim() || '-';
    pekerjaanIbu = (ortuMatch[4] || '-').trim();
  }

  // Parse agama, waOrtu, email dari kolom alamat jika disisipkan saat daftar
  let alamatRaw = String(r.alamat || '').trim();
  let alamat = alamatRaw;
  let agama = r.agama || 'Islam';
  let waOrtu = r.waOrtu || r.noWa || '-';
  let email = r.email || '-';
  const alamatMetaMatch = alamatRaw.match(/^(.*?)\s*•\s*Agama:\s*([^|]+)\|\s*WA Ortu:\s*([^|]+)\|\s*Email:\s*(.+)$/i);
  if (alamatMetaMatch) {
    alamat = alamatMetaMatch[1].trim();
    agama = alamatMetaMatch[2].trim();
    waOrtu = alamatMetaMatch[3].trim();
    email = alamatMetaMatch[4].trim();
  }

  // Parse checklist 5 berkas dari kolom berkas (string dipisahkan koma)
  const berkasStr = String(r.berkas || '');
  const docsChecklist = r.docsChecklist || {
    akta: /akta/i.test(berkasStr),
    kk: /kartu keluarga|\bkk\b/i.test(berkasStr),
    rapor: /rapor/i.test(berkasStr),
    foto: /foto/i.test(berkasStr),
    skl: /skl|ijazah/i.test(berkasStr)
  };

  // Parse jadwalWawancara dan catatanPanitia dari kolom catatan
  const catatanRaw = String(r.catatan || r.catatanPanitia || '').trim();
  let jadwalWawancara = r.jadwalWawancara || '';
  let catatanPanitia = catatanRaw;
  const jadwalMatch = catatanRaw.match(/^\[Jadwal:\s*([^\]]+)\]\s*(.*)$/i);
  if (jadwalMatch) {
    jadwalWawancara = jadwalMatch[1].trim();
    catatanPanitia = jadwalMatch[2].trim();
  } else if (!jadwalWawancara) {
    if (r.status === 'Diterima') {
      jadwalWawancara = 'Selesai (Lulus Seleksi)';
    } else {
      jadwalWawancara = 'Menunggu penjadwalan panitia';
    }
  }

  return {
    noPendaftaran: String(r.noPendaftaran || '').trim(),
    tanggalDaftar: String(r.waktuDaftar || r.tanggalDaftar || '').trim(),
    timestamp: r.timestamp || r.waktuDaftar || '',
    nama: String(r.nama || '').trim(),
    nisn: String(r.nisn || '').replace(/^'/, '').trim(),
    nik: String(r.nik || '').replace(/^'/, '').trim(),
    jenisKelamin: String(r.jk || r.jenisKelamin || '').trim(),
    tempatLahir: String(r.tempatLahir || '').trim(),
    tanggalLahir: String(r.tanggalLahir || '').trim(),
    agama,
    waSiswa: String(r.noWa || r.waSiswa || '').replace(/^'/, '').trim(),
    waOrtu: String(waOrtu).replace(/^'/, '').trim(),
    email,
    asalSekolah,
    npsn: r.npsn || '-',
    statusSekolah,
    tahunLulus,
    nilaiRapor,
    jalur: String(r.jalur || 'Jalur Reguler').trim(),
    metode: String(r.metode || '').trim(),
    foto: String(r.foto || '').trim(),
    jurusan1: String(r.jurusan1 || '').trim(),
    jurusan2: String(r.jurusan2 || '').trim(),
    namaAyah,
    pekerjaanAyah,
    namaIbu,
    pekerjaanIbu,
    alamat,
    status: String(r.status || 'Menunggu Verifikasi').trim(),
    berkas: berkasStr,
    docsChecklist,
    jadwalWawancara,
    catatanPanitia
  };
}

function loadAppState() {
  try {
    // Bersihkan sisa kredensial/sesi/cache sensitif dari versi lama
    localStorage.removeItem('spmb_sahid_2027_admin_cred');
    localStorage.removeItem('spmb_sahid_2027_applicants');
    sessionStorage.removeItem('spmb_sahid_2027_admin_session');

    const rawSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    appState.settings = rawSettings ? JSON.parse(rawSettings) : JSON.parse(JSON.stringify(DEFAULT_SETTINGS));

    const rawMajors = localStorage.getItem(STORAGE_KEYS.MAJORS);
    appState.majors = rawMajors ? JSON.parse(rawMajors) : JSON.parse(JSON.stringify(DEFAULT_MAJORS));

    appState.applicants = [];
  } catch (err) {
    console.error('Gagal memuat cache lokal:', err);
    appState.settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    appState.majors = JSON.parse(JSON.stringify(DEFAULT_MAJORS));
    appState.applicants = [];
  }
}

function saveStateToStorage() {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(appState.settings));
    localStorage.setItem(STORAGE_KEYS.MAJORS, JSON.stringify(appState.majors));
  } catch (e) {
    console.warn('Gagal menyimpan cache lokal:', e);
  }
}

function applyServerSettingsAndMajors(serverSettings, serverJurusan) {
  if (serverSettings && typeof serverSettings === 'object') {
    const s = appState.settings;
    if (serverSettings.Tahun_Pelajaran) s.tahunPelajaran = serverSettings.Tahun_Pelajaran;
    if (serverSettings.Status_SPMB) {
      s.isOpen = String(serverSettings.Status_SPMB).toUpperCase() !== 'DITUTUP';
    }
    if (serverSettings.WA_Panitia) s.waPanitia = serverSettings.WA_Panitia;
    if (serverSettings.Pengumuman) s.heroSubtitle = serverSettings.Pengumuman;
    if (serverSettings.Hero_Title) s.heroTitle = serverSettings.Hero_Title;

    if (serverSettings.Dokumen_JSON) {
      try {
        const docs = JSON.parse(serverSettings.Dokumen_JSON);
        if (Array.isArray(docs)) {
          s.documents = docs.map(d => String(d || '').trim()).filter(Boolean);
        }
      } catch (e) {
        console.warn('Dokumen_JSON tidak valid:', e);
      }
    }

    if (serverSettings.FAQ_JSON) {
      try {
        const faqs = JSON.parse(serverSettings.FAQ_JSON);
        if (Array.isArray(faqs)) {
          s.faqs = faqs
            .filter(f => f && typeof f === 'object')
            .map(f => ({ q: String(f.q || '').trim(), a: String(f.a || '').trim() }))
            .filter(f => f.q && f.a);
        }
      } catch (e) {
        console.warn('FAQ_JSON tidak valid:', e);
      }
    }

    if (serverSettings.Gelombang_Aktif || serverSettings.Info_Biaya) {
      const activeIdx = s.waves.findIndex(w => w.active);
      const targetIdx = activeIdx >= 0 ? activeIdx : 0;
      if (s.waves[targetIdx]) {
        if (serverSettings.Gelombang_Aktif) {
          const waveStr = String(serverSettings.Gelombang_Aktif);
          const m = waveStr.match(/^(.*?)\s*\(([^)]+)\)$/);
          if (m) {
            s.waves[targetIdx].name = m[1].trim();
            s.waves[targetIdx].period = m[2].trim();
          } else {
            s.waves[targetIdx].period = waveStr;
          }
        }
        if (serverSettings.Info_Biaya) {
          s.waves[targetIdx].promo = serverSettings.Info_Biaya;
        }
      }
    }
  }

  if (Array.isArray(serverJurusan) && serverJurusan.length > 0) {
    const existingByCode = {};
    const existingByName = {};
    appState.majors.forEach(m => {
      if (m.code) existingByCode[m.code.toUpperCase()] = m;
      if (m.name) existingByName[m.name.toLowerCase()] = m;
    });

    appState.majors = serverJurusan.map((j, idx) => {
      const code = String(j.kode || `JUR${idx + 1}`).toUpperCase();
      const name = String(j.nama || '').trim();
      const prev = existingByCode[code] || existingByName[name.toLowerCase()] || {};
      return {
        id: prev.id || `maj-${code.toLowerCase()}`,
        code: code,
        name: name,
        quota: Number(j.kuota) || prev.quota || 36,
        serverTerisi: Number(j.terisi) || 0,
        icon: prev.icon || guessMajorIcon(code, name),
        desc: j.deskripsi || prev.desc || 'Program keahlian unggulan SMK Sahid Jakarta berbasis industri.',
        facilities: j.fasilitas || prev.facilities || guessMajorFacilities(code, name),
        careers: j.prospek || prev.careers || 'Profesional Industri Pariwisata, Kuliner, dan Ekonomi Kreatif.'
      };
    });
  }
}

async function syncWithGoogleSheets(silent = true) {
  try {
    const json = await apiGet();
    if (!json || !json.success) {
      throw new Error(json?.message || 'Respons server tidak valid');
    }
    appState.serverConnected = true;
    applyServerSettingsAndMajors(json.settings, json.jurusan);
    saveStateToStorage();
    renderAllPublicViews();
    if (!silent) {
      showToast('Data kuota & pengaturan berhasil disinkronkan dari Google Sheets.', 'success');
    }
  } catch (err) {
    appState.serverConnected = false;
    console.warn('Mode fallback lokal aktif (gagal terhubung ke Google Sheets):', err);
    if (!silent) {
      showToast('Gagal terhubung ke server Google Sheets. Menampilkan data cache lokal.', 'error');
    }
  }
}

// ---------------------------------------------------------
// 3. UI UTILITIES (TOAST, CONFIRM, MODAL)
// ---------------------------------------------------------
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  const styles = {
    success: 'bg-emerald-600 text-white border-emerald-500',
    error: 'bg-rose-600 text-white border-rose-500',
    info: 'bg-sahid-navy text-white border-sahid-gold'
  };
  const icons = {
    success: 'fa-circle-check',
    error: 'fa-circle-exclamation',
    info: 'fa-circle-info'
  };

  toast.className = `pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl border text-xs sm:text-sm font-semibold transition-all duration-300 transform translate-y-2 opacity-0 ${styles[type] || styles.info}`;
  toast.innerHTML = `<i class="fa-solid ${icons[type] || icons.info} text-base shrink-0"></i><span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.remove('translate-y-2', 'opacity-0');
  });

  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => toast.remove(), 300);
  }, 3800);
}

function showConfirm(title, message, onConfirm) {
  const modal = document.getElementById('confirm-modal');
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-message').textContent = message;
  modal.classList.remove('hidden');
  modal.classList.add('flex');

  const cancelBtn = document.getElementById('confirm-cancel-btn');
  const okBtn = document.getElementById('confirm-ok-btn');

  const cleanup = () => {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  };

  cancelBtn.onclick = cleanup;
  okBtn.onclick = () => {
    cleanup();
    onConfirm();
  };
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) {
    el.classList.remove('hidden');
    el.classList.add('flex');
  }
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) {
    el.classList.add('hidden');
    el.classList.remove('flex');
  }
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ---------------------------------------------------------
// 4. NAVIGATION & RENDER PUBLIC VIEWS
// ---------------------------------------------------------
function navigateTo(viewName) {
  if (viewName === 'admin' && !isAdminLoggedIn()) {
    openModal('admin-login-modal');
    return;
  }

  document.querySelectorAll('.view-section').forEach(sec => sec.classList.add('hidden'));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.remove('hidden');

  const isAdminView = viewName === 'admin';
  const pubHeader = document.getElementById('public-header');
  const pubFooter = document.getElementById('public-footer');
  if (pubHeader) pubHeader.classList.toggle('hidden', isAdminView);
  if (pubFooter) pubFooter.classList.toggle('hidden', isAdminView);
  if (isAdminView) toggleMobileMenu(false);

  document.querySelectorAll('.nav-link').forEach(btn => {
    if (btn.dataset.nav === viewName) {
      btn.classList.add('bg-white/15', 'text-sahid-goldLight', 'font-bold');
      btn.classList.remove('text-blue-100');
    } else {
      btn.classList.remove('bg-white/15', 'text-sahid-goldLight', 'font-bold');
      btn.classList.add('text-blue-100', 'hover:bg-white/10');
    }
  });

  document.querySelectorAll('.nav-link-mobile').forEach(btn => {
    if (btn.dataset.nav === viewName) {
      btn.classList.add('bg-white/15', 'text-sahid-goldLight', 'font-bold');
    } else {
      btn.classList.remove('bg-white/15', 'text-sahid-goldLight', 'font-bold');
    }
  });

  if (viewName === 'admin') {
    renderAdminDashboard();
  } else if (viewName === 'daftar') {
    checkRegistrationOpenState();
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toggleMobileMenu(forceState) {
  const menu = document.getElementById('mobile-menu');
  if (typeof forceState === 'boolean') {
    menu.classList.toggle('hidden', !forceState);
  } else {
    menu.classList.toggle('hidden');
  }
}

function getMajorCount(majorName) {
  if (appState.adminLoadedFromServer) {
    return appState.applicants.filter(a => a.jurusan1 === majorName).length;
  }
  const majorObj = appState.majors.find(m => m.name === majorName);
  if (majorObj && typeof majorObj.serverTerisi === 'number') {
    return majorObj.serverTerisi;
  }
  return appState.applicants.filter(a => a.jurusan1 === majorName).length;
}

function renderAllPublicViews() {
  const s = appState.settings;
  document.querySelectorAll('.js-tahun-pelajaran').forEach(el => (el.textContent = s.tahunPelajaran));
  document.getElementById('nav-sub-brand').textContent = `SPMB TP ${s.tahunPelajaran}`;
  document.getElementById('hero-badge-text').textContent = `SPMB TAHUN PELAJARAN ${s.tahunPelajaran}`;
  document.getElementById('hero-title').textContent = s.heroTitle;
  document.getElementById('hero-subtitle').textContent = s.heroSubtitle;

  const waUrl = `https://wa.me/${s.waPanitia}?text=${encodeURIComponent(`Halo Panitia SPMB SMK Sahid Jakarta, saya ingin bertanya informasi pendaftaran TP ${s.tahunPelajaran}.`)}`;
  document.getElementById('header-wa-link').href = waUrl;
  document.getElementById('home-wa-cta').href = waUrl;

  const statusPill = document.getElementById('header-status-pill');
  if (s.isOpen) {
    statusPill.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span> Pendaftaran TP ${escapeHtml(s.tahunPelajaran)} Dibuka`;
  } else {
    statusPill.innerHTML = `<span class="w-2 h-2 rounded-full bg-rose-400"></span> Pendaftaran Online Ditutup`;
  }

  const activeWave = s.waves.find(w => w.active) || s.waves[0];
  if (activeWave) {
    document.getElementById('home-active-wave-badge').textContent = `${activeWave.name} Aktif`;
  }

  const homeQuotaList = document.getElementById('home-quota-list');
  const homeMajorsGrid = document.getElementById('home-majors-grid');
  const majorsDetailList = document.getElementById('majors-detail-list');

  homeQuotaList.innerHTML = '';
  homeMajorsGrid.innerHTML = '';
  majorsDetailList.innerHTML = '';

  appState.majors.forEach(m => {
    const filled = getMajorCount(m.name);
    const remaining = Math.max(0, m.quota - filled);
    const pct = m.quota > 0 ? Math.min(100, Math.round((filled / m.quota) * 100)) : 0;

    homeQuotaList.innerHTML += `
      <div>
        <div class="flex justify-between text-xs font-bold mb-1">
          <span class="text-sahid-dark">${escapeHtml(m.name)}</span>
          <span class="text-sahid-navy">Sisa ${remaining} / ${m.quota} Kursi</span>
        </div>
        <div class="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
          <div class="h-full bg-gradient-to-r from-sahid-navy to-blue-600 rounded-full transition-all" style="width: ${pct}%"></div>
        </div>
      </div>
    `;

    homeMajorsGrid.innerHTML += `
      <div class="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm hover:shadow-md hover:border-sahid-navy/40 transition flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between mb-4">
            <div class="w-11 h-11 rounded-xl bg-sahid-panel text-sahid-navy flex items-center justify-center text-lg">
              <i class="fa-solid ${escapeHtml(m.icon)}"></i>
            </div>
            <span class="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-sahid-panel text-sahid-navy border border-sahid-border">
              Kuota ${m.quota}
            </span>
          </div>
          <h3 class="text-lg font-extrabold text-sahid-dark mb-2">${escapeHtml(m.name)}</h3>
          <p class="text-xs text-slate-600 leading-relaxed line-clamp-3">${escapeHtml(m.desc)}</p>
        </div>
        <div class="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
          <span class="font-semibold text-emerald-700">Tersedia ${remaining} Kursi</span>
          <button type="button" onclick="selectMajorAndRegister('${escapeHtml(m.name)}')" class="font-bold text-sahid-navy hover:underline">Daftar &rarr;</button>
        </div>
      </div>
    `;

    majorsDetailList.innerHTML += `
      <div class="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm flex flex-col justify-between space-y-5">
        <div class="space-y-4">
          <div class="flex items-start justify-between gap-4">
            <div class="flex items-center gap-3.5">
              <div class="w-12 h-12 rounded-2xl bg-sahid-navy text-sahid-gold flex items-center justify-center text-xl shrink-0">
                <i class="fa-solid ${escapeHtml(m.icon)}"></i>
              </div>
              <div>
                <span class="text-xs font-bold uppercase tracking-wider text-sahid-navy">Kode: ${escapeHtml(m.code)}</span>
                <h3 class="text-xl font-extrabold text-sahid-dark">${escapeHtml(m.name)}</h3>
              </div>
            </div>
            <div class="text-right shrink-0">
              <div class="text-xs text-slate-500">Kuota Kursi</div>
              <div class="text-lg font-extrabold text-sahid-navy">${m.quota} <span class="text-xs font-normal text-slate-500">(Sisa ${remaining})</span></div>
            </div>
          </div>

          <p class="text-sm text-slate-600 leading-relaxed">${escapeHtml(m.desc)}</p>

          <div class="bg-sahid-panel rounded-xl p-4 border border-sahid-border space-y-2.5 text-xs sm:text-sm">
            <div>
              <span class="font-bold text-sahid-dark"><i class="fa-solid fa-flask text-sahid-navy mr-1.5"></i>Fasilitas Praktik:</span>
              <span class="text-slate-700">${escapeHtml(m.facilities)}</span>
            </div>
            <div>
              <span class="font-bold text-sahid-dark"><i class="fa-solid fa-briefcase text-sahid-navy mr-1.5"></i>Prospek Karier:</span>
              <span class="text-slate-700">${escapeHtml(m.careers)}</span>
            </div>
          </div>
        </div>

        <div class="pt-2">
          <button type="button" onclick="selectMajorAndRegister('${escapeHtml(m.name)}')" class="w-full py-3 rounded-xl bg-sahid-navy hover:bg-sahid-dark text-white font-bold text-sm transition shadow">
            Pilih Jurusan ${escapeHtml(m.name)} & Daftar Sekarang
          </button>
        </div>
      </div>
    `;
  });

  const wavesGrid = document.getElementById('info-waves-grid');
  wavesGrid.innerHTML = s.waves.map(w => `
    <div class="rounded-2xl p-6 border ${w.active ? 'bg-sahid-panel border-sahid-navy ring-2 ring-sahid-navy/15' : 'bg-white border-slate-200'} shadow-sm flex flex-col justify-between">
      <div>
        <div class="flex items-center justify-between gap-2 mb-3">
          <span class="text-xs font-extrabold uppercase px-2.5 py-1 rounded-full ${w.active ? 'bg-sahid-gold text-sahid-dark' : 'bg-slate-100 text-slate-600'}">
            ${w.active ? 'Gelombang Aktif' : 'Terjadwal'}
          </span>
        </div>
        <h3 class="text-lg font-extrabold text-sahid-dark">${escapeHtml(w.name)}</h3>
        <p class="text-sm font-semibold text-sahid-navy mt-1"><i class="fa-regular fa-calendar mr-1.5"></i>${escapeHtml(w.period)}</p>
      </div>
      <div class="mt-4 pt-3 border-t border-slate-200/70 text-xs text-slate-700 font-medium">
        <i class="fa-solid fa-gift text-amber-600 mr-1.5"></i>${escapeHtml(w.promo)}
      </div>
    </div>
  `).join('');

  document.getElementById('info-docs-list').innerHTML = s.documents.map(doc => `
    <li class="flex items-start gap-2.5">
      <i class="fa-solid fa-circle-check text-sahid-navy mt-1 shrink-0"></i>
      <span>${escapeHtml(doc)}</span>
    </li>
  `).join('');

  document.getElementById('info-faq-list').innerHTML = s.faqs.map((item, idx) => `
    <div class="border border-slate-200 rounded-xl overflow-hidden">
      <button type="button" onclick="toggleFaq(${idx})" class="w-full flex items-center justify-between p-4 text-left bg-slate-50 hover:bg-sahid-panel transition font-bold text-sm text-sahid-dark">
        <span>${escapeHtml(item.q)}</span>
        <i id="faq-icon-${idx}" class="fa-solid fa-chevron-down text-sahid-navy transition-transform"></i>
      </button>
      <div id="faq-body-${idx}" class="hidden p-4 text-sm text-slate-600 bg-white border-t border-slate-100 leading-relaxed">
        ${escapeHtml(item.a)}
      </div>
    </div>
  `).join('');

  populateFormMajorSelects();
}

function toggleFaq(idx) {
  const body = document.getElementById(`faq-body-${idx}`);
  const icon = document.getElementById(`faq-icon-${idx}`);
  body.classList.toggle('hidden');
  icon.classList.toggle('rotate-180');
}

function selectMajorAndRegister(majorName) {
  navigateTo('daftar');
  const sel1 = document.getElementById('f-jurusan1');
  if (sel1) {
    sel1.value = majorName;
    updateMajorPreview();
    saveDraft();
  }
}

// ---------------------------------------------------------
// 5. FORMULIR 5 LANGKAH + AUTO-SAVE DRAF + KIRIM KE GOOGLE SHEETS
// ---------------------------------------------------------
function populateFormMajorSelects() {
  const sel1 = document.getElementById('f-jurusan1');
  const sel2 = document.getElementById('f-jurusan2');
  if (!sel1 || !sel2) return;

  const prev1 = sel1.value;
  const prev2 = sel2.value;

  const optionsHtml = `<option value="">-- Pilih Kompetensi Keahlian --</option>` +
    appState.majors.map(m => {
      const rem = Math.max(0, m.quota - getMajorCount(m.name));
      return `<option value="${escapeHtml(m.name)}">${escapeHtml(m.name)} (Sisa Kuota: ${rem} Kursi)</option>`;
    }).join('');

  sel1.innerHTML = optionsHtml;
  sel2.innerHTML = optionsHtml;

  if (prev1) sel1.value = prev1;
  if (prev2) sel2.value = prev2;
  updateMajorPreview();
}

function updateMajorPreview() {
  const val1 = document.getElementById('f-jurusan1').value;
  const box = document.getElementById('major-dynamic-info');
  const major = appState.majors.find(m => m.name === val1);

  if (!major) {
    box.innerHTML = `<div class="text-slate-500 text-xs"><i class="fa-solid fa-circle-info mr-1.5 text-sahid-navy"></i>Pilih Kompetensi Keahlian 1 untuk melihat informasi fasilitas laboratorium dan sisa kuota kursi.</div>`;
    return;
  }

  const filled = getMajorCount(major.name);
  const rem = Math.max(0, major.quota - filled);

  box.innerHTML = `
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
      <span class="font-extrabold text-sahid-dark text-sm"><i class="fa-solid ${escapeHtml(major.icon)} text-sahid-navy mr-1.5"></i>${escapeHtml(major.name)}</span>
      <span class="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${rem > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">
        Sisa Kuota: ${rem} dari ${major.quota} Kursi
      </span>
    </div>
    <p class="text-xs text-slate-600 mb-1.5">${escapeHtml(major.desc)}</p>
    <div class="text-xs text-sahid-navy font-medium"><strong>Fasilitas:</strong> ${escapeHtml(major.facilities)}</div>
  `;
}

function checkRegistrationOpenState() {
  const closedBanner = document.getElementById('registration-closed-banner');
  const wizardCard = document.getElementById('registration-wizard-card');
  if (appState.settings.isOpen) {
    closedBanner.classList.add('hidden');
    wizardCard.classList.remove('hidden');
  } else {
    closedBanner.classList.remove('hidden');
    wizardCard.classList.add('hidden');
  }
}

function updateStepperUI(step) {
  appState.currentStep = step;
  document.querySelectorAll('.form-step').forEach((el, idx) => {
    el.classList.toggle('hidden', idx + 1 !== step);
  });

  document.querySelectorAll('.step-indicator').forEach(btn => {
    const sNum = parseInt(btn.dataset.step, 10);
    const circle = btn.querySelector('.step-circle');
    const label = btn.querySelector('.step-label');

    if (sNum < step) {
      circle.className = 'step-circle w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-extrabold text-sm sm:text-base mb-1.5 bg-[#d9b45a] text-[#092b55] shadow-sm transition';
      circle.innerHTML = '<i class="fa-solid fa-check"></i>';
      label.className = 'step-label text-[10px] sm:text-xs font-bold text-[#8a6a18] leading-tight';
    } else if (sNum === step) {
      circle.className = 'step-circle w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-extrabold text-sm sm:text-base mb-1.5 bg-[#0758a5] text-white ring-4 ring-[#0758a5]/20 shadow-md transition';
      circle.textContent = sNum;
      label.className = 'step-label text-[10px] sm:text-xs font-extrabold text-[#0758a5] leading-tight';
    } else {
      circle.className = 'step-circle w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-bold text-sm sm:text-base mb-1.5 bg-[#d7e3f6] text-[#102750] transition';
      circle.textContent = sNum;
      label.className = 'step-label text-[10px] sm:text-xs font-semibold text-slate-500 leading-tight';
    }
  });

  if (step === 5) {
    renderConfirmationSummary();
  }
}

function validateStep(step) {
  if (step === 1) {
    const j1 = document.getElementById('f-jurusan1').value;
    const j2 = document.getElementById('f-jurusan2').value;
    if (!j1 || !j2) {
      showToast('Silakan pilih Kompetensi Keahlian 1 dan 2 terlebih dahulu.', 'error');
      return false;
    }
    if (j1 === j2) {
      showToast('Pilihan Jurusan 1 dan Jurusan 2 tidak boleh sama.', 'error');
      return false;
    }
    return true;
  }

  if (step === 2) {
    const nama = document.getElementById('f-nama').value.trim();
    const nisn = document.getElementById('f-nisn').value.trim();
    const nik = document.getElementById('f-nik').value.trim();
    const tempat = document.getElementById('f-tempatLahir').value.trim();
    const tgl = document.getElementById('f-tanggalLahir').value;
    const jk = document.getElementById('f-jenisKelamin').value;
    const wa = document.getElementById('f-waSiswa').value.trim();
    const email = document.getElementById('f-email').value.trim();

    if (!nama || !nisn || !nik || !tempat || !tgl || !jk || !wa || !email) {
      showToast('Mohon lengkapi seluruh kolom biodata calon murid.', 'error');
      return false;
    }
    if (!/^\d{10}$/.test(nisn)) {
      showToast('NISN harus terdiri dari tepat 10 digit angka.', 'error');
      return false;
    }
    if (!/^\d{16}$/.test(nik)) {
      showToast('NIK harus terdiri dari tepat 16 digit angka.', 'error');
      return false;
    }
    if (!appState.uploadedPhotoDataUrl) {
      showToast('Mohon upload Pas Foto calon murid (wajib untuk pendaftaran online).', 'error');
      return false;
    }
    return true;
  }

  if (step === 3) {
    const sekolah = document.getElementById('f-asalSekolah').value.trim();
    const nilai = parseFloat(document.getElementById('f-nilaiRapor').value);
    if (!sekolah || isNaN(nilai)) {
      showToast('Mohon lengkapi Nama Asal Sekolah dan Rata-rata Nilai Rapor.', 'error');
      return false;
    }
    if (nilai < 50 || nilai > 100) {
      showToast('Rata-rata nilai rapor harus berada pada rentang 50.00 – 100.00.', 'error');
      return false;
    }
    return true;
  }

  if (step === 4) {
    const ayah = document.getElementById('f-namaAyah').value.trim();
    const pekAyah = document.getElementById('f-pekerjaanAyah').value.trim();
    const ibu = document.getElementById('f-namaIbu').value.trim();
    const pekIbu = document.getElementById('f-pekerjaanIbu').value.trim();
    const waOrtu = document.getElementById('f-waOrtu').value.trim();
    const alamat = document.getElementById('f-alamat').value.trim();

    if (!ayah || !pekAyah || !ibu || !pekIbu || !waOrtu || !alamat) {
      showToast('Mohon lengkapi seluruh data orang tua/wali dan alamat domisili.', 'error');
      return false;
    }
    return true;
  }

  return true;
}

function nextStep(current) {
  if (validateStep(current)) {
    updateStepperUI(current + 1);
  }
}

function goToStep(targetStep) {
  if (targetStep < appState.currentStep) {
    updateStepperUI(targetStep);
    return;
  }
  for (let s = appState.currentStep; s < targetStep; s++) {
    if (!validateStep(s)) return;
  }
  updateStepperUI(targetStep);
}

function getFormValues() {
  return {
    jalur: document.getElementById('f-jalur').value,
    jurusan1: document.getElementById('f-jurusan1').value,
    jurusan2: document.getElementById('f-jurusan2').value,
    nama: document.getElementById('f-nama').value.trim(),
    nisn: document.getElementById('f-nisn').value.trim(),
    nik: document.getElementById('f-nik').value.trim(),
    tempatLahir: document.getElementById('f-tempatLahir').value.trim(),
    tanggalLahir: document.getElementById('f-tanggalLahir').value,
    jenisKelamin: document.getElementById('f-jenisKelamin').value,
    agama: document.getElementById('f-agama').value,
    waSiswa: document.getElementById('f-waSiswa').value.trim(),
    email: document.getElementById('f-email').value.trim(),
    asalSekolah: document.getElementById('f-asalSekolah').value.trim(),
    npsn: document.getElementById('f-npsn').value.trim(),
    statusSekolah: document.getElementById('f-statusSekolah').value,
    tahunLulus: document.getElementById('f-tahunLulus').value,
    nilaiRapor: document.getElementById('f-nilaiRapor').value,
    namaAyah: document.getElementById('f-namaAyah').value.trim(),
    pekerjaanAyah: document.getElementById('f-pekerjaanAyah').value.trim(),
    namaIbu: document.getElementById('f-namaIbu').value.trim(),
    pekerjaanIbu: document.getElementById('f-pekerjaanIbu').value.trim(),
    waOrtu: document.getElementById('f-waOrtu').value.trim(),
    alamat: document.getElementById('f-alamat').value.trim(),
    foto: appState.uploadedPhotoDataUrl || ''
  };
}

function renderPhotoPreview(dataUrl) {
  const box = document.getElementById('f-foto-preview-box');
  const clearBtn = document.getElementById('btn-clear-foto');
  if (!box) return;

  if (dataUrl) {
    box.innerHTML = `<img src="${dataUrl}" alt="Pas Foto Calon Murid" class="w-full h-full object-cover" />`;
    if (clearBtn) clearBtn.classList.remove('hidden');
  } else {
    box.innerHTML = `
      <i class="fa-solid fa-user text-2xl mb-1"></i>
      <span class="text-[10px] font-semibold">Pas Foto</span>
    `;
    if (clearBtn) clearBtn.classList.add('hidden');
  }
}

function clearUploadedPhoto() {
  appState.uploadedPhotoDataUrl = '';
  const input = document.getElementById('f-foto');
  if (input) input.value = '';
  renderPhotoPreview('');
  saveDraft();
}

function compressImageToDataUrl(file, maxWidth = 240, maxHeight = 320, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (evt) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('File gambar tidak valid atau rusak.'));
      img.src = evt.target.result;
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

async function handlePhotoUpload(e) {
  const file = e.target.files?.[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    showToast('Mohon pilih file gambar berformat JPG, PNG, atau WEBP.', 'error');
    e.target.value = '';
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    showToast('Ukuran file foto maksimal 5 MB.', 'error');
    e.target.value = '';
    return;
  }

  try {
    // Batas aman sel Google Sheets adalah 50.000 karakter, jadi foto dikompres
    // bertahap hingga data URL berada di bawah 45.000 karakter.
    let compressed = await compressImageToDataUrl(file, 240, 320, 0.72);
    if (compressed.length > 45000) compressed = await compressImageToDataUrl(file, 180, 240, 0.62);
    if (compressed.length > 45000) compressed = await compressImageToDataUrl(file, 120, 160, 0.55);
    if (compressed.length > 45000) {
      throw new Error('Ukuran foto terlalu besar setelah dikompresi. Silakan gunakan foto lain.');
    }
    appState.uploadedPhotoDataUrl = compressed;
    renderPhotoPreview(compressed);
    saveDraft();
    showToast('Pas foto berhasil diunggah.', 'success');
  } catch (err) {
    showToast(err.message || 'Gagal memproses pas foto.', 'error');
    e.target.value = '';
  }
}

function saveDraft() {
  const data = getFormValues();
  localStorage.setItem(STORAGE_KEYS.DRAFT, JSON.stringify(data));
  const ind = document.getElementById('autosave-indicator');
  if (ind) {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    ind.textContent = `Draf tersimpan (${hh}:${mm})`;
  }
}

function loadDraft() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DRAFT);
    if (!raw) return;
    const d = JSON.parse(raw);
    if (d.jalur) document.getElementById('f-jalur').value = d.jalur;
    if (d.jurusan1) document.getElementById('f-jurusan1').value = d.jurusan1;
    if (d.jurusan2) document.getElementById('f-jurusan2').value = d.jurusan2;
    if (d.nama) document.getElementById('f-nama').value = d.nama;
    if (d.nisn) document.getElementById('f-nisn').value = d.nisn;
    if (d.nik) document.getElementById('f-nik').value = d.nik;
    if (d.tempatLahir) document.getElementById('f-tempatLahir').value = d.tempatLahir;
    if (d.tanggalLahir) document.getElementById('f-tanggalLahir').value = d.tanggalLahir;
    if (d.jenisKelamin) document.getElementById('f-jenisKelamin').value = d.jenisKelamin;
    if (d.agama) document.getElementById('f-agama').value = d.agama;
    if (d.waSiswa) document.getElementById('f-waSiswa').value = d.waSiswa;
    if (d.email) document.getElementById('f-email').value = d.email;
    if (d.asalSekolah) document.getElementById('f-asalSekolah').value = d.asalSekolah;
    if (d.npsn) document.getElementById('f-npsn').value = d.npsn;
    if (d.statusSekolah) document.getElementById('f-statusSekolah').value = d.statusSekolah;
    if (d.tahunLulus) document.getElementById('f-tahunLulus').value = d.tahunLulus;
    if (d.nilaiRapor) document.getElementById('f-nilaiRapor').value = d.nilaiRapor;
    if (d.namaAyah) document.getElementById('f-namaAyah').value = d.namaAyah;
    if (d.pekerjaanAyah) document.getElementById('f-pekerjaanAyah').value = d.pekerjaanAyah;
    if (d.namaIbu) document.getElementById('f-namaIbu').value = d.namaIbu;
    if (d.pekerjaanIbu) document.getElementById('f-pekerjaanIbu').value = d.pekerjaanIbu;
    if (d.waOrtu) document.getElementById('f-waOrtu').value = d.waOrtu;
    if (d.alamat) document.getElementById('f-alamat').value = d.alamat;
    if (d.foto) {
      appState.uploadedPhotoDataUrl = d.foto;
      renderPhotoPreview(d.foto);
    }
    updateMajorPreview();
  } catch (e) {
    console.warn('Draf tidak dapat dipulihkan:', e);
  }
}

function resetDraftForm() {
  showConfirm('Reset Draf Formulir', 'Seluruh isian sementara pada formulir pendaftaran akan dikosongkan. Lanjutkan?', () => {
    localStorage.removeItem(STORAGE_KEYS.DRAFT);
    document.getElementById('spmb-form').reset();
    appState.uploadedPhotoDataUrl = '';
    renderPhotoPreview('');
    updateMajorPreview();
    updateStepperUI(1);
    showToast('Draf formulir berhasil dibersihkan.', 'info');
  });
}

function renderConfirmationSummary() {
  const v = getFormValues();
  const box = document.getElementById('summary-preview-box');
  box.innerHTML = `
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div class="bg-white p-3.5 rounded-xl border border-sahid-border">
        <div class="text-xs font-extrabold uppercase text-sahid-navy mb-2">Pilihan Kompetensi & Metode</div>
        <div class="space-y-1 text-xs">
          <div><span class="text-slate-500">Metode:</span> <strong>Online (Upload Foto)</strong></div>
          <div><span class="text-slate-500">Jalur:</span> <strong>${escapeHtml(v.jalur)}</strong></div>
          <div><span class="text-slate-500">Pilihan 1:</span> <strong>${escapeHtml(v.jurusan1)}</strong></div>
          <div><span class="text-slate-500">Pilihan 2:</span> <strong>${escapeHtml(v.jurusan2)}</strong></div>
        </div>
      </div>
      <div class="bg-white p-3.5 rounded-xl border border-sahid-border">
        <div class="text-xs font-extrabold uppercase text-sahid-navy mb-2">Asal Sekolah</div>
        <div class="space-y-1 text-xs">
          <div><span class="text-slate-500">Sekolah:</span> <strong>${escapeHtml(v.asalSekolah)}</strong> (${escapeHtml(v.statusSekolah)})</div>
          <div><span class="text-slate-500">Tahun Lulus:</span> <strong>${escapeHtml(v.tahunLulus)}</strong></div>
          <div><span class="text-slate-500">Rata-rata Rapor:</span> <strong>${escapeHtml(v.nilaiRapor)}</strong></div>
        </div>
      </div>
      <div class="bg-white p-3.5 rounded-xl border border-sahid-border">
        <div class="text-xs font-extrabold uppercase text-sahid-navy mb-2">Biodata & Pas Foto Calon Murid</div>
        <div class="flex items-start gap-3">
          ${v.foto ? `<img src="${v.foto}" alt="Pas Foto" class="w-16 h-20 object-cover rounded-lg border border-slate-200 shrink-0" />` : ''}
          <div class="space-y-1 text-xs">
            <div><span class="text-slate-500">Nama:</span> <strong>${escapeHtml(v.nama)}</strong></div>
            <div><span class="text-slate-500">NISN / NIK:</span> <strong>${escapeHtml(v.nisn)}</strong> / ${escapeHtml(v.nik)}</div>
            <div><span class="text-slate-500">TTL:</span> ${escapeHtml(v.tempatLahir)}, ${escapeHtml(v.tanggalLahir)} (${escapeHtml(v.jenisKelamin)})</div>
            <div><span class="text-slate-500">WA / Email:</span> ${escapeHtml(v.waSiswa)} / ${escapeHtml(v.email)}</div>
          </div>
        </div>
      </div>
      <div class="bg-white p-3.5 rounded-xl border border-sahid-border">
        <div class="text-xs font-extrabold uppercase text-sahid-navy mb-2">Orang Tua & Domisili</div>
        <div class="space-y-1 text-xs">
          <div><span class="text-slate-500">Ayah:</span> <strong>${escapeHtml(v.namaAyah)}</strong> (${escapeHtml(v.pekerjaanAyah)})</div>
          <div><span class="text-slate-500">Ibu:</span> <strong>${escapeHtml(v.namaIbu)}</strong> (${escapeHtml(v.pekerjaanIbu)})</div>
          <div><span class="text-slate-500">WA Ortu:</span> <strong>${escapeHtml(v.waOrtu)}</strong></div>
          <div><span class="text-slate-500">Alamat:</span> ${escapeHtml(v.alamat)}</div>
        </div>
      </div>
    </div>
  `;
}

async function submitRegistration(e) {
  e.preventDefault();
  for (let s = 1; s <= 4; s++) {
    if (!validateStep(s)) {
      updateStepperUI(s);
      return;
    }
  }

  if (!document.getElementById('f-persetujuan').checked) {
    showToast('Silakan centang pernyataan kebenaran data terlebih dahulu.', 'error');
    return;
  }

  const submitBtn = e.target.querySelector('button[type="submit"]');
  const origHtml = submitBtn ? submitBtn.innerHTML : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Menyimpan Permanen ke Google Sheets...</span>';
  }

  const v = getFormValues();
  const formattedSekolah = `${v.asalSekolah} (${v.statusSekolah}, Lulus ${v.tahunLulus}, Rapor: ${v.nilaiRapor})`;
  const formattedOrtu = `Ayah: ${v.namaAyah} (${v.pekerjaanAyah}) | Ibu: ${v.namaIbu} (${v.pekerjaanIbu})`;
  const formattedAlamat = `${v.alamat} • Agama: ${v.agama} | WA Ortu: ${v.waOrtu} | Email: ${v.email}`;

  try {
    const res = await apiPost({
      action: 'daftar',
      data: {
        nama: v.nama,
        nisn: v.nisn,
        nik: v.nik,
        jk: v.jenisKelamin,
        tempatLahir: v.tempatLahir,
        tanggalLahir: v.tanggalLahir,
        asalSekolah: formattedSekolah,
        jalur: v.jalur,
        jurusan1: v.jurusan1,
        jurusan2: v.jurusan2,
        namaOrtu: formattedOrtu,
        noWa: v.waSiswa,
        alamat: formattedAlamat,
        metode: 'Online',
        foto: v.foto
      }
    });

    if (!res || !res.success) {
      showToast(res?.message || 'Gagal menyimpan pendaftaran ke server.', 'error');
      return;
    }

    const normalized = normalizeServerRecord(res.record);
    if (!normalized.foto && v.foto) normalized.foto = v.foto;
    if (!normalized.metode) normalized.metode = 'Online';
    appState.applicants.push(normalized);
    saveStateToStorage();
    localStorage.removeItem(STORAGE_KEYS.DRAFT);
    document.getElementById('spmb-form').reset();
    appState.uploadedPhotoDataUrl = '';
    renderPhotoPreview('');
    updateStepperUI(1);

    await syncWithGoogleSheets(true);

    showToast(`Pendaftaran berhasil! Nomor Anda: ${normalized.noPendaftaran}`, 'success');

    navigateTo('cek-status');
    document.getElementById('check-no-reg').value = normalized.noPendaftaran;
    document.getElementById('check-nisn').value = normalized.nisn;
    displayApplicantCard(normalized);
  } catch (err) {
    console.error('Error saat mendaftar:', err);
    showToast('Gagal terhubung ke server Google Sheets. Periksa koneksi internet Anda lalu coba lagi.', 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = origHtml;
    }
  }
}

// ---------------------------------------------------------
// 6. PORTAL PENDAFTAR & KARTU BUKTI (QR SVG + PRINT + TXT)
// ---------------------------------------------------------
async function handleCheckStatus(e) {
  e.preventDefault();
  const noReg = document.getElementById('check-no-reg').value.trim().toUpperCase();
  const nisn = document.getElementById('check-nisn').value.trim();
  const btn = e.target.querySelector('button[type="submit"]');
  const origHtml = btn ? btn.innerHTML : '';

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Memeriksa...</span>';
  }

  try {
    const res = await apiPost({
      action: 'cek_status',
      noPendaftaran: noReg,
      nisn: nisn,
      keyword: noReg
    });
    if (!res || !res.success || !res.found || !res.record) {
      document.getElementById('status-result-wrapper').classList.add('hidden');
      if (res && res.success === false && res.message) {
        showToast(res.message, 'error');
      } else {
        showToast('Data tidak ditemukan. Pastikan Nomor Pendaftaran dan NISN sudah benar.', 'error');
      }
      return;
    }

    const normalized = normalizeServerRecord(res.record);
    if (normalized.nisn !== nisn) {
      document.getElementById('status-result-wrapper').classList.add('hidden');
      showToast('NISN 10 digit tidak cocok dengan Nomor Pendaftaran tersebut.', 'error');
      return;
    }

    displayApplicantCard(normalized);
    showToast('Data pendaftar berhasil dimuat dari server.', 'success');
  } catch (err) {
    // Fallback ke cache lokal jika offline
    const localFound = appState.applicants.find(
      a => a.noPendaftaran.toUpperCase() === noReg && a.nisn === nisn
    );
    if (localFound) {
      displayApplicantCard(localFound);
      showToast('Menampilkan data dari cache lokal (mode offline).', 'info');
    } else {
      document.getElementById('status-result-wrapper').classList.add('hidden');
      showToast('Gagal terhubung ke server Google Sheets. Silakan coba kembali.', 'error');
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
}

function buildVerificationUrl(noPendaftaran) {
  try {
    if (window.location && window.location.protocol.startsWith('http')) {
      const url = new URL(window.location.href);
      url.search = '';
      url.hash = '';
      url.searchParams.set('cek', noPendaftaran);
      return url.toString();
    }
  } catch (e) {
    console.warn('Gagal membuat URL verifikasi:', e);
  }
  return String(noPendaftaran || '');
}

/**
 * Menghasilkan QR Code asli (dapat dipindai) memakai library qrcode-generator.
 * Isi QR adalah URL halaman Cek Status dengan parameter ?cek=NomorPendaftaran.
 */
function generateVerificationQrSvg(text) {
  if (typeof qrcode !== 'function') {
    console.error('Library qrcode-generator belum termuat; QR tidak dapat dibuat.');
    return `<div class="w-24 h-24 sm:w-28 sm:h-28 border border-slate-200 p-1.5 rounded-xl bg-white flex items-center justify-center text-[10px] text-center text-slate-500">QR tidak tersedia</div>`;
  }

  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();

  const count = qr.getModuleCount();
  const quiet = 2;
  const total = count + quiet * 2;
  let rects = '';

  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) {
        rects += `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" />`;
      }
    }
  }

  return `<svg viewBox="0 0 ${total} ${total}" class="w-24 h-24 sm:w-28 sm:h-28 border border-slate-200 p-1.5 rounded-xl bg-white" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff" /><g fill="#061d45">${rects}</g></svg>`;
}

function getStatusBadgeClass(status) {
  switch (status) {
    case 'Diterima':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    case 'Berkas Lengkap':
      return 'bg-blue-100 text-blue-800 border-blue-300';
    case 'Jadwal Wawancara':
      return 'bg-indigo-100 text-indigo-800 border-indigo-300';
    case 'Perlu Perbaikan':
      return 'bg-rose-100 text-rose-800 border-rose-300';
    default:
      return 'bg-amber-100 text-amber-800 border-amber-300';
  }
}

function displayApplicantCard(app) {
  appState.activeApplicantForPrint = app;
  const wrapper = document.getElementById('status-result-wrapper');
  const body = document.getElementById('applicant-card-body');
  const qrSvg = generateVerificationQrSvg(buildVerificationUrl(app.noPendaftaran));
  const c = app.docsChecklist || {};

  const docItems = [
    { label: 'Fotokopi Akta Kelahiran (2 lbr)', ok: !!c.akta },
    { label: 'Fotokopi Kartu Keluarga (2 lbr)', ok: !!c.kk },
    { label: 'Fotokopi Rapor Sem. 1–5 Legalisir', ok: !!c.rapor },
    { label: 'Pas Foto 3x4 Warna (3 lbr)', ok: !!c.foto },
    { label: 'SKL / Ijazah SMP / Dokumen Jalur Khusus', ok: !!c.skl }
  ];

  body.innerHTML = `
    <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-sahid-panel border border-sahid-border rounded-2xl p-5">
      <div class="space-y-1.5">
        <div class="text-xs font-bold uppercase text-slate-500">Nomor Pendaftaran Resmi</div>
        <div class="text-2xl sm:text-3xl font-display font-extrabold text-sahid-navy tracking-wide">${escapeHtml(app.noPendaftaran)}</div>
        <div class="text-xs text-slate-600">Tanggal Daftar: <strong>${escapeHtml(app.tanggalDaftar)}</strong> • Jalur: <strong>${escapeHtml(app.jalur)}</strong></div>
        <div class="pt-1">
          <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border ${getStatusBadgeClass(app.status)}">
            <i class="fa-solid fa-circle-dot"></i>
            Status: ${escapeHtml(app.status)}
          </span>
        </div>
      </div>
      <div class="flex items-center gap-3">
        ${app.foto ? `<img src="${escapeHtml(app.foto)}" alt="Pas Foto ${escapeHtml(app.nama)}" class="w-20 h-24 object-cover rounded-xl border border-slate-300 bg-white shrink-0" />` : ''}
        <div class="flex flex-col items-center">
          ${qrSvg}
          <span class="text-[10px] font-mono text-slate-500 mt-1">VERIFIKASI: ${escapeHtml(app.noPendaftaran)}</span>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
      <div class="space-y-2.5">
        <h4 class="text-xs font-extrabold uppercase tracking-wider text-sahid-navy border-b border-slate-200 pb-1.5">Identitas Calon Murid</h4>
        <div class="grid grid-cols-3 gap-1 text-xs">
          <span class="text-slate-500">Nama Lengkap</span>
          <span class="col-span-2 font-bold text-slate-900">: ${escapeHtml(app.nama)}</span>

          <span class="text-slate-500">NISN / NIK</span>
          <span class="col-span-2 font-semibold">: ${escapeHtml(app.nisn)} / ${escapeHtml(app.nik)}</span>

          <span class="text-slate-500">Tempat, Tgl Lahir</span>
          <span class="col-span-2">: ${escapeHtml(app.tempatLahir)}, ${escapeHtml(app.tanggalLahir)}</span>

          <span class="text-slate-500">Jenis Kelamin</span>
          <span class="col-span-2">: ${escapeHtml(app.jenisKelamin)} (${escapeHtml(app.agama)})</span>

          <span class="text-slate-500">Asal Sekolah</span>
          <span class="col-span-2 font-semibold">: ${escapeHtml(app.asalSekolah)}</span>

          <span class="text-slate-500">No. WhatsApp</span>
          <span class="col-span-2">: ${escapeHtml(app.waSiswa)}</span>
        </div>
      </div>

      <div class="space-y-2.5">
        <h4 class="text-xs font-extrabold uppercase tracking-wider text-sahid-navy border-b border-slate-200 pb-1.5">Pilihan Kompetensi & Orang Tua</h4>
        <div class="grid grid-cols-3 gap-1 text-xs">
          <span class="text-slate-500">Pilihan Jurusan 1</span>
          <span class="col-span-2 font-extrabold text-sahid-navy">: ${escapeHtml(app.jurusan1)}</span>

          <span class="text-slate-500">Pilihan Jurusan 2</span>
          <span class="col-span-2 font-semibold">: ${escapeHtml(app.jurusan2)}</span>

          <span class="text-slate-500">Nama Ayah / Ibu</span>
          <span class="col-span-2">: ${escapeHtml(app.namaAyah)}${app.namaIbu && app.namaIbu !== '-' ? ' / ' + escapeHtml(app.namaIbu) : ''}</span>

          <span class="text-slate-500">WA Orang Tua</span>
          <span class="col-span-2">: ${escapeHtml(app.waOrtu)}</span>

          <span class="text-slate-500">Alamat Domisili</span>
          <span class="col-span-2">: ${escapeHtml(app.alamat)}</span>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-12 gap-5 pt-2">
      <div class="md:col-span-6 bg-slate-50 rounded-xl p-4 border border-slate-200">
        <h4 class="text-xs font-extrabold uppercase text-sahid-dark mb-2.5">Status Verifikasi 5 Berkas Fisik</h4>
        <ul class="space-y-1.5 text-xs">
          ${docItems.map(d => `
            <li class="flex items-center justify-between">
              <span class="text-slate-700">${escapeHtml(d.label)}</span>
              <span class="font-bold ${d.ok ? 'text-emerald-600' : 'text-amber-600'}">
                ${d.ok ? '<i class="fa-solid fa-circle-check mr-1"></i>Terverifikasi' : '<i class="fa-regular fa-clock mr-1"></i>Belum'}
              </span>
            </li>
          `).join('')}
        </ul>
      </div>

      <div class="md:col-span-6 bg-amber-50/70 rounded-xl p-4 border border-amber-200 flex flex-col justify-between space-y-3">
        <div>
          <h4 class="text-xs font-extrabold uppercase text-amber-900 mb-1">Jadwal Tes Minat & Wawancara</h4>
          <p class="text-xs font-bold text-sahid-dark">${escapeHtml(app.jadwalWawancara || 'Menunggu penjadwalan panitia')}</p>
        </div>
        <div>
          <h4 class="text-xs font-extrabold uppercase text-amber-900 mb-1">Catatan Panitia SPMB</h4>
          <p class="text-xs text-slate-700 leading-relaxed">${escapeHtml(app.catatanPanitia || '-')}</p>
        </div>
      </div>
    </div>

    <div class="pt-4 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 text-[11px] text-slate-500">
      <div class="max-w-md">
        * Kartu Bukti Pendaftaran ini sah dan diterbitkan secara elektronik oleh Sistem SPMB SMK Sahid Jakarta Tahun Pelajaran ${escapeHtml(appState.settings.tahunPelajaran)}. Harap dibawa saat verifikasi berkas fisik di sekolah.
      </div>
      <div class="text-center sm:text-right shrink-0">
        <div>Jakarta, ${escapeHtml(app.tanggalDaftar)}</div>
        <div class="font-bold text-sahid-dark mt-6">Panitia SPMB SMK Sahid Jakarta</div>
      </div>
    </div>
  `;

  wrapper.classList.remove('hidden');
  wrapper.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function downloadApplicantTxt() {
  const a = appState.activeApplicantForPrint;
  if (!a) return;
  const content = [
    '==============================================================',
    `KARTU BUKTI PENDAFTARAN SPMB SMK SAHID JAKARTA TP ${appState.settings.tahunPelajaran}`,
    '==============================================================',
    `Nomor Pendaftaran : ${a.noPendaftaran}`,
    `Tanggal Daftar    : ${a.tanggalDaftar}`,
    `Status Seleksi    : ${a.status}`,
    '--------------------------------------------------------------',
    `Nama Lengkap      : ${a.nama}`,
    `NISN              : ${a.nisn}`,
    `NIK               : ${a.nik}`,
    `TTL               : ${a.tempatLahir}, ${a.tanggalLahir}`,
    `Jenis Kelamin     : ${a.jenisKelamin}`,
    `Asal Sekolah      : ${a.asalSekolah} (${a.statusSekolah})`,
    `Jalur Pendaftaran : ${a.jalur}`,
    `Pilihan Jurusan 1 : ${a.jurusan1}`,
    `Pilihan Jurusan 2 : ${a.jurusan2}`,
    `Nama Orang Tua    : ${a.namaAyah} / ${a.namaIbu}`,
    `No. WhatsApp      : ${a.waSiswa} / ${a.waOrtu}`,
    `Alamat            : ${a.alamat}`,
    '--------------------------------------------------------------',
    `Jadwal Wawancara  : ${a.jadwalWawancara || '-'}`,
    `Catatan Panitia   : ${a.catatanPanitia || '-'}`,
    '=============================================================='
  ].join('\n');

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Kartu_SPMB_${a.noPendaftaran}.txt`;
  link.click();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------
// 7. ADMINISTRATOR AUTHENTICATION & DASHBOARD (GOOGLE SHEETS)
// ---------------------------------------------------------
function getAdminSessionAuth() {
  if (!adminSessionAuth || !adminSessionAuth.username || !adminSessionAuth.password) {
    return null;
  }
  if (Date.now() - adminSessionAuth.lastActivityAt > ADMIN_IDLE_TIMEOUT_MS) {
    adminLogout('Sesi admin berakhir otomatis karena tidak ada aktivitas selama 15 menit.');
    return null;
  }
  return adminSessionAuth;
}

function isAdminLoggedIn() {
  return Boolean(getAdminSessionAuth());
}

function resetAdminIdleTimer() {
  if (adminIdleTimer) {
    clearTimeout(adminIdleTimer);
    adminIdleTimer = null;
  }
  if (!adminSessionAuth) return;
  adminIdleTimer = setTimeout(() => {
    if (adminSessionAuth) {
      adminLogout('Sesi admin berakhir otomatis karena tidak ada aktivitas selama 15 menit.');
    }
  }, ADMIN_IDLE_TIMEOUT_MS);
}

function touchAdminActivity() {
  if (!adminSessionAuth) return;
  const now = Date.now();
  if (now - lastActivityTouch < 15000) return; // throttle 15 detik
  lastActivityTouch = now;
  adminSessionAuth.lastActivityAt = now;
  resetAdminIdleTimer();
}

function getLoginGuardState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LOGIN_GUARD);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw);
    return {
      attempts: Number(parsed.attempts || 0),
      lockedUntil: Number(parsed.lockedUntil || 0)
    };
  } catch (e) {
    return { attempts: 0, lockedUntil: 0 };
  }
}

function updateLoginLockoutBanner() {
  const banner = document.getElementById('login-lockout-banner');
  if (!banner) return;
  const guard = getLoginGuardState();
  const remainingMs = guard.lockedUntil - Date.now();

  if (remainingMs > 0) {
    const totalSec = Math.ceil(remainingMs / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    banner.textContent = `Akses login dikunci sementara karena terlalu banyak percobaan gagal. Coba lagi dalam ${mins} menit ${secs} detik.`;
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
    banner.textContent = '';
  }
}

function recordFailedLoginAttempt() {
  const guard = getLoginGuardState();
  const now = Date.now();
  const attempts = (guard.lockedUntil > 0 && now > guard.lockedUntil) ? 1 : (guard.attempts + 1);
  const lockedUntil = attempts >= MAX_LOGIN_ATTEMPTS ? (now + LOCKOUT_DURATION_MS) : 0;
  localStorage.setItem(STORAGE_KEYS.LOGIN_GUARD, JSON.stringify({ attempts, lockedUntil }));
  updateLoginLockoutBanner();
  return { attempts, lockedUntil };
}

function clearLoginGuard() {
  localStorage.removeItem(STORAGE_KEYS.LOGIN_GUARD);
  updateLoginLockoutBanner();
}

function toggleLoginPassword() {
  const input = document.getElementById('login-password');
  const icon = document.getElementById('login-password-eye');
  if (!input || !icon) return;
  if (input.type === 'password') {
    input.type = 'text';
    icon.className = 'fa-solid fa-eye-slash';
  } else {
    input.type = 'password';
    icon.className = 'fa-solid fa-eye';
  }
}

function updateAdminNavButton() {
  const textEl = document.getElementById('btn-admin-nav-text');
  if (isAdminLoggedIn()) {
    textEl.textContent = 'Panel Admin';
  } else {
    textEl.textContent = 'Login Admin';
  }
}

function handleAdminNavClick() {
  if (isAdminLoggedIn()) {
    navigateTo('admin');
  } else {
    updateLoginLockoutBanner();
    openModal('admin-login-modal');
  }
}

async function handleAdminLogin(e) {
  e.preventDefault();

  const guard = getLoginGuardState();
  if (guard.lockedUntil > Date.now()) {
    updateLoginLockoutBanner();
    showToast('Terlalu banyak percobaan login gagal. Silakan tunggu hingga masa kunci berakhir.', 'error');
    return;
  }

  const userInput = document.getElementById('login-username').value.trim();
  const passInput = document.getElementById('login-password').value;
  if (!userInput || !passInput) {
    showToast('Username dan Password wajib diisi.', 'error');
    return;
  }

  const btn = e.target.querySelector('button[type="submit"]');
  const origHtml = btn ? btn.innerHTML : '';

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Memverifikasi ke Server...';
  }

  try {
    const res = await apiPost({
      action: 'admin_login',
      username: userInput,
      password: passInput
    });

    if (!res || !res.success) {
      const state = recordFailedLoginAttempt();
      const sisa = Math.max(0, MAX_LOGIN_ATTEMPTS - state.attempts);
      if (state.lockedUntil > Date.now()) {
        showToast('Login dikunci selama 5 menit karena 5x percobaan gagal.', 'error');
      } else {
        showToast(`${res?.message || 'Username atau Password salah.'} (Sisa percobaan: ${sisa})`, 'error');
      }
      return;
    }

    clearLoginGuard();
    const now = Date.now();
    adminSessionAuth = {
      username: userInput,
      password: passInput,
      loginAt: now,
      lastActivityAt: now
    };
    lastActivityTouch = now;
    resetAdminIdleTimer();

    appState.applicants = Array.isArray(res.pendaftar)
      ? res.pendaftar.map(normalizeServerRecord)
      : [];
    appState.adminLoadedFromServer = true;
    appState.serverConnected = true;

    applyServerSettingsAndMajors(res.settings, res.jurusan);
    saveStateToStorage();
    renderAllPublicViews();

    closeModal('admin-login-modal');
    document.getElementById('login-username').value = '';
    document.getElementById('login-password').value = '';
    updateAdminNavButton();
    showToast(`Selamat datang, ${userInput}! Sesi aktif (auto-logout saat refresh / 15 menit idle).`, 'success');
    navigateTo('admin');
  } catch (err) {
    console.error('Admin login error:', err);
    showToast('Gagal terhubung ke server autentikasi Google Sheets.', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
}

async function refreshAdminFromServer(showNotify = false) {
  const auth = getAdminSessionAuth();
  if (!auth) return;

  try {
    const res = await apiPost({
      action: 'admin_login',
      username: auth.username,
      password: auth.password
    });

    if (res && res.success) {
      appState.applicants = Array.isArray(res.pendaftar)
        ? res.pendaftar.map(normalizeServerRecord)
        : [];
      appState.adminLoadedFromServer = true;
      applyServerSettingsAndMajors(res.settings, res.jurusan);
      saveStateToStorage();
      renderAllPublicViews();
      renderAdminSummary();
      renderAdminApplicantsTable();
      if (showNotify) {
        showToast('Data terbaru berhasil dimuat dari Google Sheets.', 'success');
      }
    }
  } catch (err) {
    if (showNotify) {
      showToast('Gagal menyegarkan data dari Google Sheets.', 'error');
    }
  }
}

function adminLogout(reasonMessage = 'Anda telah keluar dari Panel Administrator.') {
  adminSessionAuth = null;
  if (adminIdleTimer) {
    clearTimeout(adminIdleTimer);
    adminIdleTimer = null;
  }
  appState.applicants = [];
  appState.adminLoadedFromServer = false;
  document.getElementById('admin-logged-username').textContent = '-';
  updateAdminNavButton();
  showToast(reasonMessage, 'info');
  navigateTo('beranda');
}

function switchAdminTab(tabName) {
  if (!isAdminLoggedIn()) {
    openModal('admin-login-modal');
    return;
  }

  document.querySelectorAll('.admin-tab-panel').forEach(p => p.classList.add('hidden'));
  document.getElementById(`admin-panel-${tabName}`).classList.remove('hidden');

  document.querySelectorAll('.admin-tab-btn').forEach(btn => {
    if (btn.dataset.admintab === tabName) {
      btn.className = 'admin-tab-btn px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-2 bg-sahid-navy text-white shadow-sm';
    } else {
      btn.className = 'admin-tab-btn px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-2 text-slate-600 hover:bg-sahid-panel';
    }
  });

  if (tabName === 'ringkasan') renderAdminSummary();
  if (tabName === 'pendaftar') renderAdminApplicantsTable();
  if (tabName === 'pengaturan') renderAdminSettingsForm();
  if (tabName === 'jurusan-admin') renderAdminMajorsList();
  if (tabName === 'keamanan') {
    const auth = getAdminSessionAuth();
    document.getElementById('cred-new-user').value = auth?.username || '';
  }
}

function renderAdminDashboard() {
  const auth = getAdminSessionAuth();
  if (!auth) {
    navigateTo('beranda');
    openModal('admin-login-modal');
    return;
  }
  document.getElementById('admin-logged-username').textContent = auth.username;

  const filterMaj = document.getElementById('admin-filter-major');
  filterMaj.innerHTML = `<option value="">Semua Jurusan (Pilihan 1)</option>` +
    appState.majors.map(m => `<option value="${escapeHtml(m.name)}">${escapeHtml(m.name)}</option>`).join('');

  switchAdminTab('ringkasan');
  if (!appState.adminLoadedFromServer) {
    refreshAdminFromServer(false);
  }
}

function matchesPathway(jalurVal, pathwayName) {
  const j = String(jalurVal || '').trim().toLowerCase();
  const p = String(pathwayName || '').trim().toLowerCase();
  if (j === p) return true;
  if (p === 'jalur reguler' && j === 'reguler') return true;
  return false;
}

function renderAdminSummary() {
  const total = appState.applicants.length;
  const totalQuota = appState.majors.reduce((acc, m) => acc + Number(m.quota || 0), 0);
  const accepted = appState.applicants.filter(a => a.status === 'Diterima').length;
  const pending = appState.applicants.filter(a => a.status === 'Menunggu Verifikasi').length;

  document.getElementById('admin-kpi-cards').innerHTML = `
    <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
      <div class="text-xs font-bold uppercase text-slate-500">Total Pendaftar Masuk</div>
      <div class="text-3xl font-extrabold text-sahid-navy mt-1">${total}</div>
      <div class="text-xs text-slate-500 mt-1">Dari total kuota ${totalQuota} kursi</div>
    </div>
    <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
      <div class="text-xs font-bold uppercase text-slate-500">Menunggu Verifikasi</div>
      <div class="text-3xl font-extrabold text-amber-600 mt-1">${pending}</div>
      <div class="text-xs text-slate-500 mt-1">Perlu pengecekan berkas fisik</div>
    </div>
    <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
      <div class="text-xs font-bold uppercase text-slate-500">Status Diterima</div>
      <div class="text-3xl font-extrabold text-emerald-600 mt-1">${accepted}</div>
      <div class="text-xs text-slate-500 mt-1">Calon murid lulus seleksi</div>
    </div>
    <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
      <div class="text-xs font-bold uppercase text-slate-500">Sisa Kuota Keseluruhan</div>
      <div class="text-3xl font-extrabold text-sahid-dark mt-1">${Math.max(0, totalQuota - total)}</div>
      <div class="text-xs text-slate-500 mt-1">${appState.majors.length} Kompetensi Keahlian</div>
    </div>
  `;

  document.getElementById('admin-major-stats').innerHTML = appState.majors.map(m => {
    const count = getMajorCount(m.name);
    const pct = m.quota > 0 ? Math.min(100, Math.round((count / m.quota) * 100)) : 0;
    return `
      <div>
        <div class="flex justify-between text-xs font-bold mb-1.5">
          <span class="text-sahid-dark">${escapeHtml(m.name)} (${escapeHtml(m.code)})</span>
          <span class="text-sahid-navy">${count} / ${m.quota} Kursi (${pct}%)</span>
        </div>
        <div class="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
          <div class="h-full bg-sahid-navy rounded-full" style="width: ${pct}%"></div>
        </div>
      </div>
    `;
  }).join('');

  const pathways = ['Jalur Reguler', 'Jalur SPMB Bersama', 'Jalur Pindahan/Mutasi'];
  document.getElementById('admin-pathway-stats').innerHTML = pathways.map(p => {
    const cnt = appState.applicants.filter(a => matchesPathway(a.jalur, p)).length;
    const pct = total > 0 ? Math.round((cnt / total) * 100) : 0;
    return `
      <div>
        <div class="flex justify-between text-xs font-bold mb-1.5">
          <span class="text-slate-700">${escapeHtml(p)}</span>
          <span class="text-sahid-navy">${cnt} Pendaftar (${pct}%)</span>
        </div>
        <div class="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
          <div class="h-full bg-sahid-gold rounded-full" style="width: ${pct}%"></div>
        </div>
      </div>
    `;
  }).join('');
}

function getFilteredApplicants() {
  const q = (document.getElementById('admin-search-input')?.value || '').trim().toLowerCase();
  const fMaj = document.getElementById('admin-filter-major')?.value || '';
  const fStat = document.getElementById('admin-filter-status')?.value || '';

  return appState.applicants.filter(a => {
    const matchQ = !q ||
      a.nama.toLowerCase().includes(q) ||
      a.noPendaftaran.toLowerCase().includes(q) ||
      a.nisn.includes(q) ||
      a.asalSekolah.toLowerCase().includes(q);
    const matchMaj = !fMaj || a.jurusan1 === fMaj;
    const matchStat = !fStat || a.status === fStat;
    return matchQ && matchMaj && matchStat;
  });
}

function renderAdminApplicantsTable() {
  const filtered = getFilteredApplicants();

  document.getElementById('admin-filtered-count').textContent = filtered.length;
  const tbody = document.getElementById('admin-applicants-tbody');

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="py-10 px-4 text-center text-sm text-slate-500">
          Belum ada data pendaftar yang sesuai dengan kriteria pencarian/filter.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.slice().reverse().map(a => {
    const c = a.docsChecklist || {};
    const docCount = [c.akta, c.kk, c.rapor, c.foto, c.skl].filter(Boolean).length;
    return `
      <tr class="hover:bg-slate-50/80 transition">
        <td class="py-3.5 px-4">
          <div class="font-extrabold text-sahid-navy text-xs">${escapeHtml(a.noPendaftaran)}</div>
          <div class="text-[11px] text-slate-500">${escapeHtml(a.tanggalDaftar)}</div>
        </td>
        <td class="py-3.5 px-4">
          <div class="font-bold text-slate-900">${escapeHtml(a.nama)}</div>
          <div class="text-xs text-slate-500">NISN: ${escapeHtml(a.nisn)}</div>
        </td>
        <td class="py-3.5 px-4 text-xs text-slate-700">${escapeHtml(a.asalSekolah)}</td>
        <td class="py-3.5 px-4">
          <div class="text-xs font-bold text-sahid-dark">${escapeHtml(a.jurusan1)}</div>
          <div class="text-[11px] text-slate-500">${escapeHtml(a.jalur)}</div>
        </td>
        <td class="py-3.5 px-4">
          <span class="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${docCount === 5 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}">
            ${docCount}/5 Berkas
          </span>
        </td>
        <td class="py-3.5 px-4">
          <span class="inline-block px-2.5 py-1 rounded-full text-xs font-extrabold border ${getStatusBadgeClass(a.status)}">
            ${escapeHtml(a.status)}
          </span>
        </td>
        <td class="py-3.5 px-4 text-right">
          <button type="button" onclick="openVerifyModal('${escapeHtml(a.noPendaftaran)}')" class="px-3 py-1.5 rounded-lg bg-sahid-navy hover:bg-sahid-dark text-white text-xs font-bold transition">
            Verifikasi
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

function openVerifyModal(noReg) {
  const app = appState.applicants.find(a => a.noPendaftaran === noReg);
  if (!app) return;

  document.getElementById('verify-reg-id').value = app.noPendaftaran;
  document.getElementById('verify-modal-title').textContent = `${app.noPendaftaran} — ${app.nama}`;

  document.getElementById('verify-biodata-summary').innerHTML = `
    ${app.foto ? `<div class="sm:col-span-2 flex items-center gap-3 pb-1"><img src="${escapeHtml(app.foto)}" alt="Pas Foto" class="w-16 h-20 object-cover rounded-lg border border-sahid-border bg-white" /><div class="text-[11px] text-slate-500">Pas Foto unggahan pendaftar online</div></div>` : ''}
    <div><span class="text-slate-500">NISN / NIK:</span> <strong>${escapeHtml(app.nisn)}</strong> / ${escapeHtml(app.nik)}</div>
    <div><span class="text-slate-500">Asal Sekolah:</span> <strong>${escapeHtml(app.asalSekolah)}</strong> (Rapor: ${escapeHtml(app.nilaiRapor)})</div>
    <div><span class="text-slate-500">Pilihan 1 & 2:</span> <strong>${escapeHtml(app.jurusan1)}</strong> / ${escapeHtml(app.jurusan2)}</div>
    <div><span class="text-slate-500">Jalur:</span> <strong>${escapeHtml(app.jalur)}</strong></div>
    <div><span class="text-slate-500">WA Siswa / Ortu:</span> ${escapeHtml(app.waSiswa)} / ${escapeHtml(app.waOrtu)}</div>
    <div><span class="text-slate-500">Alamat:</span> ${escapeHtml(app.alamat)}</div>
  `;

  const c = app.docsChecklist || {};
  document.getElementById('doc-akta').checked = !!c.akta;
  document.getElementById('doc-kk').checked = !!c.kk;
  document.getElementById('doc-rapor').checked = !!c.rapor;
  document.getElementById('doc-foto').checked = !!c.foto;
  document.getElementById('doc-skl').checked = !!c.skl;

  document.getElementById('verify-status').value = app.status;
  document.getElementById('verify-interview').value = app.jadwalWawancara || '';
  document.getElementById('verify-notes').value = app.catatanPanitia || '';

  openModal('verify-modal');
}

async function saveVerification(e) {
  e.preventDefault();
  const auth = getAdminSessionAuth();
  if (!auth) {
    showToast('Sesi admin berakhir. Silakan login kembali.', 'error');
    return;
  }

  const noReg = document.getElementById('verify-reg-id').value;
  const idx = appState.applicants.findIndex(a => a.noPendaftaran === noReg);
  if (idx === -1) return;

  const docsChecklist = {
    akta: document.getElementById('doc-akta').checked,
    kk: document.getElementById('doc-kk').checked,
    rapor: document.getElementById('doc-rapor').checked,
    foto: document.getElementById('doc-foto').checked,
    skl: document.getElementById('doc-skl').checked
  };

  const berkasLabels = [];
  if (docsChecklist.akta) berkasLabels.push('Akta Kelahiran');
  if (docsChecklist.kk) berkasLabels.push('Kartu Keluarga');
  if (docsChecklist.rapor) berkasLabels.push('Rapor Sem 1-5');
  if (docsChecklist.foto) berkasLabels.push('Pas Foto 3x4');
  if (docsChecklist.skl) berkasLabels.push('SKL / Ijazah');

  const statusVal = document.getElementById('verify-status').value;
  const interviewVal = document.getElementById('verify-interview').value.trim();
  const notesVal = document.getElementById('verify-notes').value.trim();
  const combinedCatatan = interviewVal ? `[Jadwal: ${interviewVal}] ${notesVal}` : notesVal;

  const btn = e.target.querySelector('button[type="submit"]');
  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Menyimpan ke Server...';
  }

  try {
    const res = await apiPost({
      action: 'admin_update_pendaftar',
      username: auth.username,
      password: auth.password,
      noPendaftaran: noReg,
      status: statusVal,
      berkas: berkasLabels.join(', '),
      catatan: combinedCatatan
    });

    if (!res || !res.success) {
      showToast(res?.message || 'Gagal menyimpan verifikasi ke Google Sheets.', 'error');
      return;
    }

    appState.applicants[idx].docsChecklist = docsChecklist;
    appState.applicants[idx].berkas = berkasLabels.join(', ');
    appState.applicants[idx].status = statusVal;
    appState.applicants[idx].jadwalWawancara = interviewVal;
    appState.applicants[idx].catatanPanitia = notesVal;

    saveStateToStorage();
    closeModal('verify-modal');
    renderAdminApplicantsTable();
    renderAdminSummary();
    showToast(`Status verifikasi ${noReg} berhasil disimpan ke Google Sheets.`, 'success');
  } catch (err) {
    showToast('Gagal terhubung ke server Google Sheets saat menyimpan verifikasi.', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
}

function deleteApplicantFromModal() {
  const noReg = document.getElementById('verify-reg-id').value;
  const auth = getAdminSessionAuth();
  if (!auth) return;

  closeModal('verify-modal');
  showConfirm('Hapus Data Pendaftar', `Apakah Anda yakin ingin menghapus data pendaftar ${noReg} secara permanen dari Google Sheets?`, async () => {
    try {
      const res = await apiPost({
        action: 'admin_delete_pendaftar',
        username: auth.username,
        password: auth.password,
        noPendaftaran: noReg
      });

      if (!res || !res.success) {
        showToast(res?.message || 'Gagal menghapus data dari Google Sheets.', 'error');
        return;
      }

      appState.applicants = appState.applicants.filter(a => a.noPendaftaran !== noReg);
      saveStateToStorage();
      renderAdminApplicantsTable();
      renderAdminSummary();
      await syncWithGoogleSheets(true);
      showToast(`Data pendaftar ${noReg} telah dihapus dari server.`, 'info');
    } catch (err) {
      showToast('Gagal terhubung ke server saat menghapus data.', 'error');
    }
  });
}

function openOfflineModal() {
  const opts = appState.majors.map(m => `<option value="${escapeHtml(m.name)}">${escapeHtml(m.name)}</option>`).join('');
  document.getElementById('off-jurusan1').innerHTML = opts;
  document.getElementById('off-jurusan2').innerHTML = opts;
  if (appState.majors.length > 1) {
    document.getElementById('off-jurusan2').selectedIndex = 1;
  }
  openModal('offline-modal');
}

async function saveOfflineApplicant(e) {
  e.preventDefault();
  const auth = getAdminSessionAuth();
  if (!auth) {
    showToast('Sesi admin berakhir. Silakan login kembali.', 'error');
    return;
  }
  const nisn = document.getElementById('off-nisn').value.trim();
  const nik = document.getElementById('off-nik').value.trim();
  const j1 = document.getElementById('off-jurusan1').value;
  const j2 = document.getElementById('off-jurusan2').value;

  if (!/^\d{10}$/.test(nisn)) {
    showToast('NISN harus 10 digit angka.', 'error');
    return;
  }
  if (!/^\d{16}$/.test(nik)) {
    showToast('NIK harus 16 digit angka.', 'error');
    return;
  }
  if (j1 === j2) {
    showToast('Pilihan Jurusan 1 dan 2 tidak boleh sama.', 'error');
    return;
  }

  const btn = e.target.querySelector('button[type="submit"]');
  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Menyimpan...';
  }

  const statusAwal = document.getElementById('off-status').value;
  const isComplete = statusAwal === 'Berkas Lengkap' || statusAwal === 'Diterima';

  try {
    const res = await apiPost({
      action: 'daftar',
      data: {
        nama: document.getElementById('off-nama').value.trim(),
        nisn: nisn,
        nik: nik,
        jk: document.getElementById('off-jk').value,
        tempatLahir: document.getElementById('off-tempatLahir').value.trim(),
        tanggalLahir: document.getElementById('off-tanggalLahir').value,
        asalSekolah: document.getElementById('off-sekolah').value.trim(),
        jalur: document.getElementById('off-jalur').value,
        jurusan1: j1,
        jurusan2: j2,
        namaOrtu: document.getElementById('off-ortu').value.trim(),
        noWa: document.getElementById('off-wa').value.trim(),
        alamat: document.getElementById('off-alamat').value.trim()
      }
    });

    if (!res || !res.success) {
      showToast(res?.message || 'Gagal menambahkan pendaftar offline.', 'error');
      return;
    }

    const noReg = res.record.noPendaftaran;
    if (statusAwal !== 'Menunggu Verifikasi' || isComplete) {
      await apiPost({
        action: 'admin_update_pendaftar',
        username: auth.username,
        password: auth.password,
        noPendaftaran: noReg,
        status: statusAwal,
        berkas: isComplete ? 'Akta Kelahiran, Kartu Keluarga, Rapor Sem 1-5, Pas Foto 3x4, SKL / Ijazah' : '',
        catatan: '[Jadwal: Dijadwalkan di Sekretariat SPMB] Pendaftaran diinput langsung melalui Sekretariat SPMB SMK Sahid Jakarta.'
      });
    }

    closeModal('offline-modal');
    e.target.reset();
    await refreshAdminFromServer(false);
    showToast(`Pendaftar offline berhasil ditambahkan (${noReg}) ke Google Sheets.`, 'success');
  } catch (err) {
    showToast('Gagal terhubung ke server Google Sheets.', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
}

/**
 * Menghitung lebar kolom otomatis untuk sheet Excel berdasarkan panjang teks maksimum tiap kolom.
 */
function computeSheetColWidths(aoa, minWidth = 10, maxWidth = 42) {
  if (!aoa || aoa.length === 0) return [];
  const colCount = aoa[0].length;
  const widths = new Array(colCount).fill(minWidth);
  for (const row of aoa) {
    for (let i = 0; i < colCount; i++) {
      const cellLen = String(row[i] ?? '').length + 2;
      if (cellLen > widths[i]) {
        widths[i] = Math.min(maxWidth, cellLen);
      }
    }
  }
  return widths.map(wch => ({ wch }));
}

function exportApplicantsExcel() {
  if (!isAdminLoggedIn()) {
    showToast('Akses ditolak. Fitur export Excel hanya untuk Admin.', 'error');
    return;
  }

  if (typeof XLSX === 'undefined') {
    showToast('Library Excel belum termuat. Periksa koneksi internet lalu muat ulang halaman.', 'error');
    return;
  }

  if (appState.applicants.length === 0) {
    showToast('Belum ada data pendaftar untuk diekspor.', 'info');
    return;
  }

  const filtered = getFilteredApplicants();
  if (filtered.length === 0) {
    showToast('Tidak ada data pendaftar yang sesuai filter saat ini.', 'info');
    return;
  }

  const headers = [
    'No', 'No. Pendaftaran', 'Tanggal Daftar', 'Nama Lengkap', 'NISN', 'NIK',
    'Jenis Kelamin', 'Tempat Lahir', 'Tanggal Lahir', 'Agama', 'Asal Sekolah',
    'NPSN', 'Status Sekolah', 'Tahun Lulus', 'Nilai Rapor', 'Jalur Pendaftaran',
    'Pilihan Jurusan 1', 'Pilihan Jurusan 2', 'Nama Ayah', 'Pekerjaan Ayah',
    'Nama Ibu', 'Pekerjaan Ibu', 'WA Siswa', 'WA Ortu', 'Email', 'Alamat',
    'Status Seleksi', 'Berkas Terverifikasi', 'Jadwal Wawancara', 'Catatan Panitia'
  ];

  const rows = filtered.map((a, idx) => {
    const c = a.docsChecklist || {};
    const docCount = [c.akta, c.kk, c.rapor, c.foto, c.skl].filter(Boolean).length;
    return [
      idx + 1,
      String(a.noPendaftaran || ''),
      String(a.tanggalDaftar || ''),
      String(a.nama || ''),
      String(a.nisn || ''),
      String(a.nik || ''),
      String(a.jenisKelamin || ''),
      String(a.tempatLahir || ''),
      String(a.tanggalLahir || ''),
      String(a.agama || ''),
      String(a.asalSekolah || ''),
      String(a.npsn || ''),
      String(a.statusSekolah || ''),
      String(a.tahunLulus || ''),
      String(a.nilaiRapor || ''),
      String(a.jalur || ''),
      String(a.jurusan1 || ''),
      String(a.jurusan2 || ''),
      String(a.namaAyah || ''),
      String(a.pekerjaanAyah || ''),
      String(a.namaIbu || ''),
      String(a.pekerjaanIbu || ''),
      String(a.waSiswa || ''),
      String(a.waOrtu || ''),
      String(a.email || ''),
      String(a.alamat || ''),
      String(a.status || ''),
      `${docCount}/5 Berkas`,
      String(a.jadwalWawancara || ''),
      String(a.catatanPanitia || '')
    ];
  });

  const dataAoa = [headers, ...rows];
  const wsData = XLSX.utils.aoa_to_sheet(dataAoa);
  wsData['!cols'] = computeSheetColWidths(dataAoa);

  // Sheet 2: Ringkasan & Kuota
  const total = appState.applicants.length;
  const totalQuota = appState.majors.reduce((acc, m) => acc + Number(m.quota || 0), 0);
  const accepted = appState.applicants.filter(a => a.status === 'Diterima').length;
  const pending = appState.applicants.filter(a => a.status === 'Menunggu Verifikasi').length;

  const summaryAoa = [
    ['RINGKASAN SPMB ONLINE SMK SAHID JAKARTA', ''],
    ['Tahun Pelajaran', String(appState.settings.tahunPelajaran || '')],
    ['Tanggal Export', new Date().toLocaleString('id-ID')],
    ['Total Pendaftar Masuk', total],
    ['Menunggu Verifikasi', pending],
    ['Status Diterima', accepted],
    ['Total Kuota Kursi', totalQuota],
    ['Sisa Kuota Keseluruhan', Math.max(0, totalQuota - total)],
    [],
    ['REKAPITULASI PER KOMPETENSI KEAHLIAN', '', '', '', '', ''],
    ['Kode', 'Kompetensi Keahlian', 'Kuota', 'Pendaftar (Pilihan 1)', 'Diterima', 'Sisa Kursi'],
    ...appState.majors.map(m => {
      const count = getMajorCount(m.name);
      const majorAccepted = appState.applicants.filter(a => a.jurusan1 === m.name && a.status === 'Diterima').length;
      const quota = Number(m.quota || 0);
      return [m.code, m.name, quota, count, majorAccepted, Math.max(0, quota - count)];
    }),
    [],
    ['REKAPITULASI PER JALUR PENDAFTARAN', ''],
    ['Jalur', 'Jumlah Pendaftar'],
    ...['Jalur Reguler', 'Jalur SPMB Bersama', 'Jalur Pindahan/Mutasi'].map(p => [
      p,
      appState.applicants.filter(a => matchesPathway(a.jalur, p)).length
    ])
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryAoa);
  wsSummary['!cols'] = computeSheetColWidths(summaryAoa, 14, 40);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsData, 'Data Pendaftar');
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan & Kuota');

  const fileName = `Data_SPMB_SMK_Sahid_Jakarta_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, fileName);

  const isFiltered = filtered.length < appState.applicants.length;
  showToast(
    isFiltered
      ? `File Excel (.XLSX) berhasil diunduh (${filtered.length} data sesuai filter).`
      : `File Excel (.XLSX) berhasil diunduh (${filtered.length} data pendaftar).`,
    'success'
  );
}

/**
 * Mengembalikan label filter aktif untuk dicantumkan pada header laporan PDF/Cetak.
 */
function getActiveAdminFilterLabel() {
  const parts = [];
  const q = (document.getElementById('admin-search-input')?.value || '').trim();
  const fMaj = document.getElementById('admin-filter-major')?.value || '';
  const fStat = document.getElementById('admin-filter-status')?.value || '';
  if (fMaj) parts.push(`Jurusan: ${fMaj}`);
  if (fStat) parts.push(`Status: ${fStat}`);
  if (q) parts.push(`Pencarian: "${q}"`);
  return parts.length > 0 ? parts.join(' | ') : 'Semua Data Pendaftar';
}

function exportApplicantsPDF() {
  if (!isAdminLoggedIn()) {
    showToast('Akses ditolak. Fitur export PDF hanya untuk Admin.', 'error');
    return;
  }

  if (!window.jspdf || !window.jspdf.jsPDF) {
    showToast('Library PDF belum termuat. Periksa koneksi internet lalu muat ulang halaman.', 'error');
    return;
  }

  if (appState.applicants.length === 0) {
    showToast('Belum ada data pendaftar untuk diekspor.', 'info');
    return;
  }

  const filtered = getFilteredApplicants();
  if (filtered.length === 0) {
    showToast('Tidak ada data pendaftar yang sesuai filter saat ini.', 'info');
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  if (typeof doc.autoTable !== 'function') {
    showToast('Plugin tabel PDF belum termuat. Silakan muat ulang halaman.', 'error');
    return;
  }

  const pageWidth = doc.internal.pageSize.getWidth();
  const filterLabel = getActiveAdminFilterLabel();
  const printDate = new Date().toLocaleString('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short'
  });

  // Header Kop Laporan
  doc.setFillColor(8, 43, 97); // #082b61
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setFillColor(245, 202, 101); // #f5ca65
  doc.rect(0, 24, pageWidth, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('LAPORAN DATA PENDAFTAR SPMB ONLINE - SMK SAHID JAKARTA', 14, 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Tahun Pelajaran: ${appState.settings.tahunPelajaran || '-'}   |   Filter: ${filterLabel}   |   Dicetak: ${printDate}`,
    14,
    18
  );

  // Ringkasan KPI singkat
  const total = appState.applicants.length;
  const accepted = appState.applicants.filter(a => a.status === 'Diterima').length;
  const pending = appState.applicants.filter(a => a.status === 'Menunggu Verifikasi').length;
  const totalQuota = appState.majors.reduce((acc, m) => acc + Number(m.quota || 0), 0);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(
    `Ringkasan: Total Masuk ${total} Pendaftar  |  Diterima: ${accepted}  |  Menunggu Verifikasi: ${pending}  |  Total Kuota: ${totalQuota} Kursi  |  Data Ditampilkan: ${filtered.length}`,
    14,
    32
  );

  // Tabel Data Pendaftar
  const tableHead = [[
    'No', 'No. Daftar', 'Nama Lengkap', 'NISN', 'Asal Sekolah',
    'Jalur', 'Pilihan Jurusan 1', 'No. WA Siswa', 'Berkas', 'Status Seleksi', 'Jadwal Wawancara'
  ]];

  const tableBody = filtered.map((a, idx) => {
    const c = a.docsChecklist || {};
    const docCount = [c.akta, c.kk, c.rapor, c.foto, c.skl].filter(Boolean).length;
    return [
      idx + 1,
      a.noPendaftaran || '-',
      a.nama || '-',
      a.nisn || '-',
      a.asalSekolah || '-',
      a.jalur || '-',
      a.jurusan1 || '-',
      a.waSiswa || '-',
      `${docCount}/5`,
      a.status || '-',
      a.jadwalWawancara || '-'
    ];
  });

  doc.autoTable({
    head: tableHead,
    body: tableBody,
    startY: 36,
    margin: { left: 14, right: 14, bottom: 18 },
    styles: {
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      valign: 'middle'
    },
    headStyles: {
      fillColor: [8, 43, 97],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.8
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { cellWidth: 25, fontStyle: 'bold' },
      3: { cellWidth: 22 },
      8: { halign: 'center', cellWidth: 13 }
    },
    didDrawPage: (data) => {
      const pageCount = doc.internal.getNumberOfPages();
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Portal SPMB Online SMK Sahid Jakarta — Dokumen Resmi Panitia`,
        14,
        pageHeight - 8
      );
      doc.text(
        `Halaman ${data.pageNumber} dari ${pageCount}`,
        pageWidth - 14,
        pageHeight - 8,
        { align: 'right' }
      );
    }
  });

  // Tabel Rekapitulasi Kuota per Jurusan
  let nextY = (doc.lastAutoTable?.finalY || 40) + 10;
  const pageHeight = doc.internal.pageSize.getHeight();
  if (nextY > pageHeight - 55) {
    doc.addPage();
    nextY = 18;
  }

  doc.setTextColor(8, 43, 97);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Rekapitulasi Kuota per Kompetensi Keahlian', 14, nextY);

  const majorHead = [['Kode', 'Kompetensi Keahlian', 'Kuota Kursi', 'Pendaftar (Pilihan 1)', 'Status Diterima', 'Sisa Kursi']];
  const majorBody = appState.majors.map(m => {
    const count = getMajorCount(m.name);
    const majorAccepted = appState.applicants.filter(a => a.jurusan1 === m.name && a.status === 'Diterima').length;
    const quota = Number(m.quota || 0);
    return [m.code, m.name, quota, count, majorAccepted, Math.max(0, quota - count)];
  });

  doc.autoTable({
    head: majorHead,
    body: majorBody,
    startY: nextY + 3,
    margin: { left: 14, right: 14, bottom: 18 },
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [6, 29, 69], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 20, fontStyle: 'bold' },
      2: { halign: 'center' },
      3: { halign: 'center' },
      4: { halign: 'center' },
      5: { halign: 'center' }
    }
  });

  const fileName = `Laporan_SPMB_SMK_Sahid_Jakarta_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(fileName);

  const isFiltered = filtered.length < appState.applicants.length;
  showToast(
    isFiltered
      ? `File PDF berhasil diunduh (${filtered.length} data sesuai filter).`
      : `File PDF berhasil diunduh (${filtered.length} data pendaftar).`,
    'success'
  );
}

function printApplicantsReport() {
  if (!isAdminLoggedIn()) {
    showToast('Akses ditolak. Fitur cetak laporan hanya untuk Admin.', 'error');
    return;
  }

  if (appState.applicants.length === 0) {
    showToast('Belum ada data pendaftar untuk dicetak.', 'info');
    return;
  }

  const filtered = getFilteredApplicants();
  if (filtered.length === 0) {
    showToast('Tidak ada data pendaftar yang sesuai filter saat ini.', 'info');
    return;
  }

  const printWin = window.open('', '_blank', 'width=1100,height=750');
  if (!printWin) {
    showToast('Popup diblokir browser. Izinkan popup atau gunakan tombol Export PDF (.PDF).', 'error');
    return;
  }

  const filterLabel = getActiveAdminFilterLabel();
  const printDate = new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
  const logoUrl = new URL('assets/logo_smk_sahid.png', window.location.href).href;
  const total = appState.applicants.length;
  const accepted = appState.applicants.filter(a => a.status === 'Diterima').length;
  const pending = appState.applicants.filter(a => a.status === 'Menunggu Verifikasi').length;
  const totalQuota = appState.majors.reduce((acc, m) => acc + Number(m.quota || 0), 0);

  const rowsHtml = filtered.map((a, idx) => {
    const c = a.docsChecklist || {};
    const docCount = [c.akta, c.kk, c.rapor, c.foto, c.skl].filter(Boolean).length;
    return `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td><strong>${escapeHtml(a.noPendaftaran || '-')}</strong></td>
        <td>${escapeHtml(a.nama || '-')}</td>
        <td>${escapeHtml(a.nisn || '-')}</td>
        <td>${escapeHtml(a.asalSekolah || '-')}</td>
        <td>${escapeHtml(a.jalur || '-')}</td>
        <td>${escapeHtml(a.jurusan1 || '-')}</td>
        <td>${escapeHtml(a.waSiswa || '-')}</td>
        <td style="text-align:center;">${docCount}/5</td>
        <td>${escapeHtml(a.status || '-')}</td>
        <td>${escapeHtml(a.jadwalWawancara || '-')}</td>
      </tr>
    `;
  }).join('');

  const majorRowsHtml = appState.majors.map(m => {
    const count = getMajorCount(m.name);
    const majorAccepted = appState.applicants.filter(a => a.jurusan1 === m.name && a.status === 'Diterima').length;
    const quota = Number(m.quota || 0);
    return `
      <tr>
        <td style="text-align:center;"><strong>${escapeHtml(m.code)}</strong></td>
        <td>${escapeHtml(m.name)}</td>
        <td style="text-align:center;">${quota}</td>
        <td style="text-align:center;">${count}</td>
        <td style="text-align:center;">${majorAccepted}</td>
        <td style="text-align:center;">${Math.max(0, quota - count)}</td>
      </tr>
    `;
  }).join('');

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Cetak Laporan SPMB - SMK Sahid Jakarta</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
    body { margin: 0; color: #0f172a; font-size: 11px; }
    .kop { border-bottom: 3px double #082b61; padding-bottom: 10px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; }
    .kop h1 { margin: 0; font-size: 16px; color: #082b61; letter-spacing: 0.3px; }
    .kop p { margin: 3px 0 0; font-size: 11px; color: #475569; }
    .meta { text-align: right; font-size: 10px; color: #475569; }
    .kpi { display: flex; gap: 12px; margin-bottom: 12px; flex-wrap: wrap; }
    .kpi-box { background: #f3f7ff; border: 1px solid #b5d5ff; border-radius: 6px; padding: 6px 12px; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: left; vertical-align: top; }
    th { background: #082b61; color: #ffffff; font-size: 10px; text-transform: uppercase; }
    tr:nth-child(even) td { background: #f8fafc; }
    h2 { font-size: 12px; color: #082b61; margin: 12px 0 6px; }
    .ttd { margin-top: 18px; display: flex; justify-content: flex-end; }
    .ttd-box { width: 240px; text-align: center; font-size: 11px; }
    .ttd-space { height: 52px; }
    .no-print-bar { background: #082b61; color: #fff; padding: 8px 14px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .no-print-bar button { background: #f5ca65; color: #061d45; border: none; padding: 6px 14px; border-radius: 6px; font-weight: bold; cursor: pointer; }
    @media print { .no-print-bar { display: none; } }
  </style>
</head>
<body>
  <div class="no-print-bar">
    <span>Pratinjau Cetak Laporan SPMB SMK Sahid Jakarta (${filtered.length} data)</span>
    <button onclick="window.print()">Cetak Sekarang</button>
  </div>

  <div class="kop">
    <div style="display:flex;align-items:center;gap:12px;">
      <img src="${escapeHtml(logoUrl)}" alt="Logo SMK Sahid Jakarta" style="width:52px;height:52px;object-fit:contain;" />
      <div>
        <h1>SMK SAHID JAKARTA — PANITIA SPMB ONLINE</h1>
        <p>Laporan Data Calon Murid Baru Tahun Pelajaran ${escapeHtml(appState.settings.tahunPelajaran || '-')}</p>
        <p>Filter Aktif: <strong>${escapeHtml(filterLabel)}</strong></p>
      </div>
    </div>
    <div class="meta">
      <div>Dicetak: ${escapeHtml(printDate)}</div>
      <div>Data ditampilkan: <strong>${filtered.length}</strong> dari ${total} pendaftar</div>
    </div>
  </div>

  <div class="kpi">
    <div class="kpi-box">Total Pendaftar: <strong>${total}</strong></div>
    <div class="kpi-box">Diterima: <strong>${accepted}</strong></div>
    <div class="kpi-box">Menunggu Verifikasi: <strong>${pending}</strong></div>
    <div class="kpi-box">Total Kuota: <strong>${totalQuota} Kursi</strong></div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:28px;text-align:center;">No</th>
        <th>No. Daftar</th>
        <th>Nama Lengkap</th>
        <th>NISN</th>
        <th>Asal Sekolah</th>
        <th>Jalur</th>
        <th>Pilihan Jurusan 1</th>
        <th>No. WA</th>
        <th style="text-align:center;">Berkas</th>
        <th>Status Seleksi</th>
        <th>Jadwal Wawancara</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <h2>Rekapitulasi Kuota per Kompetensi Keahlian</h2>
  <table>
    <thead>
      <tr>
        <th style="width:65px;text-align:center;">Kode</th>
        <th>Kompetensi Keahlian</th>
        <th style="text-align:center;">Kuota</th>
        <th style="text-align:center;">Pendaftar (Pilihan 1)</th>
        <th style="text-align:center;">Diterima</th>
        <th style="text-align:center;">Sisa Kursi</th>
      </tr>
    </thead>
    <tbody>${majorRowsHtml}</tbody>
  </table>

  <div class="ttd">
    <div class="ttd-box">
      <div>Jakarta, ${escapeHtml(new Date().toLocaleDateString('id-ID', { dateStyle: 'long' }))}</div>
      <div>Ketua Panitia SPMB SMK Sahid Jakarta</div>
      <div class="ttd-space"></div>
      <div><strong>( ___________________________ )</strong></div>
    </div>
  </div>

  <script>
    window.addEventListener('load', function() {
      setTimeout(function() { window.print(); }, 250);
    });
  </script>
</body>
</html>`;

  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
}

function exportApplicantsCSV() {
  if (appState.applicants.length === 0) {
    showToast('Belum ada data pendaftar untuk diekspor.', 'info');
    return;
  }

  const headers = [
    'No_Pendaftaran', 'Tanggal_Daftar', 'Nama_Lengkap', 'NISN', 'NIK',
    'Jenis_Kelamin', 'Tempat_Lahir', 'Tanggal_Lahir', 'Asal_Sekolah',
    'Nilai_Rapor', 'Jalur_Pendaftaran', 'Pilihan_Jurusan_1', 'Pilihan_Jurusan_2',
    'Nama_Ayah', 'Nama_Ibu', 'WA_Siswa', 'WA_Ortu', 'Alamat', 'Status_Seleksi', 'Jadwal_Wawancara'
  ];

  const rows = appState.applicants.map(a => [
    a.noPendaftaran, a.tanggalDaftar, a.nama, `'${a.nisn}`, `'${a.nik}`,
    a.jenisKelamin, a.tempatLahir, a.tanggalLahir, a.asalSekolah,
    a.nilaiRapor, a.jalur, a.jurusan1, a.jurusan2,
    a.namaAyah, a.namaIbu, `'${a.waSiswa}`, `'${a.waOrtu}`, a.alamat, a.status, a.jadwalWawancara || ''
  ].map(val => `"${String(val || '').replace(/"/g, '""')}"`).join(','));

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Data_SPMB_SMK_Sahid_Jakarta_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('File Excel (.CSV) berhasil diunduh.', 'success');
}

// ---------------------------------------------------------
// 8. ADMIN TAB 3: PENGATURAN KONTEN & JADWAL
// ---------------------------------------------------------
function renderAdminSettingsForm() {
  const s = appState.settings;
  document.getElementById('set-tahun').value = s.tahunPelajaran;
  document.getElementById('set-status-buka').value = String(s.isOpen);
  document.getElementById('set-wa').value = s.waPanitia;
  document.getElementById('set-hero-title').value = s.heroTitle;
  document.getElementById('set-hero-subtitle').value = s.heroSubtitle;
  document.getElementById('set-docs').value = s.documents.join('\n');

  const wavesCont = document.getElementById('set-waves-container');
  wavesCont.innerHTML = s.waves.map((w, idx) => `
    <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
      <div class="flex items-center justify-between">
        <span class="text-xs font-extrabold text-sahid-navy">Gelombang ${idx + 1}</span>
        <label class="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
          <input type="radio" name="active-wave-radio" value="${idx}" ${w.active ? 'checked' : ''} />
          <span>Aktif</span>
        </label>
      </div>
      <input type="text" id="wave-name-${idx}" value="${escapeHtml(w.name)}" placeholder="Nama Gelombang" class="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold" />
      <input type="text" id="wave-period-${idx}" value="${escapeHtml(w.period)}" placeholder="Periode Tanggal" class="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs" />
      <input type="text" id="wave-promo-${idx}" value="${escapeHtml(w.promo)}" placeholder="Keterangan Promo" class="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs" />
    </div>
  `).join('');

  const faqCont = document.getElementById('set-faq-container');
  faqCont.innerHTML = s.faqs.map((f, idx) => renderFaqEditorRow(f, idx)).join('');
}

function renderFaqEditorRow(f, idx) {
  return `
    <div class="faq-editor-item p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
      <div class="flex justify-between items-center">
        <span class="text-xs font-bold text-sahid-navy">Pertanyaan #${idx + 1}</span>
        <button type="button" onclick="this.closest('.faq-editor-item').remove()" class="text-xs text-rose-600 hover:underline font-semibold">Hapus</button>
      </div>
      <input type="text" class="faq-q-input w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold" value="${escapeHtml(f.q)}" placeholder="Tulis pertanyaan..." required />
      <textarea rows="2" class="faq-a-input w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs" placeholder="Tulis jawaban..." required>${escapeHtml(f.a)}</textarea>
    </div>
  `;
}

function addFaqField() {
  const faqCont = document.getElementById('set-faq-container');
  const idx = faqCont.children.length;
  faqCont.insertAdjacentHTML('beforeend', renderFaqEditorRow({ q: '', a: '' }, idx));
}

async function saveAdminSettings(e) {
  e.preventDefault();
  const auth = getAdminSessionAuth();
  if (!auth) {
    showToast('Sesi admin berakhir. Silakan login kembali.', 'error');
    return;
  }

  const activeWaveIdx = parseInt(document.querySelector('input[name="active-wave-radio"]:checked')?.value || '0', 10);

  const updatedWaves = appState.settings.waves.map((_, idx) => ({
    name: document.getElementById(`wave-name-${idx}`).value.trim(),
    period: document.getElementById(`wave-period-${idx}`).value.trim(),
    promo: document.getElementById(`wave-promo-${idx}`).value.trim(),
    active: idx === activeWaveIdx
  }));

  const docsLines = document.getElementById('set-docs').value
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);

  const faqItems = [];
  document.querySelectorAll('.faq-editor-item').forEach(el => {
    const q = el.querySelector('.faq-q-input').value.trim();
    const a = el.querySelector('.faq-a-input').value.trim();
    if (q && a) faqItems.push({ q, a });
  });

  const tahun = document.getElementById('set-tahun').value.trim();
  const isOpen = document.getElementById('set-status-buka').value === 'true';
  const wa = document.getElementById('set-wa').value.replace(/[^0-9]/g, '');
  const heroTitle = document.getElementById('set-hero-title').value.trim();
  const heroSubtitle = document.getElementById('set-hero-subtitle').value.trim();

  const updatedSettings = {
    tahunPelajaran: tahun,
    isOpen: isOpen,
    waPanitia: wa,
    heroTitle: heroTitle,
    heroSubtitle: heroSubtitle,
    waves: updatedWaves,
    documents: docsLines,
    faqs: faqItems
  };

  const btn = e.target.querySelector('button[type="submit"]');
  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Menyimpan...';
  }

  try {
    const activeWave = updatedWaves[activeWaveIdx] || updatedWaves[0];
    const res = await apiPost({
      action: 'admin_save_settings',
      username: auth.username,
      password: auth.password,
      settings: {
        Tahun_Pelajaran: tahun,
        Status_SPMB: isOpen ? 'DIBUKA' : 'DITUTUP',
        Gelombang_Aktif: activeWave ? `${activeWave.name} (${activeWave.period})` : '',
        Info_Biaya: activeWave ? activeWave.promo : '',
        WA_Panitia: wa,
        Pengumuman: heroSubtitle,
        Hero_Title: heroTitle,
        Dokumen_JSON: JSON.stringify(docsLines),
        FAQ_JSON: JSON.stringify(faqItems)
      }
    });

    if (!res || !res.success) {
      showToast(res?.message || 'Gagal menyimpan pengaturan ke Google Sheets.', 'error');
      return;
    }

    appState.settings = updatedSettings;
    saveStateToStorage();
    renderAllPublicViews();
    showToast('Pengaturan konten & jadwal berhasil disimpan ke Google Sheets.', 'success');
  } catch (err) {
    console.error('Gagal menyimpan pengaturan ke server:', err);
    showToast('Gagal terhubung ke server Google Sheets. Pengaturan belum disimpan.', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
}

// ---------------------------------------------------------
// 9. ADMIN TAB 4: MANAJEMEN JURUSAN & KUOTA
// ---------------------------------------------------------
function renderAdminMajorsList() {
  const container = document.getElementById('admin-majors-list');
  container.innerHTML = appState.majors.map(m => {
    const count = getMajorCount(m.name);
    return `
      <div class="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col justify-between space-y-4">
        <div>
          <div class="flex items-center justify-between gap-2 mb-2">
            <span class="px-2.5 py-0.5 rounded-lg bg-sahid-panel border border-sahid-border text-sahid-navy text-xs font-extrabold">${escapeHtml(m.code)}</span>
            <span class="text-xs font-bold text-slate-600">Terisi: <strong>${count}</strong> / Kuota <strong>${m.quota}</strong></span>
          </div>
          <h4 class="text-lg font-extrabold text-sahid-dark">${escapeHtml(m.name)}</h4>
          <p class="text-xs text-slate-600 mt-1.5 leading-relaxed">${escapeHtml(m.desc)}</p>
          <div class="text-xs text-slate-500 mt-3 space-y-1">
            <div><strong>Fasilitas:</strong> ${escapeHtml(m.facilities)}</div>
            <div><strong>Karier:</strong> ${escapeHtml(m.careers)}</div>
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" onclick="openMajorModal('${escapeHtml(m.id)}')" class="px-3.5 py-1.5 rounded-lg bg-sahid-panel hover:bg-blue-100 text-sahid-navy text-xs font-bold transition">
            <i class="fa-solid fa-pen mr-1"></i>Edit Jurusan
          </button>
          <button type="button" onclick="deleteMajor('${escapeHtml(m.id)}')" class="px-3.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition">
            <i class="fa-solid fa-trash mr-1"></i>Hapus
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function openMajorModal(majorId = '') {
  if (majorId) {
    const m = appState.majors.find(x => x.id === majorId);
    if (!m) return;
    document.getElementById('major-modal-title').textContent = 'Edit Kompetensi Keahlian';
    document.getElementById('maj-id').value = m.id;
    document.getElementById('maj-name').value = m.name;
    document.getElementById('maj-code').value = m.code;
    document.getElementById('maj-quota').value = m.quota;
    document.getElementById('maj-icon').value = m.icon;
    document.getElementById('maj-desc').value = m.desc;
    document.getElementById('maj-facilities').value = m.facilities;
    document.getElementById('maj-careers').value = m.careers;
  } else {
    document.getElementById('major-modal-title').textContent = 'Tambah Kompetensi Keahlian Baru';
    document.getElementById('maj-id').value = '';
    document.getElementById('maj-name').value = '';
    document.getElementById('maj-code').value = '';
    document.getElementById('maj-quota').value = 36;
    document.getElementById('maj-icon').value = 'fa-briefcase';
    document.getElementById('maj-desc').value = '';
    document.getElementById('maj-facilities').value = '';
    document.getElementById('maj-careers').value = '';
  }
  openModal('major-modal');
}

async function saveMajorForm(e) {
  e.preventDefault();
  const auth = getAdminSessionAuth();
  if (!auth) {
    showToast('Sesi admin berakhir. Silakan login kembali.', 'error');
    return;
  }

  const id = document.getElementById('maj-id').value;
  const existing = id ? appState.majors.find(x => x.id === id) : null;
  const payload = {
    id: id || `maj-${Date.now()}`,
    name: document.getElementById('maj-name').value.trim(),
    code: document.getElementById('maj-code').value.trim().toUpperCase(),
    quota: parseInt(document.getElementById('maj-quota').value, 10) || 36,
    icon: document.getElementById('maj-icon').value,
    desc: document.getElementById('maj-desc').value.trim(),
    facilities: document.getElementById('maj-facilities').value.trim(),
    careers: document.getElementById('maj-careers').value.trim()
  };

  const btn = e.target.querySelector('button[type="submit"]');
  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Menyimpan...';
  }

  try {
    const res = await apiPost({
      action: 'admin_save_jurusan',
      username: auth.username,
      password: auth.password,
      oldKode: existing ? existing.code : '',
      kode: payload.code,
      nama: payload.name,
      kuota: payload.quota,
      deskripsi: payload.desc,
      prospek: payload.careers,
      fasilitas: payload.facilities
    });

    if (!res || !res.success) {
      showToast(res?.message || 'Gagal menyimpan jurusan ke Google Sheets.', 'error');
      return;
    }

    if (existing) {
      const idx = appState.majors.findIndex(x => x.id === id);
      if (idx !== -1) {
        const oldName = appState.majors[idx].name;
        appState.majors[idx] = {
          ...payload,
          serverTerisi: appState.majors[idx].serverTerisi || 0
        };
        appState.applicants.forEach(a => {
          if (a.jurusan1 === oldName) a.jurusan1 = payload.name;
          if (a.jurusan2 === oldName) a.jurusan2 = payload.name;
        });
      }
    } else {
      appState.majors.push({ ...payload, serverTerisi: 0 });
    }

    saveStateToStorage();
    closeModal('major-modal');
    renderAdminMajorsList();
    renderAllPublicViews();
    if (appState.adminLoadedFromServer) {
      renderAdminSummary();
      renderAdminApplicantsTable();
    }
    showToast('Data kompetensi keahlian & kuota berhasil disimpan ke Google Sheets.', 'success');
  } catch (err) {
    console.error('Gagal menyimpan jurusan ke server:', err);
    showToast('Gagal terhubung ke server Google Sheets. Data jurusan belum disimpan.', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
}

function deleteMajor(majorId) {
  if (appState.majors.length <= 2) {
    showToast('Minimal harus terdapat 2 kompetensi keahlian aktif.', 'error');
    return;
  }
  const m = appState.majors.find(x => x.id === majorId);
  if (!m) return;

  if (appState.applicants.some(a => a.jurusan1 === m.name || a.jurusan2 === m.name)) {
    showToast(`Jurusan ${m.name} masih dipilih oleh pendaftar sehingga tidak dapat dihapus.`, 'error');
    return;
  }

  showConfirm('Hapus Kompetensi Keahlian', `Hapus jurusan "${m.name}" dari daftar SPMB?`, async () => {
    const auth = getAdminSessionAuth();
    if (!auth) {
      showToast('Sesi admin berakhir. Silakan login kembali.', 'error');
      return;
    }
    try {
      const res = await apiPost({
        action: 'admin_delete_jurusan',
        username: auth.username,
        password: auth.password,
        kode: m.code
      });
      if (!res || !res.success) {
        showToast(res?.message || 'Gagal menghapus jurusan dari Google Sheets.', 'error');
        return;
      }
      appState.majors = appState.majors.filter(x => x.id !== majorId);
      saveStateToStorage();
      renderAdminMajorsList();
      renderAllPublicViews();
      if (appState.adminLoadedFromServer) {
        renderAdminSummary();
        renderAdminApplicantsTable();
      }
      showToast(`Jurusan ${m.name} berhasil dihapus dari Google Sheets.`, 'success');
    } catch (err) {
      console.error('Gagal menghapus jurusan:', err);
      showToast('Gagal terhubung ke server Google Sheets. Jurusan belum dihapus.', 'error');
    }
  });
}

// ---------------------------------------------------------
// 10. ADMIN TAB 5: KEAMANAN AKUN, BACKUP & RESTORE
// ---------------------------------------------------------
async function updateAdminCredentials(e) {
  e.preventDefault();
  const auth = getAdminSessionAuth();
  if (!auth) {
    showToast('Sesi admin berakhir. Silakan login kembali.', 'error');
    return;
  }

  const newUser = document.getElementById('cred-new-user').value.trim();
  const newPass = document.getElementById('cred-new-pass').value;
  const confirmPass = document.getElementById('cred-confirm-pass').value;

  if (!newUser || newUser.length < 4) {
    showToast('Username minimal 4 karakter.', 'error');
    return;
  }
  if (newPass.length < 8) {
    showToast('Password baru minimal 8 karakter.', 'error');
    return;
  }
  if (newPass !== confirmPass) {
    showToast('Konfirmasi password baru tidak cocok.', 'error');
    return;
  }

  try {
    const res = await apiPost({
      action: 'admin_save_settings',
      username: auth.username,
      password: auth.password,
      settings: {
        Admin_User: newUser,
        Admin_Pass: newPass
      }
    });
    if (!res || !res.success) {
      showToast(res?.message || 'Gagal memperbarui kredensial di server.', 'error');
      return;
    }

    adminSessionAuth = {
      username: newUser,
      password: newPass,
      loginAt: auth.loginAt,
      lastActivityAt: Date.now()
    };
    resetAdminIdleTimer();

    document.getElementById('admin-logged-username').textContent = newUser;
    document.getElementById('cred-new-pass').value = '';
    document.getElementById('cred-confirm-pass').value = '';
    showToast('Username & Password Administrator berhasil diperbarui di Google Sheets.', 'success');
  } catch (err) {
    console.warn('Gagal menyimpan password baru ke server:', err);
    showToast('Gagal terhubung ke server Google Sheets.', 'error');
  }
}

function exportFullBackupJSON() {
  if (!isAdminLoggedIn()) {
    showToast('Akses ditolak. Fitur backup hanya untuk Admin.', 'error');
    return;
  }
  const backupPayload = {
    app: 'SPMB SMK Sahid Jakarta',
    exportedAt: new Date().toISOString(),
    settings: appState.settings,
    majors: appState.majors,
    applicants: appState.applicants
  };

  const blob = new Blob([JSON.stringify(backupPayload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Backup_SPMB_SMK_Sahid_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Salinan data lokal (.JSON) berhasil diunduh. Ini bukan cadangan resmi server.', 'success');
}

function importBackupJSON(e) {
  if (!isAdminLoggedIn()) {
    showToast('Akses ditolak. Fitur restore hanya untuk Admin.', 'error');
    e.target.value = '';
    return;
  }
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(evt) {
    try {
      const parsed = JSON.parse(evt.target.result);
      if (!parsed.settings || !Array.isArray(parsed.majors) || !Array.isArray(parsed.applicants)) {
        throw new Error('Format file backup tidak valid.');
      }
      appState.settings = parsed.settings;
      appState.majors = parsed.majors;
      appState.applicants = parsed.applicants;
      saveStateToStorage();
      renderAllPublicViews();
      renderAdminDashboard();
      showToast('Data backup dimuat ke tampilan browser ini saja. Google Sheets tidak berubah.', 'info');
    } catch (err) {
      showToast('Gagal memulihkan backup: ' + err.message, 'error');
    } finally {
      e.target.value = '';
    }
  };
  reader.readAsText(file);
}

function confirmResetSystem() {
  showConfirm(
    'Reset Cache Lokal',
    'Membersihkan cache sementara pada browser ini dan memuat ulang data terbaru langsung dari server Google Sheets. Lanjutkan?',
    async () => {
      localStorage.removeItem(STORAGE_KEYS.DRAFT);
      localStorage.removeItem(STORAGE_KEYS.SETTINGS);
      localStorage.removeItem(STORAGE_KEYS.MAJORS);
      loadAppState();
      await syncWithGoogleSheets(true);
      await refreshAdminFromServer(false);
      renderAllPublicViews();
      renderAdminDashboard();
      showToast('Cache lokal dibersihkan & data terbaru dimuat dari Google Sheets.', 'info');
    }
  );
}

// ---------------------------------------------------------
// 11. INITIALIZATION
// ---------------------------------------------------------
window.addEventListener('DOMContentLoaded', () => {
  loadAppState();
  renderAllPublicViews();
  loadDraft();
  updateStepperUI(1);
  updateAdminNavButton();
  navigateTo('beranda');
  syncWithGoogleSheets(true);

  // Deep link dari QR Kartu Bukti: ?cek=SPMB27-XXXX langsung membuka Cek Status.
  try {
    const params = new URLSearchParams(window.location.search);
    const cekParam = (params.get('cek') || '').trim().toUpperCase();
    if (cekParam) {
      const noRegInput = document.getElementById('check-no-reg');
      if (noRegInput) noRegInput.value = cekParam;
      navigateTo('cek-status');
      const nisnInput = document.getElementById('check-nisn');
      if (nisnInput) nisnInput.focus();
    }
  } catch (e) {
    console.warn('Gagal memproses parameter URL:', e);
  }

  ['click', 'keydown', 'mousemove', 'scroll'].forEach(evt => {
    document.addEventListener(evt, touchAdminActivity, { passive: true });
  });
});
