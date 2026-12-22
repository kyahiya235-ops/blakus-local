// Kārlis, Calendar Planner: one idea per day, from holidays, the weather and a list of useful topics.
import { holidays, weather, HOLIDAY_PAGE, WEATHER_PAGE } from '../../lib/sources.js';
import { MONTHS, addDays, weekday, weekdayName } from '../../lib/time.js';
import { countOf, directCount, newestFirst, platformOf } from '../../lib/read-task.js';
import { Blocked } from '../../lib/blocked.js';
import { STEPS } from './ideas.js';

// Sad memorial days are not a reason for marketing, so only these days off and friendly days are used.
const FRIENDLY = /Women's Day|Mother's Day|Father's Day|Teachers' Day|Knowledge Day|Christmas|New Year|Easter|L[iī]go|J[aā][nņ]i|Family|Labour Day/i;
const TOPICS = Object.keys(STEPS).slice(0, 12); // the last three are for the weather
const CHANNELS = ['Facebook', 'Instagram', 'LinkedIn'];

export default async function work(task, { today }) {
  const text = newestFirst(task['Task Description']);
  if (!/plan|calendar|idea|schedule|campaign|holiday/i.test(text)) throw new Blocked('This does not look like planning work.', 'a task like "Plan content ideas for the next 2 weeks".');
  const time = timeOf(text, today);
  const ideas = countOf(text, 'ideas?|posts?');
  const wanted = Math.max(ideas && (!time.fixed || ideas < time.days) ? ideas : time.days, 1);
  const days = Math.min(wanted, 31);
  const dates = Array.from({ length: days }, (_, i) => addDays(time.start, i));
  const channels = platformOf(text);

  const notes = [];
  const limits = [wanted > 31 && 'One task can plan at most 31 days.', ideas > days && `You asked for ${ideas} ideas. I plan one idea per day, so there are ${days}.`].filter(Boolean);
  const years = [...new Set([...dates, addDays(dates.at(-1), 3)].map((d) => d.slice(0, 4)))];
  const free = (await Promise.all(years.map((y) => holidays(y).catch((e) => { notes.push(e.message); return []; })))).flat().filter((h) => FRIENDLY.test(h.name));
  const sky = await weather().catch((e) => { notes.push(e.message); return {}; });

  const used = new Set();
  let last = ''; // the day of the last holiday idea
  let turn = Math.floor(Date.parse(today) / 864e5);
  const plan = dates.map((date, i) => {
    const channel = channels.length ? channels[i % channels.length] : CHANNELS[weekday(date) % 3];
    const soon = free.find((h) => !used.has(h.name) && h.date >= date && h.date <= addDays(date, 3));
    if (soon && !(last && last >= addDays(date, -2))) { // two days without a holiday post in between
      used.add(soon.name);
      last = date;
      return { date, channel, idea: `${soon.name}: are you open, and what is special?`, why: `${soon.name} is on ${soon.date}` };
    }
    const w = sky[date];
    if (w && !used.has('rain') && w.rain >= 5) { used.add('rain'); return { date, channel, idea: 'A warm reason to come in from the rain', why: `${w.rain} mm of rain in the forecast` }; }
    if (w && !used.has('cold') && w.max <= 0) { used.add('cold'); return { date, channel, idea: 'Hot drinks for a day below zero', why: `${w.max} °C at most in the forecast` }; }
    if (w && !used.has('warm') && w.max >= 20) { used.add('warm'); return { date, channel, idea: 'Open the terrace: a table in the sun', why: `${w.max} °C in the forecast` }; }
    return { date, channel, idea: TOPICS[turn++ % TOPICS.length], why: 'Useful all year' };
  });

  const body = [
    `# Content calendar: ${dates[0]} to ${dates.at(-1)}`, 'One idea per day for our channels. The readers are owners of new cafés, bakeries and restaurants.', '',
    '| Date | Day | Channel | Idea | Why |', '|---|---|---|---|---|',
    ...plan.map((p) => `| ${p.date} | ${weekdayName(p.date)} | ${p.channel} | ${p.idea} | ${p.why} |`),
    '', ...limits.map((l) => `Note: ${l}`), ...notes.map((n) => `Note: ${n} The plan was made without it.`),
    `**Sources:** [holidays in Latvia](${HOLIDAY_PAGE}), [weather for Rīga](${WEATHER_PAGE}). The forecast covers the next 16 days.`,
  ].join('\n');
  return { title: `Content calendar, ${days} day${days === 1 ? '' : 's'}`, body, kpis: { ideas_planned: plan.length, days_covered: days } };
}

// "next week", "January", "the weekend", "2 weeks" -> the first day and the number of days
function timeOf(text, today) {
  const long = (first) => Number(addDays(addDays(first.slice(0, 8) + '28', 4).slice(0, 8) + '01', -1).slice(8)) - Number(first.slice(8)) + 1; // to the end of the month
  const month = MONTHS.findIndex((m) => new RegExp(`\\b(?:in|for|of|next|this)\\s+${m}\\b`, 'i').test(text));
  let start = addDays(today, 1);
  let days = 7;
  if (month >= 0 || /\bnext month\b/i.test(text)) {
    const now = Number(today.slice(5, 7)) - 1;
    const m = month >= 0 ? month : (now + 1) % 12;
    if (m !== now) start = `${Number(today.slice(0, 4)) + (m < now ? 1 : 0)}-${String(m + 1).padStart(2, '0')}-01`;
    days = long(start);
  } else if (/\bweekend\b/i.test(text)) { start = addDays(today, (5 - weekday(today) + 7) % 7 || 7); days = 2; }
  else if (/\bnext week\b/i.test(text)) start = addDays(today, 7 - weekday(today));
  else if (/\bmonth\b/i.test(text)) days = 30;
  const weeks = directCount(text, 'week');
  const asked = directCount(text, 'day') ?? (weeks ? weeks * 7 : null);
  return { start, days: asked ?? days, fixed: asked !== null || start !== addDays(today, 1) };
}

// The Content Writer reads the table with this function.
export const readPlan = (body) => [...body.matchAll(/^\| (\d{4}-\d\d-\d\d) \| [^|]+ \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)].map(([, date, channel, idea, why]) => ({ date, channel: channel.trim(), idea: idea.trim(), why: why.trim() }));
