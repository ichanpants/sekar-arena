// SEKAR Arena: jembatan Microsoft 365, khusus host dan monitoring.
//   export_pack      paket ZIP berisi CSV + manifest per pilar
//   webhook_summary  rekap agregat ke Power Automate lewat Apps Script, atau dry-run
//   embed_slot       iframe SharePoint Excel / Power BI internal
//
// Tidak ada secret atau token M365 di berkas ini. URL webhook Power Automate
// (mengandung tanda tangan) disimpan di Script Properties Apps Script.

import { APP, PILLARS } from './data-modules.js?v=3b88e8a7';
import { isDemo } from './supabase-client.js?v=3b88e8a7';
import { PROXY_URL, callProxy } from './drive-proxy.js?v=3b88e8a7';
import { buildPillarPack, toScale } from './report-pillars.js?v=3b88e8a7';

// ---------------------------------------------------------------- export_pack

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/** ZIP tanpa kompresi. Cukup untuk CSV dan JSON, tanpa pustaka tambahan. */
export function makeZip(files, date = new Date()) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const parts = [];
  const central = [];
  let offset = 0;
  for (const file of files) {
    const name = new TextEncoder().encode(file.name);
    const data = new TextEncoder().encode(file.text);
    const common = new DataView(new ArrayBuffer(26)); // versi .. panjang extra
    [[0, 20], [2, 0x0800], [4, 0], [6, time], [8, day]].forEach(([at, v]) => common.setUint16(at, v, true));
    [[10, crc32(data)], [14, data.length], [18, data.length]].forEach(([at, v]) => common.setUint32(at, v, true));
    common.setUint16(22, name.length, true);
    parts.push(new Uint8Array([0x50, 0x4b, 3, 4]), common, name, data);

    const tail = new DataView(new ArrayBuffer(14)); // komentar .. offset header lokal
    tail.setUint32(10, offset, true);
    central.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0]), common, tail, name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, p) => n + p.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}

/** Lima folder pilar terpisah + manifest paket. */
export async function exportPack(dataset, format) {
  const files = [];
  for (const { id } of PILLARS) {
    for (const file of await buildPillarPack(id, dataset, format)) files.push({ name: `${id}/${file.name}`, text: file.text });
  }
  files.push({
    name: 'manifest.json',
    text: JSON.stringify({
      app: APP.name,
      tagline: APP.tagline,
      schema_version: 3,
      mode: 'export_pack',
      generated_at: new Date().toISOString(),
      session: { id: dataset.session.id, title: dataset.session.title },
      pillars: PILLARS.map((p) => p.id),
      files: files.map((f) => f.name),
    }, null, 2),
  });
  return { name: `sekar-arena_${dataset.session.pin}_${new Date().toISOString().slice(0, 10)}.zip`, blob: makeZip(files), fileCount: files.length };
}

// ---------------------------------------------------------------- webhook_summary

/** Hanya angka agregat, satu baris per pilar. Bentuknya sama dengan buildRows_() di Code.gs. */
export function buildSummaryPayload(session, participantCount, summaries) {
  const num = (v) => (v === null || v === undefined ? '' : Number(v));
  const waktu = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' }).slice(0, 16);
  return {
    rows: PILLARS.flatMap(({ id, short }) => {
      const s = summaries.find((x) => x.pillar === id);
      if (!s || !(s.n_pre || s.n_post)) return [];
      return [{
        waktu, kegiatan: /^[=+\-@]/.test(session.title) ? `'${session.title}` : session.title, pilar: short, peserta: participantCount,
        pre: num(s.avg_pre), post: num(s.avg_post), gain: num(s.avg_gain), akhir: num(s.avg_reported),
        skala: toScale(s.avg_reported) ?? '', capai: s.n_passed_reported ?? 0, dinilai: s.n_post ?? 0,
      }];
    }),
  };
}

/**
 * Mengirim rekap. Jatuh ke dry-run bila diminta, di mode demo, atau bila proxy/webhook
 * belum diatur. Pada kiriman nyata, Apps Script membaca ulang rekap dari database.
 */
export async function webhookSummary({ session, participantCount, summaries, accessToken, dryRun = false }) {
  const payload = buildSummaryPayload(session, participantCount, summaries);
  const dry = (reason) => ({ status: 'dry_run', reason, payload });
  if (dryRun) return dry('Simulasi atas permintaan host. Tidak ada data yang dikirim.');
  if (isDemo) return dry('Mode demo. Tidak ada data yang dikirim.');
  if (!PROXY_URL) return dry('PROXY_URL belum diatur. Tidak ada data yang dikirim.');
  try {
    await callProxy({ action: 'webhook_summary', session_id: session.id, access_token: accessToken });
    return { status: 'ok', reason: 'Rekap diterima Power Automate.', payload };
  } catch (error) {
    if (error.code === 'WEBHOOK_KOSONG') return dry('Webhook belum diatur di Apps Script. Tidak ada data yang dikirim.');
    return { status: 'error', reason: error.message, payload };
  }
}

// ---------------------------------------------------------------- embed_slot

const EMBED_HOSTS = [/^app\.powerbi\.com$/, /^[a-z0-9-]+\.sharepoint\.com$/];
const SECRET_PARAMS = ['sig', 'authkey', 'access_token', 'token', 'code', 'tempauth'];

/** Memeriksa URL embed. Mengembalikan { url } atau { error }. */
export function checkEmbedUrl(value) {
  const src = value.match(/<iframe[^>]*\ssrc="([^"]+)"/i)?.[1].replace(/&amp;/g, '&') ?? value.trim();
  let url;
  try { url = new URL(src); } catch { return { error: 'Tempel URL lengkap yang diawali https://.' }; }
  if (url.protocol !== 'https:' || !EMBED_HOSTS.some((h) => h.test(url.hostname))) {
    return { error: 'Hanya tautan app.powerbi.com atau *.sharepoint.com yang diterima.' };
  }
  if (url.hostname === 'app.powerbi.com' && url.pathname === '/view') {
    return { error: 'Tautan ini memakai "Publish to web" yang terbuka untuk umum. Gunakan menu Embed report > Website or portal.' };
  }
  if ([...url.searchParams.keys()].some((k) => SECRET_PARAMS.includes(k.toLowerCase()))) {
    return { error: 'Tautan memuat token akses. Gunakan tautan embed biasa yang meminta login Microsoft 365.' };
  }
  return { url: url.href };
}

/** Tautan Excel untuk dibuka di tab baru: hanya SharePoint/OneDrive kantor, tanpa alamat email. */
export function checkExcelUrl(value) {
  const { url, error } = checkEmbedUrl(value);
  if (error) return { error };
  const link = new URL(url);
  if (!link.hostname.endsWith('.sharepoint.com')) return { error: 'Tempel tautan berkas dari OneDrive atau SharePoint.' };
  link.searchParams.delete('email');
  return { url: link.href };
}

export function mountEmbed(container, url, title) {
  const frame = Object.assign(document.createElement('iframe'), { src: url, title, loading: 'lazy', className: 'embed-frame', allowFullscreen: true });
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  container.replaceChildren(frame);
}
