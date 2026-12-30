// SEKAR Arena: gerbang PIN peserta, gerbang staf, polling status, dan utilitas DOM.

import { applyQuestions, APP } from './data-modules.js?v=3b88e8a7';
import { getApi, isDemo } from './supabase-client.js?v=3b88e8a7';

export const $ = (selector, root = document) => root.querySelector(selector);

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Wajib untuk semua teks dari pengguna sebelum masuk innerHTML. */
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);

export function toast(message, tone = 'info') {
  let region = $('#toast-region');
  if (!region) {
    region = Object.assign(document.createElement('div'), { id: 'toast-region' });
    region.setAttribute('role', 'status');
    document.body.append(region);
  }
  const node = Object.assign(document.createElement('div'), { className: `toast toast-${tone}`, textContent: message });
  region.replaceChildren(node);
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.remove(), 5000);
}

/** Menjalankan aksi tombol: nonaktif selama proses, kesalahan tampil sebagai toast. */
export async function withBusy(button, action) {
  if (button) button.disabled = true;
  try {
    return await action();
  } catch (error) {
    if (!error.code) console.error(error);
    toast(error.message, 'warn');
    return undefined;
  } finally {
    if (button) button.disabled = false;
  }
}

/** Sisa waktu singkat, mis. "42 mnt" atau "0:35". */
export function timeLeft(expiresAt, now = Date.now()) {
  const s = Math.max(0, Math.floor((new Date(expiresAt) - now) / 1000));
  if (s >= 3600) return `${Math.floor(s / 3600)} jam ${Math.floor((s % 3600) / 60)} mnt`;
  if (s >= 60) return `${Math.floor(s / 60)} mnt`;
  return `0:${String(s).padStart(2, '0')}`;
}

export function markDemo() {
  if (!isDemo) return;
  document.querySelectorAll('[data-demo-only]').forEach((n) => { n.hidden = false; });
}

// ---------------------------------------------------------------- peserta

const TICKET = 'sekar-arena-ticket';

// sessionStorage lebih dulu, supaya beberapa tab bisa menjadi peserta berbeda saat demo.
export function getTicket() {
  try {
    return JSON.parse(sessionStorage.getItem(TICKET) ?? localStorage.getItem(TICKET));
  } catch {
    return null;
  }
}

function setTicket(ticket) {
  for (const store of [sessionStorage, localStorage]) {
    if (ticket) store.setItem(TICKET, JSON.stringify(ticket));
    else store.removeItem(TICKET);
  }
}

export const leaveSession = () => setTicket(null);

export async function joinWithPin(pin, nickname, segment, avatar) {
  const ticket = await (await getApi()).join(pin, nickname, segment, avatar);
  setTicket(ticket);
  return ticket;
}

/**
 * Memantau status sesi peserta. onState(state, now) dipanggil tiap pembaruan;
 * now() adalah waktu server, supaya jam ponsel yang meleset tidak berpengaruh.
 */
export function watchState(ticket, { onState, onError, interval = isDemo ? 700 : 2000 }) {
  let stopped = false;
  let timer;
  let offset = null;
  let live = true;
  let loaded = false;
  const now = () => Date.now() + (offset ?? 0);
  const poll = async () => {
    clearTimeout(timer);
    try {
      const api = await getApi();
      // Teks soal diambil sekali. Bila gagal, dicoba lagi bersama permintaan berikutnya.
      if (!loaded) { applyQuestions(await api.getQuestionsFor(ticket.token)); loaded = true; }
      const sent = Date.now();
      const state = await api.getState(ticket.token);
      const received = Date.now();
      const sample = new Date(state.server_now).getTime() - (sent + received) / 2;
      offset = offset === null ? sample : offset * 0.8 + sample * 0.2;
      live = state.session.phase === 'live';
      if (!stopped) onState(state, now);
    } catch (error) {
      if (!error.code) console.error(error);
      if (error.code === 'TOKEN_TIDAK_VALID') stopped = true;
      onError?.(error);
    }
    // Di luar kuis live jedanya lebih panjang, untuk menghemat kuota data.
    // Jeda sedikit diacak agar ratusan ponsel tidak meminta data di detik yang sama.
    if (!stopped) timer = setTimeout(poll, (document.hidden ? 4 : live || isDemo ? 1 : 2.5) * interval * (0.85 + Math.random() * 0.3));
  };
  const onVisible = () => { if (!document.hidden && !stopped) poll(); };
  document.addEventListener('visibilitychange', onVisible);
  poll();
  return { refresh: poll, stop() { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); } };
}

// ---------------------------------------------------------------- staf

/**
 * Menampilkan form masuk di `container` sampai akun staf dengan peran sesuai aktif.
 * Hak akses sebenarnya ditegakkan RLS di database; ini hanya mengatur tampilan.
 */
export async function requireStaff(container, roles) {
  const api = await getApi();
  const staff = await api.getStaff();
  if (staff && (staff.role === 'demo' || roles.includes(staff.role))) return staff;

  container.innerHTML = `
    <form class="card mx-auto max-w-md p-6 space-y-4">
      <h1 class="text-2xl font-bold">Masuk staf</h1>
      <p class="muted">${staff ? `Akun ${esc(staff.email)} belum punya akses ke halaman ini. Hubungi admin ${APP.unit}.` : 'Gunakan akun yang dibuat admin.'}</p>
      <label class="field">Email<input name="email" type="email" autocomplete="username" required></label>
      <label class="field">Kata sandi<input name="password" type="password" autocomplete="current-password" required></label>
      <button class="btn btn-primary w-full">Masuk</button>
    </form>`;
  container.hidden = false;
  const form = $('form', container);
  return new Promise((resolve) => {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      withBusy($('button', form), async () => {
        await api.signIn(form.email.value, form.password.value);
        container.replaceChildren();
        resolve(requireStaff(container, roles));
      });
    });
  });
}
