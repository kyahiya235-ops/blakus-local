// The ONE place that counts. The website, the reports, the chat and the Results Analyst all use it.
// buildReport() in apps-script/Code.gs follows the same rules, and a test compares them.
import { EMPLOYEES } from './config.js';
import { period, day, addDays, minutesBetween } from './time.js';

const inside = (text, p) => { const d = String(text).slice(0, 10); return d !== '' && d >= p.from && d <= p.to; };

export const completedIn = (state, p) => state.tasks.filter((t) => t.Status === 'Completed' && inside(t['Completion Time'], p));
export const withStatus = (state, status) => state.tasks.filter((t) => t.Status === status);
export const leadsIn = (state, p) => state.records.filter((r) => r.Type === 'Lead' && inside(r.Created, p));
export const draftsIn = (state, p) => state.records.filter((r) => r.Type === 'Post' && inside(r.Created, p));
export const publishedIn = (state, p) => state.records.filter((r) => r.Type === 'Post' && r.Status === 'Published' && inside(r['Published At'], p));
export const lateTasks = (state, today = day()) => state.tasks.filter((t) => t.Deadline && t.Deadline < today && t.Status !== 'Completed');

export function readKpis(text) {
  const kpis = {};
  for (const part of String(text || '').split(';')) {
    const [name, value] = part.split('=');
    if (value !== undefined) kpis[name.trim()] = Number(value);
  }
  return kpis;
}
export const writeKpis = (kpis) => Object.entries(kpis).map(([k, v]) => `${k}=${v}`).join('; ');

export function averageMinutes(tasks) {
  const times = tasks.filter((t) => t.Started && t['Completion Time']).map((t) => minutesBetween(t.Started, t['Completion Time']));
  return times.length ? times.reduce((a, b) => a + b, 0) / times.length : null;
}
export function minutesText(m) {
  if (m === null) return 'no data yet';
  if (m * 60 < 1) return 'under 1 second';
  return m < 1 ? `${Math.round(m * 60)} seconds` : `${Math.round(m * 10) / 10} minutes`;
}

export function employeeNumbers(state, employee, p, today = day()) {
  const mine = state.tasks.filter((t) => t['Agent Name'] === employee.title);
  const done = completedIn({ tasks: mine }, p);
  const current = mine.find((t) => t.Status === 'In Progress') || null;
  const kpis = Object.fromEntries(Object.keys(employee.kpis).map((k) => [k, 0]));
  for (const t of done) for (const [k, v] of Object.entries(readKpis(t.KPIs))) if (k in kpis) kpis[k] += v;
  const average = averageMinutes(done);
  return {
    id: employee.id, title: employee.title, completed: done.length,
    pending: mine.filter((t) => t.Status === 'Queued' || t.Status === 'In Progress').length,
    blocked: mine.filter((t) => t.Status === 'Blocked').length,
    average, averageText: minutesText(average),
    kpis: Object.entries(kpis).map(([k, value]) => ({ label: employee.kpis[k], value })),
    active: Boolean(current), current: current && { id: current['Task ID'], title: current.Title },
    outputsToday: state.outputs.filter((o) => o['Agent Name'] === employee.title && o.Created.slice(0, 10) === today).length,
  };
}

export function report(state, name, today = day()) {
  const p = period(name, today);
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const one = period(addDays(p.to > today ? today : p.to, -i), today);
    days.push({ day: one.from, completed: completedIn(state, one).length, leads: leadsIn(state, one).length });
  }
  return {
    from: p.from, to: p.to, label: p.label,
    completed: completedIn(state, p).length,
    inProgress: withStatus(state, 'In Progress').length,
    queued: withStatus(state, 'Queued').length,
    blocked: withStatus(state, 'Blocked').length,
    late: lateTasks(state, today).length,
    leads: leadsIn(state, p).length,
    drafts: draftsIn(state, p).length,
    published: publishedIn(state, p).length,
    averageText: minutesText(averageMinutes(completedIn(state, p))),
    team: EMPLOYEES.map((e) => employeeNumbers(state, e, p, today)),
    days,
  };
}
