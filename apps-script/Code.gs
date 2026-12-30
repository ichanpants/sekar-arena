/**
 * SEKAR Arena: proxy materi dan relai rekap (Google Apps Script).
 *
 * Script Properties (Project Settings > Script Properties):
 *   SUPABASE_URL          https://xxxx.supabase.co
 *   SUPABASE_SERVICE_KEY  secret / service_role key. Hanya disimpan di sini.
 *   MATERIAL_MAP          {"ekd-modul":"ID_FILE_DRIVE","peka-modul":"..."}
 *   POWER_AUTOMATE_URL    URL trigger HTTP Power Automate (opsional)
 *
 * Deploy > New deployment > Web app: Execute as "Me", Who has access "Anyone".
 * Berkas di Drive tetap private; skrip membacanya atas nama pemilik.
 */

var MAX_BYTES = 20 * 1024 * 1024;
var MAX_DOWNLOADS = 10;      // per peserta
var WINDOW_SECONDS = 600;    // dalam 10 menit
var UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function doGet() {
  return json_({ ok: true, service: 'SEKAR Arena' });
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    if (body.action === 'download') return json_(download_(body));
    if (body.action === 'webhook_summary') return json_(webhookSummary_(body));
    return json_({ ok: false, error: 'AKSI_TIDAK_DIKENAL' });
  } catch (err) {
    console.error(err && err.stack || err); // rincian hanya di log, tidak ke browser
    return json_({ ok: false, error: 'GAGAL_DIPROSES' });
  }
}

// ---------------------------------------------------------------- materi

/** Memeriksa PIN, token peserta, status buka, dan expires_at sebelum membaca Drive. */
function download_(body) {
  var pin = String(body.pin || '');
  var token = String(body.token || '');
  var key = String(body.material || '');
  if (!/^\d{6}$/.test(pin) || !UUID.test(token) || !/^[a-z0-9-]{3,40}$/.test(key)) {
    return { ok: false, error: 'PIN_TIDAK_VALID' };
  }

  var access = supabase_('post', '/rest/v1/rpc/proxy_check_material', { p_pin: pin, p_token: token, p_key: key });
  if (!access.allowed) return { ok: false, error: access.reason };
  if (!withinLimit_(token)) return { ok: false, error: 'TERLALU_SERING' };

  var map = JSON.parse(prop_('MATERIAL_MAP') || '{}');
  if (!Object.prototype.hasOwnProperty.call(map, key)) return { ok: false, error: 'MATERI_TIDAK_ADA' };

  var file = DriveApp.getFileById(map[key]);
  if (file.getSize() > MAX_BYTES) return { ok: false, error: 'BERKAS_TERLALU_BESAR' };
  var blob = file.getBlob(); // Google Docs/Slides otomatis menjadi PDF
  var bytes = blob.getBytes();
  if (bytes.length > MAX_BYTES) return { ok: false, error: 'BERKAS_TERLALU_BESAR' };
  return { ok: true, name: blob.getName(), mime: blob.getContentType(), data: Utilities.base64Encode(bytes) };
}

function withinLimit_(token) {
  var cache = CacheService.getScriptCache();
  var id = 'dl:' + token;
  var count = Number(cache.get(id) || 0) + 1;
  if (count > MAX_DOWNLOADS) return false;
  cache.put(id, String(count), WINDOW_SECONDS);
  return true;
}

// ---------------------------------------------------------------- webhook_summary

/** Hanya host pemilik sesi. Rekap dibaca ulang dari database, bukan dari browser. */
function webhookSummary_(body) {
  var sessionId = String(body.session_id || '');
  if (!UUID.test(sessionId)) return { ok: false, error: 'SESI_TIDAK_DITEMUKAN' };

  var user = getUser_(String(body.access_token || ''));
  var role = user && (user.app_metadata || {}).sekar_role;
  if (role !== 'host' && role !== 'admin') return { ok: false, error: 'TIDAK_BERWENANG' };

  var session = supabase_('get', '/rest/v1/sessions?select=id,title,phase,created_at,evaluation,target&id=eq.' + sessionId + (role === 'host' ? '&host_id=eq.' + user.id : ''))[0];
  if (!session) return { ok: false, error: 'SESI_TIDAK_DITEMUKAN' };

  var webhook = prop_('POWER_AUTOMATE_URL');
  if (!webhook) return { ok: false, error: 'WEBHOOK_KOSONG' };

  var fields = 'pillar,n_pre,n_post,n_paired,n_live,avg_pre,avg_post,avg_gain,n_gain,avg_live,n_remedial,avg_final,n_passed,n_adjusted,avg_reported,n_passed_reported';
  var pillars = supabase_('get', '/rest/v1/pillar_summaries?select=' + fields + '&session_id=eq.' + sessionId);
  // Batas 1000 baris PostgREST jauh di atas ukuran satu sesi edukasi.
  var participants = supabase_('get', '/rest/v1/participants?select=id&session_id=eq.' + sessionId).length;

  var response = UrlFetchApp.fetch(webhook, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    payload: JSON.stringify({
      app: 'SEKAR Arena', schema_version: 3, mode: 'webhook_summary',
      sent_at: new Date().toISOString(), session: session, participants: participants, pillars: pillars
    })
  });
  var code = response.getResponseCode();
  var ok = code >= 200 && code < 300;
  supabase_('post', '/rest/v1/m365_sync_logs', {
    session_id: sessionId, mode: 'webhook_summary', status: ok ? 'ok' : 'error',
    detail: 'Power Automate menjawab HTTP ' + code
  });
  return ok ? { ok: true } : { ok: false, error: 'WEBHOOK_DITOLAK' };
}

function getUser_(accessToken) {
  if (!accessToken) return null;
  var response = UrlFetchApp.fetch(prop_('SUPABASE_URL') + '/auth/v1/user', {
    headers: { apikey: prop_('SUPABASE_SERVICE_KEY'), Authorization: 'Bearer ' + accessToken },
    muteHttpExceptions: true
  });
  return response.getResponseCode() === 200 ? JSON.parse(response.getContentText()) : null;
}

// ---------------------------------------------------------------- utilitas

function supabase_(method, path, payload) {
  var key = prop_('SUPABASE_SERVICE_KEY');
  var headers = { apikey: key };
  // Kunci lama berbentuk JWT perlu header Authorization; kunci sb_secret_ cukup apikey.
  if (key.indexOf('eyJ') === 0) headers.Authorization = 'Bearer ' + key;
  var options = { method: method, headers: headers, muteHttpExceptions: true };
  if (payload) { options.contentType = 'application/json'; options.payload = JSON.stringify(payload); }
  var response = UrlFetchApp.fetch(prop_('SUPABASE_URL') + path, options);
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
