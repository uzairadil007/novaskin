/**
 * Nova Skin — automatic reviews (Google Apps Script)
 * Paste this whole file into a Google Sheet's Apps Script editor, then Deploy > New deployment > Web app
 * (Execute as: Me, Who has access: Anyone). See README.md.
 *
 * What it does
 *  - Customers' reviews arrive as new rows in the "Reviews" sheet.
 *  - A clean review is "approved" at once and the website shows it automatically.
 *  - A review that looks risky is set to "held" (not shown) with the reason in the Flags column.
 *    To publish a held review, change its Status to "approved". To take any review down, change it to "hidden".
 *  - Low star ratings are NOT hidden: honest reviews of every rating are shown.
 */
var SHEET = 'Reviews';
var HEAD = ['Time', 'Name', 'City', 'Rating', 'Product', 'Review', 'Status', 'Flags'];
var PRODUCTS = ['p1', 'p2', 'p5', 'p6', 'p7', 'p8'];            // product ids used on the website
var MAX_PER_HOUR = 20;                                           // more than this in an hour are held for you to check
var BAD = /\b(fuck\w*|shit\w*|bitch\w*|asshole|bastard|slut|whore|harami|kutta|kutti|kamina|gandu)\b/i;
var CLAIMS = /\b(cure[sd]?|guarantee[sd]?|miracle|permanent(ly)?|100\s*%|doctor|dermatologist|prescri\w+|cancer|eczema|psoriasis|pcos|diabet\w+|pregnan\w+)\b/i;
var LINKS = /(https?:\/\/|www\.|\.com\b|\.pk\b|@\w+\.\w+|\b\d{10,}\b)/i;

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var s = ss.getSheetByName(SHEET);
  if (!s) { s = ss.insertSheet(SHEET); s.appendRow(HEAD); s.setFrozenRows(1); s.getRange('F:F').setWrap(true); s.setColumnWidth(6, 420); }
  return s;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function safe_(v, max) {                                         // plain text only; stops spreadsheet formulas
  v = String(v == null ? '' : v).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    if (d.hp) return out_({ ok: true, status: 'held' });         // bots fill the hidden field
    var name = safe_(d.name, 40), city = safe_(d.city, 40), text = safe_(d.text, 800);
    var rating = Math.round(Number(d.rating)), product = safe_(d.product, 10);
    if (!name || text.length < 15 || !(rating >= 1 && rating <= 5) || d.permission !== true) return out_({ ok: false, error: 'invalid' });
    if (PRODUCTS.indexOf(product) < 0) product = '';
    var flags = [];
    if (BAD.test(text + ' ' + name)) flags.push('language');
    if (CLAIMS.test(text)) flags.push('health claim');
    if (LINKS.test(text + ' ' + name + ' ' + city)) flags.push('link/number');
    var lock = LockService.getScriptLock(); lock.waitLock(10000);
    try {
      var s = sheet_(), cache = CacheService.getScriptCache();
      var n = Number(cache.get('hourly') || 0) + 1; cache.put('hourly', String(n), 3600);
      if (n > MAX_PER_HOUR) flags.push('too many at once');
      var last = s.getLastRow(), from = Math.max(2, last - 200), dup = false;
      if (last >= 2) s.getRange(from, 1, last - from + 1, 8).getValues().forEach(function (r) {
        if (String(r[5]).toLowerCase() === text.toLowerCase()) dup = true;
      });
      if (dup) flags.push('duplicate');
      var status = flags.length ? 'held' : 'approved';
      var when = new Date();
      s.appendRow([when, name, city, rating, product, text, status, flags.join(', ')]);
      var review = { name: name, city: city, rating: rating, product: product, date: Utilities.formatDate(when, 'UTC', 'yyyy-MM-dd'), text: text, verified: false };
      return out_({ ok: true, status: status, review: status === 'approved' ? review : null });
    } finally { lock.releaseLock(); }
  } catch (err) { return out_({ ok: false, error: 'error' }); }
}

function doGet(e) {
  var s = sheet_(), last = s.getLastRow(), list = [];
  if (last >= 2) {
    var rows = s.getRange(2, 1, last - 1, 8).getValues();
    for (var i = rows.length - 1; i >= 0 && list.length < 60; i--) {
      var r = rows[i];
      if (String(r[6]).toLowerCase() !== 'approved') continue;
      list.push({ name: String(r[1]), city: String(r[2]), rating: Number(r[3]), product: String(r[4]), date: Utilities.formatDate(new Date(r[0]), 'UTC', 'yyyy-MM-dd'), text: String(r[5]), verified: false });
    }
  }
  return out_(list);
}
