/**
 * Video Editing Lead Hunter: Gmail sender (Google Apps Script)
 *
 * Runs inside YOUR Google account. It receives approved emails from the
 * Lead Hunter page, keeps them in this spreadsheet, and sends them from
 * your Gmail at a safe pace:
 *   - a daily limit that ramps up (warm-up), e.g. 15/day rising to 50/day
 *   - only during sending hours, optionally skipping weekends
 *   - a random 20 to 60 second gap between emails
 *   - follow-ups only if the person has not replied
 *   - replies containing "stop", "unsubscribe", etc. go to Do Not Contact
 *   - bounced addresses are marked and never emailed again
 *
 * Setup: see the "Gmail Sender" guide in the Lead Hunter Settings section.
 */

// ===================== YOUR SETTINGS =====================
const SECRET = 'CHANGE-ME-to-a-long-random-phrase';  // "Copy my script" in the app fills this in for you
const SENDER_NAME = '';            // name recipients see, e.g. 'Alex Rivera'. Empty = your Google account name
const DAILY_START = 15;            // emails per day on the first sending day
const DAILY_STEP = 5;              // added each day after that
const DAILY_MAX = 50;              // never more than this per day
const SEND_HOUR_START = 9;         // send only from this hour...
const SEND_HOUR_END = 17;          // ...until this hour (spreadsheet time zone)
const SKIP_WEEKENDS = true;
const EMAILS_PER_RUN = 4;          // the schedule runs every 15 minutes
const MIN_GAP_SECONDS = 20;
const MAX_GAP_SECONDS = 60;
const MIN_DAYS_BETWEEN_EMAILS = 2; // never email the same person twice within this many days
// =========================================================

const QUEUE_SHEET = 'Queue';
const LOG_SHEET = 'Send Log';
const DNC_SHEET = 'Do Not Contact';
const LEADS_SHEET = 'Leads';

const QUEUE_HEADERS = ['id', 'leadId', 'to', 'leadName', 'subject', 'body', 'follow1', 'follow2',
  'follow1Days', 'follow2Days', 'state', 'queuedAt', 'firstSentAt', 'lastSentAt', 'note'];
const LEAD_HEADERS = ['id', 'name', 'source', 'niche', 'country', 'email', 'instagram', 'phone', 'linkedin',
  'channelUrl', 'subscribers', 'score', 'temperature', 'status', 'latestVideo', 'notes', 'addedAt', 'updatedAt'];
const STOP_WORDS = /\b(stop|unsubscribe|remove me|take me off|not interested|no thanks|don'?t (email|contact) me)\b/i;
const ACTIVE_STATES = ['sent', 'followup1', 'followup2', 'done'];

/** Run once from the editor: creates the sheets and the 15-minute schedule. */
function setup() {
  getSheet_(QUEUE_SHEET, QUEUE_HEADERS);
  getSheet_(LOG_SHEET, ['sentAt', 'id', 'to', 'step']);
  getSheet_(DNC_SHEET, ['email or @domain', 'addedAt', 'reason']);
  getSheet_(LEADS_SHEET, LEAD_HEADERS);

  ScriptApp.getProjectTriggers().forEach(function(trigger) {
    if (trigger.getHandlerFunction() === 'processQueue') ScriptApp.deleteTrigger(trigger);
  });
  ScriptApp.newTrigger('processQueue').timeBased().everyMinutes(15).create();

  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('START_DATE')) props.setProperty('START_DATE', todayKey_());
  Logger.log('Setup done. Now deploy as a Web app (Execute as: Me, Who has access: Anyone).');
}

/* ===================== Web app ===================== */

function doPost(e) {
  try {
    const request = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!SECRET || SECRET.indexOf('CHANGE-ME') === 0) {
      return json_({ ok: false, error: 'Set SECRET at the top of the Apps Script first.' });
    }
    if (request.token !== SECRET) {
      return json_({ ok: false, error: 'Wrong shared secret.' });
    }
    switch (request.action) {
      case 'ping': return json_(Object.assign({ ok: true, account: Session.getEffectiveUser().getEmail() }, counts_()));
      case 'queue': return json_(queueItems_(request.items || [], request.doNotContact || []));
      case 'status': return json_(statusReport_());
      case 'leads': return json_(upsertLeads_(request.leads || []));
      default: return json_({ ok: false, error: 'Unknown action.' });
    }
  } catch (error) {
    return json_({ ok: false, error: String(error && error.message || error) });
  }
}

function doGet() {
  return json_({ ok: true, message: 'Lead Hunter Gmail sender is running. Use the app to talk to it.' });
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

/* ===================== Queue ===================== */

function queueItems_(items, doNotContact) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    addDoNotContact_(doNotContact, 'from app');
    const sheet = getSheet_(QUEUE_SHEET, QUEUE_HEADERS);
    const rows = readRows_(sheet);
    const knownIds = new Set(rows.map(function(row) { return row.id; }));
    const knownAddresses = new Set(rows.map(function(row) { return String(row.to).toLowerCase(); }));
    const dnc = readDoNotContact_();
    const skipped = [];
    const newRows = [];

    items.slice(0, 500).forEach(function(item) {
      const to = String(item.to || '').trim().toLowerCase();
      if (!item.id || knownIds.has(item.id)) {
        skipped.push({ id: item.id, reason: 'already queued' });
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to)) {
        skipped.push({ id: item.id, reason: 'invalid email' });
      } else if (knownAddresses.has(to)) {
        skipped.push({ id: item.id, reason: 'this address was already contacted' });
      } else if (isBlocked_(to, dnc)) {
        skipped.push({ id: item.id, reason: 'on Do Not Contact' });
      } else if (!item.subject || !item.body) {
        skipped.push({ id: item.id, reason: 'missing subject or body' });
      } else {
        knownIds.add(item.id);
        knownAddresses.add(to);
        newRows.push([item.id, item.leadId || '', to, item.leadName || '', String(item.subject).slice(0, 200),
          String(item.body).slice(0, 20000), String(item.follow1 || '').slice(0, 20000), String(item.follow2 || '').slice(0, 20000),
          Number(item.follow1Days) || 0, Number(item.follow2Days) || 0, 'queued', new Date(), '', '', '']);
      }
    });

    if (newRows.length) {
      sheet.getRange(sheet.getLastRow() + 1, 1, newRows.length, QUEUE_HEADERS.length).setValues(newRows);
    }
    return Object.assign({ ok: true, added: newRows.length, skipped: skipped }, counts_());
  } finally {
    lock.releaseLock();
  }
}

function statusReport_() {
  const rows = readRows_(getSheet_(QUEUE_SHEET, QUEUE_HEADERS));
  return Object.assign({
    ok: true,
    items: rows.map(function(row) {
      return { id: row.id, state: row.state, note: row.note, lastSentAt: row.lastSentAt ? new Date(row.lastSentAt).toISOString() : '' };
    }),
    doNotContact: readDoNotContact_()
  }, counts_());
}

/* ===================== Sending (runs every 15 minutes) ===================== */

function processQueue() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    const sheet = getSheet_(QUEUE_SHEET, QUEUE_HEADERS);
    checkRepliesAndBounces_(sheet);

    if (!isSendingTime_()) return;
    let budget = Math.min(EMAILS_PER_RUN, dailyLimit_() - sentToday_(), MailApp.getRemainingDailyQuota());
    if (budget <= 0) return;

    const rows = readRows_(sheet);
    const dnc = readDoNotContact_();
    const now = new Date();
    const due = [];

    rows.forEach(function(row) {
      if (isBlocked_(row.to, dnc) && ['queued', 'sent', 'followup1'].indexOf(row.state) !== -1) {
        setCells_(sheet, row, { state: 'stopped', note: 'on Do Not Contact' });
        return;
      }
      const daysSinceFirst = row.firstSentAt ? (now - new Date(row.firstSentAt)) / 86400000 : 0;
      const daysSinceLast = row.lastSentAt ? (now - new Date(row.lastSentAt)) / 86400000 : 0;
      const gapOk = daysSinceLast >= MIN_DAYS_BETWEEN_EMAILS;
      if (row.state === 'queued') {
        due.push({ row: row, step: 1 });
      } else if (row.state === 'sent' && row.follow1 && Number(row.follow1Days) > 0 && daysSinceFirst >= Number(row.follow1Days) && gapOk) {
        due.push({ row: row, step: 2 });
      } else if (row.state === 'followup1' && row.follow2 && Number(row.follow2Days) > 0 && daysSinceFirst >= Number(row.follow2Days) && gapOk) {
        due.push({ row: row, step: 3 });
      } else if ((row.state === 'sent' && (!row.follow1 || !Number(row.follow1Days))) ||
                 (row.state === 'followup1' && (!row.follow2 || !Number(row.follow2Days)))) {
        setCells_(sheet, row, { state: 'done' });
      }
    });

    // Follow-ups first (they are time-sensitive), then new emails in queue order.
    due.sort(function(a, b) { return b.step - a.step || a.row._index - b.row._index; });

    for (let i = 0; i < due.length && budget > 0; i += 1) {
      const item = due[i];
      const row = item.row;
      try {
        const options = SENDER_NAME ? { name: SENDER_NAME } : {};
        if (item.step === 1) {
          GmailApp.sendEmail(row.to, row.subject, row.body, options);
          setCells_(sheet, row, { state: 'sent', firstSentAt: new Date(), lastSentAt: new Date(), note: '' });
        } else {
          const subject = /^re:/i.test(row.subject) ? row.subject : 'Re: ' + row.subject;
          GmailApp.sendEmail(row.to, subject, item.step === 2 ? row.follow1 : row.follow2, options);
          const finalStep = item.step === 3 || (item.step === 2 && (!row.follow2 || !Number(row.follow2Days)));
          setCells_(sheet, row, { state: finalStep ? 'done' : 'followup1', lastSentAt: new Date() });
        }
        logSend_(row, item.step);
        budget -= 1;
        if (budget > 0 && i < due.length - 1) {
          Utilities.sleep(1000 * (MIN_GAP_SECONDS + Math.floor(Math.random() * (MAX_GAP_SECONDS - MIN_GAP_SECONDS + 1))));
        }
      } catch (error) {
        setCells_(sheet, row, { state: 'error', note: String(error && error.message || error).slice(0, 200) });
      }
    }
  } finally {
    lock.releaseLock();
  }
}

/** Looks at recent inbox mail once per run: replies stop the sequence, bounces are marked. */
function checkRepliesAndBounces_(sheet) {
  const rows = readRows_(sheet).filter(function(row) { return ACTIVE_STATES.indexOf(row.state) !== -1; });
  if (!rows.length) return;
  const byAddress = {};
  rows.forEach(function(row) { byAddress[String(row.to).toLowerCase()] = row; });
  const me = Session.getEffectiveUser().getEmail().toLowerCase();

  const threads = GmailApp.search('newer_than:3d -from:me', 0, 150);
  threads.forEach(function(thread) {
    thread.getMessages().forEach(function(message) {
      const fromMatch = /<?([^\s<>@]+@[^\s<>]+)>?$/.exec(message.getFrom());
      const from = fromMatch ? fromMatch[1].toLowerCase() : '';
      if (!from || from === me) return;

      if (/mailer-daemon|postmaster/i.test(from)) {
        const text = message.getPlainBody().toLowerCase();
        Object.keys(byAddress).forEach(function(address) {
          const row = byAddress[address];
          if (text.indexOf(address) !== -1 && row.state !== 'bounced' && sentBefore_(row, message.getDate())) {
            setCells_(sheet, row, { state: 'bounced', note: 'delivery failed' });
            addDoNotContact_([address], 'bounced');
          }
        });
        return;
      }

      const row = byAddress[from];
      if (!row || row.state === 'replied' || row.state === 'stopped' || !sentBefore_(row, message.getDate())) return;
      if (STOP_WORDS.test(message.getPlainBody().slice(0, 1500))) {
        setCells_(sheet, row, { state: 'stopped', note: 'asked not to be contacted' });
        addDoNotContact_([from], 'asked to stop');
      } else {
        setCells_(sheet, row, { state: 'replied', note: 'replied ' + Utilities.formatDate(message.getDate(), Session.getScriptTimeZone(), 'yyyy-MM-dd') });
      }
    });
  });
}

function sentBefore_(row, date) {
  return row.firstSentAt && new Date(row.firstSentAt) <= date;
}

/* ===================== Limits ===================== */

function dailyLimit_() {
  const props = PropertiesService.getScriptProperties();
  let start = props.getProperty('START_DATE');
  if (!start) {
    start = todayKey_();
    props.setProperty('START_DATE', start);
  }
  const days = Math.max(0, Math.floor((new Date(todayKey_()) - new Date(start)) / 86400000));
  return Math.min(DAILY_MAX, DAILY_START + DAILY_STEP * days);
}

function sentToday_() {
  const today = todayKey_();
  return readRows_(getSheet_(LOG_SHEET, ['sentAt', 'id', 'to', 'step'])).filter(function(row) {
    return row.sentAt && Utilities.formatDate(new Date(row.sentAt), Session.getScriptTimeZone(), 'yyyy-MM-dd') === today;
  }).length;
}

function counts_() {
  const rows = readRows_(getSheet_(QUEUE_SHEET, QUEUE_HEADERS));
  return {
    dailyLimit: dailyLimit_(),
    sentToday: sentToday_(),
    queued: rows.filter(function(row) { return row.state === 'queued'; }).length
  };
}

function isSendingTime_() {
  const now = new Date();
  const tz = Session.getScriptTimeZone();
  const hour = Number(Utilities.formatDate(now, tz, 'H'));
  const weekday = Number(Utilities.formatDate(now, tz, 'u')); // 1 = Monday ... 7 = Sunday
  if (SKIP_WEEKENDS && weekday >= 6) return false;
  return hour >= SEND_HOUR_START && hour < SEND_HOUR_END;
}

function todayKey_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function logSend_(row, step) {
  getSheet_(LOG_SHEET, ['sentAt', 'id', 'to', 'step']).appendRow([new Date(), row.id, row.to, step]);
}

/* ===================== Do Not Contact ===================== */

function readDoNotContact_() {
  const sheet = getSheet_(DNC_SHEET, ['email or @domain', 'addedAt', 'reason']);
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues()
    .map(function(row) { return String(row[0]).trim().toLowerCase(); })
    .filter(Boolean);
}

function addDoNotContact_(entries, reason) {
  const existing = new Set(readDoNotContact_());
  const sheet = getSheet_(DNC_SHEET, ['email or @domain', 'addedAt', 'reason']);
  (entries || []).forEach(function(entry) {
    const value = String(entry || '').trim().toLowerCase();
    if (value && !existing.has(value)) {
      existing.add(value);
      sheet.appendRow([value, new Date(), reason || '']);
    }
  });
}

function isBlocked_(address, dnc) {
  const to = String(address || '').toLowerCase();
  const domain = '@' + (to.split('@')[1] || '');
  return dnc.some(function(entry) { return entry === to || (entry.charAt(0) === '@' && entry === domain); });
}

/* ===================== Leads sheet ===================== */

function upsertLeads_(leads) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getSheet_(LEADS_SHEET, LEAD_HEADERS);
    const rows = readRows_(sheet);
    const indexById = {};
    rows.forEach(function(row) { indexById[row.id] = row._index; });
    let inserted = 0;
    let updated = 0;
    const toAppend = [];

    leads.slice(0, 5000).forEach(function(lead) {
      const values = LEAD_HEADERS.map(function(header) {
        if (header === 'updatedAt') return new Date();
        const value = lead[header];
        return value === undefined || value === null ? '' : String(value).slice(0, 5000);
      });
      if (lead.id && indexById[lead.id]) {
        sheet.getRange(indexById[lead.id], 1, 1, LEAD_HEADERS.length).setValues([values]);
        updated += 1;
      } else {
        toAppend.push(values);
        inserted += 1;
      }
    });
    if (toAppend.length) {
      sheet.getRange(sheet.getLastRow() + 1, 1, toAppend.length, LEAD_HEADERS.length).setValues(toAppend);
    }
    return { ok: true, inserted: inserted, updated: updated };
  } finally {
    lock.releaseLock();
  }
}

/* ===================== Sheet helpers ===================== */

function getSheet_(name, headers) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName(name);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** Rows as objects keyed by header, with _index = sheet row number. */
function readRows_(sheet) {
  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  if (lastRow < 2 || lastColumn < 1) return [];
  const values = sheet.getRange(1, 1, lastRow, lastColumn).getValues();
  const headers = values[0];
  return values.slice(1).map(function(row, i) {
    const item = { _index: i + 2 };
    headers.forEach(function(header, column) { item[header] = row[column]; });
    return item;
  });
}

function setCells_(sheet, row, changes) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  Object.keys(changes).forEach(function(key) {
    const column = headers.indexOf(key);
    if (column !== -1) {
      sheet.getRange(row._index, column + 1).setValue(changes[key]);
      row[key] = changes[key];
    }
  });
}
