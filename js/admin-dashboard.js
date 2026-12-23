const ADMIN_TAB_TITLES = {
  ringkasan: 'Ringkasan & Statistik',
  pendaftar: 'Data Pendaftar & Verifikasi',
  pengaturan: 'Pengaturan Konten & Jadwal',
  'jurusan-admin': 'Manajemen Jurusan & Kuota',
  keamanan: 'Keamanan Akun & Backup'
};

function isDesktopAdminViewport() {
  return window.matchMedia('(min-width: 1024px)').matches;
}

function applyAdminSidebarState(collapsed, persist = true) {
  const shell = document.getElementById('admin-shell');
  const icon = document.getElementById('admin-sidebar-toggle-icon');
  const toggleBtn = document.getElementById('admin-sidebar-toggle-desktop');
  if (!shell) return;

  shell.classList.toggle('sidebar-collapsed', collapsed);

  if (icon) {
    icon.className = collapsed ? 'fa-solid fa-bars' : 'fa-solid fa-angles-left';
  }
  if (toggleBtn) {
    const label = collapsed ? 'Tampilkan sidebar' : 'Sembunyikan sidebar';
    toggleBtn.setAttribute('aria-label', label);
    toggleBtn.setAttribute('title', label);
  }

  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEYS.ADMIN_SIDEBAR, collapsed ? '1' : '0');
    } catch (e) {
      // abaikan bila localStorage tidak tersedia
    }
  }
}

/**
 * Tombol desktop: sembunyikan/tampilkan sidebar. Sidebar tetap fixed,
 * sehingga tidak ikut bergerak saat konten di-scroll.
 */
function toggleAdminSidebarCollapse(forceCollapse) {
  const shell = document.getElementById('admin-shell');
  if (!shell) return;

  const collapsed = typeof forceCollapse === 'boolean'
    ? forceCollapse
    : !shell.classList.contains('sidebar-collapsed');
  applyAdminSidebarState(collapsed);
}

/** Buka drawer sidebar pada layar kecil/menengah. */
function openAdminSidebar() {
  const sidebar = document.getElementById('admin-sidebar');
  const backdrop = document.getElementById('admin-sidebar-backdrop');
  if (!sidebar) return;

  if (isDesktopAdminViewport()) {
    toggleAdminSidebarCollapse(false);
    return;
  }

  sidebar.classList.add('mobile-open');
  if (backdrop) backdrop.classList.remove('hidden');
}

/** Tutup drawer sidebar pada layar kecil/menengah. */
function closeAdminSidebar() {
  const sidebar = document.getElementById('admin-sidebar');
  const backdrop = document.getElementById('admin-sidebar-backdrop');
  if (sidebar) sidebar.classList.remove('mobile-open');
  if (backdrop) backdrop.classList.add('hidden');
}

function initAdminSidebar() {
  let collapsed = false;
  try {
    collapsed = localStorage.getItem(STORAGE_KEYS.ADMIN_SIDEBAR) === '1';
  } catch (e) {
    collapsed = false;
  }
  applyAdminSidebarState(collapsed, false);

  window.addEventListener('resize', () => {
    if (isDesktopAdminViewport()) {
      const sidebar = document.getElementById('admin-sidebar');
      const backdrop = document.getElementById('admin-sidebar-backdrop');
      if (sidebar) sidebar.classList.remove('mobile-open');
      if (backdrop) backdrop.classList.add('hidden');
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeAdminSidebar();
  });
}

function switchAdminTab(tabName) {
  if (!isAdminLoggedIn()) {
    openModal('admin-login-modal');
    return;
  }

  const panel = document.getElementById(`admin-panel-${tabName}`);
  if (!panel) return;
  const wasActive = !panel.classList.contains('hidden');
  document.querySelectorAll('.admin-tab-panel').forEach(p => p.classList.add('hidden'));
  panel.classList.remove('hidden');
  if (!wasActive && typeof animateSurface === 'function') animateSurface(panel);

  document.querySelectorAll('.admin-tab-btn').forEach(btn => {
    if (btn.dataset.admintab === tabName) {
      btn.className = 'admin-tab-btn w-full px-3.5 py-2.5 rounded-xl text-sm font-bold transition flex items-center gap-3 bg-sahid-gold text-sahid-dark shadow-sm text-left';
    } else {
      btn.className = 'admin-tab-btn w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold transition flex items-center gap-3 text-blue-100 hover:bg-white/10 hover:text-white text-left';
    }
  });

  const titleText = ADMIN_TAB_TITLES[tabName] || 'Panel Administrator';
  const titleEl = document.getElementById('admin-current-tab-title');
  const mobileTitleEl = document.getElementById('admin-mobile-tab-title');
  if (titleEl) titleEl.textContent = titleText;
  if (mobileTitleEl) mobileTitleEl.textContent = titleText;

  closeAdminSidebar();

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
  if (!adminPollTimer) startAdminPolling();

  const filterMaj = document.getElementById('admin-filter-major');
  filterMaj.innerHTML = `<option value="">Semua Jurusan (Pilihan 1)</option>` +
    appState.majors.map(m => `<option value="${escapeHtml(m.name)}">${escapeHtml(m.name)}</option>`).join('');

  switchAdminTab('ringkasan');
  if (!appState.adminLoadedFromServer) {
    refreshAdminFromServer(false);
  } else {
    // Saat admin kembali ke halaman admin, cek perubahan terbaru segera.
    pollAdminData();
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
    const onlineCount = countApplicantOnlineDocs(a);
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
          <div class="flex flex-col items-start gap-1">
            <span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${onlineCount === 5 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-50 text-amber-800'}">
              Online ${onlineCount}/5
            </span>
            <span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${docCount === 5 ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-600'}">
              Fisik ${docCount}/5
            </span>
          </div>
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

  renderVerifyOnlineBerkas(app);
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
        alamat: document.getElementById('off-alamat').value.trim(),
        metode: 'Offline'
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
    notifyAdminDataChanged();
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

