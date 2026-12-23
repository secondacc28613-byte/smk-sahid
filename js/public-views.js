// ---------------------------------------------------------
// 4. NAVIGATION & RENDER PUBLIC VIEWS
// ---------------------------------------------------------
function navigateTo(viewName, options = {}) {
  if (viewName === 'admin' && !isAdminLoggedIn()) {
    openModal('admin-login-modal');
    return;
  }

  const currentView = typeof getCurrentViewName === 'function' ? getCurrentViewName() : '';
  const target = document.getElementById(`view-${viewName}`);
  if (!target) return;

  // Page transition: semua perpindahan halaman, kecuali keluar dari halaman admin.
  const leavingAdmin = currentView === 'admin' && viewName !== 'admin';
  const shouldAnimate = options.animate !== false && currentView && currentView !== viewName && !leavingAdmin;
  if (shouldAnimate && typeof playPageTransition === 'function') {
    playPageTransition(viewName);
  } else if (currentView !== viewName && typeof cancelPageTransition === 'function') {
    cancelPageTransition();
  }

  document.querySelectorAll('.view-section').forEach(sec => sec.classList.add('hidden'));
  target.classList.remove('hidden');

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

