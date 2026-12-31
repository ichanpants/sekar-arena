// SEKAR Arena: akses data. Dua backend dengan antarmuka yang sama:
//   Supabase (produksi) bila CONFIG terisi, dan demo (localStorage) bila kosong.
//
// Hanya anon/publishable key yang boleh ditulis di sini. Kunci service_role,
// secret key, dan URL webhook disimpan di Script Properties Apps Script.

import { applyQuestions, DEFAULT_QUESTIONS, DEMO_KEYS, testKind, LIVE, PILLARS, getPillar, getQuestions, isMix, pillarOf, testMax, topicPillars } from './data-modules.js?v=3be907cc';
import { AVATARS } from './avatars.js?v=3be907cc';
import { GRACE_MS, START_DELAY_MS, buildBoard, gradeTest, isDouble, liveMax, livePoints, nextStreak } from './quiz-engine.js?v=3be907cc';
import { buildRows, normalize, summarize } from './report-pillars.js?v=3be907cc';

export const CONFIG = {
  supabaseUrl: 'https://vxrcxnkcgmfsgjhdlazp.supabase.co',     // contoh: https://abcd1234.supabase.co
  supabaseAnonKey: 'sb_publishable_ebsOfG11yee9J3IUKaMe7g_r95DQ1KK', // anon atau publishable key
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
  TIDAK_PERLU_REMEDIAL: 'Tidak ada nilai yang perlu diulang.',
  TIDAK_BERWENANG: 'Hanya admin yang bisa melakukan ini.',
  NILAI_TIDAK_DITEMUKAN: 'Peserta ini belum punya nilai post di pilar tersebut.',
  ALASAN_TIDAK_VALID: 'Isi nilai 0 sampai 100 dan alasan minimal 10 karakter.',
  SOAL_TIDAK_VALID: 'Lengkapi soal, empat pilihan yang berbeda, jawaban benar, dan pembahasan.',
  SOAL_PENUH: 'Satu pilar paling banyak 30 soal untuk tiap jenis tes.',
  SOAL_MINIMAL: 'Sisakan paling sedikit 5 soal untuk tiap jenis tes.',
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

    createSession: (title, topic = 'ekd', evaluation = 'live', target = 70) =>
      rpc('host_create_session', { p_title: title, p_topic: topic, p_evaluation: evaluation, p_target: target }),
    adjustScore: (participantId, pillar, value, reason) =>
      rpc('admin_adjust_score', { p_participant: participantId, p_pillar: pillar, p_value: value, p_reason: reason }),
    deleteSession: (id) => rpc('admin_delete_session', { p_session: id }),
    listAdjustments: (id) => all(() => client.from('score_adjustments').select('*').eq('session_id', id).order('id')),
    getQuestionStats: (id) => rpc('question_stats', { p_session: id }),
    getProgress: (id) => rpc('session_progress', { p_session: id }),
    listSessions: () => unwrap(client.from('sessions').select('*').order('created_at', { ascending: false }).limit(100)),
    getSession: (id) => unwrap(client.from('sessions').select('*').eq('id', id).single()),
    setPhase: (id, { phase, pillar, questionIndex = 0, questionState = 'idle' }) =>
      rpc('host_set_phase', { p_session: id, p_phase: phase, p_pillar: pillar, p_question_index: questionIndex, p_question_state: questionState }),
    setMaterial: (id, key, unlocked, ttlMinutes) =>
      rpc('host_set_material', { p_session: id, p_key: key, p_unlocked: unlocked, p_ttl_minutes: ttlMinutes }),
    listParticipants: (id) => all(() => client.from('participants').select('id,nickname,avatar,segment,joined_at').eq('session_id', id).order('joined_at').order('id')),
    /** Dengan `phase`, hanya baris tahap itu yang diambil, lengkap dengan jawabannya. */
    listScores: (id, phase) => all(() => {
      const query = client.from('pillar_scores').select(`participant_id,pillar,phase,raw_score,max_score,best_streak${phase ? ',answers' : ''}`).eq('session_id', id);
      return (phase ? query.eq('phase', phase) : query).order('id');
    }),
    listSummaries: (id) => unwrap(client.from('pillar_summaries').select('*').eq('session_id', id)),
    getKey: (sessionId, questionId) => unwrap(client.from('session_questions').select('correct,explanation').eq('session_id', sessionId).eq('id', questionId).single()),
    /** Teks soal milik satu sesi, tanpa kunci. */
    getSessionQuestions: (id) => rpc('staff_questions', { p_session: id }),
    listBank: () => unwrap(client.from('question_keys').select('*').order('position')),
    saveQuestion: ({ id, body, options, correct, explanation }) =>
      rpc('save_question', { p_id: id, p_body: body, p_options: options, p_correct: correct, p_explanation: explanation }),
    addQuestion: ({ pillar, kind, body, options, correct, explanation }) =>
      rpc('add_question', { p_pillar: pillar, p_kind: kind, p_body: body, p_options: options, p_correct: correct, p_explanation: explanation }),
    deleteQuestion: (id) => rpc('delete_question', { p_id: id }),
    addLog: (id, mode, status, detail) => unwrap(client.from('m365_sync_logs').insert({ session_id: id, mode, status, detail: detail.slice(0, 500) })),
    listLogs: (id) => unwrap(client.from('m365_sync_logs').select('*').eq('session_id', id).order('created_at', { ascending: false }).limit(20)),

    // --- peserta
    join: (pin, nickname, segment, avatar = 'kucing') => rpc('join_session', { p_pin: pin, p_nickname: nickname, p_segment: segment, p_avatar: avatar }),
    getQuestionsFor: (token) => rpc('participant_questions', { p_token: token }),
    getState: (token) => rpc('get_session_state', { p_token: token }),
    submitTest: (token, topic, phase, answers) => rpc('submit_test', { p_token: token, p_topic: topic, p_phase: phase, p_answers: answers }),
    submitLive: (token, questionId, choice) => rpc('submit_live_answer', { p_token: token, p_question_id: questionId, p_choice: choice }),
  };
}

// ================================================================ Demo

const DEMO_STORE = 'sekar-arena-demo';

export function createDemoBackend(storage) {
  /** Bank lengkap berisi { id, pillar, kind, position, body, options, correct, explanation }. Versi lama hanya menyimpan perubahannya. */
  const fullBank = (bank = {}) => (Array.isArray(bank) ? bank : DEFAULT_QUESTIONS.map((q) => {
    const [pillar, slot] = q.id.split('-');
    return { id: q.id, pillar, kind: slot[0] === 't' ? 'test' : 'live', position: Number(slot.slice(1)) - 1, body: q.text, options: q.options, ...DEMO_KEYS[q.id], ...bank[q.id] };
  }));
  const load = () => {
    const db = JSON.parse(storage.getItem(DEMO_STORE) ?? 'null') ?? { sessions: [], participants: [], scores: [], logs: [] };
    for (const s of db.sessions) { s.evaluation ??= 'live'; s.target ??= 70; } // sesi demo dari versi lama
    db.adjustments ??= [];
    db.bank = fullBank(db.bank);
    for (const s of db.sessions) s.bank = fullBank(s.bank);
    return db;
  };
  /** Kunci dan teks soal milik sesi: salinan bank saat sesi dibuat. */
  const keyOf = (s, id) => s.bank.find((q) => q.id === id);
  const keysOf = (s) => Object.fromEntries(s.bank.map((q) => [q.id, q]));
  const textOf = (bank) => bank.map((q) => ({ id: q.id, body: q.body, options: q.options, pos: q.position }));
  const save = (db) => storage.setItem(DEMO_STORE, JSON.stringify(db));
  const uid = () => crypto.randomUUID();
  const fail = (code) => { throw new AppError(code); };
  const findSession = (db, id) => {
    const s = db.sessions.find((x) => x.id === id) ?? fail('SESI_TIDAK_DITEMUKAN');
    applyQuestions(textOf(s.bank)); // penilaian selalu memakai soal milik sesi itu
    return s;
  };
  const identify = (db, token) => {
    const me = db.participants.find((p) => p.token === token) ?? fail('TOKEN_TIDAK_VALID');
    return { me, session: findSession(db, me.session_id) };
  };
  const scoreOf = (db, participantId, pillar, phase) =>
    db.scores.find((s) => s.participant_id === participantId && s.pillar === pillar && s.phase === phase);
  const newSession = (db, title, topic = 'ekd', evaluation = 'live', target = 70) => {
    let pin;
    do pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    while (db.sessions.some((s) => s.pin === pin && s.phase !== 'selesai'));
    const session = {
      id: uid(), pin, title, phase: 'lobby', pillar: topic, evaluation, target, question_index: 0, question_state: 'idle',
      question_started_at: null, time_limit_s: LIVE.timeLimit, materials: {}, created_at: new Date().toISOString(), ended_at: null, bank: structuredClone(db.bank),
    };
    db.sessions.unshift(session);
    return session;
  };

  /** Aturan isi soal, sama dengan save_question() di bank-soal.sql. */
  const cleanQuestion = ({ body, options, correct, explanation }) => {
    const clean = { body: body.trim(), options: options.map((o) => o.trim()), correct, explanation: explanation.trim() };
    if (clean.body.length < 5 || clean.body.length > 300 || clean.explanation.length < 5 || clean.explanation.length > 500
      || clean.options.length !== 4 || clean.options.some((o) => !o || o.length > 150) || new Set(clean.options.map((o) => o.toLowerCase())).size !== 4
      || !(Number.isInteger(correct) && correct >= 0 && correct <= 3)) fail('SOAL_TIDAK_VALID');
    return clean;
  };
  const newParticipant = (db, s, nickname, segment, avatar) => {
    const p = { id: uid(), session_id: s.id, token: uid(), nickname, avatar, segment, joined_at: new Date().toISOString() };
    db.participants.push(p);
    return p;
  };
  const inTopic = (s) => (x) => x.session_id === s.id && topicPillars(s.pillar).includes(x.pillar);
  /** Pilar yang nilainya masih di bawah target dan belum diulang. Sama dengan remedial_pillars di schema.sql. */
  const remedialPillars = (db, me, s) => db.scores
    .filter((x) => inTopic(s)(x) && x.participant_id === me.id && x.phase === 'post' && normalize(x.raw_score, x.max_score) < s.target && !scoreOf(db, me.id, x.pillar, 'remedial'))
    .map((x) => x.pillar);
  function recordTest(db, me, s, topic, phase, answers) {
    if (!['pre', 'post', 'remedial'].includes(phase) || s.phase !== phase || s.pillar !== topic) fail('FASE_DITUTUP');
    const allowed = phase === 'remedial' ? remedialPillars(db, me, s) : topicPillars(topic);
    if (!allowed.length) fail('TIDAK_PERLU_REMEDIAL');
    if (scoreOf(db, me.id, allowed[0], phase)) fail('SUDAH_DIKIRIM');
    const questions = getQuestions(topic, testKind(phase, s.evaluation)).filter((q) => allowed.includes(pillarOf(q.id)));
    const { results, review } = gradeTest(questions, keysOf(s), answers, (p) => getPillar(p).weight);
    for (const { pillar, raw, max } of results) {
      const own = Object.fromEntries(Object.entries(answers).filter(([id]) => pillarOf(id) === pillar));
      db.scores.push({ session_id: s.id, participant_id: me.id, pillar, phase, raw_score: raw, max_score: max, best_streak: 0, answers: own });
    }
    return { results: results.map((r) => ({ ...r, normalized: normalize(r.raw, r.max) })), review };
  }
  function recordLive(db, me, s, questionId, choice) {
    const questions = getQuestions(s.pillar, 'live');
    const index = s.question_index;
    if (s.phase !== 'live' || s.question_state !== 'open' || questions[index]?.id !== questionId) fail('FASE_DITUTUP');
    const elapsedMs = Date.now() - new Date(s.question_started_at).getTime();
    const limitMs = s.time_limit_s * 1000;
    if (elapsedMs < 0) fail('BELUM_DIMULAI');
    if (elapsedMs > limitMs + GRACE_MS) fail('WAKTU_HABIS');
    const pillar = pillarOf(questionId);
    let row = scoreOf(db, me.id, pillar, 'live');
    if (row?.answers[questionId]) fail('SUDAH_DIKIRIM');
    if (!row) {
      row = { session_id: s.id, participant_id: me.id, pillar, phase: 'live', raw_score: 0, max_score: liveMax(s.pillar, pillar), best_streak: 0, answers: {} };
      db.scores.push(row);
    }
    const previous = questions[index - 1]?.id;
    const correct = keyOf(s, questionId).correct === choice;
    const streak = nextStreak(previous && scoreOf(db, me.id, pillarOf(previous), 'live')?.answers[previous], correct);
    const points = livePoints({ correct, elapsedMs, limitMs, streak, double: isDouble(s.pillar, index) });
    row.answers[questionId] = { choice, correct, points, streak, ms: elapsedMs };
    row.raw_score += points;
    row.best_streak = Math.max(row.best_streak, streak);
    // Kuis live menggantikan post-test: nilai post dari jumlah jawaban benar, bukan poin kecepatan.
    for (const p of topicPillars(s.pillar)) {
      if (!scoreOf(db, me.id, p, 'post')) db.scores.push({ session_id: s.id, participant_id: me.id, pillar: p, phase: 'post', raw_score: 0, max_score: testMax(p, s.pillar, 'live'), best_streak: 0, answers: {} });
    }
    const post = scoreOf(db, me.id, pillar, 'post');
    if (correct) post.raw_score += getPillar(pillar).weight;
    post.answers[questionId] = choice;
  }

  return {
    getStaff: async () => ({ email: '', role: 'demo', accessToken: '' }),
    signIn: async () => {},
    signOut: async () => {},

    async createSession(title, topic, evaluation, target) {
      const db = load();
      const session = newSession(db, title.trim(), topic, evaluation, target);
      save(db);
      return session;
    },
    listSessions: async () => load().sessions,
    getSession: async (id) => findSession(load(), id),
    async setPhase(id, { phase, pillar, questionIndex = 0, questionState = 'idle' }) {
      const db = load();
      const s = findSession(db, id);
      if (s.phase === 'selesai') fail('SESI_TIDAK_DITEMUKAN');
      if (pillar !== s.pillar && (isMix(pillar) || isMix(s.pillar))) fail('INPUT_TIDAK_VALID');
      if (['live', 'post'].includes(phase) && phase !== s.evaluation) fail('INPUT_TIDAK_VALID');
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
    async getProgress(id) {
      const db = load();
      const s = findSession(db, id);
      const rows = db.scores.filter(inTopic(s));
      const people = (list) => new Set(list.map((x) => x.participant_id)).size;
      const questionId = s.phase === 'live' && getQuestions(s.pillar, 'live')[s.question_index].id;
      const below = rows.filter((x) => x.phase === 'post' && normalize(x.raw_score, x.max_score) < s.target);
      return {
        participants: db.participants.filter((p) => p.session_id === id).length,
        answered: people(rows.filter((x) => (questionId ? x.phase === 'live' && x.answers[questionId] : x.phase === s.phase))),
        below: people(below),
        still_below: people(below.filter((x) => {
          const again = scoreOf(db, x.participant_id, x.pillar, 'remedial');
          return !again || normalize(again.raw_score, again.max_score) < s.target;
        })),
      };
    },
    listParticipants: async (id) => load().participants.filter((p) => p.session_id === id).map(({ token, ...p }) => p),
    listScores: async (id, phase) => load().scores.filter((s) => s.session_id === id && (!phase || s.phase === phase)),
    async listSummaries(id) {
      const db = load();
      const participants = db.participants.filter((p) => p.session_id === id);
      const scores = db.scores.filter((s) => s.session_id === id);
      const { target } = findSession(db, id);
      const adjustments = db.adjustments.filter((a) => a.session_id === id);
      return PILLARS.map((p) => summarize(p.id, buildRows(p.id, participants, scores, adjustments), target));
    },
    async adjustScore(participantId, pillar, value, reason) {
      const db = load();
      const post = scoreOf(db, participantId, pillar, 'post') ?? fail('NILAI_TIDAK_DITEMUKAN');
      const text = reason.trim();
      if ((value !== null && !(value >= 0 && value <= 100)) || text.length < 10 || text.length > 300) fail('ALASAN_TIDAK_VALID');
      db.adjustments.push({ id: db.adjustments.length + 1, session_id: post.session_id, participant_id: participantId, pillar, value, reason: text, actor: 'demo', created_at: new Date().toISOString() });
      save(db);
    },
    async deleteSession(id) {
      const db = load();
      if (findSession(db, id).phase !== 'selesai') fail('SESI_TIDAK_DITEMUKAN');
      db.sessions = db.sessions.filter((s) => s.id !== id);
      for (const table of ['participants', 'scores', 'logs', 'adjustments']) db[table] = db[table].filter((r) => r.session_id !== id);
      save(db);
    },
    listAdjustments: async (id) => load().adjustments.filter((a) => a.session_id === id),
    async getQuestionStats(id) {
      const db = load();
      const s = findSession(db, id);
      const stats = new Map();
      for (const row of db.scores) {
        if (row.session_id !== id || row.phase === 'live') continue;
        const kind = row.phase === 'post' ? (s.evaluation === 'live' ? 'live' : 'test') : testKind(row.phase, s.evaluation);
        for (const q of getQuestions(isMix(s.pillar) ? s.pillar : row.pillar, kind)) {
          if (pillarOf(q.id) !== row.pillar) continue;
          const key = `${row.phase}:${q.id}`;
          if (!stats.has(key)) stats.set(key, { phase: row.phase, question_id: q.id, n: 0, n_correct: 0 });
          const entry = stats.get(key);
          entry.n += 1;
          if (row.answers[q.id] === keyOf(s, q.id)?.correct && row.answers[q.id] !== undefined) entry.n_correct += 1;
        }
      }
      return [...stats.values()];
    },
    getKey: async (sessionId, questionId) => keyOf(findSession(load(), sessionId), questionId),
    getSessionQuestions: async (id) => textOf(findSession(load(), id).bank),
    getQuestionsFor: async (token) => textOf(identify(load(), token).session.bank),
    listBank: async () => load().bank.sort((a, b) => a.position - b.position),
    async saveQuestion({ id, ...input }) {
      const db = load();
      const question = db.bank.find((q) => q.id === id) ?? fail('SOAL_TIDAK_VALID');
      Object.assign(question, cleanQuestion(input), { updated_by: 'demo', updated_at: new Date().toISOString() });
      save(db);
    },
    async addQuestion({ pillar, kind, ...input }) {
      const db = load();
      const own = db.bank.filter((q) => q.pillar === pillar && q.kind === kind);
      if (!own.length) fail('SOAL_TIDAK_VALID');
      if (own.length >= 30) fail('SOAL_PENUH');
      const id = `${pillar}-${kind[0]}${Math.max(...own.map((q) => Number(q.id.match(/\d+$/)[0]))) + 1}`;
      db.bank.push({ id, pillar, kind, position: own.length, ...cleanQuestion(input), updated_by: 'demo', updated_at: new Date().toISOString() });
      save(db);
      return id;
    },
    async deleteQuestion(id) {
      const db = load();
      const gone = db.bank.find((q) => q.id === id) ?? fail('SOAL_TIDAK_VALID');
      const own = db.bank.filter((q) => q.pillar === gone.pillar && q.kind === gone.kind);
      if (own.length <= 5) fail('SOAL_MINIMAL');
      for (const q of own) if (q.position > gone.position) q.position -= 1;
      db.bank = db.bank.filter((q) => q !== gone);
      save(db);
    },
    async addLog(id, mode, status, detail) {
      const db = load();
      db.logs.unshift({ id: uid(), session_id: id, mode, status, detail: detail.slice(0, 500), created_at: new Date().toISOString() });
      save(db);
    },
    listLogs: async (id) => load().logs.filter((l) => l.session_id === id).slice(0, 20),

    async join(pin, nickname, segment, avatar = 'kucing') {
      const db = load();
      const s = db.sessions.find((x) => x.pin === pin && x.phase !== 'selesai') ?? fail('PIN_TIDAK_VALID');
      const name = nickname.trim().replace(/\s+/g, ' ');
      if (name.length < 2 || name.length > 24) fail('INPUT_TIDAK_VALID');
      if (db.participants.some((p) => p.session_id === s.id && p.nickname.toLowerCase() === name.toLowerCase())) fail('NAMA_DIPAKAI');
      const p = newParticipant(db, s, name, segment, avatar);
      save(db);
      return { token: p.token, participant_id: p.id, nickname: name, avatar, segment, pin: s.pin, title: s.title };
    },

    async getState(token) {
      const db = load();
      const { me, session: s } = identify(db, token);
      const live = s.phase === 'live';
      const shown = live && ['reveal', 'leaderboard'].includes(s.question_state);
      const question = live ? getQuestions(s.pillar, 'live')[s.question_index] : null;
      const answer = question && scoreOf(db, me.id, pillarOf(question.id), 'live')?.answers[question.id];
      const scores = {};
      for (const x of db.scores) {
        if (x.participant_id !== me.id || (['live', 'post'].includes(x.phase) && live && s.question_state === 'open')) continue;
        scores[`${x.pillar}:${x.phase}`] = { raw: x.raw_score, max: x.max_score, normalized: normalize(x.raw_score, x.max_score), best_streak: x.best_streak };
      }
      let rows = [];
      if (shown || (s.evaluation === 'live' && ['remedial', 'selesai'].includes(s.phase))) {
        const pillars = topicPillars(s.pillar);
        rows = buildBoard(db.scores.filter((x) => x.session_id === s.id && x.phase === 'live' && pillars.includes(x.pillar)), db.participants, question?.id);
      }
      const mine = rows.find((r) => r.id === me.id);
      const ahead = mine && rows[mine.rank - 2];
      const { title, pin, phase, pillar, question_index, question_state, question_started_at, time_limit_s, evaluation, target } = s;
      return {
        server_now: new Date().toISOString(),
        session: { title, pin, phase, pillar, evaluation, target, question_index, question_state, question_started_at, time_limit_s },
        materials: s.materials,
        me: { nickname: me.nickname, avatar: me.avatar, segment: me.segment, scores, live_choice: answer?.choice ?? null, live_result: shown ? answer ?? null : null },
        reveal: shown ? { correct: keyOf(s, question.id).correct, explanation: keyOf(s, question.id).explanation } : null,
        leaderboard: rows.length && s.question_state !== 'reveal' ? rows.slice(0, 10).map(({ id, gained, ...r }) => ({ ...r, me: id === me.id })) : null,
        standing: mine ? { rank: mine.rank, points: mine.points, best_streak: mine.best_streak, ahead: ahead ? { nickname: ahead.nickname, gap: ahead.points - mine.points } : null } : null,
        remedial: s.phase === 'remedial' ? remedialPillars(db, me, s) : null,
      };
    },

    async submitTest(token, topic, phase, answers) {
      const db = load();
      const { me, session: s } = identify(db, token);
      const { results, review } = recordTest(db, me, s, topic, phase, answers);
      save(db);
      return { results, review: phase === 'pre' ? null : review };
    },

    async submitLive(token, questionId, choice) {
      const db = load();
      const { me, session: s } = identify(db, token);
      recordLive(db, me, s, questionId, choice);
      save(db);
      return { accepted: true };
    },

    // --- pemain simulasi, hanya di mode demo
    async addBots(id, count) {
      const db = load();
      const s = findSession(db, id);
      const from = db.participants.filter((p) => p.session_id === id && p.bot).length;
      for (let i = from + 1; i <= from + count; i++) {
        newParticipant(db, s, `Simulasi ${i}`, ['UMKM', 'Umum', 'Pelajar/Mahasiswa'][i % 3], AVATARS[i % AVATARS.length].id).bot = true;
      }
      save(db);
    },
    /** Sebagian pemain simulasi menjawab setiap kali dipanggil, seperti orang sungguhan. */
    async playBots(id) {
      const db = load();
      const s = findSession(db, id);
      const bots = db.participants.filter((p) => p.session_id === id && p.bot);
      const guess = (questionId, skill) => (Math.random() < skill ? keyOf(s, questionId).correct : Math.floor(Math.random() * 4));
      let changed = false;
      if (['pre', 'post', 'remedial'].includes(s.phase)) {
        const done = new Set(db.scores.filter((x) => inTopic(s)(x) && x.phase === s.phase).map((x) => x.participant_id));
        for (const bot of bots) {
          if (done.has(bot.id) || Math.random() > 0.35) continue;
          if (s.phase === 'remedial' && !remedialPillars(db, bot, s).length) continue;
          recordTest(db, bot, s, s.pillar, s.phase, Object.fromEntries(getQuestions(s.pillar, testKind(s.phase, s.evaluation)).map((q) => [q.id, guess(q.id, s.phase === 'pre' ? 0.35 : 0.75)])));
          changed = true;
        }
      } else if (s.phase === 'live' && s.question_state === 'open') {
        const elapsed = Date.now() - new Date(s.question_started_at).getTime();
        if (elapsed < 800 || elapsed > s.time_limit_s * 1000) return;
        const { id: questionId } = getQuestions(s.pillar, 'live')[s.question_index];
        const done = new Set(db.scores.filter((x) => x.session_id === id && x.phase === 'live' && x.answers[questionId]).map((x) => x.participant_id));
        for (const bot of bots) {
          if (done.has(bot.id) || Math.random() > 0.22) continue;
          recordLive(db, bot, s, questionId, guess(questionId, 0.6));
          changed = true;
        }
      }
      if (changed) save(db);
    },

    /** Sesi berisi nilai rekaan untuk melihat tampilan laporan. Hanya ada di mode demo. */
    async seedExample() {
      const db = load();
      const session = newSession(db, 'DATA CONTOH: Edukasi UMKM');
      Object.assign(session, { phase: 'selesai', pillar: 'siapik', ended_at: new Date().toISOString() });
      const segments = ['UMKM', 'UMKM', 'Umum', 'Pelajar/Mahasiswa'];
      for (let i = 0; i < 12; i++) {
        const p = { id: uid(), session_id: session.id, token: uid(), nickname: `Contoh ${String(i + 1).padStart(2, '0')}`, avatar: AVATARS[i].id, segment: segments[i % 4], joined_at: new Date().toISOString() };
        db.participants.push(p);
        PILLARS.forEach(({ id: pillar, weight }, j) => {
          const pre = (i * 3 + j) % 4;
          const post = Math.min(5, pre + 1 + ((i + j) % 3));
          const base = { session_id: session.id, participant_id: p.id, pillar, answers: {} };
          db.scores.push({ ...base, phase: 'pre', raw_score: pre * weight, max_score: testMax(pillar), best_streak: 0 });
          if (i === 11) return;
          db.scores.push({ ...base, phase: 'post', raw_score: post * weight, max_score: testMax(pillar), best_streak: 0 });
          if (post < 4) db.scores.push({ ...base, phase: 'remedial', raw_score: Math.min(5, post + 1 + (i % 2)) * weight, max_score: testMax(pillar), best_streak: 0 });
          db.scores.push({ ...base, phase: 'live', raw_score: 1400 + ((i * 397 + j * 211) % 3900), max_score: liveMax(pillar, pillar), best_streak: 1 + ((i + j) % 5) });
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
