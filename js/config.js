// =========================================================================
// PORTAL SPMB ONLINE — SMK SAHID JAKARTA (TAHUN PELAJARAN 2027/2028)
// Terintegrasi Real-Time dengan Google Sheets via Google Apps Script Web App
// =========================================================================

const API_URL = 'https://script.google.com/macros/s/AKfycbxjTIPO3J0_uk1h5ZgMWpcCukZAfk0mkHVlq3Vaqkq8tdACm_ecjG4zMbVKICv46idB/exec';

// ---------------------------------------------------------
// 1. STORAGE KEYS & DEFAULT FALLBACK DATA
// ---------------------------------------------------------
const STORAGE_KEYS = {
  SETTINGS: 'spmb_sahid_2027_settings',
  MAJORS: 'spmb_sahid_2027_majors',
  DRAFT: 'spmb_sahid_2027_draft',
  LOGIN_GUARD: 'spmb_sahid_2027_login_guard',
  ADMIN_SIDEBAR: 'spmb_sahid_2027_admin_sidebar_collapsed',
  ADMIN_SYNC: 'spmb_sahid_2027_admin_sync'
};

const ADMIN_IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 menit idle auto-logout
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // Kunci 5 menit setelah 5x gagal
const ADMIN_POLL_INTERVAL_MS = 5 * 1000; // Auto-refresh data admin (±5 detik)
const MAX_BERKAS_FILE_BYTES = 5 * 1024 * 1024;
const MAX_BERKAS_TOTAL_BYTES = 10 * 1024 * 1024;

// Sesi admin disimpan HANYA di memori (hilang otomatis saat halaman di-refresh)
let adminSessionAuth = null;
let adminIdleTimer = null;
let lastActivityTouch = 0;
let adminDataFingerprint = '';

const DEFAULT_SETTINGS = {
  tahunPelajaran: '2027/2028',
  isOpen: true,
  waPanitia: '6281234567890',
  heroTitle: 'Wujudkan Karier Profesional di Industri Pariwisata, Kuliner & Ekonomi Kreatif',
  heroSubtitle: 'Bergabunglah bersama SMK Sahid Jakarta, sekolah menengah kejuruan unggulan dengan kurikulum berbasis industri perhotelan, boga, wisata, dan desain kreatif.',
  waves: [
    {
      name: 'Gelombang 1 (Early Bird)',
      period: '1 Oktober 2026 – 31 Januari 2027',
      promo: 'Gratis Biaya Formulir + Potongan Dana Pengembangan 50%',
      active: true
    },
    {
      name: 'Gelombang 2 (Reguler I)',
      period: '1 Februari 2027 – 30 April 2027',
      promo: 'Potongan Dana Pengembangan 25% + Gratis Seragam Praktik',
      active: false
    },
    {
      name: 'Gelombang 3 (Reguler II)',
      period: '1 Mei 2027 – 15 Juli 2027',
      promo: 'Pendaftaran Reguler (Selama Kuota Kursi Masih Tersedia)',
      active: false
    }
  ],
  documents: [
    'Cetak Kartu Bukti Pendaftaran Online (ber-QR Code)',
    'Fotokopi Akta Kelahiran (2 lembar)',
    'Fotokopi Kartu Keluarga / KK (2 lembar)',
    'Fotokopi Rapor SMP/MTs Semester 1–5 yang dilegalisir (1 rangkap)',
    'Pas foto berwarna ukuran 3x4 latar belakang merah (3 lembar)',
    'Surat Keterangan Lulus (SKL) / Ijazah SMP atau Surat Pindah/Mutasi (jika jalur mutasi)'
  ],
  faqs: [
    {
      q: 'Kapan pendaftaran SPMB SMK Sahid Jakarta Tahun Pelajaran 2027/2028 dibuka?',
      a: 'Pendaftaran dibuka mulai 1 Oktober 2026 melalui Gelombang 1 (Early Bird) hingga 15 Juli 2027 (Gelombang 3), atau ditutup lebih awal apabila kuota kursi tiap kompetensi keahlian telah terpenuhi.'
    },
    {
      q: 'Apakah lulusan SMK Sahid Jakarta disalurkan bekerja atau bisa melanjutkan kuliah?',
      a: 'Ya. SMK Sahid Jakarta memiliki Bursa Kerja Khusus (BKK) yang bermitra dengan jaringan Sahid Hotels & Resorts serta ratusan industri pariwisata, kuliner, dan kreatif. Lulusan juga memiliki jalur khusus untuk melanjutkan kuliah ke Universitas Sahid Jakarta.'
    },
    {
      q: 'Bagaimana cara mencetak ulang Kartu Bukti Pendaftaran jika lupa menyimpan?',
      a: 'Silakan buka menu "Cek Status Pendaftar", masukkan Nomor Pendaftaran (SPMB27-XXXX) dan NISN 10 digit Anda, lalu klik tombol "Cetak / Simpan PDF".'
    },
    {
      q: 'Apakah calon murid boleh memilih dua kompetensi keahlian?',
      a: 'Ya, setiap calon murid wajib memilih Kompetensi Keahlian 1 (utama) dan Kompetensi Keahlian 2 (cadangan) yang berbeda sebagai bahan pertimbangan saat tes pemetaan minat bakat.'
    }
  ]
};

const DEFAULT_MAJORS = [
  {
    id: 'maj-pht',
    code: 'PHT',
    name: 'Perhotelan',
    quota: 36,
    serverTerisi: 0,
    icon: 'fa-hotel',
    desc: 'Mempelajari operasional perhotelan berstandar internasional meliputi Front Office, Housekeeping, Laundry, Food & Beverage Service, serta pelayanan prima (hospitality excellence).',
    facilities: 'Mock-up Kamar Hotel Bintang 4, Front Desk Simulator, Lab Housekeeping & Laundry.',
    careers: 'Front Desk Agent, Guest Relations Officer, Housekeeping Supervisor, Staf Kapal Pesiar (Cruise Line).'
  },
  {
    id: 'maj-kul',
    code: 'KUL',
    name: 'Kuliner (Tata Boga)',
    quota: 72,
    serverTerisi: 0,
    icon: 'fa-utensils',
    desc: 'Membekali peserta didik dengan teknik pengolahan masakan Nusantara, Kontinental, Oriental, seni Pastry & Bakery, serta manajemen dapur profesional.',
    facilities: 'Main Kitchen Standar Industri, Pastry & Bakery Lab, Training Restaurant.',
    careers: 'Commis Chef, Pastry & Baker, Barista, Food Stylist, Pengusaha Kuliner & Katering.'
  },
  {
    id: 'maj-ulw',
    code: 'ULW',
    name: 'Usaha Layanan Wisata',
    quota: 36,
    serverTerisi: 0,
    icon: 'fa-plane-departure',
    desc: 'Fokus pada perencanaan paket perjalanan wisata domestik & mancanegara, reservasi tiket penerbangan (ticketing), pemanduan wisata (tour guiding), dan pengelolaan MICE.',
    facilities: 'Lab Simulasi Travel Bureau, Sistem Reservasi Tiket Terkomputerisasi, Ruang Praktik MICE.',
    careers: 'Tour Planner, Ticketing & Reservation Staff, Tour Leader/Guide, Event Organizer, Staf Maskapai.'
  },
  {
    id: 'maj-dkv',
    code: 'DKV',
    name: 'Desain Komunikasi Visual (DKV)',
    quota: 36,
    serverTerisi: 0,
    icon: 'fa-pen-nib',
    desc: 'Mengembangkan kreativitas di bidang desain grafis, fotografi komersial, videografi, ilustrasi digital, branding, dan produksi konten media sosial.',
    facilities: 'Lab Komputer Grafis Spesifikasi Tinggi, Studio Fotografi & Videografi, Perangkat Audio-Visual.',
    careers: 'Graphic Designer, UI/UX Junior Designer, Content Creator, Photographer/Videographer.'
  }
];

