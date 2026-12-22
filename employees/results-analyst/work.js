// Oskars, Results Analyst: a report in plain words. All numbers come from lib/numbers.js.
import { report } from '../../lib/numbers.js';
import { employeeIn } from '../../lib/chat.js';
import { isDay } from '../../lib/time.js';
import { newestFirst } from '../../lib/read-task.js';
import { Blocked } from '../../lib/blocked.js';

export function reportText(full, only) {
  const r = only ? { ...full, team: full.team.filter((e) => e.title === only.title) } : full;
  const busiest = [...r.team].sort((a, b) => b.completed - a.completed)[0];
  return [
    `## Results ${r.label}${r.from === r.to ? '' : ` (${r.from} to ${r.to})`}`, '',
    '| Number | Value |', '|---|---|',
    `| Tasks completed | ${r.completed} |`, `| Tasks in progress | ${r.inProgress} |`, `| Tasks waiting | ${r.queued} |`, `| Tasks blocked | ${r.blocked} |`, `| Late tasks | ${r.late} |`,
    `| New leads | ${r.leads} |`, `| Posts drafted | ${r.drafts} |`, `| Posts published | ${r.published} |`, '',
    '| Employee | Completed | Average time | KPIs |', '|---|---|---|---|',
    ...r.team.map((e) => `| ${e.title} | ${e.completed} | ${e.averageText} | ${e.kpis.map((k) => `${k.label}: ${k.value}`).join(', ')} |`), '',
    only ? '' : busiest.completed ? `Most completed tasks: **${busiest.title}** (${busiest.completed}).` : 'No task was completed in this time.', '',
  ];
}

export default async function work(task, { state, today }) {
  const text = newestFirst(task['Task Description']);
  if (!/report|result|number|kpi|count|statistic|analy|compare|summar|how many/i.test(text)) throw new Blocked('This does not look like a question about numbers.', 'a task like "Report the results of this week".');
  const names = [['yesterday', /yesterday/i], ['today', /today|daily/i], ['last week', /last week/i], ['week', /this week|weekly|\bweek\b(?<!last week)/i], ['month', /month/i]].filter(([, w]) => w.test(text)).map(([n]) => n);
  const dates = (text.match(/\b\d{4}-\d{2}-\d{2}\b/g) || []).filter(isDay);
  const named = employeeIn(text);
  const only = named?.id === 'results-analyst' ? null : named;
  const reports = (dates.length ? dates : names.length ? names : ['today', 'week']).map((n) => report(state, n, today));
  return {
    title: `Results ${only ? `of the ${only.title} ` : ''}${reports.map((r) => r.label).join(' and ')}`,
    body: ['# Results of Blakus Local', `Counted from the Google Sheet on ${today}. This task itself is still running, so it is not in the completed number.`, '', ...reports.flatMap((r) => reportText(r, only))].join('\n'),
    kpis: { reports_made: reports.length, numbers_counted: reports.length * (8 + reports[0].team.filter((e) => !only || e.title === only.title).reduce((n, e) => n + 2 + e.kpis.length, 0)) },
  };
}
