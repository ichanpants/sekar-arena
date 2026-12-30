-- SEKAR Arena: skema Supabase (Postgres 15+)
-- Jalankan seluruh berkas ini sekali di SQL Editor pada proyek baru.
--
-- Model akses
--   anon (peserta)       : TANPA akses tabel. Hanya RPC join_session, get_session_state,
--                          submit_test, submit_live_answer.
--   authenticated (staf) : perlu app_metadata.sekar_role = 'host' atau 'monitoring'.
--                          Host mengelola sesinya sendiri, monitoring hanya membaca.
--   service_role         : dipakai Apps Script, tidak pernah ada di front-end.
--
-- Memberi peran staf (setelah akun dibuat di Authentication > Users):
--   update auth.users
--      set raw_app_meta_data = raw_app_meta_data || '{"sekar_role":"host"}'
--    where email = 'alamat@contoh.id';

-- ============================================================ tabel

create table public.sessions (
  id                  uuid primary key default gen_random_uuid(),
  pin                 text not null check (pin ~ '^[0-9]{6}$'),
  title               text not null check (char_length(title) between 3 and 80),
  host_id             uuid not null default auth.uid() references auth.users (id),
  phase               text not null default 'lobby'
                      check (phase in ('lobby','pre','materi','live','post','selesai')),
  pillar              text not null default 'ekd'
                      check (pillar in ('ekd','peka','cbp','kebanksentralan','siapik')),
  question_index      int  not null default 0 check (question_index between 0 and 4),
  question_state      text not null default 'idle'
                      check (question_state in ('idle','open','reveal','leaderboard')),
  question_started_at timestamptz,
  time_limit_s        int  not null default 20 check (time_limit_s between 5 and 120),
  -- { "<kunci materi>": { "unlocked": bool, "expires_at": timestamptz } }
  materials           jsonb not null default '{}'::jsonb,
  created_at          timestamptz not null default now(),
  ended_at            timestamptz
);
create unique index sessions_active_pin on public.sessions (pin) where phase <> 'selesai';
create index sessions_host on public.sessions (host_id);

create table public.participants (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  token      uuid not null unique default gen_random_uuid(), -- rahasia milik peserta
  nickname   text not null check (char_length(nickname) between 2 and 24),
  segment    text not null default 'Umum' check (segment in ('Umum','Pelajar/Mahasiswa','UMKM')),
  joined_at  timestamptz not null default now()
);
create unique index participants_nickname on public.participants (session_id, lower(nickname));

create table public.pillar_scores (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references public.sessions (id) on delete cascade,
  participant_id uuid not null references public.participants (id) on delete cascade,
  pillar         text not null check (pillar in ('ekd','peka','cbp','kebanksentralan','siapik')),
  phase          text not null check (phase in ('pre','post','live')),
  raw_score      int  not null default 0 check (raw_score >= 0),
  max_score      int  not null check (max_score > 0),
  normalized     numeric(5,1) generated always as (round(raw_score * 100.0 / max_score, 1)) stored,
  best_streak    int  not null default 0,
  answers        jsonb not null default '{}'::jsonb,
  updated_at     timestamptz not null default now(),
  unique (participant_id, pillar, phase),
  check (raw_score <= max_score)
);
create index pillar_scores_session on public.pillar_scores (session_id, pillar, phase);

create table public.pillar_summaries (
  session_id  uuid not null references public.sessions (id) on delete cascade,
  pillar      text not null check (pillar in ('ekd','peka','cbp','kebanksentralan','siapik')),
  n_pre       int not null default 0,
  n_post      int not null default 0,
  n_paired    int not null default 0,
  n_live      int not null default 0,
  avg_pre     numeric(5,1),
  avg_post    numeric(5,1),
  avg_gain    numeric(5,1), -- rata-rata (post - pre), hanya peserta dengan keduanya
  n_gain      numeric(5,2), -- gain ternormalisasi: gain / (100 - pre), dari rata-rata berpasangan
  avg_live    numeric(5,1),
  updated_at  timestamptz not null default now(),
  primary key (session_id, pillar)
);

create table public.m365_sync_logs (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  mode       text not null check (mode in ('export_pack','webhook_summary')),
  status     text not null check (status in ('ok','dry_run','error')),
  detail     text not null default '' check (char_length(detail) <= 500),
  created_at timestamptz not null default now()
);
create index m365_sync_logs_session on public.m365_sync_logs (session_id, created_at desc);

-- Kunci jawaban. Peserta tidak pernah bisa membacanya langsung.
create table public.question_keys (
  id          text primary key,
  pillar      text not null check (pillar in ('ekd','peka','cbp','kebanksentralan','siapik')),
  kind        text not null check (kind in ('test','live')),
  position    int  not null check (position between 0 and 4),
  correct     int  not null check (correct between 0 and 3),
  weight      int  not null check (weight > 0),
  explanation text not null,
  unique (pillar, kind, position)
);

-- ============================================================ RLS & hak akses

create function public.sekar_role() returns text
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'sekar_role', '')
$$;

alter table public.sessions         enable row level security;
alter table public.participants     enable row level security;
alter table public.pillar_scores    enable row level security;
alter table public.pillar_summaries enable row level security;
alter table public.m365_sync_logs   enable row level security;
alter table public.question_keys    enable row level security;

revoke all on public.sessions, public.participants, public.pillar_scores,
              public.pillar_summaries, public.m365_sync_logs, public.question_keys
  from anon, authenticated;

grant select on public.sessions, public.pillar_scores, public.pillar_summaries,
                public.m365_sync_logs, public.question_keys to authenticated;
-- Kolom token sengaja tidak diberikan.
grant select (id, session_id, nickname, segment, joined_at) on public.participants to authenticated;
grant insert (pin, title) on public.sessions to authenticated;
grant update (phase, pillar, question_index, question_state, question_started_at, materials, ended_at)
  on public.sessions to authenticated;
grant insert (session_id, mode, status, detail) on public.m365_sync_logs to authenticated;
grant all on public.sessions, public.participants, public.pillar_scores,
             public.pillar_summaries, public.m365_sync_logs, public.question_keys to service_role;

create policy sessions_read on public.sessions for select to authenticated
  using ((select public.sekar_role()) = 'monitoring'
      or ((select public.sekar_role()) = 'host' and host_id = (select auth.uid())));
create policy sessions_insert on public.sessions for insert to authenticated
  with check ((select public.sekar_role()) = 'host' and host_id = (select auth.uid()));
create policy sessions_update on public.sessions for update to authenticated
  using ((select public.sekar_role()) = 'host' and host_id = (select auth.uid()))
  with check (host_id = (select auth.uid()));

-- Tabel turunan mengikuti sesi yang boleh dibaca (subquery ikut terkena RLS sessions).
create policy participants_read on public.participants for select to authenticated
  using (session_id in (select id from public.sessions));
create policy scores_read on public.pillar_scores for select to authenticated
  using (session_id in (select id from public.sessions));
create policy summaries_read on public.pillar_summaries for select to authenticated
  using (session_id in (select id from public.sessions));
create policy logs_read on public.m365_sync_logs for select to authenticated
  using (session_id in (select id from public.sessions));
create policy logs_insert on public.m365_sync_logs for insert to authenticated
  with check ((select public.sekar_role()) = 'host'
          and session_id in (select id from public.sessions));
create policy keys_read on public.question_keys for select to authenticated
  using ((select public.sekar_role()) = 'host');

-- ============================================================ rekap otomatis

create function public.refresh_pillar_summary() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.pillar_summaries as s
    (session_id, pillar, n_pre, n_post, n_paired, n_live,
     avg_pre, avg_post, avg_gain, n_gain, avg_live, updated_at)
  select new.session_id, new.pillar,
         count(p.pre), count(p.post), count(p.pre + p.post), count(p.live),
         round(avg(p.pre), 1), round(avg(p.post), 1),
         round(avg(p.post - p.pre), 1),
         round(avg(p.post - p.pre)
               / nullif(100 - avg(p.pre) filter (where p.post is not null), 0), 2),
         round(avg(p.live), 1), now()
    from (select max(normalized) filter (where phase = 'pre')  as pre,
                 max(normalized) filter (where phase = 'post') as post,
                 max(normalized) filter (where phase = 'live') as live
            from public.pillar_scores
           where session_id = new.session_id and pillar = new.pillar
           group by participant_id) p
  on conflict (session_id, pillar) do update set
    n_pre = excluded.n_pre, n_post = excluded.n_post, n_paired = excluded.n_paired,
    n_live = excluded.n_live, avg_pre = excluded.avg_pre, avg_post = excluded.avg_post,
    avg_gain = excluded.avg_gain, n_gain = excluded.n_gain, avg_live = excluded.avg_live,
    updated_at = excluded.updated_at;
  return null;
end $$;

create trigger pillar_scores_summary after insert or update on public.pillar_scores
  for each row execute function public.refresh_pillar_summary();

-- ============================================================ RPC host (security invoker, tunduk RLS)

create function public.host_create_session(p_title text) returns public.sessions
language plpgsql set search_path = '' as $$
declare v public.sessions;
begin
  for i in 1..10 loop
    begin
      insert into public.sessions (pin, title)
      values (lpad(floor(random() * 1000000)::int::text, 6, '0'), trim(p_title))
      returning * into v;
      return v;
    exception when unique_violation then null; -- PIN sedang dipakai, coba lagi
    end;
  end loop;
  raise exception 'PIN_PENUH';
end $$;

create function public.host_set_phase(
  p_session uuid, p_phase text, p_pillar text,
  p_question_index int default 0, p_question_state text default 'idle'
) returns public.sessions
language plpgsql set search_path = '' as $$
declare v public.sessions;
begin
  update public.sessions set
    phase = p_phase,
    pillar = p_pillar,
    question_index = p_question_index,
    question_state = p_question_state,
    -- Soal dimulai 3 detik kemudian agar semua ponsel sempat menerimanya.
    question_started_at = case when p_question_state = 'open'
                               then now() + interval '3 seconds' else question_started_at end,
    ended_at = case when p_phase = 'selesai' then now() end
  where id = p_session and phase <> 'selesai'
  returning * into v;
  if not found then raise exception 'SESI_TIDAK_DITEMUKAN'; end if;
  return v;
end $$;

create function public.host_set_material(
  p_session uuid, p_key text, p_unlocked boolean, p_ttl_minutes int default 60
) returns public.sessions
language plpgsql set search_path = '' as $$
declare v public.sessions;
begin
  if p_key !~ '^[a-z0-9-]{3,40}$' or p_ttl_minutes is null or p_ttl_minutes not between 1 and 1440 then
    raise exception 'INPUT_TIDAK_VALID';
  end if;
  update public.sessions set materials = jsonb_set(materials, array[p_key],
    case when p_unlocked
      then jsonb_build_object('unlocked', true,
                              'expires_at', now() + make_interval(mins => p_ttl_minutes))
      else jsonb_build_object('unlocked', false, 'expires_at', null) end)
  where id = p_session
  returning * into v;
  if not found then raise exception 'SESI_TIDAK_DITEMUKAN'; end if;
  return v;
end $$;

-- ============================================================ RPC peserta (security definer)

create function public.join_session(p_pin text, p_nickname text, p_segment text default 'Umum')
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.sessions;
  p public.participants;
  v_name text := regexp_replace(trim(coalesce(p_nickname, '')), '\s+', ' ', 'g');
begin
  select * into s from public.sessions where pin = p_pin and phase <> 'selesai';
  if not found then raise exception 'PIN_TIDAK_VALID'; end if;
  if char_length(v_name) not between 2 and 24
     or p_segment is null or p_segment not in ('Umum','Pelajar/Mahasiswa','UMKM') then
    raise exception 'INPUT_TIDAK_VALID';
  end if;
  begin
    insert into public.participants (session_id, nickname, segment)
    values (s.id, v_name, p_segment) returning * into p;
  exception when unique_violation then raise exception 'NAMA_DIPAKAI';
  end;
  return jsonb_build_object('token', p.token, 'participant_id', p.id, 'nickname', p.nickname,
                            'segment', p.segment, 'pin', s.pin, 'title', s.title);
end $$;

create function public.get_session_state(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.participants;
  s public.sessions;
  v_key public.question_keys;
  v_scores jsonb;
  v_live jsonb;
  v_board jsonb;
  v_rank int;
begin
  select * into me from public.participants where token = p_token;
  if not found then raise exception 'TOKEN_TIDAK_VALID'; end if;
  select * into s from public.sessions where id = me.session_id;

  -- Skor live baru diperlihatkan setelah soal ditutup, agar tidak membocorkan jawaban.
  select coalesce(jsonb_object_agg(pillar || ':' || phase,
           jsonb_build_object('raw', raw_score, 'max', max_score, 'normalized', normalized,
                              'best_streak', best_streak)), '{}'::jsonb)
    into v_scores
    from public.pillar_scores
   where participant_id = me.id
     and (phase <> 'live' or pillar <> s.pillar or s.phase <> 'live' or s.question_state <> 'open');

  if s.phase = 'live' then
    select * into v_key from public.question_keys
     where pillar = s.pillar and kind = 'live' and position = s.question_index;
    select answers -> v_key.id into v_live from public.pillar_scores
     where participant_id = me.id and pillar = s.pillar and phase = 'live';
  end if;

  if (s.phase = 'live' and s.question_state = 'leaderboard') or s.phase in ('post','selesai') then
    with ranked as (
      select pt.id, pt.nickname, ps.raw_score as points, ps.best_streak,
             row_number() over (order by ps.raw_score desc, pt.nickname) as rank
        from public.pillar_scores ps join public.participants pt on pt.id = ps.participant_id
       where ps.session_id = s.id and ps.pillar = s.pillar and ps.phase = 'live')
    select coalesce(jsonb_agg(jsonb_build_object('rank', rank, 'nickname', nickname,
             'points', points, 'best_streak', best_streak, 'me', id = me.id) order by rank)
             filter (where rank <= 10), '[]'::jsonb),
           max(rank) filter (where id = me.id)
      into v_board, v_rank from ranked;
  end if;

  return jsonb_build_object(
    'server_now', clock_timestamp(),
    'session', jsonb_build_object('title', s.title, 'pin', s.pin, 'phase', s.phase,
      'pillar', s.pillar, 'question_index', s.question_index, 'question_state', s.question_state,
      'question_started_at', s.question_started_at, 'time_limit_s', s.time_limit_s),
    'materials', s.materials,
    'me', jsonb_build_object('nickname', me.nickname, 'segment', me.segment, 'scores', v_scores,
      'live_choice', v_live -> 'choice',
      'live_result', case when s.question_state in ('reveal','leaderboard') then v_live end),
    'reveal', case when s.phase = 'live' and s.question_state in ('reveal','leaderboard')
      then jsonb_build_object('correct', v_key.correct, 'explanation', v_key.explanation) end,
    'leaderboard', v_board,
    'my_rank', v_rank);
end $$;

create function public.submit_test(p_token uuid, p_pillar text, p_phase text, p_answers jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.participants;
  s public.sessions;
  v_raw int; v_max int; v_clean jsonb; v_review jsonb;
begin
  select * into me from public.participants where token = p_token;
  if not found then raise exception 'TOKEN_TIDAK_VALID'; end if;
  select * into s from public.sessions where id = me.session_id;
  if p_phase is null or p_phase not in ('pre','post')
     or s.phase is distinct from p_phase or s.pillar is distinct from p_pillar then
    raise exception 'FASE_DITUTUP';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'INPUT_TIDAK_VALID';
  end if;

  select coalesce(sum(weight) filter (where a.choice = k.correct::text), 0), sum(weight),
         jsonb_object_agg(k.id, case when a.choice ~ '^[0-3]$' then a.choice::int end),
         jsonb_agg(jsonb_build_object('id', k.id,
           'choice', case when a.choice ~ '^[0-3]$' then a.choice::int end,
           'correct', k.correct, 'ok', coalesce(a.choice = k.correct::text, false),
           'explanation', k.explanation) order by k.position)
    into v_raw, v_max, v_clean, v_review
    from public.question_keys k
    cross join lateral (select p_answers ->> k.id as choice) a
   where k.pillar = p_pillar and k.kind = 'test';

  begin
    insert into public.pillar_scores (session_id, participant_id, pillar, phase, raw_score, max_score, answers)
    values (s.id, me.id, p_pillar, p_phase, v_raw, v_max, v_clean);
  exception when unique_violation then raise exception 'SUDAH_DIKIRIM';
  end;
  -- Kunci hanya dibuka setelah post-test, karena soalnya sama dengan pre-test.
  return jsonb_build_object('raw', v_raw, 'max', v_max,
    'normalized', round(v_raw * 100.0 / v_max, 1),
    'review', case when p_phase = 'post' then v_review end);
end $$;

create function public.submit_live_answer(p_token uuid, p_question_id text, p_choice int)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.participants;
  s public.sessions;
  v_key public.question_keys;
  v_row public.pillar_scores;
  v_prev jsonb;
  v_elapsed numeric; v_limit numeric;
  v_ok boolean; v_streak int; v_points int;
begin
  select * into me from public.participants where token = p_token for update;
  if not found then raise exception 'TOKEN_TIDAK_VALID'; end if;
  select * into s from public.sessions where id = me.session_id;
  select * into v_key from public.question_keys
   where pillar = s.pillar and kind = 'live' and position = s.question_index;
  if s.phase <> 'live' or s.question_state <> 'open' or v_key.id is distinct from p_question_id then
    raise exception 'FASE_DITUTUP';
  end if;
  if p_choice is null or p_choice not between 0 and 3 then raise exception 'INPUT_TIDAK_VALID'; end if;

  v_elapsed := extract(epoch from clock_timestamp() - s.question_started_at) * 1000;
  v_limit := s.time_limit_s * 1000;
  if v_elapsed < 0 then raise exception 'BELUM_DIMULAI'; end if;
  if v_elapsed > v_limit + 1500 then raise exception 'WAKTU_HABIS'; end if;

  select * into v_row from public.pillar_scores
   where participant_id = me.id and pillar = s.pillar and phase = 'live';
  if v_row.answers ? v_key.id then raise exception 'SUDAH_DIKIRIM'; end if;

  select v_row.answers -> id into v_prev from public.question_keys
   where pillar = s.pillar and kind = 'live' and position = s.question_index - 1;

  v_ok := p_choice = v_key.correct;
  v_streak := case when not v_ok then 0
                   when coalesce((v_prev ->> 'correct')::boolean, false)
                   then (v_prev ->> 'streak')::int + 1 else 1 end;
  v_points := case when v_ok
    then round(1000 * (1 - least(v_elapsed, v_limit) / v_limit * 0.5))::int
         + 100 * least(v_streak - 1, 4)
    else 0 end;

  insert into public.pillar_scores as t
    (session_id, participant_id, pillar, phase, raw_score, max_score, best_streak, answers)
  values (s.id, me.id, s.pillar, 'live', v_points, 6000, v_streak,
          jsonb_build_object(v_key.id, jsonb_build_object('choice', p_choice, 'correct', v_ok,
            'points', v_points, 'streak', v_streak, 'ms', round(v_elapsed))))
  on conflict (participant_id, pillar, phase) do update set
    raw_score = t.raw_score + excluded.raw_score,
    best_streak = greatest(t.best_streak, excluded.best_streak),
    answers = t.answers || excluded.answers,
    updated_at = now();
  return jsonb_build_object('accepted', true);
end $$;

-- ============================================================ RPC proxy materi (hanya service_role)

create function public.proxy_check_material(p_pin text, p_token uuid, p_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.sessions; m jsonb;
begin
  select se.* into s from public.sessions se
    join public.participants pt on pt.session_id = se.id
   where pt.token = p_token and se.pin = p_pin;
  if not found then return jsonb_build_object('allowed', false, 'reason', 'PIN_TIDAK_VALID'); end if;
  m := s.materials -> p_key;
  if not coalesce((m ->> 'unlocked')::boolean, false) then
    return jsonb_build_object('allowed', false, 'reason', 'MATERI_TERKUNCI');
  end if;
  if coalesce((m ->> 'expires_at')::timestamptz <= now(), true) then
    return jsonb_build_object('allowed', false, 'reason', 'MATERI_KEDALUWARSA');
  end if;
  return jsonb_build_object('allowed', true, 'expires_at', m -> 'expires_at');
end $$;

-- ============================================================ hak eksekusi fungsi
-- Supabase memberi EXECUTE ke anon secara default, jadi dicabut dulu lalu diberikan seperlunya.

revoke execute on function
  public.sekar_role(), public.refresh_pillar_summary(),
  public.host_create_session(text),
  public.host_set_phase(uuid, text, text, int, text),
  public.host_set_material(uuid, text, boolean, int),
  public.join_session(text, text, text), public.get_session_state(uuid),
  public.submit_test(uuid, text, text, jsonb), public.submit_live_answer(uuid, text, int),
  public.proxy_check_material(text, uuid, text)
  from public, anon, authenticated;

grant execute on function
  public.sekar_role(), public.host_create_session(text),
  public.host_set_phase(uuid, text, text, int, text),
  public.host_set_material(uuid, text, boolean, int)
  to authenticated;
grant execute on function
  public.join_session(text, text, text), public.get_session_state(uuid),
  public.submit_test(uuid, text, text, jsonb), public.submit_live_answer(uuid, text, int)
  to anon, authenticated;
grant execute on function public.proxy_check_material(text, uuid, text) to service_role;

-- ============================================================ seed kunci jawaban
-- Harus cocok dengan QUESTIONS dan DEMO_KEYS di assets/js/data-modules.js.

insert into public.question_keys (id, pillar, kind, position, correct, weight, explanation) values
  ('ekd-t1','ekd','test',0,1,10,'QRIS menyatukan berbagai kode QR sehingga satu kode bisa dibayar dari banyak aplikasi.'),
  ('ekd-t2','ekd','test',1,2,10,'Tangkapan layar mudah dipalsukan. Dana yang masuk hanya bisa dipastikan dari sisi pedagang.'),
  ('ekd-t3','ekd','test',2,0,10,'BI-FAST berjalan real-time dan beroperasi 24 jam sehari, 7 hari seminggu.'),
  ('ekd-t4','ekd','test',3,3,10,'QRIS dinamis dibuat untuk tiap transaksi sehingga nominalnya sudah termuat.'),
  ('ekd-t5','ekd','test',4,1,10,'MDR adalah biaya bagi pedagang dan tidak boleh dibebankan kepada pembeli.'),
  ('ekd-l1','ekd','live',0,0,10,'QRIS: Quick Response Code Indonesian Standard.'),
  ('ekd-l2','ekd','live',1,2,10,'Kode ditampilkan oleh pembeli, jadi disebut Customer Presented Mode (CPM).'),
  ('ekd-l3','ekd','live',2,1,10,'Nilai uang elektronik disetor lebih dulu, lalu disimpan di server atau chip.'),
  ('ekd-l4','ekd','live',3,3,10,'SNAP menstandarkan sambungan antarsistem pembayaran.'),
  ('ekd-l5','ekd','live',4,0,10,'Riwayat digital memudahkan pencatatan dan penelusuran transaksi.'),
  ('peka-t1','peka','test',0,3,5,'Petugas resmi tidak pernah meminta OTP. Hubungi bank lewat kontak resminya.'),
  ('peka-t2','peka','test',1,1,5,'PeKA: Peduli, Kenali, Adukan.'),
  ('peka-t3','peka','test',2,0,5,'Penyelenggara wajib menangani pengaduan lebih dulu. Bila belum selesai, lanjutkan ke BICARA 131.'),
  ('peka-t4','peka','test',3,2,5,'Berkas APK dari nomor asing dapat memasang aplikasi pencuri data.'),
  ('peka-t5','peka','test',4,1,5,'Mengenali manfaat, biaya, dan risiko membantu memilih produk yang sesuai.'),
  ('peka-l1','peka','live',0,2,5,'BICARA dapat dihubungi di 131.'),
  ('peka-l2','peka','live',1,0,5,'Phishing memancing korban menyerahkan data lewat situs atau pesan tiruan.'),
  ('peka-l3','peka','live',2,3,5,'PIN yang terkait data pribadi mudah ditebak.'),
  ('peka-l4','peka','live',3,1,5,'Memeriksa nama pedagang dan nominal mencegah salah bayar dan stiker QRIS palsu.'),
  ('peka-l5','peka','live',4,0,5,'Bukti dan kronologi mempercepat penanganan. PIN dan OTP tidak pernah diperlukan.'),
  ('cbp-t1','cbp','test',0,2,3,'3D: Dilihat, Diraba, Diterawang.'),
  ('cbp-t2','cbp','test',1,0,3,'Uang yang disimpan rata lebih awet dan mudah dikenali keasliannya.'),
  ('cbp-t3','cbp','test',2,3,3,'Kewajiban penggunaan Rupiah diatur dalam UU No. 7 Tahun 2011 tentang Mata Uang.'),
  ('cbp-t4','cbp','test',3,1,3,'Mengedarkan uang yang diketahui palsu adalah tindak pidana. Mintalah klarifikasi.'),
  ('cbp-t5','cbp','test',4,2,3,'Paham Rupiah berarti bijak bertransaksi, berbelanja, dan berhemat.'),
  ('cbp-l1','cbp','live',0,0,3,'Rp100.000 menampilkan Soekarno dan Mohammad Hatta.'),
  ('cbp-l2','cbp','live',1,3,3,'5 Jangan: dilipat, dicoret, distapler, diremas, dan dibasahi.'),
  ('cbp-l3','cbp','live',2,1,3,'UU No. 7 Tahun 2011 mengatur tentang Mata Uang.'),
  ('cbp-l4','cbp','live',3,2,3,'Tanda air (watermark) terlihat saat uang diterawang ke arah cahaya.'),
  ('cbp-l5','cbp','live',4,0,3,'Bank Indonesia berwenang mengeluarkan, mengedarkan, dan menarik uang Rupiah.'),
  ('kebanksentralan-t1','kebanksentralan','test',0,1,4,'Inflasi bersifat umum dan terus-menerus, bukan kenaikan satu barang sesaat.'),
  ('kebanksentralan-t2','kebanksentralan','test',1,3,4,'BI-Rate adalah suku bunga kebijakan Bank Indonesia.'),
  ('kebanksentralan-t3','kebanksentralan','test',2,0,4,'Stabilitas nilai Rupiah tecermin pada inflasi dan nilai tukar.'),
  ('kebanksentralan-t4','kebanksentralan','test',3,2,4,'TPID adalah Tim Pengendalian Inflasi Daerah.'),
  ('kebanksentralan-t5','kebanksentralan','test',4,1,4,'Suku bunga yang lebih tinggi menahan permintaan sehingga tekanan harga mereda.'),
  ('kebanksentralan-l1','kebanksentralan','live',0,2,4,'Lembaga Penjamin Simpanan (LPS) menjamin simpanan sesuai ketentuannya.'),
  ('kebanksentralan-l2','kebanksentralan','live',1,0,4,'K keempat adalah komunikasi efektif, untuk menjaga ekspektasi masyarakat.'),
  ('kebanksentralan-l3','kebanksentralan','live',2,3,4,'OJK mengawasi bank secara individual (mikroprudensial).'),
  ('kebanksentralan-l4','kebanksentralan','live',3,1,4,'BPS mengumumkan angka inflasi secara berkala.'),
  ('kebanksentralan-l5','kebanksentralan','live',4,0,4,'Kebijakan makroprudensial melihat sistem keuangan secara keseluruhan.'),
  ('siapik-t1','siapik','test',0,2,20,'Bila tercampur, laba dan kas usaha tidak dapat dibaca dengan benar.'),
  ('siapik-t2','siapik','test',1,0,20,'Laba = 500.000 − 350.000 = Rp150.000.'),
  ('siapik-t3','siapik','test',2,3,20,'Pendapatan diakui, sedangkan tagihannya dicatat sebagai piutang.'),
  ('siapik-t4','siapik','test',3,1,20,'Neraca memotret aset, kewajiban, dan modal pada satu tanggal.'),
  ('siapik-t5','siapik','test',4,2,20,'Pengambilan untuk keperluan pribadi mengurangi modal, bukan biaya usaha.'),
  ('siapik-l1','siapik','live',0,0,20,'SIAPIK membantu usaha mikro dan kecil mencatat transaksi dan menyusun laporan.'),
  ('siapik-l2','siapik','live',1,1,20,'Aset selalu sama dengan kewajiban ditambah modal.'),
  ('siapik-l3','siapik','live',2,3,20,'Laba dari penjualan kredit belum menjadi kas sampai piutangnya dibayar.'),
  ('siapik-l4','siapik','live',3,2,20,'Mencatat segera mencegah transaksi terlupa.'),
  ('siapik-l5','siapik','live',4,1,20,'Laporan membantu penilaian, tetapi tidak menjamin persetujuan.');
