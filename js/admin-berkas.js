// ---------------------------------------------------------
// ADMIN — BERKAS ONLINE PENDAFTAR (Google Drive)
// ---------------------------------------------------------
const ADMIN_BERKAS_LABELS = {
  akta: 'Fotokopi Akta Kelahiran',
  kk: 'Fotokopi Kartu Keluarga (KK)',
  rapor: 'Fotokopi Rapor Sem. 1–5',
  skl: 'SKL / Ijazah SMP atau Surat Pindah/Mutasi',
  foto: 'Pas Foto 3x4'
};
const ADMIN_BERKAS_FIELDS = ['akta', 'kk', 'rapor', 'skl'];

let berkasViewerObjectUrl = null;

function countApplicantOnlineDocs(app) {
  if (!app) return 0;
  const berkas = app.berkasOnline || {};
  const docs = ADMIN_BERKAS_FIELDS.filter(key => berkas[key]).length;
  return docs + (app.foto ? 1 : 0);
}

function estimateDataUrlBytes(dataUrl) {
  const clean = String(dataUrl || '').split(',')[1] || '';
  if (!clean) return 0;
  const pad = clean.endsWith('==') ? 2 : (clean.endsWith('=') ? 1 : 0);
  return Math.max(0, Math.floor(clean.length * 3 / 4) - pad);
}

function revokeBerkasViewerObjectUrl() {
  if (berkasViewerObjectUrl) {
    try { URL.revokeObjectURL(berkasViewerObjectUrl); } catch (err) {}
    berkasViewerObjectUrl = null;
  }
}

function renderBerkasViewerContent(title, mimeType, url, fileName, allowNewTab) {
  const body = document.getElementById('berkas-viewer-body');
  const openLink = document.getElementById('berkas-viewer-open');
  const downloadLink = document.getElementById('berkas-viewer-download');
  if (!body) return;

  document.getElementById('berkas-viewer-title').textContent = title;

  if (mimeType && mimeType.indexOf('image/') === 0) {
    body.innerHTML = `<img src="${escapeHtml(url)}" alt="${escapeHtml(title)}" class="max-w-full max-h-[65vh] object-contain rounded-xl shadow-lg bg-white" />`;
  } else if (mimeType === 'application/pdf') {
    body.innerHTML = `<iframe src="${escapeHtml(url)}" title="${escapeHtml(title)}" class="w-full h-[65vh] min-h-[420px] rounded-xl border border-slate-200 bg-white"></iframe>`;
  } else {
    body.innerHTML = `<div class="text-center text-slate-500 text-sm py-10"><i class="fa-solid fa-file-circle-question text-3xl mb-2 block text-slate-400"></i>Format berkas ini tidak dapat dipratinjau. Gunakan tombol Download.</div>`;
  }

  if (downloadLink) {
    downloadLink.href = url;
    downloadLink.download = fileName || 'berkas';
    downloadLink.classList.toggle('hidden', !url);
    downloadLink.classList.toggle('inline-flex', !!url);
  }
  if (openLink) {
    openLink.href = url;
    openLink.classList.toggle('hidden', !(url && allowNewTab));
    openLink.classList.toggle('inline-flex', !!(url && allowNewTab));
  }
}

function renderBerkasViewerLoading(title) {
  const body = document.getElementById('berkas-viewer-body');
  const openLink = document.getElementById('berkas-viewer-open');
  const downloadLink = document.getElementById('berkas-viewer-download');
  if (body) {
    body.innerHTML = '<div class="text-center text-slate-500 text-sm py-12"><i class="fa-solid fa-spinner fa-spin text-2xl mb-3 block text-sahid-navy"></i>Memuat berkas...</div>';
  }
  if (openLink) {
    openLink.classList.add('hidden');
    openLink.classList.remove('inline-flex');
  }
  if (downloadLink) {
    downloadLink.classList.add('hidden');
    downloadLink.classList.remove('inline-flex');
  }
  document.getElementById('berkas-viewer-title').textContent = title;
}

function closeBerkasViewer() {
  revokeBerkasViewerObjectUrl();
  const body = document.getElementById('berkas-viewer-body');
  if (body) body.innerHTML = '';
  closeModal('berkas-viewer-modal');
}

function base64ToBlob(base64, mimeType) {
  const binary = atob(String(base64 || ''));
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

function showAdminPhotoViewer(app) {
  if (!app || !app.foto) {
    showToast('Pas foto belum diunggah oleh pendaftar.', 'error');
    return;
  }
  revokeBerkasViewerObjectUrl();
  renderBerkasViewerContent(
    'Pas Foto 3x4 — ' + app.nama,
    'image/jpeg',
    app.foto,
    'pas-foto-' + app.noPendaftaran + '.jpg',
    false
  );
  openModal('berkas-viewer-modal');
}

async function adminViewBerkas(noReg, jenis) {
  const app = appState.applicants.find(a => a.noPendaftaran === noReg);
  if (!app) {
    showToast('Data pendaftar tidak ditemukan.', 'error');
    return;
  }

  if (jenis === 'foto') {
    showAdminPhotoViewer(app);
    return;
  }

  const meta = app.berkasOnline && app.berkasOnline[jenis];
  if (!meta || !meta.id) {
    showToast('Berkas ini belum diunggah oleh pendaftar.', 'error');
    return;
  }

  const auth = getAdminSessionAuth();
  if (!auth) {
    showToast('Sesi admin berakhir. Silakan login kembali.', 'error');
    return;
  }

  const label = ADMIN_BERKAS_LABELS[jenis] || 'Berkas';
  revokeBerkasViewerObjectUrl();
  renderBerkasViewerLoading(`${label} — ${app.nama}`);
  openModal('berkas-viewer-modal');

  try {
    const res = await apiPost({
      action: 'admin_get_berkas',
      username: auth.username,
      password: auth.password,
      noPendaftaran: noReg,
      jenis: jenis
    });

    if (!res || !res.success) {
      closeBerkasViewer();
      showToast(res?.message || 'Berkas tidak dapat dibuka.', 'error');
      return;
    }

    const mimeType = res.mimeType || meta.mimeType || 'application/octet-stream';
    const blob = base64ToBlob(res.data, mimeType);
    const objectUrl = URL.createObjectURL(blob);
    berkasViewerObjectUrl = objectUrl;

    renderBerkasViewerContent(
      `${label} — ${app.nama}`,
      mimeType,
      objectUrl,
      res.name || meta.originalName || `${label}.${mimeType === 'application/pdf' ? 'pdf' : 'jpg'}`,
      true
    );
  } catch (err) {
    console.error('Gagal memuat berkas admin:', err);
    closeBerkasViewer();
    showToast('Gagal memuat berkas dari server. Periksa koneksi internet.', 'error');
  }
}

function renderVerifyOnlineBerkas(app) {
  const box = document.getElementById('verify-online-berkas');
  const countEl = document.getElementById('verify-online-count');
  if (!box || !app) return;

  const rows = [];

  ADMIN_BERKAS_FIELDS.concat(['foto']).forEach(function(jenis) {
    const isPhoto = jenis === 'foto';
    const item = isPhoto ? (app.foto ? { size: estimateDataUrlBytes(app.foto) } : null) : (app.berkasOnline && app.berkasOnline[jenis]);
    const has = !!item;
    const label = ADMIN_BERKAS_LABELS[jenis] || jenis;
    const fileName = has
      ? (isPhoto ? 'Pas foto unggahan pendaftar' : (item.originalName || item.name || 'Berkas'))
      : 'Belum diunggah';
    const sizeText = has && item.size ? ` • ${formatFileSize(item.size)}` : '';

    rows.push(`
      <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl border ${has ? 'border-emerald-200 bg-white' : 'border-slate-200 bg-slate-50'}">
        <div class="flex items-start gap-2 min-w-0">
          <i class="fa-solid ${has ? 'fa-circle-check text-emerald-600' : 'fa-circle-xmark text-slate-300'} mt-0.5 shrink-0"></i>
          <div class="min-w-0">
            <div class="font-bold text-slate-700 truncate">${escapeHtml(label)}</div>
            <div class="text-[10px] text-slate-500 truncate">${escapeHtml(fileName)}${escapeHtml(sizeText)}</div>
          </div>
        </div>
        ${has ? `<button type="button" onclick="adminViewBerkas('${escapeHtml(app.noPendaftaran)}', '${jenis}')" class="px-2.5 py-1.5 rounded-lg bg-sahid-navy hover:bg-sahid-dark text-white text-[10px] font-bold transition shrink-0"><i class="fa-solid fa-eye mr-1"></i>Lihat</button>` : ''}
      </div>
    `);
  });

  box.innerHTML = rows.join('');
  if (countEl) {
    const count = countApplicantOnlineDocs(app);
    countEl.textContent = `${count}/5`;
    countEl.className = `px-2.5 py-0.5 rounded-full text-[10px] font-bold ${count === 5 ? 'bg-emerald-600 text-white' : 'bg-amber-100 text-amber-800'}`;
  }
}
