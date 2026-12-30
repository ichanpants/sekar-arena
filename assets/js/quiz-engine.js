// SEKAR Arena: aturan skor (fungsi murni) dan komponen tampilan soal.
// Rumus di bagian pertama harus sama dengan supabase/schema.sql.

import { LIVE } from './data-modules.js';

export const START_DELAY_MS = 3000; // jeda "bersiap" agar semua ponsel sempat menerima soal
export const GRACE_MS = 1500;       // toleransi jaringan setelah waktu habis

/** Poin satu jawaban live: 500-1000 menurut kecepatan, plus bonus streak hingga 400. */
export function livePoints({ correct, elapsedMs, limitMs, streak }) {
  if (!correct) return 0;
  const t = Math.min(Math.max(elapsedMs, 0), limitMs) / limitMs;
  return Math.round(1000 * (1 - t * 0.5)) + 100 * Math.min(Math.max(streak - 1, 0), 4);
}

/** Streak berlanjut hanya bila soal tepat sebelumnya juga dijawab benar. */
export function nextStreak(previous, correct) {
  if (!correct) return 0;
  return previous?.correct ? previous.streak + 1 : 1;
}

/** Menilai pre/post-test. `answers` = { idSoal: indeksPilihan }. */
export function gradeTest(questions, keys, answers, weight) {
  const review = questions.map(({ id }) => ({
    id,
    choice: answers[id] ?? null,
    correct: keys[id].correct,
    ok: answers[id] === keys[id].correct,
    explanation: keys[id].explanation,
  }));
  return {
    raw: review.filter((r) => r.ok).length * weight,
    max: questions.length * weight,
    review,
  };
}

export function rankLive(rows) {
  return [...rows].sort((a, b) => b.points - a.points || a.nickname.localeCompare(b.nickname));
}

// ---------------------------------------------------------------- tampilan

const LETTERS = ['A', 'B', 'C', 'D'];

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

/** Tombol pilihan jawaban. `state`: { picked, correct } dalam indeks asli. */
export function renderOptions(container, question, { order, picked = null, correct = null, disabled = false, onPick }) {
  const seq = order ?? question.options.map((_, i) => i);
  container.replaceChildren(...seq.map((original, position) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'option';
    button.disabled = disabled;
    button.setAttribute('aria-pressed', String(picked === original));
    if (correct !== null && original === correct) button.classList.add('is-correct');
    if (correct !== null && original === picked && picked !== correct) button.classList.add('is-wrong');
    const letter = document.createElement('span');
    letter.className = 'option-letter';
    letter.textContent = LETTERS[position];
    const text = document.createElement('span');
    text.textContent = question.options[original];
    button.append(letter, text);
    if (correct !== null && (original === correct || original === picked)) {
      const mark = document.createElement('span');
      mark.className = 'option-mark';
      mark.textContent = original === correct ? 'Benar' : 'Jawaban Anda';
      button.append(mark);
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
