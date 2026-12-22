/**
 * Blakus Local: the Google Sheet and the daily email.
 * 1. Run setup() once.  2. Deploy as a web app (Execute as: Me, Access: Anyone).
 * After every change here: Deploy > Manage deployments > pencil > New version > Deploy.
 * The next line means: this script may open only this one Sheet, not the other files of the owner.
 * @OnlyCurrentDoc
 */
var AGENCY = 'Blakus Local';
var ZONE = 'Europe/Riga';
var TABS = {
  Ledger: ['Task ID', 'Timestamp', 'Assigned By', 'Agent Name', 'Task Description', 'Priority', 'Status', 'Output / Result Link', 'Completion Time',
    'Title', 'Deadline', 'Started', 'Blocked Reason', 'KPIs'],
  Outputs: ['Output ID', 'Task ID', 'Created', 'Agent Name', 'Title', 'Content'],
  Chat: ['Message ID', 'Time', 'Chat With', 'From', 'Text'],
  // The main records of this agency: leads (new cafes) and posts (drafts and published).
  Records: ['Record ID', 'Type', 'Created', 'Task ID', 'Name', 'Company', 'Place', 'Platform', 'Source', 'Status', 'Published At', 'Published Link', 'Notes', 'Key']
};
var PREFIX = { Ledger: 'T', Outputs: 'O', Chat: 'M', Records: 'R' };
var STATUSES = ['Queued', 'In Progress', 'Blocked', 'Completed'];
var AGENTS = ['Project Manager', 'Opening Scout', 'Presence Checker', 'Calendar Planner', 'Content Writer', 'Offer Maker', 'Quality Guard', 'Results Analyst'];

/** Run this once. It makes the tabs and the secret. It never deletes rows. startEmails() makes the evening timer. */
function setup() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL); // Google asks again if a permission box was not ticked
  var book = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABS).forEach(function (name) {
    var sheet = book.getSheetByName(name) || book.insertSheet(name);
    sheet.getRange(1, 1, sheet.getMaxRows(), TABS[name].length).setNumberFormat('@'); // plain text
    sheet.getRange(1, 1, 1, TABS[name].length).setValues([TABS[name]]).setFontWeight('bold').setBackground('#0b6150').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
  });
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('WEBHOOK_SECRET')) props.setProperty('WEBHOOK_SECRET', Utilities.getUuid() + Utilities.getUuid());
  props.setProperty('SHEET_URL', book.getUrl());
  Logger.log('Ready. The secret is in Project Settings > Script properties > WEBHOOK_SECRET. No email is sent until you run startEmails.');
}

// Run this once, when the daily emails may start. Before that, no email leaves this script.
function startEmails() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'eveningCheck') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('eveningCheck').timeBased().everyDays(1).atHour(21).inTimezone(ZONE).create();
  PropertiesService.getScriptProperties().setProperty('EMAILS', 'on');
  Logger.log('The daily emails are on.');
}

function doGet() { return reply({ ok: true, service: AGENCY + ' sheet' }); }

/** The only door to the Sheet. Every request must carry the secret. */
function doPost(e) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    var body = JSON.parse(e.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty('WEBHOOK_SECRET');
    if (!secret || body.secret !== secret) return reply({ ok: false, error: 'wrong secret' });
    var action = Object.prototype.hasOwnProperty.call(ACTIONS, body.action) ? ACTIONS[body.action] : null;
    if (!action) return reply({ ok: false, error: 'unknown action' });
    if (!READ_ONLY[body.action]) { lock.waitLock(25000); locked = true; } // one writer at a time
    var cache = CacheService.getScriptCache();
    var before = locked && body.ask && cache.get('ask-' + body.ask); // the same request again: its answer got lost
    if (before) return reply(JSON.parse(before));
    var result = action(body) || {};
    if (locked) SpreadsheetApp.flush();
    result.ok = result.ok !== false;
    var saved = JSON.stringify(result);
    if (locked && body.ask && saved.length < 30000) cache.put('ask-' + body.ask, saved, 600); // 10 minutes
    return reply(result);
  } catch (err) {
    return reply({ ok: false, error: String(err && err.message || err) });
  } finally {
    if (locked) lock.releaseLock();
  }
}

var READ_ONLY = { read: true, output: true, chat: true };
var ACTIONS = {
  // Everything the website needs, in one call. The long texts stay behind.
  read: function () {
    return { tasks: rows('Ledger'), records: rows('Records'), outputs: rows('Outputs', 5), sheetUrl: prop('SHEET_URL') };
  },
  output: function (b) { return { output: find('Outputs', b.id) }; },
  chat: function (b) {
    return { messages: rows('Chat').filter(function (m) { return m['Chat With'] === b.chatWith; }).slice(-200) };
  },
  say: function (b) { return { ids: add('Chat', b.messages) }; },
  addTask: function (b) {
    if (AGENTS.indexOf(b.task['Agent Name']) < 0) throw new Error('unknown employee');
    b.task.Status = 'Queued';
    return { id: add('Ledger', [b.task])[0] };
  },
  // Only one worker can start a task: the second one gets started = false.
  startTask: function (b) {
    var task = find('Ledger', b.id);
    if (!task || task.Status !== 'Queued') return { started: false };
    change('Ledger', b.id, { Status: 'In Progress', Started: b.time, 'Blocked Reason': '' });
    return { started: true };
  },
  // Saves the result, the new records and the new status together.
  finishTask: function (b) {
    var task = find('Ledger', b.id);
    if (!task) throw new Error('no task ' + b.id);
    if (task.Status !== 'In Progress' || task.Started !== b.started) return { saved: false };
    var done = { Status: 'Completed', 'Completion Time': b.time, KPIs: b.kpis || '', 'Blocked Reason': '' };
    var added = [];
    if (b.records && b.records.length) {
      var known = {};
      rows('Records').forEach(function (r) { if (r.Key) known[r.Key] = true; });
      added = add('Records', b.records.filter(function (r) {
        if (r.Key && known[r.Key]) return false; // the same lead is never saved twice
        if (r.Key) known[r.Key] = true;
        return true;
      }));
    }
    if (b.records && b.records.length) done.KPIs = done.KPIs.replace(/(leads_found|posts_drafted|offers_drafted)=\d+/, '$1=' + added.length); // count only what was really saved
    (b.updates || []).forEach(function (u) { // a post that was published in the meantime stays published
      var now = find('Records', u.id);
      if (now && now.Status !== 'Published') change('Records', u.id, u.fields);
    });
    var out = add('Outputs', [b.output])[0];
    done['Output / Result Link'] = b.site ? b.site + '/?output=' + out : out;
    change('Ledger', b.id, done);
    return { saved: true, output: out, records: added };
  },
  blockTask: function (b) {
    var task = find('Ledger', b.id);
    if (!task || task.Status === 'Completed' && !b.force) return { saved: false };
    if (b.started && task.Started !== b.started) return { saved: false }; // it was started again in the meantime
    change('Ledger', b.id, { Status: 'Blocked', 'Blocked Reason': b.reason, 'Completion Time': '' });
    return { saved: true };
  },
  // The Boss adds a note and tries again.
  retryTask: function (b) {
    var task = find('Ledger', b.id);
    if (!task || task.Status !== 'Blocked') return { saved: false };
    var text = task['Task Description'] + (b.note ? '\nNote from the Boss: ' + b.note : '');
    change('Ledger', b.id, { Status: 'Queued', 'Task Description': text, Started: '', 'Blocked Reason': '' });
    return { saved: true };
  },
  publishPost: function (b) {
    var post = find('Records', b.id);
    if (!post || post.Type !== 'Post') return { saved: false };
    change('Records', b.id, { Status: 'Published', Platform: b.platform, 'Published Link': b.link, 'Published At': b.time });
    return { saved: true };
  },
  // The daily work runs once per day: only the first run gets claimed = true. The same run may ask twice.
  claimDay: function (b) {
    if (b.site) PropertiesService.getScriptProperties().setProperty('SITE_URL', b.site);
    var last = prop('LAST_DAILY');
    if (last.slice(0, 10) === b.day) return { claimed: Boolean(b.run) && last === b.day + ' ' + b.run };
    PropertiesService.getScriptProperties().setProperty('LAST_DAILY', b.day + ' ' + (b.run || ''));
    return { claimed: true };
  },
  report: function (b) { return sendReport(!!b.preview); },
  // Slows down password guessing. Five wrong tries = wait 15 minutes.
  loginTry: function (b) {
    var cache = CacheService.getScriptCache();
    var key = 'login-' + b.who;
    if (b.success) { cache.remove(key); return {}; }
    var n = Number(cache.get(key) || 0) + 1;
    cache.put(key, String(n), 900);
    return { tries: n, password: prop('PASSWORD_HASH') };
  },
  // "Forgot password?": sends a code to the owner of this script. The code works for 15 minutes.
  forgotPassword: function () {
    var cache = CacheService.getScriptCache();
    var now = new Date().getTime();
    var old = JSON.parse(cache.get('reset') || 'null');
    if (old && now - old.made < 120000) return { wait: 'A code was just sent. Look in the Gmail inbox and in Spam. You can ask again in 2 minutes.' };
    var day = Utilities.formatDate(new Date(), ZONE, 'yyyy-MM-dd');
    var sent = prop('RESETS').split(' ');
    var n = sent[0] === day ? Number(sent[1]) + 1 : 1;
    if (n > 5) return { wait: 'Too many codes today. Try again tomorrow, or run "npm run password" on your computer.' };
    var code = Utilities.getUuid().slice(0, 8).toUpperCase();
    MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), name: AGENCY, subject: '[' + AGENCY + '] Code for a new password',
      body: 'Your code: ' + code + '\n\nIt works for 15 minutes. Write it on the login page of ' + AGENCY + '.\nYou did not ask for it? Then do nothing. Your password stays the same.' });
    PropertiesService.getScriptProperties().setProperty('RESETS', day + ' ' + n);
    cache.put('reset', JSON.stringify({ code: code, made: now, tries: 0 }), 900);
    return { sent: true };
  },
  resetPassword: function (b) {
    var cache = CacheService.getScriptCache();
    var reset = JSON.parse(cache.get('reset') || 'null');
    if (!reset || new Date().getTime() - reset.made > 900000) return { changed: false };
    if (reset.code !== b.code) {
      reset.tries++;
      if (reset.tries >= 5) reset.code = ''; // five wrong tries: this code is dead
      cache.put('reset', JSON.stringify(reset), 900);
      return { changed: false };
    }
    if (!b.code) return { changed: false };
    cache.remove('reset');
    return ACTIONS.setPassword(b);
  },
  // Only the hash is saved, in the script properties. It is never in the Sheet.
  setPassword: function (b) {
    if (!/^[0-9a-f]{32}:[0-9a-f]{64}$/.test(b.hash)) throw new Error('wrong hash');
    PropertiesService.getScriptProperties().setProperty('PASSWORD_HASH', b.hash);
    return { changed: true };
  }
};

/* ---------- the daily email ---------- */

/** The evening timer. If the daily report did not go out yet, send it now. */
function eveningCheck() {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { sendReport(false); } finally { lock.releaseLock(); }
}

/** One report per day, never two. */
function sendReport(preview) {
  var today = Utilities.formatDate(new Date(), ZONE, 'yyyy-MM-dd');
  var mail = buildReport(today);
  if (preview) return { sent: false, subject: mail.subject, text: mail.text, numbers: mail.numbers };
  if (prop('EMAILS') !== 'on') return { sent: false, off: true, subject: mail.subject, text: mail.text, numbers: mail.numbers };
  if (prop('LAST_REPORT') === today) return { sent: false, already: true, subject: mail.subject, text: mail.text, numbers: mail.numbers };
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: mail.subject, body: mail.text, htmlBody: mail.html, name: AGENCY });
  PropertiesService.getScriptProperties().setProperties({ LAST_REPORT: today, LAST_REPORT_AT: Utilities.formatDate(new Date(), ZONE, 'yyyy-MM-dd HH:mm:ss') });
  return { sent: true, subject: mail.subject, text: mail.text, numbers: mail.numbers };
}

/** Counts with the same rules as lib/numbers.js. A test compares the two. */
function buildReport(today) {
  var tasks = rows('Ledger');
  var records = rows('Records');
  var on = function (text) { return String(text).slice(0, 10) === today; };
  var completed = tasks.filter(function (t) { return t.Status === 'Completed' && on(t['Completion Time']); });
  var running = tasks.filter(function (t) { return t.Status === 'In Progress'; });
  var queued = tasks.filter(function (t) { return t.Status === 'Queued'; });
  var blocked = tasks.filter(function (t) { return t.Status === 'Blocked'; });
  var numbers = {
    completed: completed.length, inProgress: running.length, queued: queued.length, blocked: blocked.length,
    leads: records.filter(function (r) { return r.Type === 'Lead' && on(r.Created); }).length,
    published: records.filter(function (r) { return r.Type === 'Post' && r.Status === 'Published' && on(r['Published At']); }).length
  };
  var team = AGENTS.map(function (agent) {
    var mine = completed.filter(function (t) { return t['Agent Name'] === agent; });
    var sums = {};
    mine.forEach(function (t) {
      String(t.KPIs).split(';').forEach(function (part) {
        var pair = part.split('=');
        if (pair.length === 2) sums[pair[0].trim()] = (sums[pair[0].trim()] || 0) + Number(pair[1]);
      });
    });
    var kpis = Object.keys(sums).map(function (k) { return k.replace(/_/g, ' ') + ' ' + sums[k]; }).join(', ');
    return { agent: agent, completed: mine.length, kpis: kpis || 'no results today' };
  });
  var ranToday = tasks.filter(function (t) { return t['Assigned By'] === 'Daily schedule' && on(t.Timestamp); }).map(function (t) { return t['Agent Name']; });
  var missing = AGENTS.filter(function (a) { return ranToday.indexOf(a) < 0; });
  // Work that was finished after the last email, on an earlier day. Without this it would be in no email.
  var since = prop('LAST_REPORT_AT');
  var after = tasks.filter(function (t) { return since && t.Status === 'Completed' && t['Completion Time'] > since && t['Completion Time'].slice(0, 10) < today; });
  var site = prop('SITE_URL');
  var sheet = prop('SHEET_URL');
  var subject = '[' + AGENCY + '] Daily report ' + today;

  var text = [subject, ''];
  if (missing.length) text.push('DID NOT RUN TODAY: ' + missing.join(', '), '');
  text.push('Completed today: ' + numbers.completed, 'In progress: ' + numbers.inProgress, 'Waiting: ' + numbers.queued, 'Blocked: ' + numbers.blocked,
    'New leads today: ' + numbers.leads, 'Posts published today: ' + numbers.published, '');
  if (blocked.length) {
    text.push('BLOCKED');
    blocked.forEach(function (t) { text.push('- ' + t['Task ID'] + ' ' + t.Title + ' (' + t['Agent Name'] + '): ' + t['Blocked Reason']); });
    text.push('');
  }
  if (after.length) {
    text.push('FINISHED AFTER THE LAST EMAIL');
    after.forEach(function (t) { text.push('- ' + t['Task ID'] + ' ' + t.Title + ' (' + t['Agent Name'] + '), ' + t['Completion Time']); });
    text.push('');
  }
  text.push('THE TEAM');
  team.forEach(function (m) { text.push('- ' + m.agent + ': ' + m.completed + ' completed, ' + m.kpis); });
  text.push('');
  if (site) text.push('Website: ' + site);
  if (sheet) text.push('Google Sheet: ' + sheet);

  var box = function (label, n, colour) {
    return '<td style="padding:10px 6px;text-align:center;border:1px solid #d5dedb"><b style="font-size:24px;color:' + colour + '">' + n + '</b><br><span style="font-size:13px;color:#43534e">' + label + '</span></td>';
  };
  var html = '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#15231f;font-size:16px;line-height:1.45">' +
    '<h2 style="color:#0b6150;margin:8px 0">' + AGENCY + '<br><span style="font-size:15px;color:#43534e">Daily report ' + today + '</span></h2>' +
    (missing.length ? '<p style="background:#fdecea;padding:10px"><b>Did not run today:</b> ' + safe(missing.join(', ')) + '</p>' : '') +
    '<table style="width:100%;border-collapse:collapse"><tr>' + box('Completed', numbers.completed, '#0b6150') + box('In progress', numbers.inProgress, '#1d5fa8') + box('Blocked', numbers.blocked, '#b3261e') +
    '</tr><tr>' + box('Waiting', numbers.queued, '#43534e') + box('New leads', numbers.leads, '#0b6150') + box('Posts published', numbers.published, '#0b6150') + '</tr></table>' +
    (blocked.length ? '<h3 style="margin:18px 0 4px">Blocked</h3>' + blocked.map(function (t) {
      return '<p style="margin:6px 0"><b>' + safe(t['Task ID'] + ' ' + t.Title) + '</b><br>' + safe(t['Agent Name'] + ': ' + t['Blocked Reason']) + '</p>';
    }).join('') : '') +
    (after.length ? '<h3 style="margin:18px 0 4px">Finished after the last email</h3>' + after.map(function (t) {
      return '<p style="margin:6px 0"><b>' + safe(t['Task ID'] + ' ' + t.Title) + '</b><br>' + safe(t['Agent Name'] + ', ' + t['Completion Time']) + '</p>';
    }).join('') : '') +
    '<h3 style="margin:18px 0 4px">The team</h3>' + team.map(function (m) {
      return '<p style="margin:6px 0"><b>' + safe(m.agent) + '</b>: ' + m.completed + ' completed<br><span style="color:#43534e">' + safe(m.kpis) + '</span></p>';
    }).join('') +
    '<p style="margin:18px 0">' + (site ? '<a href="' + safe(site) + '" style="color:#0b6150">Open the website</a> &nbsp; ' : '') +
    (sheet ? '<a href="' + safe(sheet) + '" style="color:#0b6150">Open the Google Sheet</a>' : '') + '</p></div>';
  return { subject: subject, text: text.join('\n'), html: html, numbers: numbers };
}

/* ---------- small helpers ---------- */

function prop(name) { return PropertiesService.getScriptProperties().getProperty(name) || ''; }
function reply(data) { return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON); }
function safe(text) { return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function tab(name) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) throw new Error('The tab "' + name + '" is missing. Run setup() again.');
  return sheet;
}

/** All rows as objects: { 'Task ID': 'T-0001', ... }. width = read only the first columns. */
function rows(name, width) {
  var sheet = tab(name);
  var heads = TABS[name].slice(0, width || TABS[name].length);
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, heads.length).getDisplayValues().filter(function (r) { return r[0]; }).map(function (r) {
    var o = {};
    heads.forEach(function (h, i) { o[h] = r[i].charAt(0) === ' ' ? r[i].slice(1) : r[i]; });
    return o;
  });
}
function find(name, id) { return rows(name).filter(function (r) { return r[TABS[name][0]] === id; })[0] || null; }

/** Plain text only. A space in front stops = + - @ from becoming a formula. */
function clean(value) {
  var text = String(value === undefined || value === null ? '' : value).slice(0, 49000);
  return /^[=+\-@\t\r]/.test(text) ? ' ' + text : text;
}

/** Adds rows with new IDs. Call it only inside the lock. */
function add(name, list) {
  if (!list || !list.length) return [];
  var sheet = tab(name);
  var heads = TABS[name];
  var last = 0;
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getDisplayValues().forEach(function (r) { last = Math.max(last, Number(String(r[0]).split('-')[1]) || 0); });
  }
  var ids = [];
  var values = list.map(function (item) {
    last += 1;
    var id = PREFIX[name] + '-' + ('0000' + last).slice(-Math.max(4, String(last).length));
    ids.push(id);
    return heads.map(function (h, i) { return i === 0 ? id : clean(item[h]); });
  });
  var from = sheet.getLastRow() + 1;
  if (sheet.getMaxRows() < from + values.length - 1) sheet.insertRowsAfter(sheet.getMaxRows(), values.length + 200);
  sheet.getRange(from, 1, values.length, heads.length).setNumberFormat('@').setValues(values);
  return ids;
}

function change(name, id, fields) {
  if (fields.Status && name === 'Ledger' && STATUSES.indexOf(fields.Status) < 0) throw new Error('unknown status');
  var sheet = tab(name);
  var ids = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getDisplayValues() : [];
  for (var i = 0; i < ids.length; i++) {
    if (ids[i][0] !== id) continue;
    var range = sheet.getRange(i + 2, 1, 1, TABS[name].length);
    var row = range.getDisplayValues()[0];
    Object.keys(fields).forEach(function (h) {
      var c = TABS[name].indexOf(h);
      if (c > 0) row[c] = clean(fields[h]);
    });
    range.setNumberFormat('@').setValues([row]);
    return true;
  }
  return false;
}
