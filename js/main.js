// ---------------------------------------------------------
// 11. INITIALIZATION
// ---------------------------------------------------------
window.addEventListener('DOMContentLoaded', () => {
  loadAppState();
  renderAllPublicViews();
  loadDraft();
  updateStepperUI(1);
  updateAdminNavButton();
  initAdminSidebar();
  initAdminLiveSync();
  navigateTo('beranda', { animate: false });
  syncWithGoogleSheets(true);

  // Deep link dari QR Kartu Bukti: ?cek=SPMB27-XXXX langsung membuka Cek Status.
  try {
    const params = new URLSearchParams(window.location.search);
    const cekParam = (params.get('cek') || '').trim().toUpperCase();
    if (cekParam) {
      const noRegInput = document.getElementById('check-no-reg');
      if (noRegInput) noRegInput.value = cekParam;
      navigateTo('cek-status', { animate: false });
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
