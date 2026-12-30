-- SEKAR Arena: jumlah soal per pilar bebas (5 sampai 30 per jenis).
-- Jalankan sekali setelah bank-soal.sql.
--
-- Sesi per pilar memakai semua soal pilar itu. Sesi gabungan tetap memakai 2 atau 3 soal teratas.
-- Sesi yang sudah ada tidak berubah karena memakai salinannya sendiri di session_questions.

begin;

-- Nomor soal kuis live ikut sampai 30 (sebelumnya 15).
alter table public.sessions
  drop constraint if exists sessions_question_index_check,
  add constraint sessions_question_index_check check (question_index between 0 and 29);

alter table public.question_keys
  drop constraint question_keys_position_check,
  drop constraint question_keys_pillar_kind_position_key,
  add check (position between 0 and 29),
  -- Diperiksa di akhir perintah, supaya nomor bisa dirapatkan setelah satu soal dihapus.
  add unique (pillar, kind, position) deferrable initially immediate,
  -- Pilar dan jenis dibaca dari kode soal di sisi browser, jadi harus selalu cocok.
  add check (id ~ ('^' || pillar || '-' || left(kind, 1) || '[0-9]+$'));

-- Rekap per soal tidak lagi berhenti di soal kelima.
do $$
declare v_old text; v_new text;
begin
  select pg_get_functiondef('public.question_stats(uuid)'::regprocedure) into strict v_old;
  v_new := replace(v_old, 'when ''mix15'' then 3 else 5 end', 'when ''mix15'' then 3 else 30 end');
  if v_new = v_old then raise exception 'Fungsi question_stats tidak sesuai dugaan'; end if;
  execute v_new;
end $$;

-- Browser perlu tahu urutannya, karena jumlah soal tidak lagi tetap.
drop function public.participant_questions(uuid);
drop function public.staff_questions(uuid);

create function public.participant_questions(p_token uuid)
returns table (id text, body text, options jsonb, pos int)
language plpgsql stable security definer set search_path = '' as $$
declare v_session uuid;
begin
  select session_id into v_session from public.participants where token = p_token;
  if not found then raise exception 'TOKEN_TIDAK_VALID'; end if;
  return query select q.id, q.body, q.options, q.position from public.session_questions q where q.session_id = v_session;
end $$;

create function public.staff_questions(p_session uuid)
returns table (id text, body text, options jsonb, pos int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.sessions x where x.id = p_session
     and (public.sekar_role() in ('monitoring','admin')
          or (public.sekar_role() = 'host' and x.host_id = auth.uid()))) then
    raise exception 'SESI_TIDAK_DITEMUKAN';
  end if;
  return query select q.id, q.body, q.options, q.position from public.session_questions q where q.session_id = p_session;
end $$;

/* Soal baru masuk di nomor terakhir. Isinya diperiksa oleh save_question(). */
create function public.add_question(p_pillar text, p_kind text, p_body text, p_options jsonb, p_correct int, p_explanation text)
returns text
language plpgsql security definer set search_path = '' as $$
declare v_id text; v_count int; v_number int; v_weight int;
begin
  if public.sekar_role() not in ('host','admin') then raise exception 'TIDAK_BERWENANG'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bank_soal', 0));
  select count(*), max(substring(k.id from '[0-9]+$')::int) + 1, max(k.weight) into v_count, v_number, v_weight
    from public.question_keys k where k.pillar = p_pillar and k.kind = p_kind;
  if v_count = 0 then raise exception 'SOAL_TIDAK_VALID'; end if;
  if v_count >= 30 then raise exception 'SOAL_PENUH'; end if;
  v_id := p_pillar || '-' || left(p_kind, 1) || v_number;
  insert into public.question_keys (id, pillar, kind, position, correct, weight, explanation, body, options)
  values (v_id, p_pillar, p_kind, v_count, 0, v_weight, 'Soal baru', 'Soal baru', '["1","2","3","4"]');
  perform public.save_question(v_id, p_body, p_options, p_correct, p_explanation);
  return v_id;
end $$;

/* Nomor di bawahnya naik satu. Paling sedikit 5 soal tersisa. */
create function public.delete_question(p_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.question_keys;
begin
  if public.sekar_role() not in ('host','admin') then raise exception 'TIDAK_BERWENANG'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bank_soal', 0));
  select * into v from public.question_keys where id = p_id;
  if not found then raise exception 'SOAL_TIDAK_VALID'; end if;
  if (select count(*) from public.question_keys k where k.pillar = v.pillar and k.kind = v.kind) <= 5 then
    raise exception 'SOAL_MINIMAL';
  end if;
  delete from public.question_keys where id = p_id;
  update public.question_keys set position = position - 1
   where pillar = v.pillar and kind = v.kind and position > v.position;
end $$;

revoke execute on function
  public.participant_questions(uuid), public.staff_questions(uuid),
  public.add_question(text, text, text, jsonb, int, text), public.delete_question(text)
  from public, anon, authenticated;
grant execute on function
  public.staff_questions(uuid), public.add_question(text, text, text, jsonb, int, text),
  public.delete_question(text) to authenticated;
grant execute on function public.participant_questions(uuid) to anon, authenticated;

commit;
