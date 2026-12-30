// SEKAR Arena: rekap per pilar, CSV, manifest, dan grafik.
// Tiap pilar selalu dihitung dan diekspor terpisah. Tidak ada skor gabungan.

import { APP, EVALUATIONS, PILLARS, findQuestion, getPillar, pillarOf } from './data-modules.js?v=b1a3d8f8';

const round = (n, d = 1) => (n === null || n === undefined || Number.isNaN(n) ? null : Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d);
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

export const normalize = (raw, max) => round((raw * 100) / max);
/** Konversi linear 0-100 ke skala 1-5: 0 menjadi 1, 50 menjadi 3, 100 menjadi 5. */
export const toScale = (n) => (n === null || n === undefined ? null : round(1 + Number(n) / 25));
/** Skala selalu ditulis dengan satu angka di belakang koma, misalnya 4,0. */
export const formatScale = (n) => (n === null || n === undefined ? '–' : Number(n).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
export const formatNumber = (n, digits = 1) =>
  n === null || n === undefined ? '–' : Number(n).toLocaleString('id-ID', { maximumFractionDigits: digits });
export const formatGain = (n) => (n === null || n === undefined ? '–' : (n > 0 ? '+' : n < 0 ? '−' : '') + formatNumber(Math.abs(n)));

/** Satu baris per peserta untuk satu pilar. */
export function buildRows(pillarId, participants, scores, adjustments = []) {
  // Penyesuaian terbaru yang berlaku. Urutan masukan: lama ke baru.
  const adjusted = new Map(adjustments.filter((a) => a.pillar === pillarId).map((a) => [a.participant_id, a]));
  const byParticipant = new Map();
  for (const s of scores) {
    if (s.pillar !== pillarId) continue;
    if (!byParticipant.has(s.participant_id)) byParticipant.set(s.participant_id, {});
    byParticipant.get(s.participant_id)[s.phase] = s;
  }
  return participants.filter((p) => byParticipant.has(p.id)).map((p) => {
    const { pre, post, live, remedial } = byParticipant.get(p.id);
    const norm = (s) => (s ? normalize(s.raw_score, s.max_score) : null);
    const [preN, postN, againN] = [norm(pre), norm(post), norm(remedial)];
    const final = postN === null ? againN : Math.max(postN, againN ?? 0);
    const change = adjusted.get(p.id);
    const value = change && change.value !== null ? Number(change.value) : null;
    return {
      id: p.id,
      nickname: p.nickname,
      segment: p.segment,
      preMax: pre?.max_score ?? null,
      postMax: post?.max_score ?? null,
      liveMax: live?.max_score ?? null,
      preRaw: pre?.raw_score ?? null,
      pre: preN,
      postRaw: post?.raw_score ?? null,
      post: postN,
      gain: preN === null || postN === null ? null : round(postN - preN),
      remedial: againN,
      // Nilai akhir = tertinggi antara post dan remedial. Nilai post awal tidak pernah ditimpa.
      final,
      // Penyesuaian admin tidak mengubah nilai tes. Keduanya selalu ikut dilaporkan.
      adjusted: value,
      reason: value === null ? null : change.reason,
      reported: value ?? final,
      livePoints: live?.raw_score ?? null,
      live: norm(live),
      bestStreak: live?.best_streak ?? null,
    };
  });
}

/** Skala nilai mentah yang dipakai sesi ini (sesi gabungan memakai lebih sedikit soal per pilar). */
export const scaleOf = (rows) => ({
  pre: rows.find((r) => r.preMax)?.preMax ?? null,
  post: rows.find((r) => r.postMax)?.postMax ?? null,
  live: rows.find((r) => r.liveMax)?.liveMax ?? null,
});

/** Satu angka bila pre dan post sama skalanya, atau keduanya bila jumlah soalnya berbeda. */
export const rawScale = ({ pre, post }) => (pre && post && pre !== post ? `pre ${pre}, post ${post}` : post ?? pre);

/** Rekap satu pilar. Rumusnya sama dengan trigger refresh_pillar_summary di schema.sql. */
export function summarize(pillarId, rows, target) {
  const pick = (key, list = rows) => list.map((r) => r[key]).filter((v) => v !== null);
  const paired = rows.filter((r) => r.gain !== null);
  const pairedPre = mean(pick('pre', paired));
  const gain = mean(paired.map((r) => r.post - r.pre));
  return {
    pillar: pillarId,
    n_pre: pick('pre').length,
    n_post: pick('post').length,
    n_paired: paired.length,
    n_live: pick('live').length,
    avg_pre: round(mean(pick('pre'))),
    avg_post: round(mean(pick('post'))),
    avg_gain: round(gain),
    n_gain: gain === null || pairedPre >= 100 ? null : round(gain / (100 - pairedPre), 2),
    avg_live: round(mean(pick('live'))),
    n_remedial: pick('remedial').length,
    avg_final: round(mean(pick('final'))),
    n_passed: pick('final').filter((v) => v >= target).length,
    n_adjusted: pick('adjusted').length,
    avg_reported: round(mean(pick('reported'))),
    n_passed_reported: pick('reported').filter((v) => v >= target).length,
  };
}

// ---------------------------------------------------------------- CSV

const COLUMNS = [
  ['No', (r, i) => i + 1],
  ['Nama', (r) => r.nickname],
  ['Segmen', (r) => r.segment],
  ['Pre-test (mentah)', (r) => r.preRaw],
  ['Pre-test (0-100)', (r) => r.pre],
  ['Post (mentah)', (r) => r.postRaw],
  ['Post (0-100)', (r) => r.post],
  ['Gain', (r) => r.gain],
  ['Remedial (0-100)', (r) => r.remedial],
  ['Nilai akhir tes (0-100)', (r) => r.final],
  ['Penyesuaian admin (0-100)', (r) => r.adjusted],
  ['Alasan penyesuaian', (r) => r.reason],
  ['Nilai dilaporkan (0-100)', (r) => r.reported],
  ['Nilai dilaporkan (skala 1-5)', (r) => toScale(r.reported)],
  ['Status target', (r, i, target) => (r.reported === null ? null : r.reported >= target ? 'Tercapai' : 'Di bawah target')],
  ['Kuis live (poin)', (r) => r.livePoints],
  ['Kuis live (0-100)', (r) => r.live],
  ['Streak terbaik', (r) => r.bestStreak],
];

export const CSV_FORMATS = {
  semicolon: { delimiter: ';', decimal: ',', label: 'Titik koma (Excel Indonesia)' },
  comma: { delimiter: ',', decimal: '.', label: 'Koma (internasional)' },
};

function csvCell(value, { delimiter, decimal }) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value).replace('.', decimal);
  // Nama diawali = + - @ bisa dijalankan Excel sebagai rumus, jadi dinetralkan.
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /["\r\n]/.test(text) || text.includes(delimiter) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildPillarCsv(pillarId, session, rows, summary, format = CSV_FORMATS.semicolon) {
  const pillar = getPillar(pillarId);
  const line = (cells) => cells.map((c) => csvCell(c, format)).join(format.delimiter);
  const header = [
    [`${APP.name} — ${APP.tagline}`],
    ['Laporan pilar', `${pillar.short} (${pillar.name})`],
    ['Sesi', session.title, 'PIN', `PIN ${session.pin}`],
    ['Skala mentah pre/post', rawScale(scaleOf(rows)), 'Skala poin live', scaleOf(rows).live],
    ['Rata-rata pre', summary.avg_pre, 'Rata-rata post', summary.avg_post, 'Rata-rata gain', summary.avg_gain, 'Peserta berpasangan', summary.n_paired],
    ['Sumber nilai post', EVALUATIONS[session.evaluation], 'Target nilai', session.target, 'Rata-rata nilai akhir tes', summary.avg_final, 'Ikut remedial', summary.n_remedial, 'Mencapai target (tes)', summary.n_passed],
    ['Nilai disesuaikan admin', summary.n_adjusted, 'Rata-rata dilaporkan', summary.avg_reported, 'Skala 1-5', toScale(summary.avg_reported), 'Mencapai target (dilaporkan)', summary.n_passed_reported],
    [],
  ];
  const body = rows.map((r, i) => COLUMNS.map(([, get]) => get(r, i, session.target)));
  return {
    headerLine: header.length + 1,
    text: '\uFEFF' + [...header, COLUMNS.map(([name]) => name), ...body].map(line).join('\r\n') + '\r\n',
  };
}

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'sesi';

const PHASE_LABELS = { pre: 'Pre', post: 'Post', remedial: 'Remedial' };
/** Hasil per soal: persentase benar dan skala 1-5, urut tahap, pilar, lalu nomor soal. */
export function questionRows(stats) {
  const phases = Object.keys(PHASE_LABELS);
  const pillars = PILLARS.map((p) => p.id);
  return stats.map((q) => {
    const percent = round((q.n_correct * 100) / q.n);
    return { phase: q.phase, phaseLabel: PHASE_LABELS[q.phase], id: q.question_id, pillar: pillarOf(q.question_id), text: findQuestion(q.question_id)?.text ?? q.question_id, n: q.n, correct: q.n_correct, percent, scale: toScale((q.n_correct * 100) / q.n) };
  }).sort((a, b) => phases.indexOf(a.phase) - phases.indexOf(b.phase) || pillars.indexOf(a.pillar) - pillars.indexOf(b.pillar) || a.id.localeCompare(b.id, 'id', { numeric: true }));
}

/** CSV + manifest satu pilar. Mengembalikan [{ name, text }]. */
export async function buildPillarPack(pillarId, { session, participants, scores, adjustments = [], questions = [] }, format = CSV_FORMATS.semicolon) {
  const rows = buildRows(pillarId, participants, scores, adjustments);
  const summary = summarize(pillarId, rows, session.target);
  const csv = buildPillarCsv(pillarId, session, rows, summary, format);
  const base = `sekar-arena_${slug(session.title)}_${pillarId}`;
  const perQuestion = questionRows(questions).filter((q) => q.pillar === pillarId);
  const questionCsv = `\uFEFF${[['Tahap', 'Kode soal', 'Soal', 'Peserta', 'Menjawab benar', 'Benar (%)', 'Skala 1-5'],
    ...perQuestion.map((q) => [q.phaseLabel, q.id, q.text, q.n, q.correct, q.percent, q.scale])].map((cells) => cells.map((c) => csvCell(c, format)).join(format.delimiter)).join('\r\n')}\r\n`;
  const manifest = {
    app: APP.name,
    tagline: APP.tagline,
    schema_version: 3,
    generated_at: new Date().toISOString(),
    session: { id: session.id, title: session.title, created_at: session.created_at, evaluation: session.evaluation, target: session.target },
    pillar: { id: pillarId, name: getPillar(pillarId).name },
    scale: { test_raw_max: scaleOf(rows).post ?? scaleOf(rows).pre, pre_raw_max: scaleOf(rows).pre, live_points_max: scaleOf(rows).live, normalized: '0-100' },
    summary,
    file: {
      name: `${base}.csv`,
      encoding: 'utf-8-bom',
      delimiter: format.delimiter,
      decimal: format.decimal,
      header_line: csv.headerLine,
      rows: rows.length,
      columns: COLUMNS.map(([name]) => name),
      sha256: await sha256(csv.text),
    },
    question_file: { name: `${base}_per-soal.csv`, rows: perQuestion.length, sha256: await sha256(questionCsv) },
    scale_1_5: '1 + nilai / 25',
  };
  return [
    { name: `${base}.csv`, text: csv.text },
    { name: `${base}_per-soal.csv`, text: questionCsv },
    { name: `${base}.manifest.json`, text: JSON.stringify(manifest, null, 2) },
  ];
}

export function saveFile(name, content, type = 'application/octet-stream') {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// ---------------------------------------------------------------- grafik

const SVG = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, text) => {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
};

/** Batang pre/post per pilar (0-100) dengan label nilai dan tooltip. */
export function renderPrePostChart(container, summaries) {
  const [W, H, left, top, bottom] = [Math.max(container.clientWidth, 300), 280, 32, 20, 32];
  const plotH = H - top - bottom;
  const band = (W - left) / PILLARS.length;
  const bar = Math.min(28, band / 3);
  const y = (v) => top + plotH * (1 - v / 100);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', height: H, role: 'img', 'aria-label': 'Rata-rata nilai pre-test dan post-test per pilar, skala 0 sampai 100. Angka lengkap ada di tabel rekap.' });

  for (const v of [0, 25, 50, 75, 100]) {
    svg.append(el('line', { x1: left, x2: W, y1: y(v), y2: y(v), class: v ? 'chart-grid' : 'chart-axis' }));
    svg.append(el('text', { x: left - 8, y: y(v) + 4, class: 'chart-tick', 'text-anchor': 'end' }, v));
  }

  const tip = Object.assign(document.createElement('div'), { className: 'chart-tip', hidden: true });
  PILLARS.forEach((p, i) => {
    const s = summaries.find((x) => x.pillar === p.id);
    const cx = left + band * i + band / 2;
    const series = [['pre', s?.avg_pre, cx - bar - 1], ['post', s?.avg_post, cx + 1]];
    for (const [name, value, x] of series) {
      if (value === null || value === undefined) continue;
      const h = plotH * (value / 100);
      const r = Math.min(4, h);
      svg.append(el('path', { class: `chart-${name}`, d: `M${x},${y(0)}v${-(h - r)}q0,${-r} ${r},${-r}h${bar - 2 * r}q${r},0 ${r},${r}v${h - r}z` }));
      svg.append(el('text', { x: x + bar / 2, y: y(value) - 6, class: 'chart-value', 'text-anchor': 'middle' }, formatNumber(value, 0)));
    }
    if (!s || (s.avg_pre === null && s.avg_post === null)) {
      svg.append(el('text', { x: cx, y: y(0) - 8, class: 'chart-tick', 'text-anchor': 'middle' }, 'Belum ada'));
    }
    const label = band < 90 && p.short.length > 8 ? `${p.short.slice(0, 7)}.` : p.short;
    svg.append(el('text', { x: cx, y: H - 10, class: 'chart-label', 'text-anchor': 'middle' }, label));

    const hit = el('rect', { x: left + band * i, y: top, width: band, height: plotH, fill: 'transparent' });
    hit.addEventListener('pointerenter', () => {
      const title = Object.assign(document.createElement('strong'), { textContent: p.name });
      const lines = [`Pre ${formatNumber(s?.avg_pre)} (n ${s?.n_pre ?? 0})`, `Post ${formatNumber(s?.avg_post)} (n ${s?.n_post ?? 0})`, `Dilaporkan ${formatNumber(s?.avg_reported)} (skala ${formatScale(toScale(s?.avg_reported))})`, `Gain ${formatGain(s?.avg_gain)} (n ${s?.n_paired ?? 0})`]
        .map((textContent) => Object.assign(document.createElement('div'), { textContent }));
      tip.replaceChildren(title, ...lines);
      tip.hidden = false;
      tip.style.left = `${Math.min(Math.max(cx - 80, 0), W - 170)}px`;
    });
    hit.addEventListener('pointerleave', () => { tip.hidden = true; });
    svg.append(hit);
  });
  container.replaceChildren(svg, tip);
}
