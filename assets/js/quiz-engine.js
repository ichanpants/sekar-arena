// SEKAR Arena: aturan skor (fungsi murni) dan komponen tampilan soal.
// Rumus di bagian pertama harus sama dengan supabase/schema.sql.

import { avatarSvg } from './avatars.js?v=b1a3d8f8';
import { esc } from './session-gate.js?v=b1a3d8f8';
import { LIVE, getQuestions, pillarOf } from './data-modules.js?v=b1a3d8f8';

export const START_DELAY_MS = 3000; // jeda "bersiap" agar semua ponsel sempat menerima soal
export const GRACE_MS = 1500;       // toleransi jaringan setelah waktu habis

/** Soal terakhir bernilai ganda supaya peringkat masih bisa berubah sampai akhir. */
export const isDouble = (topic, index) => index === getQuestions(topic, 'live').length - 1;

/** Poin live tertinggi yang bisa diraih untuk satu pilar pada topik ini. */
export const liveMax = (topic, pillar) => getQuestions(topic, 'live').reduce((sum, q, i) =>
  (pillarOf(q.id) === pillar ? sum + (1000 + 100 * Math.min(i, 4)) * (isDouble(topic, i) ? 2 : 1) : sum), 0);

/** Poin satu jawaban: 500-1000 menurut kecepatan, bonus streak hingga 400, lalu pengali. */
export function livePoints({ correct, elapsedMs, limitMs, streak, double = false }) {
  if (!correct) return 0;
  const t = Math.min(Math.max(elapsedMs, 0), limitMs) / limitMs;
  return (Math.round(1000 * (1 - t * 0.5)) + 100 * Math.min(Math.max(streak - 1, 0), 4)) * (double ? 2 : 1);
}

/** Streak berlanjut hanya bila soal tepat sebelumnya juga dijawab benar. */
export function nextStreak(previous, correct) {
  if (!correct) return 0;
  return previous?.correct ? previous.streak + 1 : 1;
}

/** Menilai pre/post-test. `answers` = { idSoal: indeksPilihan }. Hasil dipisah per pilar. */
export function gradeTest(questions, keys, answers, weightOf) {
  const review = questions.map(({ id }) => ({
    id,
    choice: answers[id] ?? null,
    correct: keys[id].correct,
    ok: answers[id] === keys[id].correct,
    explanation: keys[id].explanation,
  }));
  const results = [...new Set(questions.map((q) => pillarOf(q.id)))].map((pillar) => {
    const own = review.filter((r) => pillarOf(r.id) === pillar);
    return { pillar, raw: own.filter((r) => r.ok).length * weightOf(pillar), max: own.length * weightOf(pillar) };
  });
  return { results, review };
}

/**
 * Papan skor kuis live. Poin satu peserta dijumlah dari semua barisnya (sesi gabungan
 * punya satu baris per pilar). `move` = jumlah peringkat naik (+) atau turun (-).
 */
export function buildBoard(scores, people, questionId) {
  const byPerson = new Map();
  for (const s of scores) {
    const row = byPerson.get(s.participant_id) ?? { id: s.participant_id, points: 0, gained: 0, best_streak: 0 };
    row.points += s.raw_score;
    row.gained += s.answers[questionId]?.points ?? 0;
    row.best_streak = Math.max(row.best_streak, s.best_streak);
    byPerson.set(s.participant_id, row);
  }
  const names = new Map(people.map((p) => [p.id, p]));
  const rows = [...byPerson.values()].map((r) => ({ ...r, nickname: names.get(r.id)?.nickname ?? 'Peserta', avatar: names.get(r.id)?.avatar }));
  const order = (points) => (a, b) => points(b) - points(a) || (a.nickname < b.nickname ? -1 : 1);
  const before = new Map([...rows].sort(order((r) => r.points - r.gained)).map((r, i) => [r.id, i + 1]));
  return rows.sort(order((r) => r.points)).map((r, i) => ({ ...r, rank: i + 1, move: before.get(r.id) - (i + 1) }));
}

// ---------------------------------------------------------------- tampilan

const LETTERS = ['A', 'B', 'C', 'D'];

// Simbol jawaban live: kawung, daun, ombak, bintang. Sama di layar besar dan di ponsel.
const SYMBOLS = [
  '<g transform="rotate(45 12 12)"><ellipse cx="12" cy="5.5" rx="3.2" ry="5"/><ellipse cx="12" cy="18.5" rx="3.2" ry="5"/><ellipse cx="5.5" cy="12" rx="5" ry="3.2"/><ellipse cx="18.5" cy="12" rx="5" ry="3.2"/></g>',
  '<path d="M3 21C2 9 9 2 22 2c0 13-6 20-15 18.500L15 10 4.5 21z"/>',
  '<path d="M2 7.5q5-5.5 10 0t10 0M2 16.500q5-5.5 10 0t10 0" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>',
  '<path d="m12 1 3.3 7.2 7.7.9-5.7 5.3 1.5 7.700L12 18.300l-6.8 3.8 1.5-7.700L1 9.100l7.7-.9z"/>',
];

/** Acak urutan pilihan secara stabil per peserta dan soal. Indeks asli tetap dikirim. */
export function shuffledOrder(length, seedText) {
  let h = 2166136261;
  for (const c of seedText) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const order = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 1540483477) >>> 0;
    const j = h % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * Tombol pilihan jawaban. `picked` dan `correct` memakai indeks asli.
 * live: ubin besar bersimbol. counts: jumlah pemilih tiap pilihan (layar host).
 */
export function renderOptions(container, question, { order, picked = null, correct = null, disabled = false, live = false, counts = null, onPick }) {
  const seq = order ?? question.options.map((_, i) => i);
  container.replaceChildren(...seq.map((original, position) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = live ? 'option option-live' : 'option';
    button.disabled = disabled;
    button.setAttribute('aria-pressed', String(picked === original));
    if (correct !== null && original === correct) button.classList.add('is-correct');
    if (correct !== null && original === picked && picked !== correct) button.classList.add('is-wrong');
    if (live && correct !== null && original !== correct) button.classList.add('is-dim');
    const letter = document.createElement('span');
    letter.className = 'option-letter';
    if (live) letter.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${SYMBOLS[position]}</svg>`;
    else letter.textContent = LETTERS[position];
    const text = document.createElement('span');
    text.textContent = question.options[original];
    button.append(letter, text);
    if (correct !== null && (original === correct || original === picked)) {
      const mark = document.createElement('span');
      mark.className = 'option-mark';
      mark.textContent = original === correct ? 'Benar' : 'Jawaban Anda';
      button.append(mark);
    }
    if (counts) {
      const count = document.createElement('strong');
      count.className = 'option-count';
      count.textContent = counts[original];
      button.append(count);
      button.style.setProperty('--share', counts[original] / Math.max(1, ...counts));
      button.classList.add('has-count');
    }
    if (onPick) button.addEventListener('click', () => onPick(original));
    return button;
  }));
}

/**
 * Hitung mundur satu soal. `now` mengembalikan waktu server (ms).
 * onTick({ phase: 'ready'|'run'|'over', secondsLeft, fraction })
 */
export function startTimer({ startedAt, limitS = LIVE.timeLimit, now, onTick }) {
  const start = new Date(startedAt).getTime();
  let handle;
  const tick = () => {
    const t = now() - start;
    if (t < 0) onTick({ phase: 'ready', secondsLeft: Math.ceil(-t / 1000), fraction: 1 });
    else if (t < limitS * 1000) onTick({ phase: 'run', secondsLeft: Math.ceil(limitS - t / 1000), fraction: 1 - t / (limitS * 1000) });
    else {
      clearInterval(handle);
      onTick({ phase: 'over', secondsLeft: 0, fraction: 0 });
    }
  };
  handle = setInterval(tick, 100);
  tick();
  return () => clearInterval(handle);
}

/** Panah naik/turun peringkat. */
export const moveLabel = (move) => (!move ? '' : `<span class="move ${move > 0 ? 'move-up' : ''}">${move > 0 ? '▲ naik' : '▼ turun'} ${Math.abs(move)}</span>`);

/** Podium lima besar. Dibuka bertahap dari peringkat 5 ke peringkat 1, `at` dalam detik. */
export const PODIUM_REVEALS = [4.4, 3, 1.9, 0.9, 0];
export function podiumHtml(rows, { compact = false } = {}) {
  const heights = compact ? [6.5, 5, 3.8, 2.6, 2] : [10, 7.5, 5.5, 3.8, 2.8];
  const place = (i) => {
    const r = rows[i];
    if (!r) return '<div></div>';
    const vars = `--h:${heights[i]}rem;--at:${PODIUM_REVEALS[i]}s`;
    const size = compact ? (i ? 40 : 52) : [104, 84, 76, 60, 60][i];
    return `<div class="podium-${i + 1}" style="${vars}"><div class="podium-person">${i === 0 ? '<span class="podium-crown" aria-hidden="true"></span>' : ''}${avatarSvg(r.avatar, size)}<p class="podium-name">${esc(r.nickname)}</p><p class="num podium-points">${r.points.toLocaleString('id-ID')}</p></div><div class="podium-block"><span class="sr-only">Peringkat </span>${r.rank}</div></div>`;
  };
  const petals = Array.from({ length: 28 }, (_, i) => `<i class="petal" style="--x:${(i * 37) % 100}%;--dx:${(i % 5) * 1.5 - 3}rem;--d:${3 + (i % 4) * 0.6}s;--fall:${PODIUM_REVEALS[0] + (i % 7) * 0.3}s;--c:${['#4f90cc', '#f2b61f', '#8b2635', '#0a4f8a'][i % 4]}"></i>`).join('');
  return `<div class="podium ${compact ? 'podium-compact' : ''}">${[3, 1, 0, 2, 4].map(place).join('')}${petals}</div>`;
}

// ---------------------------------------------------------------- suara

/** Efek suara pendek dari Web Audio, tanpa berkas. Hanya dipakai di layar host. */
export function createSound() {
  let context;
  const note = (frequency, at, length, { type = 'triangle', volume = 0.12 } = {}) => {
    const start = context.currentTime + at;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + length);
  };
  const tunes = {
    join: [[660, 0, 0.12]],
    ready: [[392, 0, 0.15], [392, 1, 0.15], [392, 2, 0.15]],
    tick: [[880, 0, 0.06]],
    over: [[196, 0, 0.7]],
    reveal: [[523, 0, 0.18], [659, 0.12, 0.18], [784, 0.24, 0.35]],
  };
  /** Satu "jeng": akor tebal seperti pukulan orkestra, ditambah dentum bas. */
  const stab = (chord, at, length, volume) => {
    const start = context.currentTime + at;
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3800, start);
    filter.frequency.exponentialRampToValueAtTime(700, start + length);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    filter.connect(gain).connect(context.destination);
    for (const frequency of chord) {
      for (const detune of [-7, 7]) {
        const oscillator = context.createOscillator();
        oscillator.type = 'sawtooth';
        oscillator.frequency.value = frequency;
        oscillator.detune.value = detune;
        oscillator.connect(filter);
        oscillator.start(start);
        oscillator.stop(start + length);
      }
    }
    note(chord[0] / 2, at, Math.min(length, 0.6), { type: 'sine', volume: 0.3 });
  };
  /** "Jeng-jeng" untuk tiap peringkat yang muncul, genderang, lalu fanfare untuk juara 1. */
  const podium = () => {
    const chords = [[131, 156, 196, 262], [147, 175, 220, 294], [156, 196, 233, 311], [196, 247, 294, 392]];
    chords.forEach((chord, i) => {
      const at = PODIUM_REVEALS[4 - i];
      stab(chord, at, 0.14, 0.05 + i * 0.008);
      stab(chord, at + 0.17, 0.6, 0.06 + i * 0.008);
    });
    const [first, second] = PODIUM_REVEALS;
    for (let t = second + 0.55; t < first - 0.05; t += 0.055) {
      note(92 + Math.random() * 14, t, 0.09, { volume: 0.04 + 0.12 * ((t - second) / (first - second)) });
    }
    const win = [131, 165, 196, 262, 330];
    stab(win, first, 0.14, 0.08);
    stab(win, first + 0.17, 0.14, 0.08);
    stab(win, first + 0.36, 1.9, 0.09);
    [523, 659, 784, 1047, 1319].forEach((f, i) => note(f, first + 0.4 + i * 0.11, i === 4 ? 1.3 : 0.22, { volume: 0.11 }));
  };
  return {
    enabled: true,
    play(name) {
      if (!this.enabled) return;
      try {
        context ??= new AudioContext();
        context.resume();
        if (name === 'podium') podium();
        else for (const [frequency, at, length] of tunes[name]) note(frequency, at, length);
      } catch { /* peramban tanpa Web Audio tetap bisa memakai kuis */ }
    },
  };
}

/**
 * Dua lagu pendek gubahan sendiri yang dimainkan langsung oleh Web Audio, jadi tidak ada
 * rekaman atau hak cipta pihak lain. `lobby` santai (marimba, bass, shaker), `quiz` lebih
 * cepat dan riang (ditambah dram, bass berlari, dan tepukan).
 * Nada MIDI per not seperdelapan, 0 = diam. Bass satu nada per dua ketukan.
 */
export const TRACKS = {
  lobby: {
    bpm: 112, swing: 0.16,
    melody: [
      72, 0, 76, 79, 0, 76, 81, 79, 0, 76, 0, 74, 72, 0, 0, 67,
      69, 0, 72, 74, 0, 72, 76, 74, 0, 72, 0, 69, 67, 0, 0, 0,
      72, 0, 76, 79, 0, 81, 84, 0, 83, 81, 79, 0, 76, 0, 78, 79,
      81, 79, 0, 76, 74, 0, 71, 74, 72, 0, 67, 0, 72, 0, 84, 0,
    ],
    bass: [48, 43, 48, 43, 45, 52, 43, 50, 48, 43, 52, 48, 50, 43, 48, 43],
  },
  quiz: {
    bpm: 144, swing: 0, beat: true,
    melody: [
      74, 78, 81, 0, 78, 81, 86, 0, 83, 0, 81, 78, 76, 0, 78, 0,
      79, 83, 86, 0, 83, 79, 83, 0, 81, 0, 78, 76, 73, 0, 76, 0,
      74, 78, 81, 0, 86, 0, 85, 83, 81, 83, 81, 0, 78, 0, 74, 0,
      76, 79, 83, 0, 81, 79, 76, 73, 74, 0, 81, 0, 86, 0, 0, 0,
    ],
    bass: [50, 50, 47, 45, 43, 43, 45, 45, 50, 50, 47, 47, 40, 45, 50, 45],
  },
};
export function createMusic() {
  let context;
  let master;
  let timer;
  let track;
  let step = 0;
  let nextAt = 0;
  const hertz = (midi) => 440 * 2 ** ((midi - 69) / 12);
  const hit = (frequency, at, length, volume, type) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    oscillator.connect(gain).connect(master);
    oscillator.start(at);
    oscillator.stop(at + length);
  };
  let noise;
  const shake = (at, volume) => {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = noise;
    filter.type = 'highpass';
    filter.frequency.value = 6000;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    source.connect(filter).connect(gain).connect(master);
    source.start(at);
  };
  const kick = (at) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.setValueAtTime(140, at);
    oscillator.frequency.exponentialRampToValueAtTime(45, at + 0.12);
    gain.gain.setValueAtTime(0.32, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
    oscillator.connect(gain).connect(master);
    oscillator.start(at);
    oscillator.stop(at + 0.18);
  };
  const schedule = () => {
    const { melody, bass, bpm, swing, beat } = track;
    const STEP = 60 / bpm / 2;
    // Tab yang lama di latar belakang melanjutkan dari sekarang, bukan mengejar nada lama.
    if (nextAt < context.currentTime) nextAt = context.currentTime + 0.05;
    while (nextAt < context.currentTime + 0.4) {
      const i = step % melody.length;
      const at = nextAt + (i % 2 ? STEP * swing : 0); // sedikit ayunan agar terasa jenaka
      if (melody[i]) {
        hit(hertz(melody[i]), at, 0.38, 0.16, 'sine');
        hit(hertz(melody[i]) * 4, at, 0.07, 0.035, 'sine');
      }
      const low = bass[Math.floor(i / 4)];
      if (beat) {
        hit(hertz(low + (i % 2 ? 12 : 0)), at, 0.17, 0.13, 'triangle');
        if (i % 2 === 0) kick(at);
        if (i % 4 === 2) { shake(at, 0.16); shake(at + 0.012, 0.12); } // tepukan
        shake(at, i % 2 ? 0.055 : 0.02);
      } else {
        if (i % 4 === 0) hit(hertz(low), at, 0.42, 0.15, 'triangle');
        if (i % 4 === 2) hit(hertz(low + 12), at, 0.12, 0.05, 'triangle');
        shake(at, i % 2 ? 0.03 : 0.014);
      }
      step++;
      nextAt += STEP;
    }
  };
  return {
    enabled: true,
    /** Aman dipanggil berulang. Lagu yang sama terus berjalan, hanya volumenya yang mengikuti. */
    start(name = 'lobby', volume = 0.7) {
      try {
        if (!context) {
          context = new AudioContext();
          master = context.createGain();
          master.connect(context.destination);
          noise = context.createBuffer(1, context.sampleRate * 0.06, context.sampleRate);
          const data = noise.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        }
        context.resume();
        master.gain.cancelScheduledValues(context.currentTime);
        master.gain.setTargetAtTime(volume, context.currentTime, 0.12);
        if (timer && track === TRACKS[name]) return;
        clearInterval(timer);
        track = TRACKS[name];
        step = 0;
        nextAt = context.currentTime + 0.1;
        timer = setInterval(schedule, 120);
      } catch { /* peramban tanpa Web Audio berjalan tanpa musik */ }
    },
    stop() {
      if (!timer) return;
      clearInterval(timer);
      timer = undefined;
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setTargetAtTime(0, context.currentTime, 0.12);
    },
  };
}
