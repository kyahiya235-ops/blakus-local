// Gives a task to an employee: Queued -> In Progress -> Completed or Blocked.
import { byTitle, BOSS, DAILY, PM, PRIORITIES } from './config.js';
import { sheet, readAll } from './sheet.js';
import { day, stamp, minutesBetween, isDay } from './time.js';
import { writeKpis } from './numbers.js';
import { Blocked } from './blocked.js';
import { titleOf } from './read-task.js';
import projectManager from '../employees/project-manager/work.js';
import openingScout from '../employees/opening-scout/work.js';
import presenceChecker from '../employees/presence-checker/work.js';
import calendarPlanner from '../employees/calendar-planner/work.js';
import contentWriter from '../employees/content-writer/work.js';
import offerMaker from '../employees/offer-maker/work.js';
import qualityGuard from '../employees/quality-guard/work.js';
import resultsAnalyst from '../employees/results-analyst/work.js';

const WORKERS = {
  'project-manager': projectManager, 'opening-scout': openingScout, 'presence-checker': presenceChecker, 'calendar-planner': calendarPlanner,
  'content-writer': contentWriter, 'offer-maker': offerMaker, 'quality-guard': qualityGuard, 'results-analyst': resultsAnalyst,
};
const LIMIT = 120000; // one task may take two minutes

export const siteUrl = () => (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : '')).replace(/\/$/, '');

// Checks the form and saves the task as Queued. Returns the new ID.
export async function createTask({ title, description, employee, priority = 'Medium', deadline = '', by = BOSS }) {
  description = String(description || '').trim();
  title = String(title || '').trim() || titleOf(description);
  if (!description) description = title;
  if (!description) throw new InputError('Write what the employee should do.');
  if (description.length > 5000 || title.length > 200) throw new InputError('The text is too long. Use up to 200 characters for the title and 5000 for the description.');
  if (!byTitle(employee)) throw new InputError('Choose an employee from the list.');
  if (!PRIORITIES.includes(priority)) throw new InputError('Choose High, Medium or Low.');
  if (deadline && !isDay(deadline)) throw new InputError('Write the deadline as a real date.');
  const { id } = await sheet('addTask', {
    task: { Timestamp: stamp(), 'Assigned By': by, 'Agent Name': employee, 'Task Description': description, Priority: priority, Title: title, Deadline: deadline },
  });
  return id;
}
export class InputError extends Error {}

// Runs one task. Safe to call twice: only the first call can start it.
export async function runTask(id, log = () => {}) {
  const started = stamp();
  if (!(await sheet('startTask', { id, time: started })).started) return { id, status: 'skipped' };
  const next = [];
  let result;
  let task;
  try {
    const state = await readAll();
    task = state.tasks.find((t) => t['Task ID'] === id);
    const employee = byTitle(task['Agent Name']);
    if (!employee) throw new Blocked(`"${task['Agent Name']}" does not work here.`, 'one of the 8 employees in the column Agent Name.');
    log(`${id} ${employee.title}: ${task.Title}`);
    const ctx = {
      state, today: day(),
      lastOutput: async (title) => {
        const last = state.outputs.filter((o) => o['Agent Name'] === title).at(-1);
        return last ? (await sheet('output', { id: last['Output ID'] })).output : null;
      },
      passOn: async (title, description, from) => {
        const newId = await createTask({ title: from.Title, description, employee: title, priority: from.Priority || 'Medium', deadline: from.Deadline, by: PM.title });
        next.push(newId);
        return newId;
      },
    };
    let timer;
    const tooLong = new Promise((_, no) => { timer = setTimeout(() => no(new Error('The work took longer than two minutes.')), LIMIT); });
    result = await Promise.race([WORKERS[employee.id](task, ctx), tooLong]).finally(() => clearTimeout(timer));
    const time = stamp();
    const saved = await sheet('finishTask', {
      id, started, time, kpis: writeKpis(result.kpis), site: siteUrl(),
      output: { 'Task ID': id, Created: time, 'Agent Name': employee.title, Title: result.title, Content: result.body },
      records: (result.records || []).map((r) => ({ ...r, Created: time, 'Task ID': id })), updates: result.updates || [],
    });
    if (!saved.saved) return { id, status: 'skipped' };
    log(`${id} Completed: ${result.title}`);
  } catch (e) {
    const reason = e instanceof Blocked ? e.message : `${e.message} What is needed: press "Try again". If it happens again, tell the person who runs the website.`;
    await sheet('blockTask', { id, reason });
    log(`${id} Blocked: ${reason}`);
    for (const n of next) await runTask(n, log);
    return { id, status: 'Blocked', reason, employee: task?.['Agent Name'], task: task?.Title };
  }
  const passed = [];
  for (const n of next) passed.push(await runTask(n, log));
  return { id, status: 'Completed', employee: task['Agent Name'], task: task.Title, title: result.title, body: result.body, kpis: result.kpis, passed };
}

// Finds tasks that got stuck because the server stopped. Waiting ones start again, half-done ones become Blocked.
export function stuckTasks(state, now = stamp()) {
  return {
    waiting: state.tasks.filter((t) => t.Status === 'Queued' && minutesBetween(t.Timestamp, now) > (t['Assigned By'] === DAILY ? 10 : 3)).map((t) => t['Task ID']),
    halfDone: state.tasks.filter((t) => t.Status === 'In Progress' && t.Started && minutesBetween(t.Started, now) > 10).map((t) => t['Task ID']),
  };
}
export async function rescue(state) {
  const { waiting, halfDone } = stuckTasks(state);
  for (const id of halfDone) await sheet('blockTask', { id, started: state.tasks.find((t) => t['Task ID'] === id).Started, reason: 'The work stopped before it was finished. What is needed: press "Try again".' });
  for (const id of waiting.slice(0, 3)) await runTask(id);
}
