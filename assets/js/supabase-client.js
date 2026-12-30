// SEKAR Arena: akses data. Dua backend dengan antarmuka yang sama:
//   Supabase (produksi) bila CONFIG terisi, dan demo (localStorage) bila kosong.
//
// Hanya anon/publishable key yang boleh ditulis di sini. Kunci service_role,
// secret key, dan URL webhook disimpan di Script Properties Apps Script.

import { DEMO_KEYS, LIVE, PILLARS, getPillar, getQuestions, testMax } from './data-modules.js';
import { GRACE_MS, START_DELAY_MS, gradeTest, livePoints, nextStreak, rankLive } from './quiz-engine.js';
import { buildRows, normalize, summarize } from './report-pillars.js';

export const CONFIG = {
  supabaseUrl: '',     // contoh: https://abcd1234.supabase.co
  supabaseAnonKey: '', // anon atau publishable key
};

export const isDemo = !(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);

const MESSAGES = {
  PIN_TIDAK_VALID: 'PIN tidak ditemukan atau sesinya sudah ditutup. Periksa kembali angka di layar.',
  NAMA_DIPAKAI: 'Nama itu sudah dipakai di sesi ini. Tambahkan inisial atau angka.',
  INPUT_TIDAK_VALID: 'Isian belum sesuai. Nama harus 2 sampai 24 karakter.',
  TOKEN_TIDAK_VALID: 'Data masuk Anda tidak berlaku lagi. Masukkan PIN kembali.',
  FASE_DITUTUP: 'Bagian ini sudah ditutup oleh host.',
  SUDAH_DIKIRIM: 'Jawaban Anda sudah tersimpan sebelumnya.',
  WAKTU_HABIS: 'Waktu menjawab sudah habis.',
  BELUM_DIMULAI: 'Soal belum dimulai.',
  SESI_TIDAK_DITEMUKAN: 'Sesi tidak ditemukan atau sudah ditutup.',
  PIN_PENUH: 'PIN baru belum berhasil dibuat. Coba lagi.',
  LOGIN_GAGAL: 'Email atau kata sandi tidak cocok.',
};

export class AppError extends Error {
  constructor(code) {
    super(MESSAGES[code] ?? 'Koneksi bermasalah. Periksa internet lalu coba lagi.');
    this.code = code;
  }
}

const toAppError = (error) => new AppError(Object.keys(MESSAGES).find((c) => error?.message?.includes(c)) ?? 'KONEKSI');

// ================================================================ Supabase

export function createSupabaseBackend(client) {
  const unwrap = async (query) => {
    const { data, error } = await query;
    if (error) throw toAppError(error);
    return data;
  };
  const rpc = (name, args) => unwrap(client.rpc(name, args));
  // PostgREST membatasi 1000 baris per permintaan.
  const all = async (build) => {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const page = await unwrap(build().range(from, from + 999));
      rows.push(...page);
      if (page.length < 1000) return rows;
    }
  };

  return {
    // --- staf
    async getStaff() {
      const { data } = await client.auth.getSession();
      const session = data.session;
      if (!session) return null;
      return { email: session.user.email, role: session.user.app_metadata?.sekar_role ?? '', accessToken: session.access_token };
    },
    async signIn(email, password) {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw new AppError('LOGIN_GAGAL');
    },
    signOut: () => client.auth.signOut(),

    createSession: (title) => rpc('host_create_session', { p_title: title }),
    listSessions: () => unwrap(client.from('sessions').select('*').order('created_at', { ascending: false }).limit(100)),
    getSession: (id) => unwrap(client.from('sessions').select('*').eq('id', id).single()),
    setPhase: (id, { phase, pillar, questionIndex = 0, questionState = 'idle' }) =>
      rpc('host_set_phase', { p_session: id, p_phase: phase, p_pillar: pillar, p_question_index: questionIndex, p_question_state: questionState }),
    setMaterial: (id, key, unlocked, ttlMinutes) =>
      rpc('host_set_material', { p_session: id, p_key: key, p_unlocked: unlocked, p_ttl_minutes: ttlMinutes }),
    listParticipants: (id) => all(() => client.from('participants').select('id,nickname,segment,joined_at').eq('session_id', id).order('joined_at').order('id')),
    listScores: (id) => all(() => client.from('pillar_scores').select('participant_id,pillar,phase,raw_score,max_score,best_streak,answers').eq('session_id', id).order('id')),
    listSummaries: (id) => unwrap(client.from('pillar_summaries').select('*').eq('session_id', id)),
    getKey: (questionId) => unwrap(client.from('question_keys').select('correct,explanation').eq('id', questionId).single()),
    addLog: (id, mode, status, detail) => unwrap(client.from('m365_sync_logs').insert({ session_id: id, mode, status, detail: detail.slice(0, 500) })),
    listLogs: (id) => unwrap(client.from('m365_sync_logs').select('*').eq('session_id', id).order('created_at', { ascending: false }).limit(20)),

    // --- peserta
    join: (pin, nickname, segment) => rpc('join_session', { p_pin: pin, p_nickname: nickname, p_segment: segment }),
    getState: (token) => rpc('get_session_state', { p_token: token }),
    submitTest: (token, pillar, phase, answers) => rpc('submit_test', { p_token: token, p_pillar: pillar, p_phase: phase, p_answers: answers }),
    submitLive: (token, questionId, choice) => rpc('submit_live_answer', { p_token: token, p_question_id: questionId, p_choice: choice }),
  };
}

// ================================================================ Demo

const DEMO_STORE = 'sekar-arena-demo';

export function createDemoBackend(storage) {
  const load = () => JSON.parse(storage.getItem(DEMO_STORE) ?? 'null') ?? { sessions: [], participants: [], scores: [], logs: [] };
  const save = (db) => storage.setItem(DEMO_STORE, JSON.stringify(db));
  const uid = () => crypto.randomUUID();
  const fail = (code) => { throw new AppError(code); };
  const findSession = (db, id) => db.sessions.find((s) => s.id === id) ?? fail('SESI_TIDAK_DITEMUKAN');
  const identify = (db, token) => {
    const me = db.participants.find((p) => p.token === token) ?? fail('TOKEN_TIDAK_VALID');
    return { me, session: findSession(db, me.session_id) };
  };
  const scoreOf = (db, participantId, pillar, phase) =>
    db.scores.find((s) => s.participant_id === participantId && s.pillar === pillar && s.phase === phase);
  const newSession = (db, title) => {
    let pin;
    do pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    while (db.sessions.some((s) => s.pin === pin && s.phase !== 'selesai'));
    const session = {
      id: uid(), pin, title, phase: 'lobby', pillar: 'ekd', question_index: 0, question_state: 'idle',
      question_started_at: null, time_limit_s: LIVE.timeLimit, materials: {}, created_at: new Date().toISOString(), ended_at: null,
    };
    db.sessions.unshift(session);
    return session;
  };

  return {
    getStaff: async () => ({ email: '', role: 'demo', accessToken: '' }),
    signIn: async () => {},
    signOut: async () => {},

    async createSession(title) {
      const db = load();
      const session = newSession(db, title.trim());
      save(db);
      return session;
    },
    listSessions: async () => load().sessions,
    getSession: async (id) => findSession(load(), id),
    async setPhase(id, { phase, pillar, questionIndex = 0, questionState = 'idle' }) {
      const db = load();
      const s = findSession(db, id);
      if (s.phase === 'selesai') fail('SESI_TIDAK_DITEMUKAN');
      Object.assign(s, { phase, pillar, question_index: questionIndex, question_state: questionState });
      if (questionState === 'open') s.question_started_at = new Date(Date.now() + START_DELAY_MS).toISOString();
      if (phase === 'selesai') s.ended_at = new Date().toISOString();
      save(db);
      return s;
    },
    async setMaterial(id, key, unlocked, ttlMinutes) {
      if (!(ttlMinutes >= 1 && ttlMinutes <= 1440)) fail('INPUT_TIDAK_VALID');
      const db = load();
      const s = findSession(db, id);
      s.materials[key] = { unlocked, expires_at: unlocked ? new Date(Date.now() + ttlMinutes * 60000).toISOString() : null };
      save(db);
      return s;
    },
    listParticipants: async (id) => load().participants.filter((p) => p.session_id === id).map(({ token, ...p }) => p),
    listScores: async (id) => load().scores.filter((s) => s.session_id === id),
    async listSummaries(id) {
      const db = load();
      const participants = db.participants.filter((p) => p.session_id === id);
      const scores = db.scores.filter((s) => s.session_id === id);
      return PILLARS.map((p) => summarize(p.id, buildRows(p.id, participants, scores)));
    },
    getKey: async (questionId) => DEMO_KEYS[questionId],
    async addLog(id, mode, status, detail) {
      const db = load();
      db.logs.unshift({ id: uid(), session_id: id, mode, status, detail: detail.slice(0, 500), created_at: new Date().toISOString() });
      save(db);
    },
    listLogs: async (id) => load().logs.filter((l) => l.session_id === id).slice(0, 20),

    async join(pin, nickname, segment) {
      const db = load();
      const s = db.sessions.find((x) => x.pin === pin && x.phase !== 'selesai') ?? fail('PIN_TIDAK_VALID');
      const name = nickname.trim().replace(/\s+/g, ' ');
      if (name.length < 2 || name.length > 24) fail('INPUT_TIDAK_VALID');
      if (db.participants.some((p) => p.session_id === s.id && p.nickname.toLowerCase() === name.toLowerCase())) fail('NAMA_DIPAKAI');
      const p = { id: uid(), session_id: s.id, token: uid(), nickname: name, segment, joined_at: new Date().toISOString() };
      db.participants.push(p);
      save(db);
      return { token: p.token, participant_id: p.id, nickname: name, segment, pin: s.pin, title: s.title };
    },

    async getState(token) {
      const db = load();
      const { me, session: s } = identify(db, token);
      const live = s.phase === 'live';
      const shown = ['reveal', 'leaderboard'].includes(s.question_state);
      const question = getQuestions(s.pillar, 'live')[s.question_index];
      const answer = live ? scoreOf(db, me.id, s.pillar, 'live')?.answers[question.id] : undefined;
      const scores = {};
      for (const x of db.scores) {
        if (x.participant_id !== me.id) continue;
        if (x.phase === 'live' && live && x.pillar === s.pillar && s.question_state === 'open') continue;
        scores[`${x.pillar}:${x.phase}`] = { raw: x.raw_score, max: x.max_score, normalized: normalize(x.raw_score, x.max_score), best_streak: x.best_streak };
      }
      let board = null;
      if ((live && s.question_state === 'leaderboard') || ['post', 'selesai'].includes(s.phase)) {
        board = rankLive(db.scores.filter((x) => x.session_id === s.id && x.pillar === s.pillar && x.phase === 'live').map((x) => ({
          nickname: db.participants.find((p) => p.id === x.participant_id).nickname,
          points: x.raw_score, best_streak: x.best_streak, me: x.participant_id === me.id,
        }))).map((r, i) => ({ rank: i + 1, ...r }));
      }
      const { title, pin, phase, pillar, question_index, question_state, question_started_at, time_limit_s } = s;
      return {
        server_now: new Date().toISOString(),
        session: { title, pin, phase, pillar, question_index, question_state, question_started_at, time_limit_s },
        materials: s.materials,
        me: { nickname: me.nickname, segment: me.segment, scores, live_choice: answer?.choice ?? null, live_result: shown ? answer ?? null : null },
        reveal: live && shown ? DEMO_KEYS[question.id] : null,
        leaderboard: board?.slice(0, 10) ?? null,
        my_rank: board?.find((r) => r.me)?.rank ?? null,
      };
    },

    async submitTest(token, pillar, phase, answers) {
      const db = load();
      const { me, session: s } = identify(db, token);
      if (!['pre', 'post'].includes(phase) || s.phase !== phase || s.pillar !== pillar) fail('FASE_DITUTUP');
      if (scoreOf(db, me.id, pillar, phase)) fail('SUDAH_DIKIRIM');
      const { raw, max, review } = gradeTest(getQuestions(pillar, 'test'), DEMO_KEYS, answers, getPillar(pillar).weight);
      db.scores.push({ session_id: s.id, participant_id: me.id, pillar, phase, raw_score: raw, max_score: max, best_streak: 0, answers });
      save(db);
      return { raw, max, normalized: normalize(raw, max), review: phase === 'post' ? review : null };
    },

    async submitLive(token, questionId, choice) {
      const db = load();
      const { me, session: s } = identify(db, token);
      const questions = getQuestions(s.pillar, 'live');
      if (s.phase !== 'live' || s.question_state !== 'open' || questions[s.question_index].id !== questionId) fail('FASE_DITUTUP');
      const elapsedMs = Date.now() - new Date(s.question_started_at).getTime();
      const limitMs = s.time_limit_s * 1000;
      if (elapsedMs < 0) fail('BELUM_DIMULAI');
      if (elapsedMs > limitMs + GRACE_MS) fail('WAKTU_HABIS');
      let row = scoreOf(db, me.id, s.pillar, 'live');
      if (row?.answers[questionId]) fail('SUDAH_DIKIRIM');
      if (!row) {
        row = { session_id: s.id, participant_id: me.id, pillar: s.pillar, phase: 'live', raw_score: 0, max_score: LIVE.maxPoints, best_streak: 0, answers: {} };
        db.scores.push(row);
      }
      const correct = DEMO_KEYS[questionId].correct === choice;
      const streak = nextStreak(row.answers[questions[s.question_index - 1]?.id], correct);
      const points = livePoints({ correct, elapsedMs, limitMs, streak });
      row.answers[questionId] = { choice, correct, points, streak, ms: elapsedMs };
      row.raw_score += points;
      row.best_streak = Math.max(row.best_streak, streak);
      save(db);
      return { accepted: true };
    },

    /** Sesi berisi nilai rekaan untuk melihat tampilan laporan. Hanya ada di mode demo. */
    async seedExample() {
      const db = load();
      const session = newSession(db, 'DATA CONTOH: Edukasi UMKM');
      Object.assign(session, { phase: 'selesai', pillar: 'siapik', ended_at: new Date().toISOString() });
      const segments = ['UMKM', 'UMKM', 'Umum', 'Pelajar/Mahasiswa'];
      for (let i = 0; i < 12; i++) {
        const p = { id: uid(), session_id: session.id, token: uid(), nickname: `Contoh ${String(i + 1).padStart(2, '0')}`, segment: segments[i % 4], joined_at: new Date().toISOString() };
        db.participants.push(p);
        PILLARS.forEach(({ id: pillar, weight }, j) => {
          const pre = (i * 3 + j) % 4;
          const post = Math.min(5, pre + 1 + ((i + j) % 3));
          const base = { session_id: session.id, participant_id: p.id, pillar, answers: {} };
          db.scores.push({ ...base, phase: 'pre', raw_score: pre * weight, max_score: testMax(pillar), best_streak: 0 });
          if (i !== 11) db.scores.push({ ...base, phase: 'post', raw_score: post * weight, max_score: testMax(pillar), best_streak: 0 });
          db.scores.push({ ...base, phase: 'live', raw_score: 1400 + ((i * 397 + j * 211) % 3900), max_score: LIVE.maxPoints, best_streak: 1 + ((i + j) % 5) });
        });
      }
      save(db);
      return session;
    },
  };
}

// ================================================================ pemilihan backend

let backend;
export async function getApi() {
  if (!backend) {
    if (isDemo) backend = createDemoBackend(localStorage);
    else {
      const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
      backend = createSupabaseBackend(createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey));
    }
  }
  return backend;
}
