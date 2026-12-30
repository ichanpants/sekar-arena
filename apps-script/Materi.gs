/**
 * SEKAR Arena: proxy unduhan materi. Tambahkan berkas ini ke proyek yang sama dengan Code.gs
 * hanya bila unduhan materi dipakai, karena berkas ini meminta izin Google Drive.
 *
 * Script Properties tambahan:
 *   SUPABASE_SERVICE_KEY  secret / service_role key. Hanya disimpan di sini.
 *   MATERIAL_MAP          {"ekd-modul":"ID_FILE_DRIVE","peka-modul":"..."}
 *
 * Berkas di Drive tetap private; skrip membacanya atas nama pemilik.
 */

var MAX_BYTES = 20 * 1024 * 1024;
var MAX_DOWNLOADS = 10;      // per peserta
var WINDOW_SECONDS = 600;    // dalam 10 menit

/** Memeriksa PIN, token peserta, status buka, dan expires_at sebelum membaca Drive. */
function download_(body) {
  var pin = String(body.pin || '');
  var token = String(body.token || '');
  var key = String(body.material || '');
  if (!/^\d{6}$/.test(pin) || !UUID.test(token) || !/^[a-z0-9-]{3,40}$/.test(key)) {
    return { ok: false, error: 'PIN_TIDAK_VALID' };
  }

  var access = service_('post', '/rest/v1/rpc/proxy_check_material', { p_pin: pin, p_token: token, p_key: key });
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

/** Kunci lama berbentuk JWT perlu header Authorization; kunci sb_secret_ cukup apikey. */
function service_(method, path, payload) {
  var key = prop_('SUPABASE_SERVICE_KEY');
  return supabase_(method, path, payload, key, key.indexOf('eyJ') === 0 ? key : '');
}
