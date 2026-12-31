// SEKAR Arena: unduhan materi lewat proxy Apps Script.
// Browser hanya mengenal kunci materi. ID dan URL Google Drive tetap di Apps Script.

import { APP, MATERIALS, getPillar } from './data-modules.js?v=3be907cc';
import { isDemo } from './supabase-client.js?v=3be907cc';
import { saveFile } from './report-pillars.js?v=3be907cc';

// URL web app Apps Script (berakhiran /exec). Ini bukan secret.
export const PROXY_URL = 'https://script.google.com/macros/s/AKfycbyJG6wg11RWemtZ5uCPbmqvHl3dSrF2H__EE4I8CE54fEYYIu9_62Frraro173T2i80Cw/exec';

const MESSAGES = {
  PIN_TIDAK_VALID: 'Data masuk Anda tidak cocok dengan sesi ini. Masukkan PIN kembali.',
  MATERI_TERKUNCI: 'Materi ini belum dibuka oleh host.',
  MATERI_KEDALUWARSA: 'Waktu unduh materi ini sudah habis.',
  TERLALU_SERING: 'Terlalu banyak unduhan. Coba lagi beberapa menit lagi.',
  MATERI_TIDAK_ADA: 'Berkas materi belum disiapkan. Beri tahu host.',
  BERKAS_TERLALU_BESAR: 'Berkas materi terlalu besar untuk diunduh. Beri tahu host.',
  BELUM_ADA_NILAI: 'Belum ada nilai di sesi ini, jadi belum ada yang dikirim.',
  TIDAK_BERWENANG: 'Sesi masuk Anda sudah habis. Muat ulang halaman, lalu masuk lagi.',
  WEBHOOK_DITOLAK: 'Power Automate menolak kiriman. Periksa apakah alurnya masih aktif.',
  AKSI_TIDAK_DIKENAL: 'Layanan unduhan belum diatur. Beri tahu host.',
  PROXY_KOSONG: 'Layanan unduhan belum diatur. Beri tahu host.',
};

/** Status materi untuk tampilan. Keputusan akhir tetap diambil di proxy. */
export function canDownload(entry, now = Date.now()) {
  if (!entry?.unlocked) return { allowed: false, reason: 'MATERI_TERKUNCI' };
  if (!entry.expires_at || new Date(entry.expires_at) <= now) return { allowed: false, reason: 'MATERI_KEDALUWARSA' };
  return { allowed: true, expiresAt: entry.expires_at };
}

export async function callProxy(payload) {
  if (!PROXY_URL) throw new Error(MESSAGES.PROXY_KOSONG);
  let result;
  try {
    // text/plain menghindari preflight CORS yang tidak didukung Apps Script.
    const response = await fetch(PROXY_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
    result = await response.json();
  } catch {
    throw new Error('Layanan tidak merespons. Periksa internet lalu coba lagi.');
  }
  if (!result.ok) throw Object.assign(new Error(MESSAGES[result.error] ?? 'Permintaan gagal diproses.'), { code: result.error });
  return result;
}

export async function downloadMaterial(ticket, key, entry) {
  const check = canDownload(entry);
  if (!check.allowed) throw Object.assign(new Error(MESSAGES[check.reason]), { code: check.reason });

  if (isDemo) {
    const material = MATERIALS.find((m) => m.key === key);
    const pillar = getPillar(material.pillar);
    saveFile(`${key}-contoh.txt`, `${APP.name} — ${APP.tagline}\n\n${material.title}\n(Berkas contoh mode demo)\n\n${pillar.points.map((p) => `- ${p}`).join('\n')}\n`, 'text/plain');
    return;
  }
  const { name, mime, data } = await callProxy({ action: 'download', pin: ticket.pin, token: ticket.token, material: key });
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  saveFile(name, new Blob([bytes], { type: mime }));
}
