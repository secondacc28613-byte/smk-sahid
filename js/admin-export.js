/**
 * Menghitung lebar kolom otomatis untuk sheet Excel berdasarkan panjang teks maksimum tiap kolom.
 */
function computeSheetColWidths(aoa, minWidth = 10, maxWidth = 42) {
  if (!aoa || aoa.length === 0) return [];
  const colCount = aoa[0].length;
  const widths = new Array(colCount).fill(minWidth);
  for (const row of aoa) {
    for (let i = 0; i < colCount; i++) {
      const cellLen = String(row[i] ?? '').length + 2;
      if (cellLen > widths[i]) {
        widths[i] = Math.min(maxWidth, cellLen);
      }
    }
  }
  return widths.map(wch => ({ wch }));
}

function exportApplicantsExcel() {
  if (!isAdminLoggedIn()) {
    showToast('Akses ditolak. Fitur export Excel hanya untuk Admin.', 'error');
    return;
  }

  if (typeof XLSX === 'undefined') {
    showToast('Library Excel belum termuat. Periksa koneksi internet lalu muat ulang halaman.', 'error');
    return;
  }

  if (appState.applicants.length === 0) {
    showToast('Belum ada data pendaftar untuk diekspor.', 'info');
    return;
  }

  const filtered = getFilteredApplicants();
  if (filtered.length === 0) {
    showToast('Tidak ada data pendaftar yang sesuai filter saat ini.', 'info');
    return;
  }

  const headers = [
    'No', 'No. Pendaftaran', 'Tanggal Daftar', 'Nama Lengkap', 'NISN', 'NIK',
    'Jenis Kelamin', 'Tempat Lahir', 'Tanggal Lahir', 'Agama', 'Asal Sekolah',
    'NPSN', 'Status Sekolah', 'Tahun Lulus', 'Nilai Rapor', 'Jalur Pendaftaran',
    'Pilihan Jurusan 1', 'Pilihan Jurusan 2', 'Nama Ayah', 'Pekerjaan Ayah',
    'Nama Ibu', 'Pekerjaan Ibu', 'WA Siswa', 'WA Ortu', 'Email', 'Alamat',
    'Status Seleksi', 'Berkas Terverifikasi', 'Jadwal Wawancara', 'Catatan Panitia'
  ];

  const rows = filtered.map((a, idx) => {
    const c = a.docsChecklist || {};
    const docCount = [c.akta, c.kk, c.rapor, c.foto, c.skl].filter(Boolean).length;
    return [
      idx + 1,
      String(a.noPendaftaran || ''),
      String(a.tanggalDaftar || ''),
      String(a.nama || ''),
      String(a.nisn || ''),
      String(a.nik || ''),
      String(a.jenisKelamin || ''),
      String(a.tempatLahir || ''),
      String(a.tanggalLahir || ''),
      String(a.agama || ''),
      String(a.asalSekolah || ''),
      String(a.npsn || ''),
      String(a.statusSekolah || ''),
      String(a.tahunLulus || ''),
      String(a.nilaiRapor || ''),
      String(a.jalur || ''),
      String(a.jurusan1 || ''),
      String(a.jurusan2 || ''),
      String(a.namaAyah || ''),
      String(a.pekerjaanAyah || ''),
      String(a.namaIbu || ''),
      String(a.pekerjaanIbu || ''),
      String(a.waSiswa || ''),
      String(a.waOrtu || ''),
      String(a.email || ''),
      String(a.alamat || ''),
      String(a.status || ''),
      `${docCount}/5 Berkas`,
      String(a.jadwalWawancara || ''),
      String(a.catatanPanitia || '')
    ];
  });

  const dataAoa = [headers, ...rows];
  const wsData = XLSX.utils.aoa_to_sheet(dataAoa);
  wsData['!cols'] = computeSheetColWidths(dataAoa);

  // Sheet 2: Ringkasan & Kuota
  const total = appState.applicants.length;
  const totalQuota = appState.majors.reduce((acc, m) => acc + Number(m.quota || 0), 0);
  const accepted = appState.applicants.filter(a => a.status === 'Diterima').length;
  const pending = appState.applicants.filter(a => a.status === 'Menunggu Verifikasi').length;

  const summaryAoa = [
    ['RINGKASAN SPMB ONLINE SMK SAHID JAKARTA', ''],
    ['Tahun Pelajaran', String(appState.settings.tahunPelajaran || '')],
    ['Tanggal Export', new Date().toLocaleString('id-ID')],
    ['Total Pendaftar Masuk', total],
    ['Menunggu Verifikasi', pending],
    ['Status Diterima', accepted],
    ['Total Kuota Kursi', totalQuota],
    ['Sisa Kuota Keseluruhan', Math.max(0, totalQuota - total)],
    [],
    ['REKAPITULASI PER KOMPETENSI KEAHLIAN', '', '', '', '', ''],
    ['Kode', 'Kompetensi Keahlian', 'Kuota', 'Pendaftar (Pilihan 1)', 'Diterima', 'Sisa Kursi'],
    ...appState.majors.map(m => {
      const count = getMajorCount(m.name);
      const majorAccepted = appState.applicants.filter(a => a.jurusan1 === m.name && a.status === 'Diterima').length;
      const quota = Number(m.quota || 0);
      return [m.code, m.name, quota, count, majorAccepted, Math.max(0, quota - count)];
    }),
    [],
    ['REKAPITULASI PER JALUR PENDAFTARAN', ''],
    ['Jalur', 'Jumlah Pendaftar'],
    ...['Jalur Reguler', 'Jalur SPMB Bersama', 'Jalur Pindahan/Mutasi'].map(p => [
      p,
      appState.applicants.filter(a => matchesPathway(a.jalur, p)).length
    ])
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryAoa);
  wsSummary['!cols'] = computeSheetColWidths(summaryAoa, 14, 40);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsData, 'Data Pendaftar');
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan & Kuota');

  const fileName = `Data_SPMB_SMK_Sahid_Jakarta_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, fileName);

  const isFiltered = filtered.length < appState.applicants.length;
  showToast(
    isFiltered
      ? `File Excel (.XLSX) berhasil diunduh (${filtered.length} data sesuai filter).`
      : `File Excel (.XLSX) berhasil diunduh (${filtered.length} data pendaftar).`,
    'success'
  );
}

/**
 * Mengembalikan label filter aktif untuk dicantumkan pada header laporan PDF/Cetak.
 */
function getActiveAdminFilterLabel() {
  const parts = [];
  const q = (document.getElementById('admin-search-input')?.value || '').trim();
  const fMaj = document.getElementById('admin-filter-major')?.value || '';
  const fStat = document.getElementById('admin-filter-status')?.value || '';
  if (fMaj) parts.push(`Jurusan: ${fMaj}`);
  if (fStat) parts.push(`Status: ${fStat}`);
  if (q) parts.push(`Pencarian: "${q}"`);
  return parts.length > 0 ? parts.join(' | ') : 'Semua Data Pendaftar';
}

function exportApplicantsPDF() {
  if (!isAdminLoggedIn()) {
    showToast('Akses ditolak. Fitur export PDF hanya untuk Admin.', 'error');
    return;
  }

  if (!window.jspdf || !window.jspdf.jsPDF) {
    showToast('Library PDF belum termuat. Periksa koneksi internet lalu muat ulang halaman.', 'error');
    return;
  }

  if (appState.applicants.length === 0) {
    showToast('Belum ada data pendaftar untuk diekspor.', 'info');
    return;
  }

  const filtered = getFilteredApplicants();
  if (filtered.length === 0) {
    showToast('Tidak ada data pendaftar yang sesuai filter saat ini.', 'info');
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  if (typeof doc.autoTable !== 'function') {
    showToast('Plugin tabel PDF belum termuat. Silakan muat ulang halaman.', 'error');
    return;
  }

  const pageWidth = doc.internal.pageSize.getWidth();
  const filterLabel = getActiveAdminFilterLabel();
  const printDate = new Date().toLocaleString('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short'
  });

  // Header Kop Laporan
  doc.setFillColor(8, 43, 97); // #082b61
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setFillColor(245, 202, 101); // #f5ca65
  doc.rect(0, 24, pageWidth, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('LAPORAN DATA PENDAFTAR SPMB ONLINE - SMK SAHID JAKARTA', 14, 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Tahun Pelajaran: ${appState.settings.tahunPelajaran || '-'}   |   Filter: ${filterLabel}   |   Dicetak: ${printDate}`,
    14,
    18
  );

  // Ringkasan KPI singkat
  const total = appState.applicants.length;
  const accepted = appState.applicants.filter(a => a.status === 'Diterima').length;
  const pending = appState.applicants.filter(a => a.status === 'Menunggu Verifikasi').length;
  const totalQuota = appState.majors.reduce((acc, m) => acc + Number(m.quota || 0), 0);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(
    `Ringkasan: Total Masuk ${total} Pendaftar  |  Diterima: ${accepted}  |  Menunggu Verifikasi: ${pending}  |  Total Kuota: ${totalQuota} Kursi  |  Data Ditampilkan: ${filtered.length}`,
    14,
    32
  );

  // Tabel Data Pendaftar
  const tableHead = [[
    'No', 'No. Daftar', 'Nama Lengkap', 'NISN', 'Asal Sekolah',
    'Jalur', 'Pilihan Jurusan 1', 'No. WA Siswa', 'Berkas', 'Status Seleksi', 'Jadwal Wawancara'
  ]];

  const tableBody = filtered.map((a, idx) => {
    const c = a.docsChecklist || {};
    const docCount = [c.akta, c.kk, c.rapor, c.foto, c.skl].filter(Boolean).length;
    return [
      idx + 1,
      a.noPendaftaran || '-',
      a.nama || '-',
      a.nisn || '-',
      a.asalSekolah || '-',
      a.jalur || '-',
      a.jurusan1 || '-',
      a.waSiswa || '-',
      `${docCount}/5`,
      a.status || '-',
      a.jadwalWawancara || '-'
    ];
  });

  doc.autoTable({
    head: tableHead,
    body: tableBody,
    startY: 36,
    margin: { left: 14, right: 14, bottom: 18 },
    styles: {
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      valign: 'middle'
    },
    headStyles: {
      fillColor: [8, 43, 97],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.8
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { cellWidth: 25, fontStyle: 'bold' },
      3: { cellWidth: 22 },
      8: { halign: 'center', cellWidth: 13 }
    },
    didDrawPage: (data) => {
      const pageCount = doc.internal.getNumberOfPages();
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Portal SPMB Online SMK Sahid Jakarta — Dokumen Resmi Panitia`,
        14,
        pageHeight - 8
      );
      doc.text(
        `Halaman ${data.pageNumber} dari ${pageCount}`,
        pageWidth - 14,
        pageHeight - 8,
        { align: 'right' }
      );
    }
  });

  // Tabel Rekapitulasi Kuota per Jurusan
  let nextY = (doc.lastAutoTable?.finalY || 40) + 10;
  const pageHeight = doc.internal.pageSize.getHeight();
  if (nextY > pageHeight - 55) {
    doc.addPage();
    nextY = 18;
  }

  doc.setTextColor(8, 43, 97);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Rekapitulasi Kuota per Kompetensi Keahlian', 14, nextY);

  const majorHead = [['Kode', 'Kompetensi Keahlian', 'Kuota Kursi', 'Pendaftar (Pilihan 1)', 'Status Diterima', 'Sisa Kursi']];
  const majorBody = appState.majors.map(m => {
    const count = getMajorCount(m.name);
    const majorAccepted = appState.applicants.filter(a => a.jurusan1 === m.name && a.status === 'Diterima').length;
    const quota = Number(m.quota || 0);
    return [m.code, m.name, quota, count, majorAccepted, Math.max(0, quota - count)];
  });

  doc.autoTable({
    head: majorHead,
    body: majorBody,
    startY: nextY + 3,
    margin: { left: 14, right: 14, bottom: 18 },
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [6, 29, 69], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 20, fontStyle: 'bold' },
      2: { halign: 'center' },
      3: { halign: 'center' },
      4: { halign: 'center' },
      5: { halign: 'center' }
    }
  });

  const fileName = `Laporan_SPMB_SMK_Sahid_Jakarta_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(fileName);

  const isFiltered = filtered.length < appState.applicants.length;
  showToast(
    isFiltered
      ? `File PDF berhasil diunduh (${filtered.length} data sesuai filter).`
      : `File PDF berhasil diunduh (${filtered.length} data pendaftar).`,
    'success'
  );
}

function printApplicantsReport() {
  if (!isAdminLoggedIn()) {
    showToast('Akses ditolak. Fitur cetak laporan hanya untuk Admin.', 'error');
    return;
  }

  if (appState.applicants.length === 0) {
    showToast('Belum ada data pendaftar untuk dicetak.', 'info');
    return;
  }

  const filtered = getFilteredApplicants();
  if (filtered.length === 0) {
    showToast('Tidak ada data pendaftar yang sesuai filter saat ini.', 'info');
    return;
  }

  const printWin = window.open('', '_blank', 'width=1100,height=750');
  if (!printWin) {
    showToast('Popup diblokir browser. Izinkan popup atau gunakan tombol Export PDF (.PDF).', 'error');
    return;
  }

  const filterLabel = getActiveAdminFilterLabel();
  const printDate = new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
  const logoUrl = new URL('assets/logo_smk_sahid.png', window.location.href).href;
  const total = appState.applicants.length;
  const accepted = appState.applicants.filter(a => a.status === 'Diterima').length;
  const pending = appState.applicants.filter(a => a.status === 'Menunggu Verifikasi').length;
  const totalQuota = appState.majors.reduce((acc, m) => acc + Number(m.quota || 0), 0);

  const rowsHtml = filtered.map((a, idx) => {
    const c = a.docsChecklist || {};
    const docCount = [c.akta, c.kk, c.rapor, c.foto, c.skl].filter(Boolean).length;
    return `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td><strong>${escapeHtml(a.noPendaftaran || '-')}</strong></td>
        <td>${escapeHtml(a.nama || '-')}</td>
        <td>${escapeHtml(a.nisn || '-')}</td>
        <td>${escapeHtml(a.asalSekolah || '-')}</td>
        <td>${escapeHtml(a.jalur || '-')}</td>
        <td>${escapeHtml(a.jurusan1 || '-')}</td>
        <td>${escapeHtml(a.waSiswa || '-')}</td>
        <td style="text-align:center;">${docCount}/5</td>
        <td>${escapeHtml(a.status || '-')}</td>
        <td>${escapeHtml(a.jadwalWawancara || '-')}</td>
      </tr>
    `;
  }).join('');

  const majorRowsHtml = appState.majors.map(m => {
    const count = getMajorCount(m.name);
    const majorAccepted = appState.applicants.filter(a => a.jurusan1 === m.name && a.status === 'Diterima').length;
    const quota = Number(m.quota || 0);
    return `
      <tr>
        <td style="text-align:center;"><strong>${escapeHtml(m.code)}</strong></td>
        <td>${escapeHtml(m.name)}</td>
        <td style="text-align:center;">${quota}</td>
        <td style="text-align:center;">${count}</td>
        <td style="text-align:center;">${majorAccepted}</td>
        <td style="text-align:center;">${Math.max(0, quota - count)}</td>
      </tr>
    `;
  }).join('');

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Cetak Laporan SPMB - SMK Sahid Jakarta</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
    body { margin: 0; color: #0f172a; font-size: 11px; }
    .kop { border-bottom: 3px double #082b61; padding-bottom: 10px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; }
    .kop h1 { margin: 0; font-size: 16px; color: #082b61; letter-spacing: 0.3px; }
    .kop p { margin: 3px 0 0; font-size: 11px; color: #475569; }
    .meta { text-align: right; font-size: 10px; color: #475569; }
    .kpi { display: flex; gap: 12px; margin-bottom: 12px; flex-wrap: wrap; }
    .kpi-box { background: #f3f7ff; border: 1px solid #b5d5ff; border-radius: 6px; padding: 6px 12px; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: left; vertical-align: top; }
    th { background: #082b61; color: #ffffff; font-size: 10px; text-transform: uppercase; }
    tr:nth-child(even) td { background: #f8fafc; }
    h2 { font-size: 12px; color: #082b61; margin: 12px 0 6px; }
    .ttd { margin-top: 18px; display: flex; justify-content: flex-end; }
    .ttd-box { width: 240px; text-align: center; font-size: 11px; }
    .ttd-space { height: 52px; }
    .no-print-bar { background: #082b61; color: #fff; padding: 8px 14px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .no-print-bar button { background: #f5ca65; color: #061d45; border: none; padding: 6px 14px; border-radius: 6px; font-weight: bold; cursor: pointer; }
    @media print { .no-print-bar { display: none; } }
  </style>
</head>
<body>
  <div class="no-print-bar">
    <span>Pratinjau Cetak Laporan SPMB SMK Sahid Jakarta (${filtered.length} data)</span>
    <button onclick="window.print()">Cetak Sekarang</button>
  </div>

  <div class="kop">
    <div style="display:flex;align-items:center;gap:12px;">
      <img src="${escapeHtml(logoUrl)}" alt="Logo SMK Sahid Jakarta" style="width:52px;height:52px;object-fit:contain;" />
      <div>
        <h1>SMK SAHID JAKARTA — PANITIA SPMB ONLINE</h1>
        <p>Laporan Data Calon Murid Baru Tahun Pelajaran ${escapeHtml(appState.settings.tahunPelajaran || '-')}</p>
        <p>Filter Aktif: <strong>${escapeHtml(filterLabel)}</strong></p>
      </div>
    </div>
    <div class="meta">
      <div>Dicetak: ${escapeHtml(printDate)}</div>
      <div>Data ditampilkan: <strong>${filtered.length}</strong> dari ${total} pendaftar</div>
    </div>
  </div>

  <div class="kpi">
    <div class="kpi-box">Total Pendaftar: <strong>${total}</strong></div>
    <div class="kpi-box">Diterima: <strong>${accepted}</strong></div>
    <div class="kpi-box">Menunggu Verifikasi: <strong>${pending}</strong></div>
    <div class="kpi-box">Total Kuota: <strong>${totalQuota} Kursi</strong></div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:28px;text-align:center;">No</th>
        <th>No. Daftar</th>
        <th>Nama Lengkap</th>
        <th>NISN</th>
        <th>Asal Sekolah</th>
        <th>Jalur</th>
        <th>Pilihan Jurusan 1</th>
        <th>No. WA</th>
        <th style="text-align:center;">Berkas</th>
        <th>Status Seleksi</th>
        <th>Jadwal Wawancara</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <h2>Rekapitulasi Kuota per Kompetensi Keahlian</h2>
  <table>
    <thead>
      <tr>
        <th style="width:65px;text-align:center;">Kode</th>
        <th>Kompetensi Keahlian</th>
        <th style="text-align:center;">Kuota</th>
        <th style="text-align:center;">Pendaftar (Pilihan 1)</th>
        <th style="text-align:center;">Diterima</th>
        <th style="text-align:center;">Sisa Kursi</th>
      </tr>
    </thead>
    <tbody>${majorRowsHtml}</tbody>
  </table>

  <div class="ttd">
    <div class="ttd-box">
      <div>Jakarta, ${escapeHtml(new Date().toLocaleDateString('id-ID', { dateStyle: 'long' }))}</div>
      <div>Ketua Panitia SPMB SMK Sahid Jakarta</div>
      <div class="ttd-space"></div>
      <div><strong>( ___________________________ )</strong></div>
    </div>
  </div>

  <script>
    window.addEventListener('load', function() {
      setTimeout(function() { window.print(); }, 250);
    });
  </script>
</body>
</html>`;

  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
}

function exportApplicantsCSV() {
  if (appState.applicants.length === 0) {
    showToast('Belum ada data pendaftar untuk diekspor.', 'info');
    return;
  }

  const headers = [
    'No_Pendaftaran', 'Tanggal_Daftar', 'Nama_Lengkap', 'NISN', 'NIK',
    'Jenis_Kelamin', 'Tempat_Lahir', 'Tanggal_Lahir', 'Asal_Sekolah',
    'Nilai_Rapor', 'Jalur_Pendaftaran', 'Pilihan_Jurusan_1', 'Pilihan_Jurusan_2',
    'Nama_Ayah', 'Nama_Ibu', 'WA_Siswa', 'WA_Ortu', 'Alamat', 'Status_Seleksi', 'Jadwal_Wawancara'
  ];

  const rows = appState.applicants.map(a => [
    a.noPendaftaran, a.tanggalDaftar, a.nama, `'${a.nisn}`, `'${a.nik}`,
    a.jenisKelamin, a.tempatLahir, a.tanggalLahir, a.asalSekolah,
    a.nilaiRapor, a.jalur, a.jurusan1, a.jurusan2,
    a.namaAyah, a.namaIbu, `'${a.waSiswa}`, `'${a.waOrtu}`, a.alamat, a.status, a.jadwalWawancara || ''
  ].map(val => `"${String(val || '').replace(/"/g, '""')}"`).join(','));

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Data_SPMB_SMK_Sahid_Jakarta_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('File Excel (.CSV) berhasil diunduh.', 'success');
}

