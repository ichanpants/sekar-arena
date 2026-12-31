// SEKAR Arena: panggung kuis. Gelombang, kerumunan karakter, papan skor balapan, podium, konfeti.
// Semua ukuran di theme.css memakai em, jadi panggung membesar mengikuti ukuran huruf .stage.

import { characterSvg } from './avatars.js?v=3be907cc';
import { esc } from './session-gate.js?v=3be907cc';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Satu lapis ombak. Lebarnya dua kali wadah dan polanya berulang, jadi gerakannya tidak terputus. */
const wave = (name, amp, y = 40) => {
  const line = `M0 ${y}q150 ${-amp} 300 0${'t300 0'.repeat(7)}`;
  return `<svg class="wave ${name}" viewBox="0 0 2400 120" preserveAspectRatio="none" aria-hidden="true"><path d="${line}V120H0z"/><path class="foam" d="${line}"/></svg>`;
};

/** Pita garis sejajar khas pengaman uang kertas. */
const ribbon = Array.from({ length: 11 }, (_, i) => `<path d="M-60 ${330 + i * 8}C260 ${110 + i * 19} 600 ${500 - i * 9} 940 ${230 + i * 12}S1380 ${70 + i * 22} 1520 ${190 + i * 7}"/>`).join('');

/** Latar panggung: cahaya, pita, dan ombak belakang. */
export const scenery = () => `<div class="scenery" aria-hidden="true"><svg class="ribbon" viewBox="0 0 1440 600" preserveAspectRatio="none">${ribbon}</svg><div class="sea">${wave('w1', 58)}${wave('w2', 44)}${wave('w3', 34)}</div></div>`;

/** Ombak waktu: bagian emas surut mengikuti --left (1 sampai 0). */
export const tideHtml = () => `<div class="tide"><div class="riders"></div><div class="tide-track">${wave('w2', 40, 34)}</div><div class="tide-fill">${wave('w2', 40, 34)}</div></div>`;

/** Penumpang ombak. Diisi begitu daftar peserta tersedia, misalnya setelah halaman dimuat ulang. */
export function paintRiders(box, people) {
  if (!box.childElementCount) box.innerHTML = pickEvenly(people, 7).map((p, i) => characterSvg(p.avatar, { pose: 'wave', index: i })).join('');
}
const pickEvenly = (list, max) => (list.length <= max ? list : Array.from({ length: max }, (_, i) => list[Math.floor((i * list.length) / max)]));

/** Kerumunan di ruang tunggu. Hanya menambah yang baru supaya yang lama tidak melompat ulang. */
const CROWD = 24;
export function paintCrowd(box, people) {
  const drawn = box.querySelectorAll('figure').length;
  box.insertAdjacentHTML('beforeend', people.slice(drawn, CROWD).map((p, i) => `<figure>${characterSvg(p.avatar, { pose: (drawn + i) % 3 ? 'idle' : 'wave', index: drawn + i })}<figcaption>${esc(p.nickname)}</figcaption></figure>`).join(''));
  box.dataset.size = people.length > 14 ? 's' : people.length > 7 ? 'm' : 'l';
  const more = people.length - CROWD;
  box.parentElement.querySelector('.crowd-more').textContent = more > 0 ? `dan ${more} peserta lainnya` : '';
}
export const crowdHtml = '<div class="shore"><div class="shore-crowd"></div><p class="crowd-more"></p></div>';

/** Papan skor balapan: baris bergeser dari peringkat lama, batang dan angka mengejar poin baru. */
export function raceHtml(rows, first) {
  const top = Math.max(1, rows[0].points);
  return `<ol class="race">${rows.map((r) => {
    const before = first ? r.rank : Math.min(r.rank + r.move, rows.length + 1);
    const move = first || !r.move ? '' : `<span class="race-move ${r.move > 0 ? 'is-up' : ''}">${r.move > 0 ? '▲' : '▼'}<span class="sr-only">${r.move > 0 ? 'naik' : 'turun'}</span> ${Math.abs(r.move)}</span>`;
    return `<li style="--from:${before - r.rank};--w0:${Math.max(0, (r.points - r.gained) / top)};--w1:${r.points / top}"><b class="race-rank">${r.rank}</b><div class="race-lane"><i class="race-bar"></i>${characterSvg(r.avatar, { pose: r.rank === 1 ? 'cheer' : 'idle', index: r.rank })}<span class="race-name">${esc(r.nickname)}</span>${move}${r.best_streak > 1 ? `<span class="race-streak">${r.best_streak} beruntun</span>` : ''}<strong class="race-points" data-from="${r.points - r.gained}" data-to="${r.points}">${(r.points - r.gained).toLocaleString('id-ID')}</strong></div></li>`;
  }).join('')}</ol>`;
}

/** Angka di dalam `root` berlari dari data-from ke data-to. */
export function countUp(root, delay = 900, length = 900) {
  const cells = [...root.querySelectorAll('[data-to]')];
  const show = (part) => { for (const c of cells) c.textContent = Math.round(+c.dataset.from + (c.dataset.to - c.dataset.from) * part).toLocaleString('id-ID'); };
  if (calm()) return show(1);
  const start = performance.now() + delay;
  const frame = (t) => {
    const part = Math.min(1, Math.max(0, (t - start) / length));
    show(1 - (1 - part) ** 3);
    if (part < 1 && root.isConnected) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Podium lima besar. Dibuka bertahap dari peringkat 5 ke peringkat 1, `at` dalam detik. */
export const PODIUM_REVEALS = [4.4, 3, 1.9, 0.9, 0];
export function podiumHtml(rows) {
  const heights = [16, 12, 9.5, 7.6, 6.4];
  const place = (r, i) => `<div class="podium-${i + 1}" style="--h:${heights[i]}em;--at:${PODIUM_REVEALS[i]}s"><div class="podium-person">${i ? '' : '<span class="podium-crown" aria-hidden="true"></span>'}${characterSvg(r.avatar, { pose: i ? 'wave' : 'cheer', index: i })}</div><div class="podium-block"><b><span class="sr-only">Peringkat </span>${r.rank}</b><p class="podium-name">${esc(r.nickname)}</p><p class="num podium-points">${r.points.toLocaleString('id-ID')}</p></div></div>`;
  // Kolom hanya dibuat untuk peringkat yang ada, supaya podium selalu di tengah.
  const seats = [3, 1, 0, 2, 4].filter((i) => rows[i]);
  return `<div class="podium" style="--seats:${seats.length}"><div class="glow" aria-hidden="true"><div class="rays"></div></div>${seats.map((i) => place(rows[i], i)).join('')}</div>`;
}

/**
 * Konfeti di kanvas, menutupi `host`. Ditembakkan dari kiri dan kanan bawah, lalu berhenti sendiri.
 * Di layar penuh hanya isi elemen layar penuh yang tampil, jadi kanvas dipasang di dalam `host`.
 */
export function confetti(host, { shots = 3, pieces = 70 } = {}) {
  if (calm()) return;
  host.querySelector(':scope > .confetti')?.remove();
  const canvas = Object.assign(document.createElement('canvas'), { className: 'confetti' });
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  const w = (canvas.width = canvas.clientWidth);
  const h = (canvas.height = canvas.clientHeight);
  const draw = canvas.getContext('2d');
  const colors = ['#f2b61f', '#ffe08a', '#8cc4ee', '#ffffff', '#d2566b', '#4f90cc'];
  const bits = [];
  const shoot = () => {
    for (let i = 0; i < pieces; i++) {
      const left = i % 2;
      const power = h * (0.9 + Math.random() * 0.9);
      const angle = (0.12 + Math.random() * 0.3) * Math.PI;
      bits.push({ x: left ? 0 : w, y: h * 0.85, vx: Math.sin(angle) * power * (left ? 1 : -1) * Math.min(1.7, w / h), vy: -Math.cos(angle) * power, turn: Math.random() * 6, spin: 4 + Math.random() * 8, size: Math.max(6, h * 0.011) * (0.7 + Math.random() * 0.7), color: colors[i % colors.length], round: i % 3 === 0 });
    }
  };
  for (let i = 0; i < shots; i++) setTimeout(shoot, i * 700);
  const born = performance.now();
  let last = born;
  const frame = (t) => {
    const dt = Math.min(0.04, (t - last) / 1000);
    last = t;
    draw.clearRect(0, 0, w, h);
    for (const b of bits) {
      b.vx *= 1 - 1.1 * dt; b.vy = Math.min(b.vy * (1 - 0.9 * dt) + h * 0.95 * dt, h * 0.28);
      b.x += (b.vx + Math.sin(b.turn) * 30) * dt; b.y += b.vy * dt; b.turn += b.spin * dt;
      draw.save(); draw.translate(b.x, b.y); draw.rotate(b.turn * 0.6); draw.scale(1, Math.cos(b.turn)); draw.fillStyle = b.color;
      if (b.round) { draw.beginPath(); draw.ellipse(0, 0, b.size * 0.5, b.size * 0.75, 0, 0, 7); draw.fill(); } else draw.fillRect(-b.size / 2, -b.size / 3, b.size, b.size * 0.66);
      draw.restore();
    }
    const flying = t - born < shots * 700 || bits.some((b) => b.y < h + 20);
    if (flying && t - born < 12000 && canvas.isConnected) requestAnimationFrame(frame); else canvas.remove();
  };
  requestAnimationFrame(frame);
}
