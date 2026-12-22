import test from 'node:test';
import assert from 'node:assert/strict';
import { broken, fresh, setTime } from './help.js';
import { createTask, rescue, runTask } from '../lib/runner.js';
import { readAll, sheet } from '../lib/sheet.js';
import { runDaily } from '../lib/daily.js';
import { report } from '../lib/numbers.js';
import { stamp, day } from '../lib/time.js';

const give = async (employee, description, more = {}) => { const id = await createTask({ employee, description, ...more }); return { id, ...(await runTask(id)) }; };
const task = async (id) => (await readAll()).tasks.find((t) => t['Task ID'] === id);

test('a task goes Queued -> Completed, with ID, times, KPIs and a result', async () => {
  fresh();
  const id = await createTask({ employee: 'Content Writer', description: 'Write 3 LinkedIn posts about our new service, due tomorrow', priority: 'High' });
  assert.equal(id, 'T-0001');
  assert.equal((await task(id)).Status, 'Queued');
  const r = await runTask(id);
  const t = await task(id);
  assert.equal(t.Status, 'Completed');
  assert.ok(t.Started && t['Completion Time']);
  assert.equal(t.KPIs, 'texts_written=3; posts_drafted=3');
  assert.equal(t['Output / Result Link'], 'https://example.test/?output=O-0001');
  assert.equal(r.body.match(/^## \d\. LinkedIn$/gm).length, 3);
  assert.doesNotMatch(r.body, /Facebook|Instagram/);
  const posts = (await readAll()).records;
  assert.equal(posts.length, 3);
  assert.equal(new Set(posts.map((p) => p.Notes)).size, 3, 'three different posts');
});

test('the Ledger starts with the 9 columns of the lecturer', () => {
  const s = fresh();
  assert.deepEqual(s.tabs.Ledger[0].slice(0, 9), ['Task ID', 'Timestamp', 'Assigned By', 'Agent Name', 'Task Description', 'Priority', 'Status', 'Output / Result Link', 'Completion Time']);
  assert.deepEqual(Object.keys(s.tabs), ['Ledger', 'Outputs', 'Chat', 'Records']);
});

test('IDs are never the same, and one task is never done twice', async () => {
  fresh();
  const ids = await Promise.all(Array.from({ length: 12 }, () => createTask({ employee: 'Results Analyst', description: 'Report today' })));
  assert.equal(new Set(ids).size, 12);
  const both = await Promise.all([runTask(ids[0]), runTask(ids[0])]);
  assert.deepEqual(both.map((b) => b.status).sort(), ['Completed', 'skipped']);
  assert.equal((await readAll()).outputs.length, 1);
});

test('dangerous text never becomes a formula, and comes back the same', async () => {
  fresh();
  const text = '=IMPORTXML("http://x","//a") report';
  const id = await createTask({ employee: 'Results Analyst', description: text, title: '@me' });
  assert.equal((await task(id))['Task Description'], text);
  assert.equal((await task(id)).Title, '@me');
});

test('the Sheet refuses a wrong secret and unknown actions', () => {
  const s = fresh();
  assert.equal(s.post({ secret: 'no', action: 'read' }).error, 'wrong secret');
  assert.equal(s.post({ action: 'read' }).ok, false);
  assert.equal(s.post({ secret: s.props.WEBHOOK_SECRET, action: 'constructor' }).error, 'unknown action');
});

test('missing information means Blocked, and a note from the Boss helps', async () => {
  fresh();
  const r = await give('Content Writer', 'Write 2 Facebook posts');
  assert.equal(r.status, 'Blocked');
  assert.match((await task(r.id))['Blocked Reason'], /topic is missing.*What is needed/);
  assert.equal((await sheet('retryTask', { id: r.id, note: 'about winter opening hours' })).saved, true);
  const again = await runTask(r.id);
  assert.equal(again.status, 'Completed');
  assert.match(again.body, /winter opening hours/);
  assert.equal(again.body.match(/^## \d\. Facebook$/gm).length, 2);
});

test('an employee says no to work that is not its job', async () => {
  fresh();
  for (const [who, what] of [['Opening Scout', 'Paint the office'], ['Opening Scout', 'Find 5 hotels'], ['Presence Checker', 'Sing a song'], ['Calendar Planner', 'Buy milk'], ['Content Writer', 'Fix my car'], ['Offer Maker', 'Clean the kitchen'], ['Quality Guard', 'Cook soup'], ['Results Analyst', 'Bake bread'], ['Project Manager', 'Sing a song']]) {
    assert.equal((await give(who, what)).status, 'Blocked', `${who}: ${what}`);
  }
});

test('the scout saves real leads once, without private persons and closed firms', async () => {
  fresh();
  const a = await give('Opening Scout', 'Find 4 new cafés');
  assert.equal(a.kpis.leads_found, 4);
  const b = await give('Opening Scout', 'Find 3 leads in Rīga');
  assert.equal(b.kpis.leads_found, 3);
  const leads = (await readAll()).records;
  assert.equal(new Set(leads.map((l) => l.Key)).size, 7);
  assert.ok(leads.every((l) => l.Source.startsWith('https://') && !/Private|Closed/.test(l.Name)));
  assert.ok(leads.slice(4).every((l) => l.Place === 'Rīga'));
  assert.doesNotMatch(JSON.stringify(leads), /iela/, 'no street address');
});

test('a source that does not answer is named, and nothing is invented', async () => {
  fresh();
  broken.add('register');
  const r = await give('Opening Scout', 'Find 5 leads');
  assert.equal(r.status, 'Blocked');
  assert.match(r.reason, /company register.*502/);
  assert.equal((await readAll()).records.length, 0);
  broken.add('weather');
  assert.match((await give('Calendar Planner', 'Plan the next 3 days')).body, /Note: The weather service.*made without it/);
});

test('one employee uses the result of the one before', async () => {
  fresh();
  await give('Opening Scout', 'Find 3 leads');
  await give('Presence Checker', 'Check the online presence of 5 new leads');
  assert.ok((await readAll()).records.every((r) => r.Status === 'Checked' && r.Notes.includes('Map check: ')));
  await give('Offer Maker', 'Draft offers for 3 checked leads');
  await give('Calendar Planner', 'Plan content ideas for the next 7 days');
  const posts = await give('Content Writer', 'Write 3 posts from the newest calendar');
  assert.match(posts.body, /Christmas Day/);
  await give('Quality Guard', 'Check all drafts');
  const { records } = await readAll();
  assert.equal(records.filter((r) => r.Type === 'Offer' && r.Status === 'Approved').length, 3);
  assert.equal(records.filter((r) => r.Type === 'Post' && r.Status === 'Approved').length, 3);
});

test('sad memorial days are not used for marketing', async () => {
  fresh();
  assert.doesNotMatch((await give('Calendar Planner', 'Plan the next 7 days')).body, /Victims/);
});

test('every template passes our own quality rules', async () => {
  fresh();
  for (const about of ['our new service', 'the launch calendar', 'our agency', 'oat milk']) for (const p of ['LinkedIn', 'Facebook', 'Instagram', 'X', 'TikTok']) await give('Content Writer', `Write 6 ${p} posts about ${about}`);
  await give('Quality Guard', 'Check all drafts');
  const bad = (await readAll()).records.filter((r) => r.Status !== 'Approved');
  assert.deepEqual(bad.map((b) => `${b.Platform}: ${b.Name}`), []);
});

test('the guard finds bad drafts', async () => {
  fresh();
  const r = await give('Quality Guard', 'Check this text: We are the best and we guarantee success!!! Call 29123456 or mail a@b.lv');
  for (const w of ['promise', 'email address', 'phone number', 'shouts']) assert.match(r.body, new RegExp(w));
});

test('the Project Manager answers a question or passes the task on', async () => {
  fresh();
  assert.match((await give('Project Manager', 'How many tasks are currently running?')).body, /1 task is running now/);
  const r = await give('Project Manager', 'Write 2 Instagram posts about our menu', { priority: 'High', deadline: '2026-12-24' });
  assert.equal(r.status, 'Completed');
  assert.equal(r.passed[0].status, 'Completed');
  const t = await task('T-0003');
  assert.deepEqual([t['Agent Name'], t['Assigned By'], t.Priority, t.Deadline], ['Content Writer', 'Project Manager', 'High', '2026-12-24']);
});

test('a task without an employee, with a wrong date or without text is refused', async () => {
  fresh();
  await assert.rejects(createTask({ employee: 'Nobody', description: 'x' }), /Choose an employee/);
  await assert.rejects(createTask({ employee: 'Content Writer', description: '' }), /Write what/);
  await assert.rejects(createTask({ employee: 'Content Writer', description: 'x', deadline: '2026-02-31' }), /real date/);
});

test('stuck tasks are rescued', async () => {
  fresh();
  const a = await createTask({ employee: 'Results Analyst', description: 'Report today' });
  const b = await createTask({ employee: 'Results Analyst', description: 'Report today' });
  await sheet('startTask', { id: a, time: stamp() });
  setTime('2026-12-22T10:20:00Z');
  await rescue(await readAll());
  assert.match((await task(a))['Blocked Reason'], /stopped before it was finished/);
  assert.equal((await task(b)).Status, 'Completed');
});

test('the day changes at midnight in Riga', () => {
  setTime('2026-12-22T22:30:00Z');
  assert.equal(day(), '2026-12-23');
  setTime('2026-07-01T21:30:00Z');
  assert.equal(day(), '2026-07-02');
});

test('daily work: 7 employees, then the Project Manager, one email, only once', async () => {
  const s = fresh();
  const [one, two] = await Promise.all([runDaily(), runDaily()]);
  assert.deepEqual([one.ran, two.ran].sort(), [false, true]);
  const { tasks } = await readAll();
  assert.equal(tasks.length, 8);
  assert.equal(tasks.at(-1)['Agent Name'], 'Project Manager');
  assert.deepEqual(tasks.filter((t) => t.Status !== 'Completed'), []);
  assert.equal(s.mails.length, 1);
  await runDaily({ again: true });
  s.evening();
  assert.equal(s.mails.length, 1, 'never two emails on one day');
  setTime('2026-12-23T10:00:00Z');
  assert.equal((await runDaily()).ran, true);
  assert.equal(s.mails.length, 2);
});

test('when one employee fails, the others go on', async () => {
  const s = fresh();
  broken.add('register');
  const { results } = await runDaily();
  assert.equal(results.length, 8);
  assert.equal(results[0].status, 'Blocked');
  assert.equal(results.at(-1).status, 'Completed');
  assert.match(results.at(-1).body, /need attention.*Opening Scout/);
  assert.match(s.mails[0].text ?? s.mails[0].body, /BLOCKED\n- T-0001.*502/);
});

test('the email shows the same numbers as the website', async () => {
  const s = fresh();
  await runDaily();
  await give('Content Writer', 'Write 1 post');
  await sheet('publishPost', { id: 'R-0006', platform: 'LinkedIn', link: 'https://x.test', time: stamp() });
  const r = report(await readAll(), 'today');
  const mail = s.post({ secret: s.props.WEBHOOK_SECRET, action: 'report', preview: true });
  assert.deepEqual(mail.numbers, { completed: r.completed, inProgress: r.inProgress, queued: r.queued, blocked: r.blocked, leads: r.leads, published: r.published });
  for (const e of r.team) {
    const kpis = e.kpis.filter((k) => k.value).map((k) => k.value);
    const row = mail.text.split('\n').find((l) => l.startsWith(`- ${e.title}:`));
    assert.match(row, new RegExp(`: ${e.completed} completed`));
    assert.deepEqual([...row.split('completed,')[1].matchAll(/ (\d+)/g)].map((m) => Number(m[1])).filter(Boolean), kpis);
  }
});

test('email text: subject, links, blocked reasons and what did not run', () => {
  const s = fresh();
  s.evening();
  const m = s.mails[0];
  assert.equal(m.subject, '[Blakus Local] Daily report 2026-12-22');
  assert.equal(m.to, 'owner@example.com');
  assert.match(m.body, /DID NOT RUN TODAY: Project Manager, Opening Scout/);
  assert.match(m.body, /Google Sheet: https/);
  s.evening();
  assert.equal(s.mails.length, 1);
});

test('when the email fails, the Boss sees it and the evening timer tries again', async () => {
  const s = fresh();
  s.google.mailBroken = true;
  const r = await runDaily();
  assert.equal(r.email.sent, false);
  assert.match((await readAll()).tasks.at(-1)['Blocked Reason'], /daily email was not sent/);
  s.google.mailBroken = false;
  s.evening();
  assert.equal(s.mails.length, 1);
});

test('no email leaves before the Boss runs startEmails', async () => {
  const s = fresh(undefined, { emails: false });
  const r = await runDaily();
  assert.equal(r.email.sent, false);
  s.evening();
  assert.equal(s.mails.length, 0);
  assert.equal((await readAll()).tasks.filter((t) => t.Status === 'Blocked').length, 0);
});

test('everything works when the agency is empty', async () => {
  fresh();
  for (const w of ['Offer Maker', 'Presence Checker']) assert.equal((await give(w, w === 'Offer Maker' ? 'Draft offers for 3 checked leads' : 'Check 5 new leads')).status, 'Blocked');
  assert.equal((await give('Quality Guard', 'Check all drafts')).status, 'Completed');
  assert.equal((await give('Results Analyst', 'Report this week')).status, 'Completed');
  assert.equal(report({ tasks: [], records: [], outputs: [] }, 'week').completed, 0);
});

test('a lost answer from Google is asked again, and nothing is done twice', async () => {
  for (const action of ['addTask', 'startTask', 'finishTask', 'report']) {
    const s = fresh();
    const normal = globalThis.fetch;
    let lost = false;
    globalThis.fetch = async (url, options) => {
      const res = await normal(url, options);
      if (lost || !String(options?.body).includes(`"action":"${action}"`)) return res;
      lost = true;
      return new Response('<html>Google error</html>');
    };
    const r = await runDaily();
    globalThis.fetch = normal;
    const { tasks, records } = await readAll();
    assert.ok(lost, action);
    assert.deepEqual([tasks.length, tasks.filter((t) => t.Status === 'Completed').length, records.filter((x) => x.Type === 'Lead').length, s.mails.length, r.email.sent], [8, 8, 3, 1, true], action);
  }
});

test('two workers at the same time never save the same offer or post twice', async () => {
  fresh();
  await runDaily();
  const count = async (type) => (await readAll()).records.filter((r) => r.Type === type).length;
  await give('Opening Scout', 'Find 5 new leads in the company register');
  setTime('2026-12-23T10:00:00Z');
  const before = await count('Post');
  const two = await Promise.all([give('Content Writer', 'Write 2 posts from the newest calendar'), give('Content Writer', 'Write 2 posts from the newest calendar')]);
  const drafted = (await Promise.all(two.map((t) => task(t.id)))).map((t) => Number(t.KPIs.match(/posts_drafted=(\d+)/)?.[1]));
  assert.equal(drafted[0] + drafted[1], (await count('Post')) - before);
  const names = (await readAll()).records.filter((r) => r.Type === 'Offer').map((r) => r.Key);
  assert.equal(new Set(names).size, names.length);
});
