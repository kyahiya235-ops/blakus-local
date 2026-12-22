// "Today" always means today in Riga, not on the server.
import { TIME_ZONE } from './config.js';

const format = new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE, dateStyle: 'short', timeStyle: 'medium' });

export const stamp = (date = new Date()) => format.format(date); // 2026-12-22 19:05:00
export const day = (date = new Date()) => stamp(date).slice(0, 10); // 2026-12-22
const utc = (d) => new Date(d + 'T12:00:00Z');
export const addDays = (d, n) => new Date(utc(d).getTime() + n * 864e5).toISOString().slice(0, 10);
export const weekday = (d) => (utc(d).getUTCDay() + 6) % 7; // Monday = 0
export const weekdayName = (d) => utc(d).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
export const minutesBetween = (a, b) => (Date.parse(b.replace(' ', 'T') + 'Z') - Date.parse(a.replace(' ', 'T') + 'Z')) / 6e4;
export const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(utc(d).getTime()) && utc(d).toISOString().slice(0, 10) === d;

// A named period -> { from, to, label }. A week starts on Monday.
export function period(name, today = day()) {
  if (name === 'yesterday') return { from: addDays(today, -1), to: addDays(today, -1), label: 'yesterday' };
  if (name === 'week') return { from: addDays(today, -weekday(today)), to: today, label: 'this week' };
  if (name === 'last week') { const m = addDays(today, -weekday(today) - 7); return { from: m, to: addDays(m, 6), label: 'last week' }; }
  if (name === 'month') return { from: today.slice(0, 8) + '01', to: today, label: 'this month' };
  if (name === 'all') return { from: '0000-00-00', to: '9999-99-99', label: 'in total' };
  if (isDay(name)) return { from: name, to: name, label: 'on ' + name };
  return { from: today, to: today, label: 'today' };
}

export const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
export const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const WHEN = `(?:(?:on|the)\\s+)?(?:(?:next|this)\\s+)?(today|tomorrow|end of (?:the )?(?:day|week|month)|week|${DAYS.join('|')}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}\\.\\d{1,2}(?:\\.\\d{4})?|in \\d{1,2} days?|(?:${MONTHS.join('|')}) \\d{1,2}|\\d{1,2} (?:${MONTHS.join('|')}))`;
const CLOCK = '(?:\\s+at\\s+\\d{1,2}(?:[:.]\\d{2})?\\s*(?:am|pm)?\\b)?'; // " at 5pm" is dropped, a deadline is a day
// "due tomorrow", "by Friday", "deadline is 24.12.2026", or just "tomorrow" at the end.
export const DUE = new RegExp(`[,;]?\\s*\\b(?:(?:(?:the )?deadline(?: is|:)?|due|by|until|before)\\s+${WHEN}\\b${CLOCK}|(?:for\\s+)?(tomorrow)${CLOCK}(?=[\\s.!]*$))\\.?`, 'i');

// Gives a date, or '' when there is none.
export function readDeadline(text, today = day()) {
  const m = text.match(DUE);
  if (!m) return '';
  const w = (m[1] || m[2]).toLowerCase();
  if (w === 'today' || /^end of (the )?day$/.test(w)) return today;
  if (w === 'tomorrow') return addDays(today, 1);
  if (w === 'week') return /\bthis\s+week/i.test(m[0]) ? addDays(today, 6 - weekday(today)) : addDays(today, 7);
  if (/week$/.test(w)) return addDays(today, 6 - weekday(today));
  if (/month$/.test(w)) { const next = addDays(today.slice(0, 8) + '28', 4); return addDays(next.slice(0, 8) + '01', -1); }
  if (/days?$/.test(w) && w.startsWith('in ')) return addDays(today, Number(w.split(' ')[1]));
  if (DAYS.includes(w)) return addDays(today, (DAYS.indexOf(w) - weekday(today) + 7) % 7 || 7);
  if (isDay(w)) return w;
  // 24.12.2026, 24.12, December 24, 24 December
  const n = w.match(/\d+/g).map(Number);
  const month = MONTHS.findIndex((x) => w.includes(x)) + 1 || n[1];
  const make = (year) => `${year}-${String(month).padStart(2, '0')}-${String(n[0]).padStart(2, '0')}`;
  const year = n[2] || Number(today.slice(0, 4));
  const date = !n[2] && make(year) < today ? make(year + 1) : make(year);
  return isDay(date) ? date : '';
}
