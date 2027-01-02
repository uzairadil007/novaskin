/**
 * Nova Skin — reviews in a Google Sheet (Google Apps Script), version 2
 * Paste this whole file over the old code in the Sheet's Apps Script editor, then
 * Deploy > Manage deployments > (pencil) > Version: New version > Deploy. See ../README.md.
 *
 * How it works
 *  - Every review a customer submits becomes a new row in the "Reviews" tab. Ratings can be half stars (3.5).
 *  - 4 to 5 star reviews are "approved" and appear on the website by themselves.
 *  - Below 4 stars they are "held" until you approve them (in the admin panel, or here in the Sheet).
 *  - A review is also held if it has a link or phone number, bad language, a health claim, is a duplicate,
 *    or if more than 20 arrive in an hour. The Flags column says why.
 *  - Customer PHOTOS are saved to a Google Drive folder "Nova Skin review photos". They stay hidden
 *    until you set "Show photos" to yes (admin panel: "Show photos").
 *
 * Columns you can change
 *  - Status      : approved = shown | held = waiting for you | hidden = taken down
 *  - Where       : all (default) = home page Reviews section AND that product's window
 *                  site = only the home page section | product = only that product's window
 *  - Show from   : empty = now, or a date (2027-01-20) to publish from that day
 *  - Show photos : yes = the review's photos are shown | no (default) = hidden
 */
var VERSION = 2;
var SHEET = 'Reviews';
var HEAD = ['Time', 'Name', 'City', 'Rating', 'Product', 'Review', 'Status', 'Flags', 'Where', 'Show from', 'Photos', 'Show photos', 'ID'];
var PRODUCTS = ['p1', 'p2', 'p5', 'p6', 'p7', 'p8'];
var MAX_PER_HOUR = 20;
var AUTO_APPROVE_FROM = 4;                                       // 4 stars and up go live at once
var MAX_PHOTOS = 3, MAX_PHOTO_BYTES = 700 * 1024;
var PHOTO_FOLDER = 'Nova Skin review photos';
/* used only to check that a request to the admin actions comes from your signed-in admin (the anon key is public) */
var SUPABASE_URL = 'https://dhuheeefvcjdmsbclxnq.supabase.co';
var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRodWhlZWVmdmNqZG1zYmNseG5xIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg4NjMzNDAsImV4cCI6MjExNDQzOTM0MH0.pG1zgAnLyZYPYFTGflRt_gpRcpTjN7wuYemIgo3TZgM';
var BAD = /\b(fuck\w*|shit\w*|bitch\w*|asshole|bastard|slut|whore|harami|kutta|kutti|kamina|gandu)\b/i;
var CLAIMS = /\b(cure[sd]?|guarantee[sd]?|miracle|permanent(ly)?|100\s*%|doctor|dermatologist|prescri\w+|cancer|eczema|psoriasis|pcos|diabet\w+|pregnan\w+)\b/i;
var LINKS = /(https?:\/\/|www\.|\.com\b|\.pk\b|@\w+\.\w+|\b\d{10,}\b)/i;

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var s = ss.getSheetByName(SHEET);
  if (!s) { s = ss.insertSheet(SHEET); s.appendRow(HEAD); s.setFrozenRows(1); }
  ensureHead_(s);
  return s;
}
function ensureHead_(s) {                                        // adds the new columns to an older sheet
  if (s.getRange(1, 13).getValue() === 'ID') return;
  s.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#710014').setFontColor('#ffffff');
  s.setFrozenRows(1);
  s.setColumnWidth(6, 420); s.setColumnWidth(8, 200); s.setColumnWidth(9, 90); s.setColumnWidth(10, 100); s.setColumnWidth(11, 200); s.setColumnWidth(12, 100);
  s.getRange('F:F').setWrap(true);
  s.getRange('G2:G3000').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['approved', 'held', 'hidden'], true).build());
  s.getRange('I2:I3000').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['all', 'site', 'product'], true).build());
  s.getRange('L2:L3000').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['yes', 'no'], true).build());
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function safe_(v, max) {
  v = String(v == null ? '' : v).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
  return /^[=+\-@]/.test(v) ? "'" + v : v;                       // stops spreadsheet formulas
}
function day_(v) {                                               // a "Show from" cell -> a Date, or null
  if (v instanceof Date) return v;
  v = String(v || '').trim();
  if (!v) return null;
  var d = new Date(v);
  return isNaN(d) ? null : d;
}
function where_(v) {                                             // old sheets may hold "home" or a product id
  v = String(v || 'all').toLowerCase().replace(/\s+/g, '');
  if (v === 'site') return 'site';
  if (v === 'product' || /^p\d+$/.test(v)) return 'product';
  return 'all';
}
function urls_(cell) { return String(cell || '').split(/\s+/).filter(function (u) { return /^https:\/\/drive\.google\.com\/thumbnail\?id=[\w-]+/.test(u); }); }
function half_(n) { n = Math.round(Number(n) * 2) / 2; return n >= 0.5 && n <= 5 ? n : 0; }

/* ── photos ── */
function folder_() {
  var it = DriveApp.getFoldersByName(PHOTO_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER);
}
function savePhotos_(list, id) {
  var urls = [], dir = null;
  (Array.isArray(list) ? list : []).slice(0, MAX_PHOTOS).forEach(function (p, i) {
    var m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+\/=]+)$/.exec(String(p || ''));
    if (!m) return;
    var bytes = Utilities.base64Decode(m[2]);
    if (!bytes.length || bytes.length > MAX_PHOTO_BYTES) return;
    var b = bytes.map(function (x) { return x & 255; });
    var okMagic = (m[1] === 'jpeg' && b[0] === 255 && b[1] === 216 && b[2] === 255) ||
                  (m[1] === 'png' && b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71) ||
                  (m[1] === 'webp' && b[0] === 82 && b[1] === 73 && b[2] === 70 && b[3] === 70);
    if (!okMagic) return;                                        // not really an image
    dir = dir || folder_();
    var file = dir.createFile(Utilities.newBlob(bytes, 'image/' + m[1], id + '-' + (i + 1) + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1])));
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    urls.push('https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1000');
  });
  return urls;
}

/* ── customers post a review ── */
function submit_(d) {
  if (d.hp) return { ok: true, status: 'held' };                 // bots fill the hidden field
  var name = safe_(d.name, 40), city = safe_(d.city, 40), text = safe_(d.text, 800);
  var rating = half_(d.rating), product = safe_(d.product, 10);
  if (!name || text.length < 15 || !rating || d.permission !== true) return { ok: false, error: 'invalid' };
  if (PRODUCTS.indexOf(product) < 0) product = '';
  var flags = [];
  if (rating < AUTO_APPROVE_FROM) flags.push('low rating - your decision');
  if (BAD.test(text + ' ' + name)) flags.push('language');
  if (CLAIMS.test(text)) flags.push('health claim');
  if (LINKS.test(text + ' ' + name + ' ' + city)) flags.push('link/number');
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    var s = sheet_(), cache = CacheService.getScriptCache();
    var n = Number(cache.get('hourly') || 0) + 1; cache.put('hourly', String(n), 3600);
    if (n > MAX_PER_HOUR) flags.push('too many at once');
    var last = s.getLastRow(), from = Math.max(2, last - 200), dup = false;
    if (last >= 2) s.getRange(from, 1, last - from + 1, 6).getValues().forEach(function (r) {
      if (String(r[5]).toLowerCase() === text.toLowerCase()) dup = true;
    });
    if (dup) flags.push('duplicate');
    var id = Utilities.getUuid(), photos = savePhotos_(d.photos, id.slice(0, 8));
    if (photos.length) flags.push('has photos - check them');
    var status = (flags.length && !(flags.length === 1 && photos.length)) ? 'held' : 'approved';
    var when = new Date();
    s.appendRow([when, name, city, rating, product, text, status, flags.join(', '), 'all', '', photos.join(' '), 'no', id]);
    var review = { id: id, name: name, city: city, rating: rating, product: product, date: Utilities.formatDate(when, 'UTC', 'yyyy-MM-dd'), text: text, verified: false, where: 'all', photos: [] };
    return { ok: true, status: status, photos: photos.length, review: status === 'approved' ? review : null };
  } finally { lock.releaseLock(); }
}

/* ── public list for the website ── */
function list_(v2) {
  var s = sheet_(), last = s.getLastRow(), list = [], now = new Date();
  if (last >= 2) {
    var rows = s.getRange(2, 1, last - 1, 13).getValues();
    for (var i = rows.length - 1; i >= 0 && list.length < 200; i--) {
      var r = rows[i];
      if (String(r[6]).toLowerCase().trim() !== 'approved') continue;
      var from = day_(r[9]);
      if (from && from > now) continue;                          // scheduled for later
      var rating = half_(r[3]);
      if (!rating) continue;
      var item = {
        name: String(r[1]), city: String(r[2]), rating: rating, product: String(r[4]),
        date: Utilities.formatDate(from || new Date(r[0]), 'UTC', 'yyyy-MM-dd'), text: String(r[5]), verified: false, where: where_(r[8])
      };
      if (v2) item.photos = String(r[11]).toLowerCase().trim() === 'yes' ? urls_(r[10]) : [];
      list.push(item);
    }
  }
  return v2 ? { v: VERSION, reviews: list } : list;              // old website code expects a plain list
}

/* ── admin panel actions (need the admin's signed-in token) ── */
function adminOk_(token) {
  token = String(token || '');
  if (!token || !SUPABASE_URL || !SUPABASE_ANON_KEY) return false;
  var cache = CacheService.getScriptCache();
  var key = 'adm' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token)).slice(0, 40);
  if (cache.get(key) === '1') return true;
  var res = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/rpc/admin_check', {
    method: 'post', contentType: 'application/json', payload: '{}', muteHttpExceptions: true,
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token }
  });
  var ok = res.getResponseCode() === 200 && String(res.getContentText()).trim() === 'true';
  if (ok) cache.put(key, '1', 300);
  return ok;
}
function admin_(d) {
  if (!adminOk_(d.token)) return { ok: false, error: 'not allowed' };
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    var s = sheet_(), last = s.getLastRow();
    if (d.action === 'admin_list') {
      var out = [];
      if (last >= 2) {
        var rng = s.getRange(2, 1, last - 1, 13), rows = rng.getValues(), fixed = false;
        rows.forEach(function (r) { if (!r[12]) { r[12] = Utilities.getUuid(); fixed = true; } });
        if (fixed) rng.setValues(rows);                          // old rows get an ID the first time
        for (var i = rows.length - 1; i >= 0 && out.length < 400; i--) {
          var r = rows[i];
          out.push({
            id: String(r[12]), time: r[0] instanceof Date ? r[0].toISOString() : String(r[0]), name: String(r[1]), city: String(r[2]), rating: half_(r[3]) || Number(r[3]) || 0,
            product: String(r[4]), text: String(r[5]), status: String(r[6]).toLowerCase().trim() || 'held', flags: String(r[7]),
            where: where_(r[8]), photos: urls_(r[10]), photosShown: String(r[11]).toLowerCase().trim() === 'yes'
          });
        }
      }
      return { ok: true, v: VERSION, reviews: out };
    }
    if (d.action === 'admin_set') {
      var ids = last >= 2 ? s.getRange(2, 13, last - 1, 1).getValues() : [], row = 0;
      for (var k = 0; k < ids.length; k++) if (String(ids[k][0]) === String(d.id)) { row = k + 2; break; }
      if (!row) return { ok: false, error: 'not found' };
      if (d.status && ['approved', 'held', 'hidden'].indexOf(d.status) > -1) s.getRange(row, 7).setValue(d.status);
      if (d.where && ['all', 'site', 'product'].indexOf(d.where) > -1) s.getRange(row, 9).setValue(d.where);
      if (d.photosShown === true || d.photosShown === false) s.getRange(row, 12).setValue(d.photosShown ? 'yes' : 'no');
      return { ok: true };
    }
    return { ok: false, error: 'unknown action' };
  } finally { lock.releaseLock(); }
}

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    if (d.action === 'admin_list' || d.action === 'admin_set') return out_(admin_(d));
    return out_(submit_(d));
  } catch (err) { return out_({ ok: false, error: 'error' }); }
}
function doGet(e) {
  var v2 = !!(e && e.parameter && String(e.parameter.v) === '2');
  return out_(list_(v2));
}
