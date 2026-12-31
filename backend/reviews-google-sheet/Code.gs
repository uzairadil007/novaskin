/**
 * Nova Skin — reviews in a Google Sheet (Google Apps Script)
 * Paste this whole file into the Sheet's Apps Script editor, then Deploy > New deployment > Web app
 * (Execute as: Me, Who has access: Anyone). See ../README.md.
 *
 * How it works
 *  - Every review a customer submits becomes a new row in the "Reviews" tab.
 *  - 4 and 5 star reviews are set to "approved" and appear on the website by themselves.
 *  - 1, 2 and 3 star reviews are set to "held". They do NOT appear until you read them and change Status to "approved".
 *  - A review of any rating is also held if it has a link or phone number, bad language, a health claim,
 *    is a duplicate, or if more than 20 arrive in an hour. The Flags column says why.
 *
 * You control each review with these columns
 *  - Status    : approved = shown   |   held = waiting for you   |   hidden = taken down
 *  - Where     : home = the Reviews section on the home page (default)
 *                a product id (p1, p2, p5, p6, p7, p8) = inside that product's window
 *                several, separated by commas: "home,p5"
 *  - Show from : leave empty to show at once, or type a date (2027-01-20) to publish from that day
 */
var SHEET = 'Reviews';
var HEAD = ['Time', 'Name', 'City', 'Rating', 'Product', 'Review', 'Status', 'Flags', 'Where', 'Show from'];
var PRODUCTS = ['p1', 'p2', 'p5', 'p6', 'p7', 'p8'];
var MAX_PER_HOUR = 20;
var AUTO_APPROVE_FROM = 4;                                       // 4 and 5 stars go live at once
var BAD = /\b(fuck\w*|shit\w*|bitch\w*|asshole|bastard|slut|whore|harami|kutta|kutti|kamina|gandu)\b/i;
var CLAIMS = /\b(cure[sd]?|guarantee[sd]?|miracle|permanent(ly)?|100\s*%|doctor|dermatologist|prescri\w+|cancer|eczema|psoriasis|pcos|diabet\w+|pregnan\w+)\b/i;
var LINKS = /(https?:\/\/|www\.|\.com\b|\.pk\b|@\w+\.\w+|\b\d{10,}\b)/i;

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var s = ss.getSheetByName(SHEET);
  if (!s) {
    s = ss.insertSheet(SHEET);
    s.appendRow(HEAD); s.setFrozenRows(1);
    s.getRange('A1:J1').setFontWeight('bold').setBackground('#710014').setFontColor('#ffffff');
    s.setColumnWidth(6, 420); s.setColumnWidth(8, 220); s.setColumnWidth(9, 110); s.setColumnWidth(10, 110);
    s.getRange('F:F').setWrap(true);
    s.getRange('G2:G2000').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['approved', 'held', 'hidden'], true).build());
  }
  return s;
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

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    if (d.hp) return out_({ ok: true, status: 'held' });         // bots fill the hidden field
    var name = safe_(d.name, 40), city = safe_(d.city, 40), text = safe_(d.text, 800);
    var rating = Math.round(Number(d.rating)), product = safe_(d.product, 10);
    if (!name || text.length < 15 || !(rating >= 1 && rating <= 5) || d.permission !== true) return out_({ ok: false, error: 'invalid' });
    if (PRODUCTS.indexOf(product) < 0) product = '';
    var flags = [];
    if (rating < AUTO_APPROVE_FROM) flags.push('low rating - your decision');
    if (BAD.test(text + ' ' + name)) flags.push('language');
    if (CLAIMS.test(text)) flags.push('health claim');
    if (LINKS.test(text + ' ' + name + ' ' + city)) flags.push('link/number');
    var lock = LockService.getScriptLock(); lock.waitLock(10000);
    try {
      var s = sheet_(), cache = CacheService.getScriptCache();
      var n = Number(cache.get('hourly') || 0) + 1; cache.put('hourly', String(n), 3600);
      if (n > MAX_PER_HOUR) flags.push('too many at once');
      var last = s.getLastRow(), from = Math.max(2, last - 200), dup = false;
      if (last >= 2) s.getRange(from, 1, last - from + 1, 6).getValues().forEach(function (r) {
        if (String(r[5]).toLowerCase() === text.toLowerCase()) dup = true;
      });
      if (dup) flags.push('duplicate');
      var status = flags.length ? 'held' : 'approved';
      var when = new Date();
      s.appendRow([when, name, city, rating, product, text, status, flags.join(', '), 'home', '']);
      var review = { name: name, city: city, rating: rating, product: product, date: Utilities.formatDate(when, 'UTC', 'yyyy-MM-dd'), text: text, verified: false, where: 'home' };
      return out_({ ok: true, status: status, review: status === 'approved' ? review : null });
    } finally { lock.releaseLock(); }
  } catch (err) { return out_({ ok: false, error: 'error' }); }
}

function doGet(e) {
  var s = sheet_(), last = s.getLastRow(), list = [], now = new Date();
  if (last >= 2) {
    var rows = s.getRange(2, 1, last - 1, 10).getValues();
    for (var i = rows.length - 1; i >= 0 && list.length < 100; i--) {
      var r = rows[i];
      if (String(r[6]).toLowerCase().trim() !== 'approved') continue;
      var from = day_(r[9]);
      if (from && from > now) continue;                          // scheduled for later
      list.push({
        name: String(r[1]), city: String(r[2]), rating: Number(r[3]), product: String(r[4]),
        date: Utilities.formatDate(from || new Date(r[0]), 'UTC', 'yyyy-MM-dd'), text: String(r[5]), verified: false,
        where: String(r[8] || 'home').toLowerCase().replace(/\s+/g, '')
      });
    }
  }
  return out_(list);
}
