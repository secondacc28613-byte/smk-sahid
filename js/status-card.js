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

