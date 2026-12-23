// ---------------------------------------------------------
// 5. FORMULIR 6 LANGKAH + UNGGAH BERKAS + AUTO-SAVE DRAF + KIRIM KE GOOGLE SHEETS
// ---------------------------------------------------------
const BERKAS_UPLOAD_CONFIG = [
  {
    key: 'akta',
    title: 'Fotokopi Akta Kelahiran',
    hint: 'Unggah halaman utama akta kelahiran yang terbaca jelas.',
    icon: 'fa-file-lines'
  },
  {
    key: 'kk',
    title: 'Fotokopi Kartu Keluarga (KK)',
    hint: 'Pastikan data calon murid dan orang tua terlihat jelas.',
    icon: 'fa-users'
  },
  {
    key: 'rapor',
    title: 'Fotokopi Rapor Sem. 1–5',
    hint: 'Semester 1 sampai 5. Boleh digabung menjadi satu PDF.',
    icon: 'fa-book-open'
  },
  {
    key: 'skl',
    title: 'SKL / Ijazah SMP atau Surat Pindah/Mutasi',
    hint: 'SKL/ijazah SMP, atau surat pindah/mutasi bagi jalur mutasi.',
    icon: 'fa-graduation-cap'
  }
];
const BERKAS_ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

function base64ByteSize(base64) {
  const clean = String(base64 || '')
    .replace(/^data:[^,]+,/, '')
    .replace(/\s+/g, '');
  if (!clean) return 0;
  const pad = clean.endsWith('==') ? 2 : (clean.endsWith('=') ? 1 : 0);
  return Math.max(0, Math.floor(clean.length * 3 / 4) - pad);
}

function getBerkasTotalBytes() {
  const docs = appState.uploadedDocuments || {};
  return Object.keys(docs).reduce((total, key) => {
    const doc = docs[key];
    return total + (doc ? (doc.size || base64ByteSize(doc.base64)) : 0);
  }, 0);
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}

function renderBerkasUploadStep() {
  const list = document.getElementById('berkas-upload-list');
  if (!list) return;

  const docs = appState.uploadedDocuments || {};
  const cards = BERKAS_UPLOAD_CONFIG.map((cfg, idx) => {
    const doc = docs[cfg.key];
    const has = !!(doc && doc.base64);
    let preview = '';

    if (has) {
      if (doc.mimeType === 'application/pdf') {
        preview = `<div class="w-16 h-20 rounded-xl bg-rose-50 border border-rose-200 flex flex-col items-center justify-center text-rose-600 shrink-0 mx-auto sm:mx-0"><i class="fa-solid fa-file-pdf text-2xl"></i><span class="text-[9px] font-bold mt-1">PDF</span></div>`;
      } else {
        preview = `<img src="data:${escapeHtml(doc.mimeType)};base64,${escapeHtml(doc.base64)}" alt="${escapeHtml(cfg.title)}" class="w-16 h-20 object-cover rounded-xl border border-slate-200 bg-white shrink-0 mx-auto sm:mx-0" />`;
      }
    } else {
      preview = `<div class="w-16 h-20 rounded-xl bg-[#f3f7ff] border-2 border-dashed border-[#aabbd3] flex flex-col items-center justify-center text-slate-400 shrink-0 mx-auto sm:mx-0"><i class="fa-solid ${cfg.icon} text-xl"></i><span class="text-[9px] font-semibold mt-1">Belum ada</span></div>`;
    }

    return `
      <div class="bg-white border ${has ? 'border-emerald-200' : 'border-[#b5d5ff]'} rounded-2xl p-4 shadow-sm">
        <div class="flex flex-col sm:flex-row sm:items-center gap-4">
          ${preview}
          <div class="flex-1 min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <div class="text-sm font-extrabold text-[#102750]">${idx + 1}. ${escapeHtml(cfg.title)} <span class="text-rose-600">*</span></div>
              ${has
                ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">Terunggah</span>'
                : '<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold">Belum</span>'}
            </div>
            <p class="text-[11px] text-slate-500 mt-1">${escapeHtml(cfg.hint)}</p>
            ${has ? `<div class="text-[11px] text-slate-600 mt-1.5 truncate"><i class="fa-solid fa-paperclip mr-1"></i>${escapeHtml(doc.name || 'Berkas')} • ${formatFileSize(doc.size)}</div>` : ''}
            <div class="flex flex-wrap items-center gap-2 mt-2.5">
              <label for="f-berkas-${cfg.key}" class="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#09356d] hover:bg-[#06244b] text-white text-[11px] font-bold transition">
                <i class="fa-solid fa-upload"></i>
                <span>${has ? 'Ganti File' : 'Pilih File'}</span>
              </label>
              ${has ? `<button type="button" onclick="clearBerkasUpload('${cfg.key}')" class="px-3 py-2 rounded-xl border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 text-[11px] font-bold transition">Hapus</button>` : ''}
            </div>
          </div>
        </div>
        <input type="file" id="f-berkas-${cfg.key}" accept="image/jpeg,image/png,image/webp,application/pdf" onchange="handleBerkasUpload(event, '${cfg.key}')" class="hidden" />
      </div>
    `;
  }).join('');

  const hasPhoto = !!appState.uploadedPhotoDataUrl;
  const photoCard = `
    <div class="bg-white border ${hasPhoto ? 'border-emerald-200' : 'border-rose-200'} rounded-2xl p-4 shadow-sm">
      <div class="flex flex-col sm:flex-row sm:items-center gap-4">
        ${hasPhoto
          ? `<img src="${appState.uploadedPhotoDataUrl}" alt="Pas Foto 3x4" class="w-16 h-20 object-cover rounded-xl border border-slate-200 bg-white shrink-0 mx-auto sm:mx-0" />`
          : `<div class="w-16 h-20 rounded-xl bg-rose-50 border-2 border-dashed border-rose-200 flex flex-col items-center justify-center text-rose-400 shrink-0 mx-auto sm:mx-0"><i class="fa-solid fa-user text-xl"></i><span class="text-[9px] font-semibold mt-1">Belum ada</span></div>`}
        <div class="flex-1 min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <div class="text-sm font-extrabold text-[#102750]">5. Pas Foto 3x4 (3 Lembar) <span class="text-rose-600">*</span></div>
            ${hasPhoto
              ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">Terunggah</span>'
              : '<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold">Belum</span>'}
          </div>
          <p class="text-[11px] text-slate-500 mt-1">Menggunakan pas foto yang sudah diunggah pada langkah Biodata. Foto ini juga tampil pada Kartu Bukti Pendaftaran.</p>
          ${!hasPhoto
            ? '<button type="button" onclick="goToStep(2)" class="mt-2.5 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sahid-navy hover:bg-sahid-dark text-white text-[11px] font-bold transition"><i class="fa-solid fa-arrow-left"></i> Kembali ke Langkah Biodata</button>'
            : ''}
        </div>
      </div>
    </div>
  `;

  const readyCount = BERKAS_UPLOAD_CONFIG.filter(cfg => docs[cfg.key]).length + (hasPhoto ? 1 : 0);
  const totalBytes = getBerkasTotalBytes();

  list.innerHTML = `
    <div class="bg-blue-50 border border-blue-100 rounded-2xl p-4 text-xs text-blue-900 flex items-start gap-3">
      <i class="fa-solid fa-circle-info text-base mt-0.5"></i>
      <div class="leading-relaxed">
        Lengkapi <strong>5 berkas</strong> pendaftaran. Empat dokumen diunggah di bawah ini, sedangkan <strong>Pas Foto 3x4</strong> diambil otomatis dari langkah Biodata.
        Gambar (JPG/PNG/WEBP) akan dikompresi otomatis. PDF maksimal 5 MB per file, total dokumen maksimal 10 MB.
      </div>
    </div>
    ${cards}
    ${photoCard}
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 px-1 text-xs text-slate-500">
      <span>Total ukuran dokumen: <strong>${formatFileSize(totalBytes)}</strong> / 10 MB</span>
      <span><strong>${readyCount}/5</strong> berkas siap dikirim</span>
    </div>
  `;
}

async function handleBerkasUpload(event, jenis) {
  const file = event && event.target && event.target.files && event.target.files[0];
  if (event && event.target) event.target.value = '';
  if (!file) return;

  const cfg = BERKAS_UPLOAD_CONFIG.find(c => c.key === jenis);
  if (!cfg) return;

  const mime = String(file.type || '').toLowerCase();
  if (BERKAS_ALLOWED_MIME.indexOf(mime) === -1) {
    showToast('Format berkas tidak didukung. Gunakan JPG, PNG, WEBP, atau PDF.', 'error');
    return;
  }

  try {
    let doc;

    if (mime === 'application/pdf') {
      if (file.size > MAX_BERKAS_FILE_BYTES) {
        showToast('Ukuran PDF melebihi 5 MB. Gunakan file yang lebih kecil.', 'error');
        return;
      }
      const dataUrl = await readFileAsDataUrl(file);
      const base64 = String(dataUrl).split(',')[1] || '';
      const size = base64ByteSize(base64);
      if (!base64 || size <= 0) throw new Error('PDF kosong.');
      doc = { name: file.name, mimeType: 'application/pdf', base64, size };
    } else {
      if (file.size > 15 * 1024 * 1024) {
        showToast('Ukuran gambar terlalu besar. Pilih foto yang lebih kecil.', 'error');
        return;
      }

      let dataUrl = await compressImageToDataUrl(file, 1600, 2200, 0.78);
      let base64 = String(dataUrl).split(',')[1] || '';
      if (base64ByteSize(base64) > MAX_BERKAS_FILE_BYTES) {
        dataUrl = await compressImageToDataUrl(file, 1280, 1800, 0.66);
        base64 = String(dataUrl).split(',')[1] || '';
      }
      if (base64ByteSize(base64) > MAX_BERKAS_FILE_BYTES) {
        dataUrl = await compressImageToDataUrl(file, 1000, 1400, 0.58);
        base64 = String(dataUrl).split(',')[1] || '';
      }

      const size = base64ByteSize(base64);
      if (size > MAX_BERKAS_FILE_BYTES) {
        showToast('Gambar masih terlalu besar setelah dikompresi. Gunakan foto lain.', 'error');
        return;
      }
      doc = { name: file.name, mimeType: 'image/jpeg', base64, size };
    }

    const oldSize = appState.uploadedDocuments[jenis] ? appState.uploadedDocuments[jenis].size : 0;
    if (getBerkasTotalBytes() - oldSize + doc.size > MAX_BERKAS_TOTAL_BYTES) {
      showToast('Total ukuran dokumen melebihi 10 MB. Hapus atau kompres berkas lain terlebih dahulu.', 'error');
      return;
    }

    appState.uploadedDocuments[jenis] = doc;
    renderBerkasUploadStep();
    showToast(`Berkas ${cfg.title} berhasil dipilih.`, 'success');
  } catch (err) {
    console.error('Gagal memproses berkas:', err);
    showToast('Gagal membaca berkas. Coba pilih ulang file.', 'error');
  }
}

function clearBerkasUpload(jenis) {
  if (!appState.uploadedDocuments) return;
  appState.uploadedDocuments[jenis] = null;
  renderBerkasUploadStep();
  showToast('Berkas dihapus dari pilihan. Silakan unggah ulang bila diperlukan.', 'info');
}

function getBerkasPayload() {
  const payload = {};
  ['akta', 'kk', 'rapor', 'skl'].forEach(key => {
    const doc = appState.uploadedDocuments[key];
    if (doc && doc.base64) {
      payload[key] = {
        name: doc.name,
        mimeType: doc.mimeType,
        data: doc.base64
      };
    }
  });
  return payload;
}

function resetUploadedDocuments() {
  appState.uploadedDocuments = { akta: null, kk: null, rapor: null, skl: null };
  renderBerkasUploadStep();
}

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
  const previousStep = appState.currentStep;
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
    renderBerkasUploadStep();
  }

  if (step === 6) {
    renderConfirmationSummary();
  }

  if (previousStep !== step) {
    const targetStep = document.getElementById(`form-step-${step}`);
    if (targetStep && !targetStep.classList.contains('hidden') && typeof animateSurface === 'function') {
      animateSurface(targetStep);
    }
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

  if (step === 5) {
    const missing = BERKAS_UPLOAD_CONFIG
      .filter(cfg => !appState.uploadedDocuments[cfg.key])
      .map(cfg => cfg.title);

    if (!appState.uploadedPhotoDataUrl) {
      missing.push('Pas Foto 3x4');
    }
    if (missing.length > 0) {
      showToast('Berkas belum lengkap: ' + missing.join(', ') + '.', 'error');
      return false;
    }

    if (getBerkasTotalBytes() > MAX_BERKAS_TOTAL_BYTES) {
      showToast('Total ukuran dokumen melebihi 10 MB. Gunakan file yang lebih kecil.', 'error');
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
    resetUploadedDocuments();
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
          <div><span class="text-slate-500">Metode:</span> <strong>Online (Upload Berkas)</strong></div>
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
      <div class="sm:col-span-2 bg-white p-3.5 rounded-xl border border-sahid-border">
        <div class="text-xs font-extrabold uppercase text-sahid-navy mb-2">Berkas Pendaftaran Online (5 Berkas)</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          ${BERKAS_UPLOAD_CONFIG.map(cfg => `
            <div class="flex items-center gap-2">
              <i class="fa-solid ${appState.uploadedDocuments[cfg.key] ? 'fa-circle-check text-emerald-600' : 'fa-circle-xmark text-rose-500'}"></i>
              <span>${escapeHtml(cfg.title)}</span>
            </div>
          `).join('')}
          <div class="flex items-center gap-2">
            <i class="fa-solid ${v.foto ? 'fa-circle-check text-emerald-600' : 'fa-circle-xmark text-rose-500'}"></i>
            <span>Pas Foto 3x4 (3 Lembar)</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

async function submitRegistration(e) {
  e.preventDefault();
  for (let s = 1; s <= 5; s++) {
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
        foto: v.foto,
        berkas: getBerkasPayload()
      }
    });

    if (!res || !res.success) {
      showToast(res?.message || 'Gagal menyimpan pendaftaran ke server.', 'error');
      return;
    }

    // Sinyal instan untuk tab admin di browser yang sama (tanpa perlu refresh).
    notifyAdminDataChanged();

    const normalized = normalizeServerRecord(res.record);
    if (!normalized.foto && v.foto) normalized.foto = v.foto;
    if (!normalized.metode) normalized.metode = 'Online';
    appState.applicants.push(normalized);
    saveStateToStorage();
    localStorage.removeItem(STORAGE_KEYS.DRAFT);
    document.getElementById('spmb-form').reset();
    appState.uploadedPhotoDataUrl = '';
    renderPhotoPreview('');
    resetUploadedDocuments();
    updateStepperUI(1);

    await syncWithGoogleSheets(true);

    navigateTo('cek-status');
    document.getElementById('check-no-reg').value = normalized.noPendaftaran;
    document.getElementById('check-nisn').value = normalized.nisn;
    displayApplicantCard(normalized);
    showToastAfterPageTransition(`Pendaftaran berhasil! Nomor Anda: ${normalized.noPendaftaran}`, 'success');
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

