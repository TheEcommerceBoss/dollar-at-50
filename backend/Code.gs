/**
 * Dollar @ 50: reservation desk.
 * Google Apps Script bound to a Google Sheet. It saves every reservation as a row
 * and emails the guest their e-invite from your own Gmail account.
 * Setup steps are in README.md. Only SITE_URL below needs editing.
 */

// The public address of the invitation website, no trailing slash.
// Example: 'https://dollarat50.netlify.app'
var SITE_URL = 'https://www.dollar-at-50.online';

var SENDER_NAME = 'Dollar @ 50';
// Emails go out from this address through Brevo once the script property BREVO_API_KEY is set
// (Project Settings > Script properties). Without the key, or if Brevo fails, Gmail is used instead.
var FROM_EMAIL = 'rsvp@dollar-at-50.online';
var REPLY_TO = '';            // optional: an address guests can reply to
var MAX_SEATS_PER_BOOKING = 4;
var MAX_TOTAL_SEATS = 0;      // 0 = no limit. Set a number to close reservations when full.
var SHEET_NAME = 'Reservations';
var HEADERS = ['Timestamp', 'Code', 'Name', 'Email', 'Phone', 'Seats', 'Birthday wish', 'Email status'];

/** Run once from the editor: creates the sheet, asks for permissions, starts the hourly retry. */
function setup() {
  getSheet_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'sendPending') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sendPending').timeBased().everyHours(1).create();
  Logger.log('Ready. Emails left today: ' + MailApp.getRemainingDailyQuota());
}

function doGet() {
  // Reports which version is published and whether the Brevo key is present (never the key itself).
  return json_({ ok: true, service: 'Dollar @ 50 reservations', version: 4, from: FROM_EMAIL,
    brevoKey: !!PropertiesService.getScriptProperties().getProperty('BREVO_API_KEY') });
}

/** Pick this in the dropdown and press Run. The Execution log then says, in plain words, whether Brevo is ready. */
function checkBrevo() {
  var props = PropertiesService.getScriptProperties().getProperties();
  var key = props.BREVO_API_KEY;
  if (!key) {
    Logger.log('PROBLEM: no script property named BREVO_API_KEY. Properties found: ' + (Object.keys(props).join(', ') || 'none'));
    return;
  }
  if (key !== key.trim()) Logger.log('WARNING: the key has spaces around it. Delete the property and paste the key again.');
  var res = UrlFetchApp.fetch('https://api.brevo.com/v3/account', { headers: { 'api-key': key.trim() }, muteHttpExceptions: true });
  if (res.getResponseCode() === 200) Logger.log('OK: Brevo accepted the key. Now publish a New version under Deploy > Manage deployments.');
  else Logger.log('PROBLEM: Brevo answered ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var d = JSON.parse(e.postData.contents || '{}');
    if (d.website) return json_({ ok: true, code: 'D50-00000', emailStatus: 'sent' }); // honeypot

    var name = clean_(d.name, 60);
    var email = clean_(d.email, 120).toLowerCase();
    var phone = clean_(d.phone, 24);
    var note = clean_(d.note, 400);
    var seats = Math.max(1, Math.min(MAX_SEATS_PER_BOOKING, parseInt(d.guests, 10) || 1));
    if (name.length < 2) return json_({ ok: false, error: 'Please tell us your full name.' });
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email)) return json_({ ok: false, error: 'That email address does not look right.' });
    if (phone.replace(/\D/g, '').length < 7) return json_({ ok: false, error: 'Please add a phone number.' });

    lock.waitLock(20000);
    var sheet = getSheet_();
    var rows = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADERS.length).getValues() : [];

    // One reservation per email address: return the existing one instead of a duplicate.
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][3]).toLowerCase() === email) {
        return json_({ ok: true, duplicate: true, code: rows[i][1], name: rows[i][2], guests: Number(rows[i][5]) || 1,
          emailStatus: String(rows[i][7]).indexOf('SENT') === 0 ? 'sent' : 'queued' });
      }
    }
    if (MAX_TOTAL_SEATS > 0) {
      var taken = rows.reduce(function (n, r) { return n + (Number(r[5]) || 0); }, 0);
      if (taken + seats > MAX_TOTAL_SEATS) {
        return json_({ ok: false, error: 'Reservations are now full. Please call 0803 800 1267 and we will do our best for you.' });
      }
    }

    var code = newCode_(rows);
    // Text values start with an apostrophe so the sheet never treats them as formulas.
    sheet.appendRow([new Date(), code, safe_(name), safe_(email), safe_(phone), seats, safe_(note), 'PENDING']);
    var row = sheet.getLastRow();
    lock.releaseLock();

    var status = trySend_(name, email, seats, code);
    sheet.getRange(row, 8).setValue(status);
    return json_({ ok: true, code: code, name: name, guests: seats, emailStatus: status.indexOf('SENT') === 0 ? 'sent' : 'queued' });
  } catch (err) {
    return json_({ ok: false, error: 'The reservation could not be saved. Please try again.' });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/** Runs every hour: sends any e-invite that could not go out earlier (for example when the daily Gmail limit was reached). */
function sendPending() {
  var sheet = getSheet_();
  if (sheet.getLastRow() < 2) return;
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADERS.length).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][7]).indexOf('SENT') === 0) continue;
    if (!PropertiesService.getScriptProperties().getProperty('BREVO_API_KEY') && MailApp.getRemainingDailyQuota() < 1) return;
    var status = trySend_(String(rows[i][2]), String(rows[i][3]), Number(rows[i][5]) || 1, String(rows[i][1]));
    sheet.getRange(i + 2, 8).setValue(status);
  }
}

/* ------------------------------------------------------------------ helpers */

function trySend_(name, email, seats, code) {
  var stamp = function () { return Utilities.formatDate(new Date(), 'Africa/Lagos', 'dd MMM HH:mm'); };
  var subject = 'Your seat is reserved: Dollar @ 50';
  var html = emailHtml_(name, seats, code);
  var text = emailText_(name, seats, code);
  var problem = '';

  // 1. Brevo, sending from the event's own address.
  var key = (PropertiesService.getScriptProperties().getProperty('BREVO_API_KEY') || '').trim();
  if (key) {
    try {
      var body = SITE_URL ? html.replace('cid:card', SITE_URL + '/assets/img/invite-card.jpg')
                          : html.replace(/<tr id="card">[\s\S]*?<\/tr>/, '');
      var payload = { sender: { name: SENDER_NAME, email: FROM_EMAIL }, to: [{ email: email, name: name }],
        subject: subject, htmlContent: body, textContent: text };
      if (REPLY_TO) payload.replyTo = { email: REPLY_TO };
      var res = UrlFetchApp.fetch('https://api.brevo.com/v3/smtp/email', { method: 'post', contentType: 'application/json',
        headers: { 'api-key': key }, payload: JSON.stringify(payload), muteHttpExceptions: true });
      if (res.getResponseCode() >= 200 && res.getResponseCode() < 300) return 'SENT ' + stamp() + ' (' + FROM_EMAIL + ')';
      problem = 'Brevo ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 60);
    } catch (err) {
      problem = 'Brevo ' + String(err.message || err).slice(0, 60);
    }
  }

  // 2. Gmail, as the fallback (or the only route when no Brevo key is set).
  try {
    if (MailApp.getRemainingDailyQuota() < 1) return 'PENDING (daily email limit reached' + (problem ? '; ' + problem : '') + ')';
    var options = { name: SENDER_NAME, htmlBody: html };
    if (REPLY_TO) options.replyTo = REPLY_TO;
    if (SITE_URL) {
      try {
        var card = UrlFetchApp.fetch(SITE_URL + '/assets/img/invite-card.jpg', { muteHttpExceptions: true });
        if (card.getResponseCode() === 200) {
          options.inlineImages = { card: card.getBlob().setName('Dollar-at-50-invite.jpg') };
        }
      } catch (ignore) {}
    }
    if (!options.inlineImages) options.htmlBody = options.htmlBody.replace(/<tr id="card">[\s\S]*?<\/tr>/, '');
    MailApp.sendEmail(email, subject, text, options);
    return 'SENT ' + stamp() + (key ? ' (Gmail fallback; ' + problem + ')' : '');
  } catch (err) {
    return 'PENDING (' + String(err.message || err).slice(0, 80) + ')';
  }
}

function personalLink_(name, seats, code) {
  return SITE_URL ? SITE_URL + '/?c=' + encodeURIComponent(code) + '&n=' + encodeURIComponent(name) + '&g=' + seats : '';
}

function emailText_(name, seats, code) {
  var link = personalLink_(name, seats, code);
  return 'Dear ' + name + ',\n\n' +
    'Your reservation for Dollar @ 50, Idowu Lamidi\'s birthday celebration, is confirmed.\n\n' +
    'Reservation code: ' + code + '\nSeats: ' + seats + '\n' +
    'Date: Tuesday 22 December 2026\nTime: 1:00 PM\nVenue: Durbar Stadium, Oyo State\n\n' +
    (link ? 'Your personal e-invite: ' + link + '\n\n' : '') +
    'RSVP: 0803 800 1267 or +1 (647) 721-4661\n\nWe look forward to celebrating with you.';
}

function emailHtml_(name, seats, code) {
  var link = personalLink_(name, seats, code);
  var cal = 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
    '&text=' + encodeURIComponent("Dollar @ 50: Idowu Lamidi's Birthday Celebration") +
    '&dates=20261222T120000Z/20261222T200000Z&location=' + encodeURIComponent('Durbar Stadium, Oyo State, Nigeria');
  var map = 'https://www.google.com/maps/search/?api=1&query=Durbar+Stadium+Oyo+Nigeria';
  var gold = '#c9a45c', cream = '#f2e9d8', ink = '#0b0a07';
  var btn = function (href, label, solid) {
    return '<a href="' + href + '" style="display:inline-block;margin:6px 4px;padding:14px 26px;border-radius:40px;border:1px solid ' + gold + ';' +
      (solid ? 'background:' + gold + ';color:#1a1407;' : 'color:#f1dca0;') +
      'font:600 12px Arial,sans-serif;letter-spacing:2px;text-transform:uppercase;text-decoration:none">' + label + '</a>';
  };
  var cell = function (label, a, b) {
    return '<td width="33%" align="center" style="padding:14px 6px;border-left:1px solid #3a3222">' +
      '<div style="font:11px Arial,sans-serif;letter-spacing:3px;color:' + gold + ';text-transform:uppercase">' + label + '</div>' +
      '<div style="font:bold 18px Georgia,serif;color:' + cream + ';padding-top:8px">' + a + '</div>' +
      '<div style="font:13px Arial,sans-serif;color:#b9b09c;padding-top:4px">' + b + '</div></td>';
  };
  return '<div style="margin:0;padding:0;background:' + ink + '">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' + ink + '"><tr><td align="center" style="padding:28px 12px">' +
    '<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#13110c;border:1px solid #5a4a26">' +
    '<tr><td align="center" style="padding:40px 28px 8px">' +
      '<div style="font:12px Arial,sans-serif;letter-spacing:5px;color:' + gold + ';text-transform:uppercase">Reservation confirmed</div>' +
      '<div style="font:bold 44px Georgia,serif;color:#e9cf88;padding-top:16px;letter-spacing:2px">DOLLAR @ 50</div>' +
      '<div style="font:italic 19px Georgia,serif;color:' + cream + ';padding-top:8px">Idowu Lamidi&rsquo;s Birthday Celebration</div>' +
    '</td></tr>' +
    '<tr><td style="padding:22px 34px 6px;font:17px/1.6 Georgia,serif;color:' + cream + '">' +
      'Dear ' + esc_(name) + ',<br><br>Thank you. ' + (seats > 1 ? seats + ' seats are' : 'Your seat is') +
      ' reserved, and the celebrant is looking forward to having you there. Your e-invite is below. Please keep it on your phone for the day.' +
    '</td></tr>' +
    '<tr><td align="center" style="padding:18px 34px">' +
      '<table role="presentation" cellpadding="0" cellspacing="0" style="border:1px dashed ' + gold + '"><tr><td align="center" style="padding:16px 34px">' +
        '<div style="font:11px Arial,sans-serif;letter-spacing:4px;color:' + gold + ';text-transform:uppercase">Admit</div>' +
        '<div style="font:bold 24px Georgia,serif;color:' + cream + ';padding-top:6px">' + esc_(name) + '</div>' +
        '<div style="font:13px Arial,sans-serif;letter-spacing:3px;color:#e9cf88;padding-top:8px;text-transform:uppercase">' +
          (seats > 1 ? 'Admits ' + seats : 'Admits one') + ' &nbsp;&middot;&nbsp; ' + esc_(code) + '</div>' +
      '</td></tr></table>' +
    '</td></tr>' +
    '<tr><td style="padding:6px 28px 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #3a3222;border-bottom:1px solid #3a3222"><tr>' +
      cell('Date', 'Tuesday', '22 December 2026').replace('border-left:1px solid #3a3222', 'border-left:0') +
      cell('Time', '1:00 PM', 'West Africa Time') + cell('Venue', 'Durbar Stadium', 'Oyo State') +
    '</tr></table></td></tr>' +
    '<tr><td align="center" style="padding:16px 22px 6px">' +
      (link ? btn(link, 'Open my e-invite', true) : '') + btn(cal, 'Add to calendar', false) + btn(map, 'Directions', false) +
    '</td></tr>' +
    '<tr id="card"><td align="center" style="padding:22px 28px 6px"><img src="cid:card" width="420" alt="Dollar @ 50 invitation" style="display:block;width:100%;max-width:420px;height:auto;border:1px solid #5a4a26"></td></tr>' +
    '<tr><td align="center" style="padding:22px 30px 6px;font:12px/1.9 Arial,sans-serif;letter-spacing:2px;color:#b9b09c;text-transform:uppercase">' +
      '<span style="color:' + gold + '">Music by</span><br>K1 De Ultimate &middot; King Saheed Osupa &middot; Teni Makanaki &middot; Skales<br>Beriola &middot; Vickeyz &middot; Rasheed Apala &middot; Ajobiewe<br>' +
      '<span style="color:' + gold + '">Hosts</span><br>MC Ajele &middot; Masoyinbo' +
    '</td></tr>' +
    '<tr><td align="center" style="padding:20px 30px 36px;font:13px/1.7 Arial,sans-serif;color:#8f8672">' +
      'RSVP 0803 800 1267 &middot; +1 (647) 721-4661<br>You received this email because a seat was reserved with this address for Dollar @ 50.' +
    '</td></tr>' +
    '</table></td></tr></table></div>';
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function newCode_(rows) {
  var used = {}, chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', code;
  rows.forEach(function (r) { used[r[1]] = true; });
  do {
    code = 'D50-';
    for (var i = 0; i < 5; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
  } while (used[code]);
  return code;
}

function clean_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); }
function safe_(v) { return /^[=+\-@]/.test(v) ? "'" + v : v; }
function esc_(v) { return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
