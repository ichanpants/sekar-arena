-- SEKAR Arena: peran admin, penyesuaian nilai yang tercatat, dan rekap per soal.
-- Jalankan sekali setelah schema.sql. Fungsi refresh_pillar_summary di sini menggantikan yang di schema.sql.
--
-- Admin = hak host + monitoring untuk SEMUA sesi, ditambah penyesuaian nilai dan hapus sesi.
--   update auth.users set raw_app_meta_data = raw_app_meta_data || '{"sekar_role":"admin"}'
--    where email = 'alamat@contoh.id';

begin;

-- ============================================================ hak admin

drop policy sessions_read on public.sessions;
create policy sessions_read on public.sessions for select to authenticated
  using ((select public.sekar_role()) in ('monitoring','admin')
      or ((select public.sekar_role()) = 'host' and host_id = (select auth.uid())));
drop policy sessions_insert on public.sessions;
create policy sessions_insert on public.sessions for insert to authenticated
  with check ((select public.sekar_role()) in ('host','admin') and host_id = (select auth.uid()));
drop policy sessions_update on public.sessions;
create policy sessions_update on public.sessions for update to authenticated
  using ((select public.sekar_role()) = 'admin'
      or ((select public.sekar_role()) = 'host' and host_id = (select auth.uid())))
  with check ((select public.sekar_role()) = 'admin' or host_id = (select auth.uid()));
drop policy logs_insert on public.m365_sync_logs;
create policy logs_insert on public.m365_sync_logs for insert to authenticated
  with check ((select public.sekar_role()) in ('host','admin')
          and session_id in (select id from public.sessions));
drop policy keys_read on public.question_keys;
create policy keys_read on public.question_keys for select to authenticated
  using ((select public.sekar_role()) in ('host','admin'));

-- ============================================================ penyesuaian nilai
-- Hanya bertambah, tidak pernah diubah atau dihapus. Baris terbaru per peserta dan pilar yang
-- berlaku; value null berarti penyesuaian dibatalkan. Nilai tes di pillar_scores tidak disentuh.

create table public.score_adjustments (
  id             bigint generated always as identity primary key,
  session_id     uuid not null references public.sessions (id) on delete cascade,
  participant_id uuid not null references public.participants (id) on delete cascade,
  pillar         text not null check (pillar in ('ekd','peka','cbp','kebanksentralan','siapik')),
  value          numeric(5,1) check (value between 0 and 100),
  reason         text not null check (char_length(reason) between 10 and 300),
  actor          text not null,
  created_at     timestamptz not null default now()
);
create index score_adjustments_session on public.score_adjustments (session_id, pillar, participant_id, id desc);
alter table public.score_adjustments enable row level security;
revoke all on public.score_adjustments from anon, authenticated;
grant select on public.score_adjustments to authenticated;
grant all on public.score_adjustments to service_role;
create policy adjustments_read on public.score_adjustments for select to authenticated
  using (session_id in (select id from public.sessions));

-- avg_final dan n_passed tetap murni hasil tes. Angka setelah penyesuaian disimpan terpisah.
alter table public.pillar_summaries
  add column n_adjusted        int not null default 0,
  add column avg_reported      numeric(5,1),
  add column n_passed_reported int not null default 0;

create or replace function public.refresh_pillar_summary() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Kiriman bersamaan diantrekan per pilar. Tanpa ini, rekap terakhir yang tersimpan
  -- bisa dihitung sebelum nilai peserta lain terlihat.
  perform pg_advisory_xact_lock(hashtextextended(new.session_id::text || new.pillar, 0));
  insert into public.pillar_summaries as s
    (session_id, pillar, n_pre, n_post, n_paired, n_live,
     avg_pre, avg_post, avg_gain, n_gain, avg_live, n_remedial, avg_final, n_passed,
     n_adjusted, avg_reported, n_passed_reported, updated_at)
  select new.session_id, new.pillar,
         count(p.pre), count(p.post), count(p.pre + p.post), count(p.live),
         round(avg(p.pre), 1), round(avg(p.post), 1),
         round(avg(p.post - p.pre), 1),
         round(avg(p.post - p.pre)
               / nullif(100 - avg(p.pre) filter (where p.post is not null), 0), 2),
         round(avg(p.live), 1),
         count(p.remedial), round(avg(p.final), 1),
         count(*) filter (where p.final >= p.target),
         count(p.adjusted), round(avg(coalesce(p.adjusted, p.final)), 1),
         count(*) filter (where coalesce(p.adjusted, p.final) >= p.target),
         now()
    from (select r.*, greatest(r.post, r.remedial) as final, a.value as adjusted,
                 (select target from public.sessions where id = new.session_id) as target
            from (select participant_id,
                         max(normalized) filter (where phase = 'pre')  as pre,
                         max(normalized) filter (where phase = 'post') as post,
                         max(normalized) filter (where phase = 'live') as live,
                         max(normalized) filter (where phase = 'remedial') as remedial
                    from public.pillar_scores
                   where session_id = new.session_id and pillar = new.pillar
                   group by participant_id) r
            left join (select distinct on (participant_id) participant_id, value
                         from public.score_adjustments
                        where session_id = new.session_id and pillar = new.pillar
                        order by participant_id, id desc) a using (participant_id)) p
  on conflict (session_id, pillar) do update set
    n_pre = excluded.n_pre, n_post = excluded.n_post, n_paired = excluded.n_paired,
    n_live = excluded.n_live, avg_pre = excluded.avg_pre, avg_post = excluded.avg_post,
    avg_gain = excluded.avg_gain, n_gain = excluded.n_gain, avg_live = excluded.avg_live,
    n_remedial = excluded.n_remedial, avg_final = excluded.avg_final, n_passed = excluded.n_passed,
    n_adjusted = excluded.n_adjusted, avg_reported = excluded.avg_reported,
    n_passed_reported = excluded.n_passed_reported,
    updated_at = excluded.updated_at;
  return null;
end $$;

create trigger score_adjustments_summary after insert on public.score_adjustments
  for each row execute function public.refresh_pillar_summary();

update public.pillar_summaries set avg_reported = avg_final, n_passed_reported = n_passed;

create function public.admin_adjust_score(p_participant uuid, p_pillar text, p_value numeric, p_reason text)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_session uuid;
begin
  if public.sekar_role() <> 'admin' then raise exception 'TIDAK_BERWENANG'; end if;
  select session_id into v_session from public.pillar_scores
   where participant_id = p_participant and pillar = p_pillar and phase = 'post';
  if not found then raise exception 'NILAI_TIDAK_DITEMUKAN'; end if;
  if p_value not between 0 and 100 or char_length(trim(coalesce(p_reason, ''))) not between 10 and 300 then
    raise exception 'ALASAN_TIDAK_VALID';
  end if;
  insert into public.score_adjustments (session_id, participant_id, pillar, value, reason, actor)
  values (v_session, p_participant, p_pillar, p_value, trim(p_reason),
          coalesce(auth.jwt() ->> 'email', auth.uid()::text));
end $$;

create function public.admin_delete_session(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.sekar_role() <> 'admin' then raise exception 'TIDAK_BERWENANG'; end if;
  -- Sesi yang masih berjalan harus ditutup dulu.
  delete from public.sessions where id = p_session and phase = 'selesai';
  if not found then raise exception 'SESI_TIDAK_DITEMUKAN'; end if;
end $$;

-- ============================================================ rekap per soal
-- Hanya jumlah menjawab benar, tanpa kunci jawaban. Soal yang tidak dijawab dihitung belum benar.

create function public.question_stats(p_session uuid)
returns table (phase text, question_id text, n int, n_correct int)
language plpgsql stable security definer set search_path = '' as $$
declare s public.sessions;
begin
  select * into s from public.sessions x where x.id = p_session
     and (public.sekar_role() in ('monitoring','admin')
          or (public.sekar_role() = 'host' and x.host_id = auth.uid()));
  if not found then raise exception 'SESI_TIDAK_DITEMUKAN'; end if;
  return query
    select ps.phase, k.id, count(*)::int,
           (count(*) filter (where ps.answers ->> k.id = k.correct::text))::int
      from public.pillar_scores ps
      join public.question_keys k on k.pillar = ps.pillar
       and k.position < case s.pillar when 'mix10' then 2 when 'mix15' then 3 else 5 end
       and k.kind = case ps.phase when 'pre' then 'test'
                                  when 'post' then case s.evaluation when 'live' then 'live' else 'test' end
                                  else case s.evaluation when 'live' then 'test' else 'live' end end
     where ps.session_id = p_session and ps.phase in ('pre','post','remedial')
     group by ps.phase, k.id;
end $$;

revoke execute on function
  public.admin_adjust_score(uuid, text, numeric, text), public.admin_delete_session(uuid),
  public.question_stats(uuid) from public, anon, authenticated;
grant execute on function
  public.admin_adjust_score(uuid, text, numeric, text), public.admin_delete_session(uuid),
  public.question_stats(uuid) to authenticated;

commit;
