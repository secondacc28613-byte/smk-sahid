// ---------------------------------------------------------
// 7. ADMINISTRATOR AUTHENTICATION & DASHBOARD (GOOGLE SHEETS)
// ---------------------------------------------------------
let adminPollTimer = null;
let adminPollBusy = false;
let adminWelcomeToastTimer = null;
let adminPollUnsupportedNotified = false;
let adminLiveSyncReady = false;

function initAdminLiveSync() {
  if (adminLiveSyncReady) return;
  adminLiveSyncReady = true;

  // Sinyal instan dari tab pendaftaran di browser/origin yang sama.
  window.addEventListener('storage', function(event) {
    if (!event || event.key !== STORAGE_KEYS.ADMIN_SYNC) return;
    if (!adminSessionAuth || document.hidden) return;
    const adminView = document.getElementById('view-admin');
    if (!adminView || adminView.classList.contains('hidden')) return;
    pollAdminData();
  });

  // Saat jendela admin kembali aktif, cek perubahan terbaru tanpa menunggu interval.
  window.addEventListener('focus', function() {
    if (!adminSessionAuth || document.hidden) return;
    const adminView = document.getElementById('view-admin');
    if (!adminView || adminView.classList.contains('hidden')) return;
    pollAdminData();
  });
}

function startAdminPolling() {
  stopAdminPolling();
  if (!adminSessionAuth) return;
  adminPollTimer = setInterval(pollAdminData, ADMIN_POLL_INTERVAL_MS);
}

function stopAdminPolling() {
  if (adminPollTimer) {
    clearInterval(adminPollTimer);
    adminPollTimer = null;
  }
  adminPollBusy = false;
}

async function pollAdminData() {
  if (adminPollBusy || !adminSessionAuth) return;
  if (document.hidden) return;

  const adminView = document.getElementById('view-admin');
  if (!adminView || adminView.classList.contains('hidden')) return;

  const auth = getAdminSessionAuth();
  if (!auth) {
    stopAdminPolling();
    return;
  }

  adminPollBusy = true;
  try {
    const res = await apiPost({
      action: 'admin_poll',
      username: auth.username,
      password: auth.password
    });

    if (res && res.success && res.fingerprint && res.fingerprint !== adminDataFingerprint) {
      const refreshed = await refreshAdminFromServer(false);
      if (refreshed) {
        showToast('Data pendaftar terbaru berhasil dimuat otomatis dari Google Sheets.', 'info');
      }
    } else if (res && (
      (res.success && !res.fingerprint) ||
      (!res.success && /tidak dikenal/i.test(String(res.message || '')))
    )) {
      // Server masih memakai kode lama yang belum memiliki endpoint admin_poll.
      if (!adminPollUnsupportedNotified) {
        adminPollUnsupportedNotified = true;
        showToast('Pembaruan otomatis belum aktif di server. Deploy ulang Apps Script versi terbaru.', 'error');
      }
    }
  } catch (err) {
    // Polling bersifat best-effort; kesalahan jaringan tidak boleh mengganggu admin.
  } finally {
    adminPollBusy = false;
  }
}

document.addEventListener('visibilitychange', function() {
  if (!document.hidden) pollAdminData();
});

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
    adminDataFingerprint = res.fingerprint || '';

    applyServerSettingsAndMajors(res.settings, res.jurusan);
    saveStateToStorage();
    renderAllPublicViews();

    closeModal('admin-login-modal');
    document.getElementById('login-username').value = '';
    document.getElementById('login-password').value = '';
    updateAdminNavButton();
    startAdminPolling();
    navigateTo('admin');
    clearTimeout(adminWelcomeToastTimer);
    adminWelcomeToastTimer = showToastAfterPageTransition(`Selamat datang, ${userInput}! Sesi aktif (auto-logout saat refresh / 15 menit idle). Data akan diperbarui otomatis.`, 'success');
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
  if (!auth) return false;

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
      adminDataFingerprint = res.fingerprint || adminDataFingerprint;
      applyServerSettingsAndMajors(res.settings, res.jurusan);
      saveStateToStorage();
      renderAllPublicViews();
      renderAdminSummary();
      renderAdminApplicantsTable();
      if (showNotify) {
        showToast('Data terbaru berhasil dimuat dari Google Sheets.', 'success');
      }
      return true;
    }
  } catch (err) {
    if (showNotify) {
      showToast('Gagal menyegarkan data dari Google Sheets.', 'error');
    }
  }
  return false;
}

function adminLogout(reasonMessage = 'Anda telah keluar dari Panel Administrator.') {
  stopAdminPolling();
  clearTimeout(adminWelcomeToastTimer);
  adminWelcomeToastTimer = null;
  const toastContainer = document.getElementById('toast-container');
  if (toastContainer) toastContainer.innerHTML = '';
  adminSessionAuth = null;
  if (adminIdleTimer) {
    clearTimeout(adminIdleTimer);
    adminIdleTimer = null;
  }
  adminDataFingerprint = '';
  appState.applicants = [];
  appState.adminLoadedFromServer = false;
  document.getElementById('admin-logged-username').textContent = '-';
  updateAdminNavButton();
  // Notifikasi keluar sengaja tidak ditampilkan (animasi tidak perlu saat keluar halaman admin).
  navigateTo('beranda');
}

