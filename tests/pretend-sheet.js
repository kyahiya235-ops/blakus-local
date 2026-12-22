// A pretend Google Sheet for tests and for practice on this computer.
// It runs the REAL apps-script/Code.gs. Only Google's own objects are pretend. The live site never loads this file.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

export const PRETEND_URL = 'http://pretend.sheet/exec';
export const PRETEND_SECRET = 'pretend-secret-only-for-this-computer';

export function pretendSheet({ file, emails = true } = {}) {
  const saved = file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { tabs: {}, props: { WEBHOOK_SECRET: PRETEND_SECRET } };
  const { tabs, props } = saved;
  const mails = [], cache = {};
  const save = () => file && writeFileSync(file, JSON.stringify(saved));
  const chain = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : () => chain(o)) });
  const sheetOf = (name) => ({
    getLastRow: () => tabs[name].findLastIndex((r) => r?.some((c) => c !== '')) + 1,
    getMaxRows: () => 1000 + tabs[name].length, insertRowsAfter() {}, setFrozenRows() {},
    getRange: (row, col, h, w) => chain({
      getDisplayValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => tabs[name][row - 1 + i]?.[col - 1 + j] ?? '')),
      setValues(values) {
        if (values.length !== h || values.some((v) => v.length !== w)) throw new Error('The number of cells is wrong');
        values.forEach((v, i) => v.forEach((c, j) => {
          if (/^[=+\-@]/.test(c)) throw new Error('This would become a formula: ' + c);
          if (String(c).length > 50000) throw new Error('One cell holds at most 50000 characters');
          (tabs[name][row - 1 + i] ??= [])[col - 1 + j] = String(c);
        }));
        return this;
      },
      setNumberFormat() { return this; }, setFontWeight() { return this; }, setBackground() { return this; }, setFontColor() { return this; },
    }),
  });
  const book = { getSheetByName: (n) => (tabs[n] ? sheetOf(n) : null), insertSheet: (n) => { tabs[n] = []; return sheetOf(n); }, getUrl: () => 'https://docs.google.com/spreadsheets/d/pretend/edit' };
  const trigger = { timeBased: () => trigger, everyDays: () => trigger, atHour: () => trigger, inTimezone: () => trigger, create() {} };
  const google = {
    SpreadsheetApp: { getActiveSpreadsheet: () => book, flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, setProperties: (all) => { Object.assign(props, all); } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, remove: (k) => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ScriptApp: { AuthMode: { FULL: 'full' }, requireAllScopes() {}, getProjectTriggers: () => [], deleteTrigger() {}, newTrigger: () => trigger },
    Utilities: { getUuid: () => crypto.randomUUID(), formatDate: (d, zone, form) => new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'medium' }).format(d).slice(0, form.length) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text) => ({ text, setMimeType() { return this; } }) },
    MailApp: { sendEmail: (m) => { if (google.mailBroken) throw new Error('Mail limit reached'); mails.push(m); } },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
    Logger: { log() {} },
  };
  const world = vm.createContext({ ...google });
  Object.defineProperty(world, 'Date', { get: () => Date }); // so tests can change the day
  vm.runInContext(readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8'), world);
  world.setup();
  if (emails) world.startEmails();
  const post = (body) => { const out = JSON.parse(world.doPost({ postData: { contents: JSON.stringify(body) } }).text); save(); return out; };
  return { post, mails, props, tabs, google, evening: () => { world.eveningCheck(); save(); } };
}

// Sends every call for the Sheet to the pretend one. other(url) can answer for the public data sources.
export function connect(pretend, other) {
  const real = globalThis.fetch;
  process.env.SHEET_WEBHOOK_URL = PRETEND_URL;
  process.env.WEBHOOK_SECRET = PRETEND_SECRET;
  globalThis.fetch = async (url, options) => {
    if (String(url) === PRETEND_URL) return Response.json(pretend.post(JSON.parse(options.body)));
    return other ? other(String(url), options) : real(url, options);
  };
  return () => { globalThis.fetch = real; };
}
