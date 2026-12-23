// BRIDGE 3: DASHBOARD. The website asks here every few seconds. All data comes live from the Google Sheet.
import { waitUntil } from '@vercel/functions';
import { AGENCY, EMPLOYEES, PLATFORMS, PRIORITIES, STATUSES } from '../lib/config.js';
import { bossOnly, json } from '../lib/http.js';
import { report } from '../lib/numbers.js';
import { rescue, stuckTasks } from '../lib/runner.js';
import { readAll } from '../lib/sheet.js';
import { addDays, day, stamp } from '../lib/time.js';

export const GET = bossOnly(async () => {
  const state = await readAll();
  const stuck = stuckTasks(state);
  if (stuck.waiting.length || stuck.halfDone.length) waitUntil(rescue(state).catch((e) => console.error(e)));
  // The numbers are counted from all rows. The browser gets only the last 60 days, so the answer stays small.
  const reports = { today: report(state, 'today'), week: report(state, 'week') };
  const from = addDays(day(), -60);
  const recent = (list) => list.filter((r) => r.Created >= from || r['Published At'] >= from);
  return json({
    agency: AGENCY, username: process.env.BOSS_USERNAME, now: stamp(), today: day(),
    options: { statuses: STATUSES, priorities: PRIORITIES, platforms: PLATFORMS, employees: EMPLOYEES.map(({ id, name, title, does }) => ({ id, name, title, does })) },
    tasks: state.tasks.filter((t) => t.Status !== 'Completed' || t['Completion Time'] >= from), records: recent(state.records), outputs: recent(state.outputs), reports,
    sheetUrl: process.env.SHEET_URL || state.sheetUrl,
  });
});
