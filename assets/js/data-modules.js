// SEKAR Arena: data pilar, bank soal, materi, dan panduan SIAPIK.
//
// QUESTIONS tidak memuat jawaban. Di mode Supabase, jawaban hanya ada di tabel
// question_keys (tertutup bagi peserta) dan penilaian dilakukan di server.
// DEMO_KEYS hanya dipakai backend demo. Untuk rilis publik, kosongkan menjadi {}.

export const APP = {
  name: 'SEKAR Arena',
  tagline: 'Sentra Edukasi Keuangan digitAl dan Rupiah — Akses Responsif Edukasi & Nilai Aktual',
  unit: 'KPwBI Jember',
};

export const LIVE = { timeLimit: 20 };

// weight = nilai mentah per soal pre/post. Skala tiap pilar sengaja berbeda dan
// selalu dinormalisasi ke 0-100 sebelum dibandingkan.
export const PILLARS = [
  {
    id: 'ekd', short: 'EKD', name: 'Ekonomi Keuangan Digital', weight: 10,
    summary: 'Pembayaran digital yang aman dan efisien untuk belanja, usaha, dan transfer.',
    points: [
      'QRIS adalah satu standar kode QR untuk semua aplikasi pembayaran.',
      'BI-FAST memproses transfer antarbank secara real-time, setiap hari dan setiap jam.',
      'Pedagang memastikan pembayaran lewat notifikasi atau mutasi miliknya sendiri.',
    ],
  },
  {
    id: 'peka', short: 'PeKA', name: 'Peduli, Kenali, Adukan', weight: 5,
    summary: 'Tiga sikap konsumen untuk bertransaksi aman dan menyelesaikan masalah.',
    points: [
      'Peduli: jaga PIN, OTP, dan data pribadi.',
      'Kenali: pahami manfaat, biaya, dan risiko produk sebelum memakainya.',
      'Adukan: lapor ke penyelenggara lebih dulu, lalu ke BICARA 131 bila belum selesai.',
    ],
  },
  {
    id: 'cbp', short: 'CBP', name: 'Cinta, Bangga, Paham Rupiah', weight: 3,
    summary: 'Mengenali, merawat, dan menggunakan Rupiah dengan bijak.',
    points: [
      'Cinta: mengenali, merawat, dan menjaga Rupiah.',
      'Bangga: Rupiah adalah simbol kedaulatan dan alat pembayaran yang sah.',
      'Paham: bertransaksi, berbelanja, dan berhemat dengan bijak.',
    ],
  },
  {
    id: 'kebanksentralan', short: 'Kebanksentralan', name: 'Kebanksentralan', weight: 4,
    summary: 'Tugas bank sentral dan pengaruhnya pada harga di sekitar kita.',
    points: [
      'Bank Indonesia menjaga stabilitas nilai Rupiah, sistem pembayaran, dan turut menjaga stabilitas sistem keuangan.',
      'BI-Rate adalah suku bunga kebijakan yang memengaruhi bunga, permintaan, dan inflasi.',
      'Di daerah, inflasi dikendalikan bersama lewat TPID dengan strategi 4K.',
    ],
  },
  {
    id: 'siapik', short: 'SIAPIK', name: 'Pencatatan Keuangan UMKM', weight: 20,
    summary: 'Mencatat transaksi usaha sampai menjadi laporan keuangan.',
    points: [
      'SIAPIK adalah aplikasi pencatatan keuangan gratis dari Bank Indonesia.',
      'Pisahkan uang usaha dan uang pribadi sejak hari pertama.',
      'Laba tidak sama dengan uang kas: penjualan kredit sudah laba, tetapi kasnya belum masuk.',
    ],
  },
];

export const PILLAR_IDS = PILLARS.map((p) => p.id);
export const getPillar = (id) => PILLARS.find((p) => p.id === id);

// Topik sesi: satu pilar (5 soal), atau gabungan semua pilar dalam satu tes.
// Nilai sesi gabungan tetap dicatat dan dilaporkan per pilar.
export const MIXES = [
  { id: 'mix10', short: 'Gabungan', name: 'Gabungan lima pilar (10 soal)', perPillar: 2 },
  { id: 'mix15', short: 'Gabungan', name: 'Gabungan lima pilar (15 soal)', perPillar: 3 },
];
export const isMix = (topic) => MIXES.some((m) => m.id === topic);
export const getTopic = (topic) => MIXES.find((m) => m.id === topic) ?? getPillar(topic);
export const topicPillars = (topic) => (isMix(topic) ? PILLAR_IDS : [topic]);

const q = (id, text, options) => ({ id, text, options });

// Pre-test dan post-test memakai soal yang sama agar gain sebanding.
export const QUESTIONS = {
  ekd: {
    test: [
      q('ekd-t1', 'Apa fungsi utama QRIS?', ['Aplikasi dompet digital milik pemerintah', 'Standar kode QR pembayaran yang bisa dibaca berbagai aplikasi', 'Kartu debit khusus UMKM', 'Mesin pencetak struk belanja']),
      q('ekd-t2', 'Pembeli menunjukkan tangkapan layar "pembayaran berhasil". Apa yang sebaiknya dilakukan pedagang?', ['Langsung menyerahkan barang', 'Meminta PIN pembeli', 'Mengecek notifikasi atau mutasi di aplikasi pedagang sendiri', 'Memotret wajah pembeli']),
      q('ekd-t3', 'Apa keunggulan BI-FAST untuk transfer antarbank?', ['Dana diproses real-time dan layanan tersedia 24 jam setiap hari', 'Hanya bisa dipakai di kantor cabang', 'Dana selalu tiba keesokan hari kerja', 'Khusus untuk transfer ke luar negeri']),
      q('ekd-t4', 'Pada QRIS dinamis, nominal pembayaran…', ['Selalu diketik oleh pembeli', 'Ditentukan bank setiap pagi', 'Tidak pernah muncul di aplikasi', 'Sudah termuat di dalam kode untuk tiap transaksi']),
      q('ekd-t5', 'Bolehkah pedagang membebankan biaya MDR QRIS kepada pembeli?', ['Boleh, paling banyak 5%', 'Tidak boleh, MDR ditanggung pedagang', 'Boleh, asalkan ditulis di kasir', 'Boleh pada hari libur']),
    ],
    live: [
      q('ekd-l1', 'QRIS adalah singkatan dari…', ['Quick Response Code Indonesian Standard', 'Quality Rupiah Info System', 'Quick Rupiah Integrated Service', 'Query Response Indonesia Sistem']),
      q('ekd-l2', 'Transaksi saat pedagang memindai kode QR dari ponsel pembeli disebut…', ['Merchant Presented Mode', 'Transfer manual', 'Customer Presented Mode', 'Tarik tunai']),
      q('ekd-l3', 'Uang elektronik adalah alat pembayaran yang nilainya…', ['Dipinjamkan tanpa batas', 'Disetor lebih dulu lalu disimpan di server atau chip', 'Selalu bertambah tiap bulan', 'Hanya berlaku untuk pulsa']),
      q('ekd-l4', 'SNAP dalam sistem pembayaran Indonesia adalah…', ['Aplikasi foto produk UMKM', 'Jenis kartu kredit', 'Program diskon belanja', 'Standar Nasional Open API Pembayaran']),
      q('ekd-l5', 'Manfaat QRIS bagi pencatatan usaha kecil adalah…', ['Riwayat transaksi tercatat otomatis secara digital', 'Menghapus kewajiban membayar utang', 'Menjamin usaha selalu untung', 'Mengganti seluruh stok barang']),
    ],
  },
  peka: {
    test: [
      q('peka-t1', 'Seseorang mengaku petugas bank dan meminta kode OTP. Apa tindakan yang tepat?', ['Memberikan setengah kodenya', 'Memberikan kode bila suaranya sopan', 'Mengirim kode lewat pesan', 'Menolak, memutus komunikasi, lalu menghubungi kontak resmi bank']),
      q('peka-t2', 'PeKA adalah ajakan untuk…', ['Pelajari, Kerjakan, Amalkan', 'Peduli, Kenali, Adukan', 'Pilih, Klik, Ambil', 'Periksa, Kirim, Abaikan']),
      q('peka-t3', 'Terjadi masalah pada transaksi Anda. Ke mana pengaduan pertama disampaikan?', ['Penyelenggara jasa pembayaran yang dipakai', 'Kolom komentar media sosial orang lain', 'Nomor tidak dikenal yang menawarkan bantuan', 'Tidak perlu diadukan']),
      q('peka-t4', 'Anda menerima undangan pernikahan berupa berkas APK dari nomor asing. Sebaiknya…', ['Dipasang agar tahu lokasinya', 'Diteruskan ke grup keluarga', 'Tidak dibuka, lalu dihapus dan nomornya diblokir', 'Dibuka memakai ponsel teman']),
      q('peka-t5', 'Sebelum memakai produk pembayaran baru, konsumen perlu mengenali…', ['Warna logo aplikasinya', 'Manfaat, biaya, dan risikonya', 'Jumlah iklannya', 'Nama artis yang mempromosikan']),
    ],
    live: [
      q('peka-l1', 'Nomor contact center Bank Indonesia BICARA adalah…', ['112', '119', '131', '108']),
      q('peka-l2', 'Meniru situs resmi untuk mencuri data pengguna disebut…', ['Phishing', 'Cashback', 'Top up', 'Kliring']),
      q('peka-l3', 'PIN yang paling aman adalah…', ['Tanggal lahir sendiri', '123456', 'Nomor rumah', 'Angka acak yang tidak terkait data pribadi']),
      q('peka-l4', 'Sebelum menekan "bayar" setelah memindai QRIS, periksa dulu…', ['Suhu ponsel', 'Nama pedagang dan nominalnya', 'Jumlah pengikut toko', 'Warna stiker QRIS']),
      q('peka-l5', 'Saat mengadukan transaksi bermasalah, sebaiknya kita menyertakan…', ['Bukti transaksi dan kronologi kejadian', 'PIN dan OTP', 'Kata sandi email', 'Foto kartu bagian depan dan belakang']),
    ],
  },
  cbp: {
    test: [
      q('cbp-t1', 'Metode 3D untuk mengenali keaslian uang Rupiah kertas adalah…', ['Dilipat, Ditekan, Dicium', 'Dihitung, Disimpan, Dibagi', 'Dilihat, Diraba, Diterawang', 'Difoto, Dicetak, Disalin']),
      q('cbp-t2', 'Tindakan mana yang termasuk merawat Rupiah?', ['Menyimpannya rata tanpa dilipat', 'Menstaplernya agar rapi', 'Mencatat nomor telepon di atasnya', 'Meremasnya agar muat di saku']),
      q('cbp-t3', 'Di wilayah NKRI, transaksi pembayaran pada dasarnya wajib menggunakan…', ['Dolar AS', 'Emas', 'Aset kripto', 'Rupiah']),
      q('cbp-t4', 'Anda menerima uang yang diragukan keasliannya. Apa yang sebaiknya dilakukan?', ['Membelanjakannya di tempat lain', 'Tidak mengedarkannya dan meminta klarifikasi ke bank atau Bank Indonesia', 'Memberikannya kepada anak-anak', 'Menukarnya dengan teman']),
      q('cbp-t5', 'Contoh sikap Paham Rupiah adalah…', ['Menghabiskan uang sebelum akhir bulan', 'Menyimpan semua uang di bawah kasur', 'Berbelanja sesuai kebutuhan dan menyisihkan untuk ditabung', 'Menolak uang logam']),
    ],
    live: [
      q('cbp-l1', 'Siapa tokoh pada uang kertas Rp100.000 emisi 2022?', ['Soekarno dan Mohammad Hatta', 'Pattimura dan Kartini', 'Sudirman dan Diponegoro', 'Ki Hajar Dewantara']),
      q('cbp-l2', 'Manakah yang BUKAN bagian dari "5 Jangan" merawat Rupiah?', ['Jangan dilipat', 'Jangan dicoret', 'Jangan dibasahi', 'Jangan dibelanjakan']),
      q('cbp-l3', 'Undang-undang tentang Mata Uang di Indonesia adalah…', ['UU No. 1 Tahun 1945', 'UU No. 7 Tahun 2011', 'UU No. 5 Tahun 1999', 'UU No. 40 Tahun 2004']),
      q('cbp-l4', 'Gambar tersembunyi yang tampak utuh saat uang kertas diterawang disebut…', ['Nomor seri', 'Tanda tangan', 'Tanda air', 'Pita perekat']),
      q('cbp-l5', 'Lembaga yang berwenang mengedarkan uang Rupiah adalah…', ['Bank Indonesia', 'Otoritas Jasa Keuangan', 'Badan Pusat Statistik', 'Lembaga Penjamin Simpanan']),
    ],
  },
  kebanksentralan: {
    test: [
      q('kebanksentralan-t1', 'Apa yang dimaksud dengan inflasi?', ['Kenaikan harga satu barang pada satu hari', 'Kenaikan harga secara umum dan terus-menerus', 'Penurunan jumlah penduduk', 'Kenaikan gaji pegawai']),
      q('kebanksentralan-t2', 'Suku bunga kebijakan Bank Indonesia disebut…', ['LPS Rate', 'Bunga KUR', 'Kurs Tengah', 'BI-Rate']),
      q('kebanksentralan-t3', 'Kestabilan nilai Rupiah dilihat dari dua hal, yaitu…', ['Harga barang dan jasa, serta nilai tukar terhadap mata uang lain', 'Warna dan ukuran uang', 'Jumlah bank dan jumlah ATM', 'Harga emas dan harga tanah']),
      q('kebanksentralan-t4', 'Tim yang mengoordinasikan pengendalian inflasi di daerah adalah…', ['BPJS', 'Koperasi', 'TPID', 'Bursa Efek']),
      q('kebanksentralan-t5', 'Bila tekanan inflasi meningkat, bank sentral umumnya merespons dengan…', ['Mencetak uang sebanyak mungkin', 'Menaikkan suku bunga kebijakan', 'Menutup semua bank', 'Menghapus pajak']),
    ],
    live: [
      q('kebanksentralan-l1', 'Lembaga yang menjamin simpanan nasabah bank adalah…', ['Bank Indonesia', 'BPS', 'LPS', 'Bappenas']),
      q('kebanksentralan-l2', 'Strategi 4K pengendalian inflasi mencakup keterjangkauan harga, ketersediaan pasokan, kelancaran distribusi, dan…', ['Komunikasi efektif', 'Kenaikan tarif', 'Kredit macet', 'Konsumsi berlebih']),
      q('kebanksentralan-l3', 'Pengawasan masing-masing bank secara individual merupakan tugas utama…', ['Bank Indonesia', 'Kementerian Perdagangan', 'BPS', 'OJK']),
      q('kebanksentralan-l4', 'Angka inflasi resmi Indonesia dihitung dan diumumkan oleh…', ['Bank swasta', 'Badan Pusat Statistik', 'Bursa Efek Indonesia', 'Lembaga Penjamin Simpanan']),
      q('kebanksentralan-l5', 'Kebijakan untuk menjaga ketahanan sistem keuangan secara keseluruhan disebut kebijakan…', ['Makroprudensial', 'Perdagangan', 'Kepegawaian', 'Pertanahan']),
    ],
  },
  siapik: {
    test: [
      q('siapik-t1', 'Mengapa uang usaha dan uang pribadi perlu dipisahkan?', ['Agar pajak otomatis hilang', 'Agar pembeli membayar lebih mahal', 'Agar kondisi usaha yang sebenarnya terlihat jelas', 'Agar tidak perlu mencatat lagi']),
      q('siapik-t2', 'Penjualan Rp500.000 dan seluruh biaya Rp350.000. Berapa labanya?', ['Rp150.000', 'Rp350.000', 'Rp500.000', 'Rp850.000']),
      q('siapik-t3', 'Barang dijual kredit Rp200.000 dan belum dibayar. Transaksi ini dicatat sebagai…', ['Kas masuk Rp200.000', 'Utang usaha Rp200.000', 'Tidak perlu dicatat', 'Pendapatan dan piutang Rp200.000']),
      q('siapik-t4', 'Laporan yang menunjukkan aset, kewajiban, dan modal pada tanggal tertentu adalah…', ['Laporan laba rugi', 'Neraca (laporan posisi keuangan)', 'Daftar harga', 'Catatan stok']),
      q('siapik-t5', 'Pemilik mengambil kas usaha Rp100.000 untuk belanja dapur di rumah. Ini dicatat sebagai…', ['Biaya operasional', 'Penjualan', 'Pengambilan pribadi (prive)', 'Piutang usaha']),
    ],
    live: [
      q('siapik-l1', 'Aplikasi SIAPIK disediakan untuk membantu…', ['Pencatatan keuangan usaha mikro dan kecil', 'Pemesanan tiket kereta', 'Pengiriman paket', 'Pendaftaran sekolah']),
      q('siapik-l2', 'Persamaan dasar akuntansi yang benar adalah…', ['Aset = Penjualan − Kas', 'Aset = Kewajiban + Modal', 'Modal = Aset + Utang', 'Kas = Laba + Piutang']),
      q('siapik-l3', 'Usaha tercatat untung, tetapi kasnya kosong. Penyebab yang mungkin adalah…', ['Terlalu rajin mencatat', 'Harga jual lebih tinggi dari biaya', 'Tidak punya utang', 'Banyak penjualan kredit yang belum tertagih']),
      q('siapik-l4', 'Waktu terbaik untuk mencatat transaksi adalah…', ['Setahun sekali', 'Saat akan mengajukan kredit saja', 'Setiap kali terjadi atau paling lambat di hari yang sama', 'Ketika usaha sudah besar']),
      q('siapik-l5', 'Laporan keuangan yang rapi membantu UMKM saat mengajukan pembiayaan karena…', ['Menjamin pengajuan pasti disetujui', 'Lembaga keuangan bisa menilai kondisi usaha', 'Bunga menjadi nol', 'Tidak perlu lagi mengembalikan pinjaman']),
    ],
  },
};

export const pillarOf = (questionId) => questionId.split('-')[0];

/** Soal satu topik. Urutan gabungan: soal ke-1 tiap pilar, lalu ke-2, dan seterusnya. */
export function getQuestions(topic, kind) {
  const mix = MIXES.find((m) => m.id === topic);
  if (!mix) return QUESTIONS[topic]?.[kind] ?? [];
  return Array.from({ length: mix.perPillar }, (_, i) => PILLAR_IDS.map((p) => QUESTIONS[p][kind][i])).flat();
}
/** Remedial memakai bank soal yang belum dibahas: kebalikan dari penilaian akhirnya. */
export const testKind = (phase, evaluation) => (phase === 'remedial' && evaluation === 'post' ? 'live' : 'test');
export const findQuestion = (id) => Object.values(QUESTIONS[pillarOf(id)]).flat().find((q) => q.id === id);
export const testMax = (pillar, topic = pillar) =>
  getPillar(pillar).weight * getQuestions(topic, 'test').filter((x) => pillarOf(x.id) === pillar).length;

const k = (correct, explanation) => ({ correct, explanation });

export const DEMO_KEYS = {
  'ekd-t1': k(1, 'QRIS menyatukan berbagai kode QR sehingga satu kode bisa dibayar dari banyak aplikasi.'),
  'ekd-t2': k(2, 'Tangkapan layar mudah dipalsukan. Dana yang masuk hanya bisa dipastikan dari sisi pedagang.'),
  'ekd-t3': k(0, 'BI-FAST berjalan real-time dan beroperasi 24 jam sehari, 7 hari seminggu.'),
  'ekd-t4': k(3, 'QRIS dinamis dibuat untuk tiap transaksi sehingga nominalnya sudah termuat.'),
  'ekd-t5': k(1, 'MDR adalah biaya bagi pedagang dan tidak boleh dibebankan kepada pembeli.'),
  'ekd-l1': k(0, 'QRIS: Quick Response Code Indonesian Standard.'),
  'ekd-l2': k(2, 'Kode ditampilkan oleh pembeli, jadi disebut Customer Presented Mode (CPM).'),
  'ekd-l3': k(1, 'Nilai uang elektronik disetor lebih dulu, lalu disimpan di server atau chip.'),
  'ekd-l4': k(3, 'SNAP menstandarkan sambungan antarsistem pembayaran.'),
  'ekd-l5': k(0, 'Riwayat digital memudahkan pencatatan dan penelusuran transaksi.'),
  'peka-t1': k(3, 'Petugas resmi tidak pernah meminta OTP. Hubungi bank lewat kontak resminya.'),
  'peka-t2': k(1, 'PeKA: Peduli, Kenali, Adukan.'),
  'peka-t3': k(0, 'Penyelenggara wajib menangani pengaduan lebih dulu. Bila belum selesai, lanjutkan ke BICARA 131.'),
  'peka-t4': k(2, 'Berkas APK dari nomor asing dapat memasang aplikasi pencuri data.'),
  'peka-t5': k(1, 'Mengenali manfaat, biaya, dan risiko membantu memilih produk yang sesuai.'),
  'peka-l1': k(2, 'BICARA dapat dihubungi di 131.'),
  'peka-l2': k(0, 'Phishing memancing korban menyerahkan data lewat situs atau pesan tiruan.'),
  'peka-l3': k(3, 'PIN yang terkait data pribadi mudah ditebak.'),
  'peka-l4': k(1, 'Memeriksa nama pedagang dan nominal mencegah salah bayar dan stiker QRIS palsu.'),
  'peka-l5': k(0, 'Bukti dan kronologi mempercepat penanganan. PIN dan OTP tidak pernah diperlukan.'),
  'cbp-t1': k(2, '3D: Dilihat, Diraba, Diterawang.'),
  'cbp-t2': k(0, 'Uang yang disimpan rata lebih awet dan mudah dikenali keasliannya.'),
  'cbp-t3': k(3, 'Kewajiban penggunaan Rupiah diatur dalam UU No. 7 Tahun 2011 tentang Mata Uang.'),
  'cbp-t4': k(1, 'Mengedarkan uang yang diketahui palsu adalah tindak pidana. Mintalah klarifikasi.'),
  'cbp-t5': k(2, 'Paham Rupiah berarti bijak bertransaksi, berbelanja, dan berhemat.'),
  'cbp-l1': k(0, 'Rp100.000 menampilkan Soekarno dan Mohammad Hatta.'),
  'cbp-l2': k(3, '5 Jangan: dilipat, dicoret, distapler, diremas, dan dibasahi.'),
  'cbp-l3': k(1, 'UU No. 7 Tahun 2011 mengatur tentang Mata Uang.'),
  'cbp-l4': k(2, 'Tanda air (watermark) terlihat saat uang diterawang ke arah cahaya.'),
  'cbp-l5': k(0, 'Bank Indonesia berwenang mengeluarkan, mengedarkan, dan menarik uang Rupiah.'),
  'kebanksentralan-t1': k(1, 'Inflasi bersifat umum dan terus-menerus, bukan kenaikan satu barang sesaat.'),
  'kebanksentralan-t2': k(3, 'BI-Rate adalah suku bunga kebijakan Bank Indonesia.'),
  'kebanksentralan-t3': k(0, 'Stabilitas nilai Rupiah tecermin pada inflasi dan nilai tukar.'),
  'kebanksentralan-t4': k(2, 'TPID adalah Tim Pengendalian Inflasi Daerah.'),
  'kebanksentralan-t5': k(1, 'Suku bunga yang lebih tinggi menahan permintaan sehingga tekanan harga mereda.'),
  'kebanksentralan-l1': k(2, 'Lembaga Penjamin Simpanan (LPS) menjamin simpanan sesuai ketentuannya.'),
  'kebanksentralan-l2': k(0, 'K keempat adalah komunikasi efektif, untuk menjaga ekspektasi masyarakat.'),
  'kebanksentralan-l3': k(3, 'OJK mengawasi bank secara individual (mikroprudensial).'),
  'kebanksentralan-l4': k(1, 'BPS mengumumkan angka inflasi secara berkala.'),
  'kebanksentralan-l5': k(0, 'Kebijakan makroprudensial melihat sistem keuangan secara keseluruhan.'),
  'siapik-t1': k(2, 'Bila tercampur, laba dan kas usaha tidak dapat dibaca dengan benar.'),
  'siapik-t2': k(0, 'Laba = 500.000 − 350.000 = Rp150.000.'),
  'siapik-t3': k(3, 'Pendapatan diakui, sedangkan tagihannya dicatat sebagai piutang.'),
  'siapik-t4': k(1, 'Neraca memotret aset, kewajiban, dan modal pada satu tanggal.'),
  'siapik-t5': k(2, 'Pengambilan untuk keperluan pribadi mengurangi modal, bukan biaya usaha.'),
  'siapik-l1': k(0, 'SIAPIK membantu usaha mikro dan kecil mencatat transaksi dan menyusun laporan.'),
  'siapik-l2': k(1, 'Aset selalu sama dengan kewajiban ditambah modal.'),
  'siapik-l3': k(3, 'Laba dari penjualan kredit belum menjadi kas sampai piutangnya dibayar.'),
  'siapik-l4': k(2, 'Mencatat segera mencegah transaksi terlupa.'),
  'siapik-l5': k(1, 'Laporan membantu penilaian, tetapi tidak menjamin persetujuan.'),
};

// `key` harus sama dengan kunci di Script Property MATERIAL_MAP pada Apps Script.
// Jangan pernah menaruh URL atau ID Google Drive di sini.
export const MATERIALS = [
  { key: 'ekd-modul', pillar: 'ekd', title: 'Modul Pembayaran Digital untuk Usaha' },
  { key: 'peka-modul', pillar: 'peka', title: 'Modul Pelindungan Konsumen PeKA' },
  { key: 'cbp-modul', pillar: 'cbp', title: 'Modul Cinta, Bangga, Paham Rupiah' },
  { key: 'kebanksentralan-modul', pillar: 'kebanksentralan', title: 'Modul Pengantar Kebanksentralan' },
  { key: 'siapik-modul', pillar: 'siapik', title: 'Modul Pencatatan Keuangan SIAPIK' },
  { key: 'siapik-lembar', pillar: 'siapik', title: 'Lembar Kerja Catatan Harian' },
];

/** Tahap sesi. Kuis live dan post-test saling menggantikan, dipilih saat sesi dibuat. */
export const PHASES = [
  { id: 'lobby', label: 'Ruang tunggu', hint: 'Peserta bergabung dengan PIN.' },
  { id: 'pre', label: 'Pre-test', hint: 'Opsional. Ukur pemahaman awal.' },
  { id: 'materi', label: 'Materi', hint: 'Paparan dan unduhan materi.' },
  { id: 'live', label: 'Kuis live', hint: 'Hasilnya menjadi nilai post.' },
  { id: 'post', label: 'Post-test', hint: 'Soal sama dengan pre-test.' },
  { id: 'remedial', label: 'Remedial', hint: 'Opsional. Bagi yang di bawah target.' },
  { id: 'selesai', label: 'Selesai', hint: 'Sesi ditutup.' },
];

export const phasesOf = (session) => PHASES.filter((p) => !['live', 'post'].includes(p.id) || p.id === session.evaluation);
export const EVALUATIONS = { live: 'Kuis live', post: 'Post-test' };

export const SEGMENTS = ['Umum', 'Pelajar/Mahasiswa', 'UMKM'];

export const SIAPIK_URL = 'https://www.bi.go.id/id/umkm/siapik';

export const SIAPIK_STEPS = [
  { id: 'siapkan', title: 'Siapkan data usaha', items: ['Tulis nama usaha, bidang usaha, dan tanggal mulai mencatat.', 'Pisahkan dompet atau rekening usaha dari milik pribadi.', 'Kumpulkan nota, struk, dan riwayat QRIS.'] },
  { id: 'saldo', title: 'Hitung saldo awal', items: ['Hitung uang kas dan saldo rekening usaha.', 'Catat peralatan, stok, dan piutang yang dimiliki.', 'Catat utang usaha yang belum lunas. Selisihnya adalah modal awal.'] },
  { id: 'catat', title: 'Catat transaksi harian', items: ['Catat setiap uang masuk dan uang keluar pada hari yang sama.', 'Bedakan penjualan tunai dan penjualan kredit.', 'Catat uang yang diambil untuk keperluan pribadi secara terpisah.'] },
  { id: 'periksa', title: 'Periksa kecocokan', items: ['Bandingkan saldo kas di catatan dengan uang di laci.', 'Cari transaksi yang terlewat bila ada selisih.', 'Tagih piutang yang sudah jatuh tempo.'] },
  { id: 'laporan', title: 'Baca laporan', items: ['Laba rugi: apakah usaha untung?', 'Arus kas: dari mana uang datang dan ke mana perginya?', 'Neraca: berapa aset, kewajiban, dan modal saat ini?'] },
];

// Tiap jenis transaksi memindahkan nilai antar akun. Laporan latihan dihitung dari sini.
export const TX_TYPES = [
  { id: 'modal', label: 'Setoran modal', fx: { kas: 1, modal: 1 }, flow: 'Pendanaan' },
  { id: 'jual_tunai', label: 'Penjualan tunai', fx: { kas: 1, pendapatan: 1 }, flow: 'Operasional' },
  { id: 'jual_kredit', label: 'Penjualan kredit (belum dibayar)', fx: { piutang: 1, pendapatan: 1 } },
  { id: 'terima_piutang', label: 'Terima pembayaran piutang', fx: { kas: 1, piutang: -1 }, flow: 'Operasional' },
  { id: 'biaya_bahan', label: 'Beli bahan yang langsung dipakai', fx: { kas: -1, biaya: 1 }, flow: 'Operasional' },
  { id: 'biaya_ops', label: 'Bayar biaya operasional', fx: { kas: -1, biaya: 1 }, flow: 'Operasional' },
  { id: 'alat', label: 'Beli peralatan', fx: { kas: -1, peralatan: 1 }, flow: 'Investasi' },
  { id: 'pinjam', label: 'Terima pinjaman', fx: { kas: 1, utang: 1 }, flow: 'Pendanaan' },
  { id: 'angsur', label: 'Bayar pokok pinjaman', fx: { kas: -1, utang: -1 }, flow: 'Pendanaan' },
  { id: 'prive', label: 'Ambil uang untuk pribadi', fx: { kas: -1, prive: 1 }, flow: 'Pendanaan' },
];

export const SIAPIK_CASE = {
  title: 'Latihan: Warung Kopi Bu Sari',
  intro: 'Catat enam kejadian berikut, lalu periksa hasilnya.',
  events: [
    { text: 'Bu Sari menyetor modal Rp3.000.000 ke kas usaha.', type: 'modal', amount: 3000000 },
    { text: 'Membeli mesin giling kopi Rp1.200.000 secara tunai.', type: 'alat', amount: 1200000 },
    { text: 'Membeli kopi, gula, dan susu Rp450.000. Semuanya habis dipakai.', type: 'biaya_bahan', amount: 450000 },
    { text: 'Penjualan tunai dan QRIS minggu ini Rp1.100.000.', type: 'jual_tunai', amount: 1100000 },
    { text: 'Kantor sebelah memesan kopi Rp300.000 dan membayar minggu depan.', type: 'jual_kredit', amount: 300000 },
    { text: 'Bu Sari mengambil Rp200.000 untuk belanja dapur di rumah.', type: 'prive', amount: 200000 },
  ],
};
