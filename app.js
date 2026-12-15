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

// ==================== KOMUNIKASI API GOOGLE SHEETS (ANTI-CORS) ====================
async function apiPost(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  return await res.json();
}

// ==================== MUAT DATA PUBLIK & KUOTA REAL-TIME ====================
async function loadInitialData() {
  try {
    const res = await fetch(API_URL);
    const json = await res.json();
    if (!json.success) return;

    appState.settings = json.settings || {};
    appState.jurusan = json.jurusan || [];

    const s = appState.settings;
    const tp = s.Tahun_Pelajaran || '2027/2028';
    const status = (s.Status_SPMB || 'DIBUKA').toUpperCase();

    document.title = `SPMB • SMK Sahid Jakarta — Tahun Pelajaran ${tp}`;
    document.getElementById('navSubtitle').innerText = 'Sistem Penerimaan Murid Baru TP ' + tp;
    document.getElementById('posterYearBadge').innerText = 'TP ' + tp;
    document.getElementById('heroStatus').innerText = 'SPMB TP ' + tp + ' • STATUS: ' + status;
    document.getElementById('heroAnnouncement').innerText = s.Pengumuman || 'Pendaftaran Murid Baru SMK Sahid Jakarta telah dibuka.';
    document.getElementById('heroWave').innerText = 'Jadwal: ' + (s.Gelombang_Aktif || '-');
    document.getElementById('heroFee').innerText = 'Info: ' + (s.Info_Biaya || '-');
    document.getElementById('formHeaderWaveBadge').innerText = 'FORMULIR ONLINE RESMI • ' + (s.Gelombang_Aktif || 'TP ' + tp).toUpperCase();
    document.getElementById('statementYearLabel').innerText = 'SPMB SMK Sahid Jakarta Tahun Pelajaran ' + tp;
    document.getElementById('cardYearText').innerText = 'SMK Sahid Jakarta • Tahun Pelajaran ' + tp;
    document.getElementById('adminHeaderYearBadge').innerText = 'TP ' + tp;

    if (s.WA_Panitia) {
      document.getElementById('waHelpLink').href = 'https://wa.me/' + s.WA_Panitia;
    }

    // Cek apakah status pendaftaran DITUTUP
    const isClosed = status === 'DITUTUP';
    document.getElementById('registrationClosedBanner').classList.toggle('hidden', !isClosed);
    document.getElementById('spmbForm').classList.toggle('hidden', isClosed);

    renderQuotaCards();
    populateJurusanSelects();
  } catch (err) {
    document.getElementById('heroAnnouncement').innerText =
      'Gagal terhubung ke server. Pastikan API_URL di app.js sudah diisi dengan URL Web App Google Apps Script.';
    document.getElementById('quotaGrid').innerHTML =
      '<div class="rounded-xl bg-red-500/20 border border-red-400/40 p-3 text-xs text-red-200">Gagal memuat data kuota dari Google Sheets.</div>';
  }
}

function getMajorIcon(kode, nama) {
  const key = ((kode || '') + ' ' + (nama || '')).toLowerCase();
  if (key.includes('hotel') || key.includes('ph')) return 'fa-hotel';
  if (key.includes('kuliner') || key.includes('boga') || key.includes('kl')) return 'fa-utensils';
  if (key.includes('wisata') || key.includes('ulp')) return 'fa-plane-departure';
  if (key.includes('desain') || key.includes('dkv')) return 'fa-pen-nib';
  if (key.includes('kantor') || key.includes('mplb')) return 'fa-briefcase';
  return 'fa-graduation-cap';
}

function renderQuotaCards() {
  const grid = document.getElementById('quotaGrid');
  const list = appState.jurusan || [];
  document.getElementById('posterMajorsHeader').innerHTML =
    `<i class="fa-solid fa-graduation-cap"></i> ${list.length} Program Keahlian & Sisa Kuota`;

  grid.innerHTML = list.map((j, idx) => {
    const pct = j.kuota > 0 ? Math.min(100, Math.round((j.terisi / j.kuota) * 100)) : 0;
    const icon = getMajorIcon(j.kode, j.nama);
    return `
      <button type="button" onclick="quickSelectMajor('${escapeAttr(j.nama)}')"
        class="w-full text-left group rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 hover:border-[#ffda76]/60 p-3 transition flex items-center gap-3">
        <div class="w-9 h-9 rounded-lg bg-[#ffda76]/20 text-[#ffda76] flex items-center justify-center shrink-0 group-hover:bg-[#ffda76] group-hover:text-[#061d45] transition">
          <i class="fa-solid ${icon}"></i>
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-xs sm:text-sm text-white group-hover:text-[#ffda76] transition truncate">
              ${idx + 1}. ${escapeHtml(j.nama)}
            </span>
            <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold shrink-0 ${j.sisa > 0 ? 'bg-[#ffda76]/20 text-[#ffda76]' : 'bg-red-500/30 text-red-200'}">
              Sisa ${j.sisa} / ${j.kuota} Kursi
            </span>
          </div>
          <div class="text-[11px] text-blue-200 truncate mt-0.5">${escapeHtml(j.deskripsi || '')}</div>
          <div class="w-full h-1.5 bg-white/15 rounded-full mt-1.5 overflow-hidden">
            <div class="h-full bg-[#ffda76] rounded-full transition-all duration-300" style="width:${pct}%"></div>
          </div>
        </div>
      </button>
    `;
  }).join('');
}

function populateJurusanSelects() {
  const prev1 = document.getElementById('f_jurusan1').value;
  const prev2 = document.getElementById('f_jurusan2').value;

  const opts = '<option value="">-- Pilih Kompetensi Keahlian --</option>' +
    appState.jurusan.map(j => `<option value="${escapeAttr(j.nama)}">${escapeHtml(j.nama)} (Sisa Kuota: ${j.sisa})</option>`).join('');

  document.getElementById('f_jurusan1').innerHTML = opts;
  document.getElementById('f_jurusan2').innerHTML = opts;

  if (prev1) document.getElementById('f_jurusan1').value = prev1;
  if (prev2) document.getElementById('f_jurusan2').value = prev2;
  handleMajorChange();

  const filterOpts = '<option value="">Semua Jurusan</option>' +
    appState.jurusan.map(j => `<option value="${escapeAttr(j.nama)}">${escapeHtml(j.nama)}</option>`).join('');
  document.getElementById('filterJurusan').innerHTML = filterOpts;
}

function handleMajorChange() {
  const j1Select = document.getElementById('f_jurusan1');
  const j2Select = document.getElementById('f_jurusan2');
  const j1 = j1Select.value;

  Array.from(j2Select.options).forEach(opt => {
    if (opt.value && opt.value === j1) {
      opt.disabled = true;
      if (j2Select.value === j1) {
        j2Select.value = '';
        showToast('Pilihan Jurusan 2 dikosongkan agar tidak sama dengan Pilihan 1.', 'info');
      }
    } else {
      opt.disabled = false;
    }
  });

  const majorObj = appState.jurusan.find(m => m.nama === j1);
  const iconBox = document.getElementById('majorPreviewIcon');
  const codeEl = document.getElementById('majorPreviewCode');
  const quotaBadge = document.getElementById('majorPreviewQuotaBadge');
  const titleEl = document.getElementById('majorPreviewTitle');
  const descEl = document.getElementById('majorPreviewDesc');

  if (!majorObj) {
    iconBox.innerHTML = '<i class="fa-solid fa-compass"></i>';
    codeEl.textContent = 'Pratinjau Kompetensi & Kuota';
    quotaBadge.textContent = 'Pilih Jurusan';
    titleEl.textContent = 'Silakan pilih Pilihan Jurusan 1';
    descEl.textContent = 'Deskripsi kompetensi keahlian serta sisa kuota kursi real-time dari Google Sheets akan ditampilkan di sini secara otomatis.';
    return;
  }

  iconBox.innerHTML = `<i class="fa-solid ${getMajorIcon(majorObj.kode, majorObj.nama)}"></i>`;
  codeEl.textContent = `Kode Program: ${majorObj.kode || '-'}`;
  quotaBadge.textContent = `Sisa Kuota: ${majorObj.sisa} dari ${majorObj.kuota} Kursi`;
  titleEl.textContent = majorObj.nama;
  descEl.textContent = majorObj.deskripsi || 'Program keahlian unggulan SMK Sahid Jakarta.';
}

function quickSelectMajor(majorName) {
  switchMainView('form');
  const j1 = document.getElementById('f_jurusan1');
  j1.value = majorName;
  handleMajorChange();
  currentStep = 1;
  updateStepUI();
  localStorage.setItem('draft_f_jurusan1', majorName);
  showToast(`Program Keahlian "${majorName}" dipilih sebagai Pilihan 1.`, 'success');
}

// ==================== AUTO-SAVE DRAF FORMULIR SEBELUM DIKIRIM ====================
DRAFT_FIELDS.forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  const saved = localStorage.getItem('draft_' + id);
  if (saved) el.value = saved;

  const syncDraft = () => {
    localStorage.setItem('draft_' + id, el.value);
    const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    document.getElementById('draftSaveIndicator').textContent = `Draf tersimpan (${nowStr})`;
  };
  el.addEventListener('input', syncDraft);
  el.addEventListener('change', syncDraft);
});

function clearFormDraft() {
  DRAFT_FIELDS.forEach(id => {
    localStorage.removeItem('draft_' + id);
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  document.getElementById('pernyataanBenar').checked = false;
  handleMajorChange();
}

function confirmResetDraft() {
  clearFormDraft();
  currentStep = 1;
  updateStepUI();
  showToast('Draf formulir berhasil dibersihkan.', 'info');
}

// ==================== NAVIGASI 5 TAHAP FORMULIR ====================
function updateStepUI() {
  for (let i = 1; i <= 5; i++) {
    const panel = document.getElementById(`formStep${i}`);
    const circle = document.getElementById(`stepCircle${i}`);
    const label = document.getElementById(`stepLabel${i}`);

    if (i === currentStep) {
      panel.classList.remove('hidden');
      circle.className = 'w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-extrabold text-sm border-2 transition-all shadow-md bg-[#0758a5] border-white text-white scale-105';
      circle.innerHTML = i;
      label.className = 'mt-1.5 text-[10px] sm:text-xs font-extrabold text-[#ffda76] leading-tight';
    } else if (i < currentStep) {
      panel.classList.add('hidden');
      circle.className = 'w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-extrabold text-sm border-2 transition-all shadow-sm bg-[#d9b45a] border-[#ffda76] text-[#061d45]';
      circle.innerHTML = '<i class="fa-solid fa-check"></i>';
      label.className = 'mt-1.5 text-[10px] sm:text-xs font-bold text-[#ffda76]/90 leading-tight';
    } else {
      panel.classList.add('hidden');
      circle.className = 'w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-extrabold text-sm border-2 transition-all shadow-sm bg-white/20 border-white/40 text-white';
      circle.innerHTML = i;
      label.className = 'mt-1.5 text-[10px] sm:text-xs font-medium text-blue-100 leading-tight';
    }
  }

  document.getElementById('stepProgressBar').style.width = `${(currentStep / 5) * 100}%`;
  document.getElementById('btnPrevStep').classList.toggle('hidden', currentStep === 1);
  document.getElementById('btnNextStep').classList.toggle('hidden', currentStep === 5);
  document.getElementById('btnSubmitDaftar').classList.toggle('hidden', currentStep !== 5);

  if (currentStep === 5) {
    renderReviewSummary();
  }
  hideValidationErrors();
}

function goToStepIfAllowed(targetStep) {
  if (targetStep === currentStep) return;
  if (targetStep < currentStep) {
    currentStep = targetStep;
    updateStepUI();
    return;
  }
  for (let s = currentStep; s < targetStep; s++) {
    if (!validateStep(s)) {
      currentStep = s;
      updateStepUI();
      validateStep(s);
      return;
    }
  }
  currentStep = targetStep;
  updateStepUI();
}

function nextStep() {
  if (!validateStep(currentStep)) return;
  if (currentStep < 5) {
    currentStep++;
    updateStepUI();
  }
}

function prevStep() {
  if (currentStep > 1) {
    currentStep--;
    updateStepUI();
  }
}

function getVal(id) {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
}

function showValidationErrors(errors) {
  const banner = document.getElementById('formErrorBanner');
  const list = document.getElementById('formErrorList');
  list.innerHTML = errors.map(err => `<li>${escapeHtml(err)}</li>`).join('');
  banner.classList.remove('hidden');
  banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function hideValidationErrors() {
  document.getElementById('formErrorBanner').classList.add('hidden');
}

function validateStep(step) {
  const errors = [];

  if (step === 1) {
    if (!getVal('f_jalur')) errors.push('Jalur pendaftaran wajib dipilih.');
    const j1 = getVal('f_jurusan1');
    const j2 = getVal('f_jurusan2');
    if (!j1) errors.push('Pilihan Jurusan 1 wajib dipilih.');
    if (!j2) errors.push('Pilihan Jurusan 2 wajib dipilih.');
    if (j1 && j2 && j1 === j2) errors.push('Pilihan Jurusan 1 dan Pilihan Jurusan 2 tidak boleh sama.');
  }

  if (step === 2) {
    if (getVal('f_nama').length < 3) errors.push('Nama lengkap calon siswa wajib diisi (minimal 3 karakter).');
    if (!/^\d{10}$/.test(getVal('f_nisn'))) errors.push('NISN wajib diisi tepat 10 digit angka.');
    if (!/^\d{16}$/.test(getVal('f_nik'))) errors.push('NIK wajib diisi tepat 16 digit angka.');
    if (!getVal('f_tempatLahir')) errors.push('Tempat lahir wajib diisi.');
    if (!getVal('f_tanggalLahir')) errors.push('Tanggal lahir wajib diisi.');
    if (!getVal('f_jk')) errors.push('Jenis kelamin wajib dipilih.');
    if (getVal('f_asalSekolah').length < 4) errors.push('Asal sekolah SMP/MTs wajib diisi.');
  }

  if (step === 3) {
    if (getVal('f_alamat').length < 5) errors.push('Alamat lengkap domisili wajib diisi.');
    if (!getVal('f_rtRw')) errors.push('RT / RW wajib diisi.');
    if (!getVal('f_kelurahan')) errors.push('Kelurahan / Desa wajib diisi.');
    if (!getVal('f_kecamatan')) errors.push('Kecamatan wajib diisi.');
    if (!getVal('f_kotaKabupaten')) errors.push('Kota / Kabupaten wajib diisi.');
  }

  if (step === 4) {
    if (getVal('f_namaOrtu').length < 3) errors.push('Nama lengkap Orang Tua / Wali wajib diisi.');
    if (getVal('f_noWa').replace(/\D/g, '').length < 9) errors.push('Nomor WhatsApp aktif wajib diisi dengan valid.');
  }

  if (step === 5) {
    if (!document.getElementById('pernyataanBenar').checked) {
      errors.push('Anda wajib mencentang pernyataan kebenaran data sebelum mengirim pendaftaran.');
    }
  }

  if (errors.length > 0) {
    showValidationErrors(errors);
    return false;
  }
  hideValidationErrors();
  return true;
}

function getCombinedAlamat() {
  const parts = [
    getVal('f_alamat'),
    getVal('f_rtRw') ? 'RT/RW ' + getVal('f_rtRw') : '',
    getVal('f_kelurahan') ? 'Kel. ' + getVal('f_kelurahan') : '',
    getVal('f_kecamatan') ? 'Kec. ' + getVal('f_kecamatan') : '',
    getVal('f_kotaKabupaten')
  ].filter(Boolean);
  return parts.join(', ');
}

function renderReviewSummary() {
  const container = document.getElementById('reviewSummaryContainer');
  const sections = [
    {
      step: 1,
      title: '1. Jalur Pendaftaran & Program Keahlian',
      items: [
        ['Jalur Pendaftaran', getVal('f_jalur')],
        ['Pilihan Jurusan 1', getVal('f_jurusan1')],
        ['Pilihan Jurusan 2', getVal('f_jurusan2')]
      ]
    },
    {
      step: 2,
      title: '2. Data Pribadi Calon Siswa',
      items: [
        ['Nama Lengkap', getVal('f_nama')],
        ['NISN / NIK', `${getVal('f_nisn')} / ${getVal('f_nik')}`],
        ['Tempat, Tgl Lahir', `${getVal('f_tempatLahir')}, ${getVal('f_tanggalLahir')}`],
        ['Jenis Kelamin', getVal('f_jk')],
        ['Asal Sekolah', getVal('f_asalSekolah')]
      ]
    },
    {
      step: 3,
      title: '3. Alamat Domisili Siswa',
      items: [
        ['Alamat Lengkap', getCombinedAlamat()]
      ]
    },
    {
      step: 4,
      title: '4. Data Orang Tua / Wali',
      items: [
        ['Nama Orang Tua / Wali', getVal('f_namaOrtu')],
        ['No. WhatsApp Aktif', getVal('f_noWa')]
      ]
    }
  ];

  container.innerHTML = sections.map(sec => `
    <div class="rounded-2xl bg-white border border-[#b5d5ff] p-4 shadow-sm">
      <div class="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-100">
        <h4 class="font-display font-bold text-xs sm:text-sm text-[#061d45]">${sec.title}</h4>
        <button type="button" onclick="currentStep=${sec.step}; updateStepUI();" class="px-2.5 py-1 rounded-lg bg-[#0758a5]/10 hover:bg-[#0758a5]/20 text-[#0758a5] font-bold text-xs transition">
          <i class="fa-solid fa-pen mr-1"></i> Ubah
        </button>
      </div>
      <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
        ${sec.items.map(([k, v]) => `
          <div>
            <dt class="text-slate-500 text-[11px]">${k}</dt>
            <dd class="font-semibold text-slate-800 break-words">${escapeHtml(v)}</dd>
          </div>
        `).join('')}
      </dl>
    </div>
  `).join('');
}

// ==================== KIRIM PENDAFTARAN KE GOOGLE SHEETS ====================
document.getElementById('spmbForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!validateStep(5)) return;

  const btn = document.getElementById('btnSubmitDaftar');
  const btnText = document.getElementById('btnSubmitText');
  btn.disabled = true;
  btnText.innerText = 'Menyimpan Permanen ke Server...';

  try {
    const res = await apiPost({
      action: 'daftar',
      data: {
        nama: getVal('f_nama'),
        nisn: getVal('f_nisn'),
        nik: getVal('f_nik'),
        jk: getVal('f_jk'),
        tempatLahir: getVal('f_tempatLahir'),
        tanggalLahir: getVal('f_tanggalLahir'),
        asalSekolah: getVal('f_asalSekolah'),
        jalur: getVal('f_jalur'),
        jurusan1: getVal('f_jurusan1'),
        jurusan2: getVal('f_jurusan2'),
        namaOrtu: getVal('f_namaOrtu'),
        noWa: getVal('f_noWa'),
        alamat: getCombinedAlamat()
      }
    });

    if (!res.success) {
      showValidationErrors([res.message || 'Gagal menyimpan pendaftaran.']);
    } else {
      clearFormDraft();
      currentStep = 1;
      updateStepUI();
      appState.currentApplicant = res.record;
      updateHeaderAccountButton();
      populateRegistrationCard(res.record);
      switchMainView('card');
      loadInitialData();
      showToast(`Pendaftaran berhasil! Nomor Anda: ${res.record.noPendaftaran}`, 'success');
    }
  } catch (err) {
    showValidationErrors(['Koneksi ke server terganggu. Silakan coba beberapa saat lagi.']);
  } finally {
    btn.disabled = false;
    btnText.innerText = 'Kirim Pendaftaran ke Server';
  }
});

// ==================== KARTU BUKTI PENDAFTARAN & QR SVG ====================
function populateRegistrationCard(r) {
  document.getElementById('cardRegNumber').textContent = r.noPendaftaran || '-';
  document.getElementById('cardRegDate').textContent = `Waktu Daftar: ${r.waktuDaftar || '-'} WIB`;
  document.getElementById('cardNama').textContent = r.nama || '-';
  document.getElementById('cardNisnNik').textContent = `${r.nisn || '-'} / ${r.nik || '-'}`;
  document.getElementById('cardTtl').textContent = `${r.tempatLahir || '-'}, ${r.tanggalLahir || '-'}`;
  document.getElementById('cardSekolah').textContent = r.asalSekolah || '-';
  document.getElementById('cardOrtu').textContent = r.namaOrtu || '-';
  document.getElementById('cardWa').textContent = r.noWa || '-';
  document.getElementById('cardAlamat').textContent = r.alamat || '-';
  document.getElementById('cardPilihan1').textContent = r.jurusan1 || '-';
  document.getElementById('cardPilihan2').textContent = r.jurusan2 || '-';
  document.getElementById('cardJalur').textContent = r.jalur || '-';

  const statusBadge = document.getElementById('cardStatusBadge');
  statusBadge.textContent = r.status || 'Menunggu Verifikasi';
  statusBadge.className = `px-3 py-1 rounded-lg font-bold text-xs ${getStatusBadgeClasses(r.status)}`;

  const cleanNo = String(r.noPendaftaran || '0000').replace(/[^A-Z0-9]/gi, '');
  const cleanNisn = String(r.nisn || '0000').slice(-4);
  document.getElementById('cardVerifyHash').textContent = `VRF-${cleanNo}-${cleanNisn}`;
  document.getElementById('cardQrContainer').innerHTML = generateQrSvg(`${r.noPendaftaran}|${r.nisn}|${r.nama}`);
}

function generateQrSvg(seedText) {
  const size = 21;
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const isFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);
  const finderPixel = (r, c) => {
    const lr = r < 7 ? r : r - (size - 7);
    const lc = c < 7 ? c : c - (size - 7);
    return (lr === 0 || lr === 6 || lc === 0 || lc === 6) || (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4);
  };

  let rects = '';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const filled = isFinder(r, c)
        ? finderPixel(r, c)
        : (((hash ^ (r * 31 + c * 17)) >>> 0) % 3 === 0);
      if (filled) rects += `<rect x="${c * 5}" y="${r * 5}" width="5" height="5" fill="#061d45"/>`;
    }
  }
  return `<svg width="112" height="112" viewBox="0 0 ${size * 5} ${size * 5}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${size * 5}" height="${size * 5}" fill="#ffffff"/>${rects}
  </svg>`;
}

function downloadSummaryTxt() {
  const r = appState.currentApplicant;
  if (!r) return;

  const tp = appState.settings.Tahun_Pelajaran || '2027/2028';
  const text = [
    '============================================================',
    '       BUKTI PENDAFTARAN SPMB SMK SAHID JAKARTA',
    `              TAHUN PELAJARAN ${tp}`,
    '============================================================',
    `Nomor Pendaftaran : ${r.noPendaftaran}`,
    `Waktu Pendaftaran : ${r.waktuDaftar} WIB`,
    `Status Seleksi    : ${r.status}`,
    `Berkas            : ${r.berkas || 'Belum diverifikasi fisik'}`,
    r.catatan ? `Catatan Panitia   : ${r.catatan}` : '',
    '------------------------------------------------------------',
    `Jalur Pendaftaran : ${r.jalur}`,
    `Pilihan Jurusan 1 : ${r.jurusan1}`,
    `Pilihan Jurusan 2 : ${r.jurusan2 || '-'}`,
    '------------------------------------------------------------',
    `Nama Lengkap      : ${r.nama}`,
    `NISN / NIK        : ${r.nisn} / ${r.nik}`,
    `Tempat, Tgl Lahir : ${r.tempatLahir}, ${r.tanggalLahir}`,
    `Asal Sekolah      : ${r.asalSekolah}`,
    `Orang Tua / Wali  : ${r.namaOrtu}`,
    `No. WhatsApp      : ${r.noWa}`,
    `Alamat Domisili   : ${r.alamat}`,
    '============================================================'
  ].filter(Boolean).join('\n');

  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Bukti_SPMB_${r.noPendaftaran}.txt`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Ringkasan pendaftaran (.txt) berhasil diunduh.', 'success');
}

// ==================== CEK STATUS PENDAFTAR (TERHUBUNG KE GOOGLE SHEETS) ====================
function handleHeaderAuthClick() {
  if (appState.currentApplicant) {
    switchMainView('dashboard');
  } else {
    openModal('modalLogin');
  }
}

function updateHeaderAccountButton() {
  const textEl = document.getElementById('headerAccountBtnText');
  textEl.textContent = appState.currentApplicant
    ? `Status (${appState.currentApplicant.noPendaftaran})`
    : 'Cek Status & Kartu';
}

async function cekStatus(e) {
  if (e) e.preventDefault();
  const kw = document.getElementById('inputCek').value.trim();
  if (!kw) return;

  const btn = document.getElementById('btnCekStatus');
  const errBox = document.getElementById('loginErrorBox');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Mencari di Server...';
  errBox.classList.add('hidden');

  try {
    const res = await apiPost({ action: 'cek_status', keyword: kw });
    if (!res.found) {
      errBox.textContent = 'Data pendaftaran tidak ditemukan. Pastikan Nomor Pendaftaran atau NISN sudah benar.';
      errBox.classList.remove('hidden');
    } else {
      appState.currentApplicant = res.record;
      updateHeaderAccountButton();
      closeModal('modalLogin');
      switchMainView('dashboard');
      showToast(`Data pendaftar ${res.record.noPendaftaran} ditemukan!`, 'success');
    }
  } catch (err) {
    errBox.textContent = 'Gagal mengambil data dari server. Silakan coba lagi.';
    errBox.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i> Cari Data di Server';
  }
}

function renderApplicantDashboard() {
  const r = appState.currentApplicant;
  if (!r) return;

  document.getElementById('dashRegNumber').textContent = r.noPendaftaran;
  document.getElementById('dashStudentName').textContent = r.nama;
  document.getElementById('dashMajorInfo').textContent = `Pilihan 1: ${r.jurusan1} • Jalur: ${r.jalur}`;

  const badge = document.getElementById('dashStatusBadge');
  badge.textContent = r.status || 'Menunggu Verifikasi';
  badge.className = `text-xs px-2.5 py-0.5 rounded-lg font-bold ${getStatusBadgeClasses(r.status)}`;

  document.getElementById('dashAdminNoteText').textContent =
    r.catatan && r.catatan.trim() !== ''
      ? r.catatan
      : 'Belum ada catatan tambahan dari panitia. Silakan siapkan berkas fisik untuk verifikasi.';

  const docsList = [
    'Fotokopi Rapor SMP',
    'Fotokopi Kartu Keluarga (KK)',
    'Fotokopi Akta Kelahiran',
    'Pas Foto 3x4 & 4x6',
    'Surat Keterangan Sehat'
  ];
  const verifiedItems = (r.berkas || '').split(',').map(s => s.trim()).filter(Boolean);

  document.getElementById('documentChecklistContainer').innerHTML = docsList.map(label => {
    const isVerified = verifiedItems.some(v => v.toLowerCase().includes(label.toLowerCase()) || label.toLowerCase().includes(v.toLowerCase()));
    return `
      <div class="p-3.5 rounded-2xl bg-white border ${isVerified ? 'border-emerald-300 bg-emerald-50/40' : 'border-[#b5d5ff]'} flex items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <i class="fa-solid ${isVerified ? 'fa-circle-check text-emerald-600' : 'fa-clock text-amber-500'} text-base"></i>
          <span class="text-xs sm:text-sm font-bold ${isVerified ? 'text-emerald-900' : 'text-[#061d45]'}">${label}</span>
        </div>
        <span class="px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${isVerified ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
          ${isVerified ? 'Terverifikasi Panitia' : 'Belum Diverifikasi'}
        </span>
      </div>
    `;
  }).join('');

  document.getElementById('dashTimelineRegTime').textContent = `Tercatat pada ${r.waktuDaftar || '-'} WIB.`;
  document.getElementById('dashTimelineVerifText').textContent = `Status: ${r.status || 'Menunggu Verifikasi'}`;

  const verifDot = document.getElementById('dashTimelineVerifDot');
  const finalDot = document.getElementById('dashTimelineFinalDot');
  const finalText = document.getElementById('dashTimelineFinalText');

  if (r.status === 'Berkas Lengkap' || r.status === 'Diterima') {
    verifDot.className = 'w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white absolute -left-[8px] top-0.5';
  } else {
    verifDot.className = 'w-3.5 h-3.5 rounded-full bg-amber-400 border-2 border-white absolute -left-[8px] top-0.5';
  }

  if (r.status === 'Diterima') {
    finalDot.className = 'w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white absolute -left-[8px] top-0.5';
    finalText.textContent = 'Selamat! Anda dinyatakan DITERIMA di SMK Sahid Jakarta.';
  } else {
    finalDot.className = 'w-3.5 h-3.5 rounded-full bg-slate-300 border-2 border-white absolute -left-[8px] top-0.5';
    finalText.textContent = 'Menunggu pengesahan panitia.';
  }
}

function openCardFromDashboard() {
  if (!appState.currentApplicant) return;
  populateRegistrationCard(appState.currentApplicant);
  switchMainView('card');
}

// ==================== LOGIN ADMIN & PANEL ADMIN GOOGLE SHEETS ====================
function handleHeaderAdminClick() {
  if (appState.adminAuth) {
    switchMainView('admin');
  } else {
    openModal('modalAdminLogin');
  }
}

function toggleAdminPasswordVisibility() {
  const input = document.getElementById('adm_pass');
  const icon = document.getElementById('adminPasswordEyeIcon');
  if (input.type === 'password') {
    input.type = 'text';
    icon.classList.replace('fa-eye', 'fa-eye-slash');
  } else {
    input.type = 'password';
    icon.classList.replace('fa-eye-slash', 'fa-eye');
  }
}

document.getElementById('adminLoginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const user = document.getElementById('adm_user').value;
  const pass = document.getElementById('adm_pass').value;
  const btn = document.getElementById('btnAdminLogin');
  const alertBox = document.getElementById('adminLoginAlert');

  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Memverifikasi Akun...';
  alertBox.classList.add('hidden');

  try {
    const res = await apiPost({ action: 'admin_login', username: user, password: pass });
    if (!res.success) {
      alertBox.textContent = res.message || 'Username atau password admin salah.';
      alertBox.classList.remove('hidden');
    } else {
      appState.adminAuth = { username: user, password: pass };
      appState.adminPendaftar = res.pendaftar || [];
      appState.jurusan = res.jurusan || [];
      appState.settings = res.settings || {};

      updateAdminSessionUI();
      closeModal('modalAdminLogin');
      renderAdminDashboard();
      switchMainView('admin');
      showToast('Login Admin berhasil!', 'success');
    }
  } catch (err) {
    alertBox.textContent = 'Gagal terhubung ke server autentikasi.';
    alertBox.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-key"></i> Masuk Dashboard Admin';
  }
});

async function refreshAdminData() {
  if (!appState.adminAuth) return;
  showToast('Menyegarkan data dari Google Sheets...', 'info');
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
    showToast('Data terbaru berhasil dimuat!', 'success');
  }
}

function adminLogout() {
  appState.adminAuth = null;
  document.getElementById('adm_pass').value = '';
  updateAdminSessionUI();
  switchMainView('form');
  showToast('Anda telah keluar dari Panel Admin.', 'info');
}

function updateAdminSessionUI() {
  const banner = document.getElementById('adminTopBanner');
  const headerBtnText = document.getElementById('headerAdminBtnText');
  if (appState.adminAuth) {
    banner.classList.remove('hidden');
    headerBtnText.textContent = 'Dashboard Admin';
  } else {
    banner.classList.add('hidden');
    headerBtnText.textContent = 'Login Admin';
  }
}

function switchAdminSub(sub, el) {
  document.querySelectorAll('.sub-btn').forEach(b => {
    b.className = 'sub-btn px-4 py-3 rounded-xl font-semibold text-xs sm:text-sm transition flex items-center justify-center gap-2 text-blue-100 hover:bg-white/10';
  });
  el.className = 'sub-btn active px-4 py-3 rounded-xl font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 bg-[#f5ca65] text-[#102750] shadow';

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
    <div class="bg-[#f3f7ff] border-2 border-[#b5d5ff] rounded-2xl p-4 sm:p-5 shadow-md">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-500 uppercase">Total Pendaftar</span>
        <span class="w-8 h-8 rounded-xl bg-[#0758a5]/15 text-[#0758a5] flex items-center justify-center"><i class="fa-solid fa-users"></i></span>
      </div>
      <div class="font-display font-extrabold text-2xl sm:text-3xl text-[#061d45] mt-2">${total}</div>
      <div class="text-[11px] text-slate-500 mt-0.5">Tercatat di Google Sheets</div>
    </div>

    <div class="bg-[#f3f7ff] border-2 border-[#b5d5ff] rounded-2xl p-4 sm:p-5 shadow-md">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-500 uppercase">Menunggu Verifikasi</span>
        <span class="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center"><i class="fa-solid fa-hourglass-half"></i></span>
      </div>
      <div class="font-display font-extrabold text-2xl sm:text-3xl text-amber-700 mt-2">${menunggu}</div>
      <div class="text-[11px] text-slate-500 mt-0.5">Perlu pengecekan panitia</div>
    </div>

    <div class="bg-[#f3f7ff] border-2 border-[#b5d5ff] rounded-2xl p-4 sm:p-5 shadow-md">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-500 uppercase">Berkas Lengkap</span>
        <span class="w-8 h-8 rounded-xl bg-blue-100 text-[#0758a5] flex items-center justify-center"><i class="fa-solid fa-folder-check"></i></span>
      </div>
      <div class="font-display font-extrabold text-2xl sm:text-3xl text-[#0758a5] mt-2">${lengkap}</div>
      <div class="text-[11px] text-slate-500 mt-0.5">Dokumen sudah terverifikasi</div>
    </div>

    <div class="bg-[#f3f7ff] border-2 border-[#b5d5ff] rounded-2xl p-4 sm:p-5 shadow-md">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-500 uppercase">Siswa Diterima</span>
        <span class="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center"><i class="fa-solid fa-circle-check"></i></span>
      </div>
      <div class="font-display font-extrabold text-2xl sm:text-3xl text-emerald-700 mt-2">${diterima}</div>
      <div class="text-[11px] text-slate-500 mt-0.5">Lulus seleksi SPMB</div>
    </div>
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
    <div class="p-3.5 rounded-xl bg-[#f3f7ff] border border-[#b5d5ff]">
      <label class="block text-xs font-bold text-[#061d45] mb-1">${escapeHtml(j.nama)}</label>
      <div class="text-[11px] text-slate-500 mb-2">Terisi: ${j.terisi} • Sisa: ${j.sisa} Kursi</div>
      <input type="number" class="kuota-input w-full px-3 py-2 rounded-lg bg-white border border-[#b5d5ff] font-bold text-[#061d45]" data-kode="${escapeAttr(j.kode)}" value="${j.kuota}" min="1">
    </div>
  `).join('');
}

function renderAdminTable() {
  const q = document.getElementById('filterSearch').value.toLowerCase();
  const jur = document.getElementById('filterJurusan').value;
  const st = document.getElementById('filterStatus').value;

  const filtered = appState.adminPendaftar.filter(p => {
    const matchText = (p.nama || '').toLowerCase().includes(q) || (p.nisn || '').includes(q) || (p.noPendaftaran || '').toLowerCase().includes(q);
    const matchJur = !jur || p.jurusan1 === jur;
    const matchSt = !st || p.status === st;
    return matchText && matchJur && matchSt;
  });

  const tbody = document.getElementById('adminTableBody');
  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="py-8 px-4 text-center text-slate-500 text-xs sm:text-sm">Tidak ada data pendaftar yang sesuai.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(p => `
    <tr class="hover:bg-blue-50/60 transition">
      <td class="py-3.5 px-4 whitespace-nowrap">
        <div class="font-mono font-bold text-[#0758a5]">${escapeHtml(p.noPendaftaran)}</div>
        <div class="text-[11px] text-slate-500">${escapeHtml(p.waktuDaftar)}</div>
      </td>
      <td class="py-3.5 px-4">
        <div class="font-bold text-[#061d45]">${escapeHtml(p.nama)}</div>
        <div class="text-[11px] font-mono text-slate-500">NISN: ${escapeHtml(p.nisn)}</div>
      </td>
      <td class="py-3.5 px-4 text-slate-700">${escapeHtml(p.asalSekolah)}</td>
      <td class="py-3.5 px-4">
        <div class="font-bold text-[#061d45]">${escapeHtml(p.jurusan1)}</div>
        <div class="text-[11px] text-slate-500">Jalur: ${escapeHtml(p.jalur)}</div>
      </td>
      <td class="py-3.5 px-4 whitespace-nowrap">
        <a href="https://wa.me/${String(p.noWa || '').replace(/^0/, '62')}" target="_blank" rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 text-emerald-700 font-semibold hover:underline">
          <i class="fa-brands fa-whatsapp"></i> ${escapeHtml(p.noWa)}
        </a>
      </td>
      <td class="py-3.5 px-4 whitespace-nowrap">
        <span class="px-2.5 py-1 rounded-full text-[11px] font-bold ${getStatusBadgeClasses(p.status)}">${escapeHtml(p.status)}</span>
      </td>
      <td class="py-3.5 px-4 text-right whitespace-nowrap">
        <button type="button" onclick="openVerifyModal('${escapeAttr(p.noPendaftaran)}')"
          class="px-3 py-1.5 rounded-lg bg-[#0758a5] hover:bg-[#06366f] text-white font-bold text-xs transition">
          <i class="fa-solid fa-clipboard-check mr-1"></i> Verifikasi
        </button>
      </td>
    </tr>
  `).join('');
}

// ==================== MODAL VERIFIKASI PENDAFTAR ====================
function openVerifyModal(noReg) {
  const p = appState.adminPendaftar.find(item => item.noPendaftaran === noReg);
  if (!p) return;

  document.getElementById('verifyModalRegBadge').textContent = p.noPendaftaran;
  document.getElementById('verifyModalStudentTitle').textContent = `${p.nama} (${p.asalSekolah})`;
  document.getElementById('ver_noPendaftaran').value = p.noPendaftaran;
  document.getElementById('ver_status').value = p.status;
  document.getElementById('ver_catatan').value = p.catatan || '';

  document.getElementById('modalDetailInfo').innerHTML = `
    <div><span class="text-slate-500 block">NISN / NIK</span><strong>${escapeHtml(p.nisn)} / ${escapeHtml(p.nik)}</strong></div>
    <div><span class="text-slate-500 block">Tempat, Tanggal Lahir</span><strong>${escapeHtml(p.tempatLahir)}, ${escapeHtml(p.tanggalLahir)}</strong></div>
    <div><span class="text-slate-500 block">Pilihan Jurusan 1</span><strong>${escapeHtml(p.jurusan1)}</strong></div>
    <div><span class="text-slate-500 block">Pilihan Jurusan 2</span><strong>${escapeHtml(p.jurusan2)}</strong></div>
    <div><span class="text-slate-500 block">Orang Tua / Wali</span><strong>${escapeHtml(p.namaOrtu)}</strong></div>
    <div><span class="text-slate-500 block">No. WhatsApp</span><strong>${escapeHtml(p.noWa)}</strong></div>
    <div class="sm:col-span-2"><span class="text-slate-500 block">Alamat Domisili</span><strong>${escapeHtml(p.alamat)}</strong></div>
  `;

  const checkedList = (p.berkas || '').split(',').map(s => s.trim());
  document.querySelectorAll('input[name="berkas"]').forEach(cb => {
    cb.checked = checkedList.includes(cb.value);
  });

  openModal('verifyModal');
}

function checkAllVerifyDocs() {
  document.querySelectorAll('input[name="berkas"]').forEach(cb => cb.checked = true);
}

document.getElementById('verifyForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('btnSaveVerify');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';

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
  btn.innerHTML = '<i class="fa-solid fa-check-double"></i> Simpan Verifikasi';

  if (res.success) {
    closeModal('verifyModal');
    refreshAdminData();
    showToast('Status & berkas pendaftar berhasil diperbarui!', 'success');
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
    closeModal('verifyModal');
    refreshAdminData();
    showToast(`Data pendaftar ${noReg} berhasil dihapus.`, 'info');
  }
}

// ==================== SIMPAN PENGATURAN & KUOTA ADMIN ====================
document.getElementById('adminSettingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('btnSaveSettings');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan ke Google Sheets...';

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
  btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Simpan Semua Pengaturan ke Google Sheets';

  if (res.success) {
    if (newPass) {
      appState.adminAuth.password = newPass;
      document.getElementById('set_newpass').value = '';
    }
    showToast('Pengaturan & Kuota berhasil diperbarui di Google Sheets!', 'success');
    refreshAdminData();
  } else {
    alert(res.message || 'Gagal menyimpan pengaturan.');
  }
});

// ==================== EXPORT CSV ====================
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
  showToast('File CSV berhasil diunduh.', 'success');
}

// ==================== MANAJEMEN VIEW, MODAL & UTILITAS UI ====================
function switchMainView(viewName) {
  currentViewName = viewName;
  document.getElementById('viewRegistrationHome').classList.add('hidden');
  document.getElementById('viewRegistrationCard').classList.add('hidden');
  document.getElementById('viewApplicantDashboard').classList.add('hidden');
  document.getElementById('viewAdminDashboard').classList.add('hidden');

  if (viewName === 'form') {
    document.getElementById('viewRegistrationHome').classList.remove('hidden');
  } else if (viewName === 'card') {
    document.getElementById('viewRegistrationCard').classList.remove('hidden');
  } else if (viewName === 'dashboard') {
    if (!appState.currentApplicant) {
      openModal('modalLogin');
      document.getElementById('viewRegistrationHome').classList.remove('hidden');
      return;
    }
    renderApplicantDashboard();
    document.getElementById('viewApplicantDashboard').classList.remove('hidden');
  } else if (viewName === 'admin') {
    if (!appState.adminAuth) {
      openModal('modalAdminLogin');
      document.getElementById('viewRegistrationHome').classList.remove('hidden');
      return;
    }
    document.getElementById('viewAdminDashboard').classList.remove('hidden');
  }

  const toggleBtn = document.getElementById('bannerToggleAdminViewBtn');
  if (toggleBtn) {
    toggleBtn.innerHTML = currentViewName === 'admin'
      ? '<i class="fa-solid fa-eye mr-1"></i> Lihat Halaman Publik'
      : '<i class="fa-solid fa-shield-halved mr-1"></i> Kembali ke Dashboard Admin';
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toggleAdminAndPublicView() {
  switchMainView(currentViewName === 'admin' ? 'form' : 'admin');
}

function toggleMobileMenu(forceState) {
  const menu = document.getElementById('mobileMenuDropdown');
  const icon = document.getElementById('mobileMenuIcon');
  const shouldOpen = typeof forceState === 'boolean' ? forceState : menu.classList.contains('hidden');
  if (shouldOpen) {
    menu.classList.remove('hidden');
    icon.classList.replace('fa-bars', 'fa-xmark');
  } else {
    menu.classList.add('hidden');
    icon.classList.replace('fa-xmark', 'fa-bars');
  }
}

function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.add('hidden');
    document.body.style.overflow = '';
  }
}

document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      backdrop.classList.add('hidden');
      document.body.style.overflow = '';
    }
  });
});

function toggleFaq(btn) {
  const answer = btn.nextElementSibling;
  const icon = btn.querySelector('i');
  answer.classList.toggle('hidden');
  icon.classList.toggle('rotate-180');
}

function getStatusBadgeClasses(status) {
  if (!status) return 'bg-amber-100 text-amber-900 border border-amber-300';
  if (status.includes('Diterima')) return 'bg-emerald-100 text-emerald-800 border border-emerald-300';
  if (status.includes('Lengkap')) return 'bg-blue-100 text-[#0758a5] border border-blue-300';
  return 'bg-amber-100 text-amber-900 border border-amber-300';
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

function escapeAttr(str) {
  return escapeHtml(str);
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const styles = {
    success: 'bg-emerald-900 border-emerald-400 text-white',
    warning: 'bg-amber-900 border-amber-400 text-white',
    info: 'bg-[#061d45] border-[#ffda76] text-white'
  };
  const icons = {
    success: 'fa-circle-check text-emerald-300',
    warning: 'fa-triangle-exclamation text-amber-300',
    info: 'fa-circle-info text-[#ffda76]'
  };

  const toast = document.createElement('div');
  toast.className = `pointer-events-auto px-4 py-3 rounded-2xl border shadow-xl text-xs sm:text-sm font-medium flex items-center gap-2.5 animate-step ${styles[type] || styles.info}`;
  toast.innerHTML = `<i class="fa-solid ${icons[type] || icons.info} text-base"></i><span class="flex-1">${escapeHtml(message)}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(6px)';
    toast.style.transition = 'all 0.25s ease';
    setTimeout(() => toast.remove(), 260);
  }, 3600);
}

// ==================== JALANKAN SAAT HALAMAN DIBUKA ====================
updateStepUI();
loadInitialData();