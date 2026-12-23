// ---------------------------------------------------------
// 2. STATE MANAGEMENT & GOOGLE SHEETS API CLIENT
// ---------------------------------------------------------
let appState = {
  settings: null,
  majors: [],
  applicants: [],
  currentStep: 1,
  uploadedPhotoDataUrl: '',
  uploadedDocuments: {
    akta: null,
    kk: null,
    rapor: null,
    skl: null
  },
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
 * Menormalkan metadata berkas Drive yang dapat berupa objek atau string JSON.
 */
function normalizeBerkasOnline(val) {
  if (!val) return {};
  if (typeof val === 'object' && !Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    } catch (err) {
      return {};
    }
  }
  return {};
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
    berkasOnline: normalizeBerkasOnline(r.berkasOnline),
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

/**
 * Memberi sinyal ke tab admin lain di browser/origin yang sama bahwa data berubah.
 * Listener tab admin akan segera melakukan pengecekan, jadi tidak perlu menunggu
 * interval polling berikutnya. Untuk perangkat/browser berbeda, polling tetap bekerja.
 */
function notifyAdminDataChanged() {
  try {
    localStorage.setItem(STORAGE_KEYS.ADMIN_SYNC, String(Date.now()));
  } catch (e) {
    // localStorage tidak tersedia: polling otomatis tetap menjadi cadangan.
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

