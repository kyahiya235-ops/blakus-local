// Ilze, Project Manager: checks the seven others, answers questions, passes tasks on.
import { DAILY, SPECIALISTS, byId } from '../../lib/config.js';
import { report } from '../../lib/numbers.js';
import { answer, looksLikeQuestion } from '../../lib/chat.js';
import { newestFirst, routeFor } from '../../lib/read-task.js';
import { Blocked } from '../../lib/blocked.js';

export default async function work(task, { state, today, passOn }) {
  const text = newestFirst(task['Task Description']);
  if (task['Assigned By'] === DAILY || /\b(check|review) (the work of )?(the |all )?(team|seven|employees|everyone)\b/i.test(text)) return dailyCheck(state, today);
  if (looksLikeQuestion(text)) {
    const a = answer(text, { state, today });
    if (a.understood && a.text) return { title: 'Answer for the Boss', body: `# Answer\n${a.text}`, kpis: {} };
  }
  const id = routeFor(text);
  if (!id) throw new Blocked('I do not know which employee fits this task.', 'an employee in the task, or clearer words such as leads, posts, calendar, offer, check or report.');
  const newId = await passOn(byId(id).title, text, task);
  return {
    title: `Passed on to the ${byId(id).title}`,
    body: `# Passed on\nThis is work for **${byId(id).name}, ${byId(id).title}**. I made the task **${newId}** for it.\n\nYou can follow it on the board.`,
    kpis: { tasks_passed_on: 1 },
  };
}

function dailyCheck(state, today) {
  const r = report(state, 'today', today);
  const lines = SPECIALISTS.map((e) => {
    const mine = state.tasks.filter((t) => t['Agent Name'] === e.title && t['Assigned By'] === DAILY && t.Timestamp.slice(0, 10) === today);
    const last = mine.at(-1);
    const n = r.team.find((x) => x.title === e.title);
    return { e, status: last ? last.Status : 'Did not run', note: last?.['Blocked Reason'] || n.kpis.map((k) => `${k.label}: ${k.value}`).join(', ') };
  });
  const problems = lines.filter((l) => l.status !== 'Completed');
  return {
    title: `Daily summary ${today}`,
    body: [
      `# Daily summary ${today}`, problems.length ? `**${problems.length} of 7 employees need attention:** ${problems.map((p) => p.e.title).join(', ')}.` : 'All 7 employees finished their daily work.', '',
      '| Employee | Daily work | Result or reason |', '|---|---|---|',
      ...lines.map((l) => `| ${l.e.name}, ${l.e.title} | ${l.status} | ${l.note} |`), '',
      `New leads today: **${r.leads}**. Posts drafted today: **${r.drafts}**. Posts published today: **${r.published}**. Blocked tasks: **${r.blocked}**. Late tasks: **${r.late}**.`, '',
      '## What the Boss can do now',
      ...[r.blocked && '- Open the blocked tasks, add a note and press "Try again".', r.drafts > 0 && '- Read the approved posts. After you post one, add its link in Reports.', r.leads > 0 && '- Look at the new leads and decide which one to contact.'].filter(Boolean),
      ...(!r.blocked && !r.drafts && !r.leads ? ['- Nothing is waiting for you.'] : []),
    ].join('\n'),
    kpis: { employees_checked: lines.length, problems_found: problems.length },
  };
}
