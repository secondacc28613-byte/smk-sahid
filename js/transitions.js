// ---------------------------------------------------------
// 3b. MOTION SYSTEM — PAGE TRANSITION & SURFACE TRANSITIONS
// ---------------------------------------------------------
const PAGE_TRANSITION_LABELS = {
  beranda: 'Beranda',
  informasi: 'Informasi & Jadwal',
  jurusan: 'Program Keahlian',
  daftar: 'Pendaftaran Online',
  'cek-status': 'Cek Status Pendaftar',
  admin: 'Panel Administrator'
};
const PAGE_TRANSITION_TOTAL_MS = 800;

let pageTransitionTimer = null;
let pageTransitionCleanupTimer = null;

function prefersReducedMotion() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function getCurrentViewName() {
  const visible = Array.from(document.querySelectorAll('.view-section')).find(sec => !sec.classList.contains('hidden'));
  return visible ? visible.id.replace(/^view-/, '') : '';
}

function cancelPageTransition() {
  const overlay = document.getElementById('page-transition');
  if (!overlay) return;
  clearTimeout(pageTransitionTimer);
  clearTimeout(pageTransitionCleanupTimer);
  overlay.classList.remove('is-active', 'is-leaving');
  overlay.setAttribute('aria-hidden', 'true');
}

function playPageTransition(viewName, options = {}) {
  const overlay = document.getElementById('page-transition');
  if (!overlay || prefersReducedMotion()) return;

  const labelEl = document.getElementById('page-transition-label');
  const yearEl = document.getElementById('page-transition-year');

  if (labelEl) {
    labelEl.textContent = options.label || PAGE_TRANSITION_LABELS[viewName] || 'Memuat...';
  }
  if (yearEl) {
    const schoolYear = appState && appState.settings && appState.settings.tahunPelajaran;
    yearEl.textContent = schoolYear ? `SPMB ${schoolYear}` : 'SPMB 2027/2028';
  }

  clearTimeout(pageTransitionTimer);
  clearTimeout(pageTransitionCleanupTimer);

  // Restart the CSS animation even if the previous transition is still running.
  overlay.classList.remove('is-active', 'is-leaving');
  void overlay.offsetWidth;
  overlay.classList.add('is-active');
  overlay.setAttribute('aria-hidden', 'false');

  pageTransitionTimer = setTimeout(() => {
    overlay.classList.add('is-leaving');
    pageTransitionCleanupTimer = setTimeout(() => {
      overlay.classList.remove('is-active', 'is-leaving');
      overlay.setAttribute('aria-hidden', 'true');
    }, 320);
  }, 480);
}

function animateSurface(el) {
  if (!el || prefersReducedMotion()) return;

  el.classList.remove('surface-enter');
  void el.offsetWidth;
  el.classList.add('surface-enter');

  clearTimeout(el.__surfaceEnterTimer);
  el.__surfaceEnterTimer = setTimeout(() => {
    el.classList.remove('surface-enter');
  }, 380);
}

function showToastAfterPageTransition(message, type = 'success', delay = PAGE_TRANSITION_TOTAL_MS) {
  const wait = prefersReducedMotion() ? 0 : delay;
  return setTimeout(() => showToast(message, type), wait);
}
