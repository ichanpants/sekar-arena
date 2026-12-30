/**
 * SEKAR Arena: relai rekap ke Excel lewat Power Automate (Google Apps Script).
 *
 * Script Properties (Project Settings > Script Properties):
 *   POWER_AUTOMATE_URL    URL trigger HTTP Power Automate. Rahasia, hanya disimpan di sini.
 *
 * Deploy > New deployment > Web app: Execute as "Me", Who has access "Anyone".
 * Unduhan materi ada di Materi.gs dan boleh ditambahkan belakangan.
 */

// Keduanya publik, sama dengan CONFIG di situs. Database dibaca memakai login host yang mengirim.
var SUPABASE_URL = 'https://vxrcxnkcgmfsgjhdlazp.supabase.co';
var SUPABASE_KEY = 'sb_publishable_ebsOfG11yee9J3IUKaMe7g_r95DQ1KK';
var UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
var PILLARS = [['ekd', 'EKD'], ['peka', 'PeKA'], ['cbp', 'CBP'], ['kebanksentralan', 'Kebanksentralan'], ['siapik', 'SIAPIK']];

function doGet() {
  return json_({ ok: true, service: 'SEKAR Arena' });
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    if (body.action === 'download' && typeof download_ === 'function') return json_(download_(body));
    if (body.action === 'webhook_summary') return json_(webhookSummary_(body));
    return json_({ ok: false, error: 'AKSI_TIDAK_DIKENAL' });
  } catch (err) {
    console.error(err && err.stack || err); // rincian hanya di log, tidak ke browser
    return json_({ ok: false, error: 'GAGAL_DIPROSES' });
  }
}

/** Jalankan sekali dari editor untuk memberi izin dan memeriksa pengaturan. Tidak mengirim data. */
function cekPengaturan() {
  var status = UrlFetchApp.fetch(SUPABASE_URL + '/auth/v1/health', { headers: { apikey: SUPABASE_KEY }, muteHttpExceptions: true }).getResponseCode();
  console.log('Database: ' + (status === 200 ? 'tersambung' : 'HTTP ' + status));
  console.log('Alamat Power Automate: ' + (webhookUrl_() ? 'sudah diisi' : 'belum diisi atau tidak lengkap'));
}

// ---------------------------------------------------------------- webhook_summary

/** Hanya host pemilik sesi atau admin. Rekap dibaca ulang dari database, bukan dari browser. */
function webhookSummary_(body) {
  var sessionId = String(body.session_id || '');
  if (!UUID.test(sessionId)) return { ok: false, error: 'SESI_TIDAK_DITEMUKAN' };

  var token = String(body.access_token || '');
  var user = getUser_(token);
  var role = user && (user.app_metadata || {}).sekar_role;
  if (role !== 'host' && role !== 'admin') return { ok: false, error: 'TIDAK_BERWENANG' };

  // Aturan akses database tetap berlaku: host hanya mendapat sesinya sendiri.
  var read = function (path) { return supabase_('get', '/rest/v1/' + path, null, SUPABASE_KEY, token); };
  var session = read('sessions?select=id,title&id=eq.' + sessionId)[0];
  if (!session) return { ok: false, error: 'SESI_TIDAK_DITEMUKAN' };

  var webhook = webhookUrl_();
  if (!webhook) return { ok: false, error: 'WEBHOOK_KOSONG' };

  var summaries = read('pillar_summaries?select=pillar,n_pre,n_post,avg_pre,avg_post,avg_gain,avg_reported,n_passed_reported&session_id=eq.' + sessionId);
  // Batas 1000 baris PostgREST jauh di atas ukuran satu sesi edukasi.
  var participants = read('participants?select=id&session_id=eq.' + sessionId).length;
  var rows = buildRows_(session.title, participants, summaries, Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm'));
  if (!rows.length) return { ok: false, error: 'BELUM_ADA_NILAI' };

  var code = UrlFetchApp.fetch(webhook, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, payload: JSON.stringify({ rows: rows })
  }).getResponseCode();
  var ok = code >= 200 && code < 300;
  supabase_('post', '/rest/v1/m365_sync_logs', {
    session_id: sessionId, mode: 'webhook_summary', status: ok ? 'ok' : 'error',
    detail: 'Power Automate menjawab HTTP ' + code
  }, SUPABASE_KEY, token);
  return ok ? { ok: true } : { ok: false, error: 'WEBHOOK_DITOLAK' };
}

/** Satu baris per pilar, sama dengan kolom tabel Excel dan buildSummaryRows() di m365-bridge.js. */
function buildRows_(title, participants, summaries, waktu) {
  var num = function (v) { return v === null || v === undefined ? '' : Number(v); };
  return PILLARS.map(function (p) {
    var s = summaries.filter(function (x) { return x.pillar === p[0]; })[0];
    if (!s || !(s.n_pre || s.n_post)) return null;
    var akhir = num(s.avg_reported);
    return {
      waktu: waktu,
      kegiatan: /^[=+\-@]/.test(title) ? "'" + title : title, // jangan sampai dibaca Excel sebagai rumus
      pilar: p[1], peserta: participants,
      pre: num(s.avg_pre), post: num(s.avg_post), gain: num(s.avg_gain), akhir: akhir,
      skala: akhir === '' ? '' : Math.round((1 + akhir / 25 + Number.EPSILON) * 10) / 10,
      capai: s.n_passed_reported || 0, dinilai: s.n_post || 0
    };
  }).filter(Boolean);
}

/** Hanya menerima alamat Power Automate yang utuh, lengkap dengan tanda tangannya. */
function webhookUrl_() {
  var url = prop_('POWER_AUTOMATE_URL').trim();
  return /^https:\/\/[a-z0-9.-]+\.(powerplatform\.com|logic\.azure\.com)(:443)?\/\S+[?&]sig=[^&\s]+/i.test(url) ? url : '';
}

function getUser_(accessToken) {
  if (!accessToken) return null;
  var response = UrlFetchApp.fetch(SUPABASE_URL + '/auth/v1/user', {
    headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + accessToken },
    muteHttpExceptions: true
  });
  return response.getResponseCode() === 200 ? JSON.parse(response.getContentText()) : null;
}

// ---------------------------------------------------------------- utilitas

function supabase_(method, path, payload, key, bearer) {
  var headers = { apikey: key };
  if (bearer) headers.Authorization = 'Bearer ' + bearer;
  var options = { method: method, headers: headers, muteHttpExceptions: true };
  if (payload) { options.contentType = 'application/json'; options.payload = JSON.stringify(payload); }
  var response = UrlFetchApp.fetch(SUPABASE_URL + path, options);
  if (response.getResponseCode() >= 300) {
    throw new Error('Supabase ' + response.getResponseCode() + ' pada ' + path.split('?')[0]);
  }
  var text = response.getContentText();
  return text ? JSON.parse(text) : null;
}

function prop_(name) {
  return PropertiesService.getScriptProperties().getProperty(name) || '';
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
