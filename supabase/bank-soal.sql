-- SEKAR Arena: bank soal yang bisa diubah dari halaman Bank soal.
-- Jalankan sekali setelah schema.sql, private/seed-kunci.sql, dan admin.sql.
--
-- question_keys    = bank soal yang berlaku untuk sesi BARU.
-- session_questions = salinan soal milik satu sesi, dibuat otomatis saat sesi dibuat.
-- Mengubah bank soal karena itu tidak pernah mengubah kuis yang berjalan atau laporan lama.

begin;

alter table public.question_keys
  add column body       text,
  add column options    jsonb,
  add column updated_by text,
  add column updated_at timestamptz;

update public.question_keys k set body = v.body, options = v.options from (values
  ('ekd-t1', 'Apa fungsi utama QRIS?', '["Aplikasi dompet digital milik pemerintah","Standar kode QR pembayaran yang bisa dibaca berbagai aplikasi","Kartu debit khusus UMKM","Mesin pencetak struk belanja"]'::jsonb),
  ('ekd-t2', 'Pembeli menunjukkan tangkapan layar "pembayaran berhasil". Apa yang sebaiknya dilakukan pedagang?', '["Langsung menyerahkan barang","Meminta PIN pembeli","Mengecek notifikasi atau mutasi di aplikasi pedagang sendiri","Memotret wajah pembeli"]'::jsonb),
  ('ekd-t3', 'Apa keunggulan BI-FAST untuk transfer antarbank?', '["Dana diproses real-time dan layanan tersedia 24 jam setiap hari","Hanya bisa dipakai di kantor cabang","Dana selalu tiba keesokan hari kerja","Khusus untuk transfer ke luar negeri"]'::jsonb),
  ('ekd-t4', 'Pada QRIS dinamis, nominal pembayaran…', '["Selalu diketik oleh pembeli","Ditentukan bank setiap pagi","Tidak pernah muncul di aplikasi","Sudah termuat di dalam kode untuk tiap transaksi"]'::jsonb),
  ('ekd-t5', 'Bolehkah pedagang membebankan biaya MDR QRIS kepada pembeli?', '["Boleh, paling banyak 5%","Tidak boleh, MDR ditanggung pedagang","Boleh, asalkan ditulis di kasir","Boleh pada hari libur"]'::jsonb),
  ('ekd-l1', 'QRIS adalah singkatan dari…', '["Quick Response Code Indonesian Standard","Quality Rupiah Info System","Quick Rupiah Integrated Service","Query Response Indonesia Sistem"]'::jsonb),
  ('ekd-l2', 'Transaksi saat pedagang memindai kode QR dari ponsel pembeli disebut…', '["Merchant Presented Mode","Transfer manual","Customer Presented Mode","Tarik tunai"]'::jsonb),
  ('ekd-l3', 'Uang elektronik adalah alat pembayaran yang nilainya…', '["Dipinjamkan tanpa batas","Disetor lebih dulu lalu disimpan di server atau chip","Selalu bertambah tiap bulan","Hanya berlaku untuk pulsa"]'::jsonb),
  ('ekd-l4', 'SNAP dalam sistem pembayaran Indonesia adalah…', '["Aplikasi foto produk UMKM","Jenis kartu kredit","Program diskon belanja","Standar Nasional Open API Pembayaran"]'::jsonb),
  ('ekd-l5', 'Manfaat QRIS bagi pencatatan usaha kecil adalah…', '["Riwayat transaksi tercatat otomatis secara digital","Menghapus kewajiban membayar utang","Menjamin usaha selalu untung","Mengganti seluruh stok barang"]'::jsonb),
  ('peka-t1', 'Seseorang mengaku petugas bank dan meminta kode OTP. Apa tindakan yang tepat?', '["Memberikan setengah kodenya","Memberikan kode bila suaranya sopan","Mengirim kode lewat pesan","Menolak, memutus komunikasi, lalu menghubungi kontak resmi bank"]'::jsonb),
  ('peka-t2', 'PeKA adalah ajakan untuk…', '["Pelajari, Kerjakan, Amalkan","Peduli, Kenali, Adukan","Pilih, Klik, Ambil","Periksa, Kirim, Abaikan"]'::jsonb),
  ('peka-t3', 'Terjadi masalah pada transaksi Anda. Ke mana pengaduan pertama disampaikan?', '["Penyelenggara jasa pembayaran yang dipakai","Kolom komentar media sosial orang lain","Nomor tidak dikenal yang menawarkan bantuan","Tidak perlu diadukan"]'::jsonb),
  ('peka-t4', 'Anda menerima undangan pernikahan berupa berkas APK dari nomor asing. Sebaiknya…', '["Dipasang agar tahu lokasinya","Diteruskan ke grup keluarga","Tidak dibuka, lalu dihapus dan nomornya diblokir","Dibuka memakai ponsel teman"]'::jsonb),
  ('peka-t5', 'Sebelum memakai produk pembayaran baru, konsumen perlu mengenali…', '["Warna logo aplikasinya","Manfaat, biaya, dan risikonya","Jumlah iklannya","Nama artis yang mempromosikan"]'::jsonb),
  ('peka-l1', 'Nomor contact center Bank Indonesia BICARA adalah…', '["112","119","131","108"]'::jsonb),
  ('peka-l2', 'Meniru situs resmi untuk mencuri data pengguna disebut…', '["Phishing","Cashback","Top up","Kliring"]'::jsonb),
  ('peka-l3', 'PIN yang paling aman adalah…', '["Tanggal lahir sendiri","123456","Nomor rumah","Angka acak yang tidak terkait data pribadi"]'::jsonb),
  ('peka-l4', 'Sebelum menekan "bayar" setelah memindai QRIS, periksa dulu…', '["Suhu ponsel","Nama pedagang dan nominalnya","Jumlah pengikut toko","Warna stiker QRIS"]'::jsonb),
  ('peka-l5', 'Saat mengadukan transaksi bermasalah, sebaiknya kita menyertakan…', '["Bukti transaksi dan kronologi kejadian","PIN dan OTP","Kata sandi email","Foto kartu bagian depan dan belakang"]'::jsonb),
  ('cbp-t1', 'Metode 3D untuk mengenali keaslian uang Rupiah kertas adalah…', '["Dilipat, Ditekan, Dicium","Dihitung, Disimpan, Dibagi","Dilihat, Diraba, Diterawang","Difoto, Dicetak, Disalin"]'::jsonb),
  ('cbp-t2', 'Tindakan mana yang termasuk merawat Rupiah?', '["Menyimpannya rata tanpa dilipat","Menstaplernya agar rapi","Mencatat nomor telepon di atasnya","Meremasnya agar muat di saku"]'::jsonb),
  ('cbp-t3', 'Di wilayah NKRI, transaksi pembayaran pada dasarnya wajib menggunakan…', '["Dolar AS","Emas","Aset kripto","Rupiah"]'::jsonb),
  ('cbp-t4', 'Anda menerima uang yang diragukan keasliannya. Apa yang sebaiknya dilakukan?', '["Membelanjakannya di tempat lain","Tidak mengedarkannya dan meminta klarifikasi ke bank atau Bank Indonesia","Memberikannya kepada anak-anak","Menukarnya dengan teman"]'::jsonb),
  ('cbp-t5', 'Contoh sikap Paham Rupiah adalah…', '["Menghabiskan uang sebelum akhir bulan","Menyimpan semua uang di bawah kasur","Berbelanja sesuai kebutuhan dan menyisihkan untuk ditabung","Menolak uang logam"]'::jsonb),
  ('cbp-l1', 'Siapa tokoh pada uang kertas Rp100.000 emisi 2022?', '["Soekarno dan Mohammad Hatta","Pattimura dan Kartini","Sudirman dan Diponegoro","Ki Hajar Dewantara"]'::jsonb),
  ('cbp-l2', 'Manakah yang BUKAN bagian dari "5 Jangan" merawat Rupiah?', '["Jangan dilipat","Jangan dicoret","Jangan dibasahi","Jangan dibelanjakan"]'::jsonb),
  ('cbp-l3', 'Undang-undang tentang Mata Uang di Indonesia adalah…', '["UU No. 1 Tahun 1945","UU No. 7 Tahun 2011","UU No. 5 Tahun 1999","UU No. 40 Tahun 2004"]'::jsonb),
  ('cbp-l4', 'Gambar tersembunyi yang tampak utuh saat uang kertas diterawang disebut…', '["Nomor seri","Tanda tangan","Tanda air","Pita perekat"]'::jsonb),
  ('cbp-l5', 'Lembaga yang berwenang mengedarkan uang Rupiah adalah…', '["Bank Indonesia","Otoritas Jasa Keuangan","Badan Pusat Statistik","Lembaga Penjamin Simpanan"]'::jsonb),
  ('kebanksentralan-t1', 'Apa yang dimaksud dengan inflasi?', '["Kenaikan harga satu barang pada satu hari","Kenaikan harga secara umum dan terus-menerus","Penurunan jumlah penduduk","Kenaikan gaji pegawai"]'::jsonb),
  ('kebanksentralan-t2', 'Suku bunga kebijakan Bank Indonesia disebut…', '["LPS Rate","Bunga KUR","Kurs Tengah","BI-Rate"]'::jsonb),
  ('kebanksentralan-t3', 'Kestabilan nilai Rupiah dilihat dari dua hal, yaitu…', '["Harga barang dan jasa, serta nilai tukar terhadap mata uang lain","Warna dan ukuran uang","Jumlah bank dan jumlah ATM","Harga emas dan harga tanah"]'::jsonb),
  ('kebanksentralan-t4', 'Tim yang mengoordinasikan pengendalian inflasi di daerah adalah…', '["BPJS","Koperasi","TPID","Bursa Efek"]'::jsonb),
  ('kebanksentralan-t5', 'Bila tekanan inflasi meningkat, bank sentral umumnya merespons dengan…', '["Mencetak uang sebanyak mungkin","Menaikkan suku bunga kebijakan","Menutup semua bank","Menghapus pajak"]'::jsonb),
  ('kebanksentralan-l1', 'Lembaga yang menjamin simpanan nasabah bank adalah…', '["Bank Indonesia","BPS","LPS","Bappenas"]'::jsonb),
  ('kebanksentralan-l2', 'Strategi 4K pengendalian inflasi mencakup keterjangkauan harga, ketersediaan pasokan, kelancaran distribusi, dan…', '["Komunikasi efektif","Kenaikan tarif","Kredit macet","Konsumsi berlebih"]'::jsonb),
  ('kebanksentralan-l3', 'Pengawasan masing-masing bank secara individual merupakan tugas utama…', '["Bank Indonesia","Kementerian Perdagangan","BPS","OJK"]'::jsonb),
  ('kebanksentralan-l4', 'Angka inflasi resmi Indonesia dihitung dan diumumkan oleh…', '["Bank swasta","Badan Pusat Statistik","Bursa Efek Indonesia","Lembaga Penjamin Simpanan"]'::jsonb),
  ('kebanksentralan-l5', 'Kebijakan untuk menjaga ketahanan sistem keuangan secara keseluruhan disebut kebijakan…', '["Makroprudensial","Perdagangan","Kepegawaian","Pertanahan"]'::jsonb),
  ('siapik-t1', 'Mengapa uang usaha dan uang pribadi perlu dipisahkan?', '["Agar pajak otomatis hilang","Agar pembeli membayar lebih mahal","Agar kondisi usaha yang sebenarnya terlihat jelas","Agar tidak perlu mencatat lagi"]'::jsonb),
  ('siapik-t2', 'Penjualan Rp500.000 dan seluruh biaya Rp350.000. Berapa labanya?', '["Rp150.000","Rp350.000","Rp500.000","Rp850.000"]'::jsonb),
  ('siapik-t3', 'Barang dijual kredit Rp200.000 dan belum dibayar. Transaksi ini dicatat sebagai…', '["Kas masuk Rp200.000","Utang usaha Rp200.000","Tidak perlu dicatat","Pendapatan dan piutang Rp200.000"]'::jsonb),
  ('siapik-t4', 'Laporan yang menunjukkan aset, kewajiban, dan modal pada tanggal tertentu adalah…', '["Laporan laba rugi","Neraca (laporan posisi keuangan)","Daftar harga","Catatan stok"]'::jsonb),
  ('siapik-t5', 'Pemilik mengambil kas usaha Rp100.000 untuk belanja dapur di rumah. Ini dicatat sebagai…', '["Biaya operasional","Penjualan","Pengambilan pribadi (prive)","Piutang usaha"]'::jsonb),
  ('siapik-l1', 'Aplikasi SIAPIK disediakan untuk membantu…', '["Pencatatan keuangan usaha mikro dan kecil","Pemesanan tiket kereta","Pengiriman paket","Pendaftaran sekolah"]'::jsonb),
  ('siapik-l2', 'Persamaan dasar akuntansi yang benar adalah…', '["Aset = Penjualan − Kas","Aset = Kewajiban + Modal","Modal = Aset + Utang","Kas = Laba + Piutang"]'::jsonb),
  ('siapik-l3', 'Usaha tercatat untung, tetapi kasnya kosong. Penyebab yang mungkin adalah…', '["Terlalu rajin mencatat","Harga jual lebih tinggi dari biaya","Tidak punya utang","Banyak penjualan kredit yang belum tertagih"]'::jsonb),
  ('siapik-l4', 'Waktu terbaik untuk mencatat transaksi adalah…', '["Setahun sekali","Saat akan mengajukan kredit saja","Setiap kali terjadi atau paling lambat di hari yang sama","Ketika usaha sudah besar"]'::jsonb),
  ('siapik-l5', 'Laporan keuangan yang rapi membantu UMKM saat mengajukan pembiayaan karena…', '["Menjamin pengajuan pasti disetujui","Lembaga keuangan bisa menilai kondisi usaha","Bunga menjadi nol","Tidak perlu lagi mengembalikan pinjaman"]'::jsonb)
) as v (id, body, options) where v.id = k.id;

alter table public.question_keys
  alter column body set not null,
  alter column options set not null,
  add check (char_length(body) between 5 and 300),
  add check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4);

create table public.session_questions (
  session_id  uuid not null references public.sessions (id) on delete cascade,
  id          text not null,
  pillar      text not null,
  kind        text not null,
  position    int  not null,
  correct     int  not null,
  weight      int  not null,
  explanation text not null,
  body        text not null,
  options     jsonb not null,
  primary key (session_id, id)
);
alter table public.session_questions enable row level security;
revoke all on public.session_questions from anon, authenticated;
grant select on public.session_questions to authenticated;
grant all on public.session_questions to service_role;
create policy session_questions_read on public.session_questions for select to authenticated
  using ((select public.sekar_role()) in ('host','admin') and session_id in (select id from public.sessions));

create function public.copy_questions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.session_questions (session_id, id, pillar, kind, position, correct, weight, explanation, body, options)
  select new.id, k.id, k.pillar, k.kind, k.position, k.correct, k.weight, k.explanation, k.body, k.options
    from public.question_keys k;
  return null;
end $$;
create trigger sessions_copy_questions after insert on public.sessions
  for each row execute function public.copy_questions();

-- Sesi yang sudah ada memakai soal awal.
insert into public.session_questions (session_id, id, pillar, kind, position, correct, weight, explanation, body, options)
select s.id, k.id, k.pillar, k.kind, k.position, k.correct, k.weight, k.explanation, k.body, k.options
  from public.sessions s cross join public.question_keys k;

-- ============================================================ urutan soal per sesi
-- Menggantikan topic_questions(topic, kind) di schema.sql.

create function public.topic_questions(p_session uuid, p_topic text, p_kind text)
returns table (idx int, is_last boolean, id text, pillar text, correct int, weight int, explanation text)
language sql stable set search_path = '' as $$
  select (row_number() over w)::int - 1, row_number() over w = count(*) over (),
         k.id, k.pillar, k.correct, k.weight, k.explanation
    from public.session_questions k
   where k.session_id = p_session and k.kind = p_kind
     and case p_topic when 'mix10' then k.position < 2 when 'mix15' then k.position < 3
                      else k.pillar = p_topic end
  window w as (order by k.position,
               array_position(array['ekd','peka','cbp','kebanksentralan','siapik'], k.pillar))
$$;

-- Fungsi penilaian tetap seperti di schema.sql dan admin.sql, hanya sumber soalnya yang diganti
-- ke salinan milik sesi. Bila ada yang tidak cocok, seluruh perubahan dibatalkan.
do $$
declare r record; v_old text; v_new text;
begin
  for r in select * from (values
    ('session_progress',   'public.topic_questions(s.pillar, ',  'public.topic_questions(s.id, s.pillar, '),
    ('get_session_state',  'public.topic_questions(s.pillar, ',  'public.topic_questions(s.id, s.pillar, '),
    ('submit_live_answer', 'public.topic_questions(s.pillar, ',  'public.topic_questions(s.id, s.pillar, '),
    ('submit_test',        'public.topic_questions(p_topic, ',   'public.topic_questions(s.id, p_topic, '),
    ('question_stats',     'join public.question_keys k on ',    'join public.session_questions k on k.session_id = p_session and ')
  ) as t (fn, old, new) loop
    select pg_get_functiondef(p.oid) into strict v_old from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    v_new := replace(v_old, r.old, r.new);
    if v_new = v_old then raise exception 'Fungsi % tidak sesuai dugaan', r.fn; end if;
    execute v_new;
  end loop;
end $$;
drop function public.topic_questions(text, text);

-- ============================================================ fungsi bank soal

/* Teks soal untuk peserta, tanpa kunci jawaban. Diambil sekali saat masuk. */
create function public.participant_questions(p_token uuid)
returns table (id text, body text, options jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare v_session uuid;
begin
  select session_id into v_session from public.participants where token = p_token;
  if not found then raise exception 'TOKEN_TIDAK_VALID'; end if;
  return query select q.id, q.body, q.options from public.session_questions q where q.session_id = v_session;
end $$;

/* Teks soal satu sesi untuk staf, juga tanpa kunci, supaya peran monitoring bisa memakainya. */
create function public.staff_questions(p_session uuid)
returns table (id text, body text, options jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.sessions x where x.id = p_session
     and (public.sekar_role() in ('monitoring','admin')
          or (public.sekar_role() = 'host' and x.host_id = auth.uid()))) then
    raise exception 'SESI_TIDAK_DITEMUKAN';
  end if;
  return query select q.id, q.body, q.options from public.session_questions q where q.session_id = p_session;
end $$;

create function public.save_question(p_id text, p_body text, p_options jsonb, p_correct int, p_explanation text)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_options jsonb;
begin
  if public.sekar_role() not in ('host','admin') then raise exception 'TIDAK_BERWENANG'; end if;
  if p_options is null or jsonb_typeof(p_options) <> 'array' then raise exception 'SOAL_TIDAK_VALID'; end if;
  select jsonb_agg(trim(o) order by n) into v_options
    from jsonb_array_elements_text(p_options) with ordinality as t (o, n)
   where char_length(trim(o)) between 1 and 150;
  if coalesce(jsonb_array_length(v_options), 0) <> 4 or jsonb_array_length(p_options) <> 4
     or (select count(distinct lower(o)) from jsonb_array_elements_text(v_options) o) <> 4
     or char_length(trim(coalesce(p_body, ''))) not between 5 and 300
     or char_length(trim(coalesce(p_explanation, ''))) not between 5 and 500
     or p_correct is null or p_correct not between 0 and 3 then
    raise exception 'SOAL_TIDAK_VALID';
  end if;
  update public.question_keys
     set body = trim(p_body), options = v_options, correct = p_correct, explanation = trim(p_explanation),
         updated_by = coalesce(auth.jwt() ->> 'email', auth.uid()::text), updated_at = now()
   where id = p_id;
  if not found then raise exception 'SOAL_TIDAK_VALID'; end if;
end $$;

revoke execute on function
  public.copy_questions(), public.topic_questions(uuid, text, text), public.participant_questions(uuid),
  public.staff_questions(uuid), public.save_question(text, text, jsonb, int, text)
  from public, anon, authenticated;
grant execute on function
  public.topic_questions(uuid, text, text), public.staff_questions(uuid),
  public.save_question(text, text, jsonb, int, text) to authenticated;
grant execute on function public.participant_questions(uuid) to anon, authenticated;

commit;
