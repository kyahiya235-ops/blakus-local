import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh } from './help.js';
import { answer, EXAMPLES } from '../lib/chat.js';
import { createTask, runTask } from '../lib/runner.js';
import { readAll, sheet } from '../lib/sheet.js';
import { report } from '../lib/numbers.js';

const today = '2026-12-22'; // Tuesday
async function world() {
  fresh();
  const give = async (employee, description, more) => { const id = await createTask({ employee, description, ...more }); await runTask(id); return id; };
  await give('Opening Scout', 'Find 2 leads');                                  // T-0001
  await give('Content Writer', 'Write 2 posts about oat milk');                 // T-0002
  await give('Content Writer', 'Write 1 post about tea');                       // T-0003
  await give('Content Writer', 'Write 2 posts');                                // T-0004 blocked
  await createTask({ employee: 'Quality Guard', description: 'Check all drafts', deadline: '2026-12-20' }); // T-0005 waiting, late
  const running = await createTask({ employee: 'Results Analyst', description: 'Report this week' });
  await sheet('startTask', { id: running, time: '2026-12-22 12:00:00' });       // T-0006 running
  const post = (await readAll()).records.find((r) => r.Type === 'Post');
  await sheet('publishPost', { id: post['Record ID'], platform: 'LinkedIn', link: 'https://linkedin.com/p/1', time: '2026-12-22 11:00:00' });
  return readAll();
}
const ask = (state, q, chatWith) => answer(q, { state, today, chatWith });

test('the six questions of the lecturer, word for word', async () => {
  const s = await world();
  const [running, sales, posts, blocked, most, assign] = EXAMPLES.map((q) => ask(s, q));
  assert.match(running.text, /^1 task is running now.*\n- T-0006/);
  assert.match(sales.text, /Opening Scout \(Juris\) is idle now/);
  assert.match(sales.text, /2 leads were generated today:\n- Test Cafe/);
  assert.match(sales.text, /\[Source\]\(https/);
  assert.match(posts.text, /1 post was published today: LinkedIn \(1\)/);
  assert.match(blocked.text, /1 task is blocked:\n- T-0004 .*Reason: The topic is missing/);
  assert.match(most.text, /The Content Writer completed the most tasks this week: 2/);
  assert.deepEqual(assign.task, { employee: 'Content Writer', description: 'write 3 LinkedIn posts about our new service', deadline: '2026-12-23', priority: 'Medium' });
});

test('the same questions work when the agency is empty', () => {
  const s = { tasks: [], records: [], outputs: [] };
  for (const [i, re] of [[0, /^0 tasks are running/], [1, /0 leads were generated today/], [2, /0 posts were published today/], [3, /No task is blocked/], [4, /No task was completed this week/]]) assert.match(ask(s, EXAMPLES[i]).text, re);
});

test('other questions', async () => {
  const s = await world();
  for (const [q, re] of [
    ['How many leads were generated yesterday?', /0 leads were generated yesterday/],
    ['How many leads this week?', /2 leads were generated this week/],
    ['How many tasks were completed today?', /3 tasks were completed today/],
    ['How many tasks did the Content Writer complete this week?', /Completed this week: 2/],
    ['What is Elina doing?', /Content Writer \(Elīna\) is idle/],
    ['What is the status of T-0004?', /Status: Blocked/],
    ['Show me task 99 T-0099', /There is no task T-0099/],
    ['Which tasks are late?', /1 task is late:\n- T-0005/],
    ['Who is idle?', /Active now: Results Analyst.*\nIdle now: Project Manager/],
    ['What is the average time?', /average time from start to finish this week/],
    ['What can you do?', /How many projects/],
    ['Give me a summary of this week', /The agency this week:\n- Tasks completed: 3/],
    ['Is the Content Writer blocked?', /1 task is blocked for the Content Writer/],
    ['How many posts did we publish last week?', /0 posts were published last week/],
    ['Which tasks are not completed?', /1 task is running now/],
  ]) { const a = ask(s, q); assert.ok(a.understood, q); assert.match(a.text, re, q); }
});

test('it never guesses', async () => {
  const s = await world();
  for (const q of ['What is the capital of France?', 'asdf qwer', 'Will it rain in summer?', 'Do you like dogs?']) {
    const a = ask(s, q);
    assert.equal(a.understood, false, q);
    assert.match(a.text, /did not understand.*\n- How many projects/s);
  }
  assert.match(ask(s, 'How many leads last month?').text, /I can count for one time in each question/);
});

test('orders in normal words', async () => {
  const s = await world();
  for (const [q, employee, more] of [
    ['Please ask the sales team to find 10 new bakeries by Friday', 'Opening Scout', { description: 'find 10 new bakeries', deadline: '2026-12-25' }],
    ['Give Kārlis a task: plan the next 2 weeks, high priority', 'Calendar Planner', { description: 'plan the next 2 weeks', priority: 'High' }],
    ['Create a new task: tidy up', 'Project Manager', {}],
    ['Write 2 Facebook posts about tea', 'Content Writer', {}],
  ]) { const { task } = ask(s, q); assert.equal(task?.employee, employee, q); for (const [k, v] of Object.entries(more)) assert.equal(task[k], v, q); }
  assert.equal(ask(s, 'Find 3 leads', 'opening-scout').task.employee, 'Opening Scout');
});

test('a chat with one employee is about its own work', async () => {
  const s = await world();
  assert.match(ask(s, 'What are you doing? Your status?', 'content-writer').text, /Content Writer.*idle/);
  assert.match(ask(s, 'Why are you blocked?', 'content-writer').text, /1 task is blocked for the Content Writer/);
});

test('chat and dashboard show the same numbers', async () => {
  const s = await world();
  const r = report(s, 'today', today);
  const text = ask(s, 'Give me the numbers of today').text;
  for (const [label, n] of [['Tasks completed', r.completed], ['In progress now', r.inProgress], ['Waiting now', r.queued], ['Blocked now', r.blocked], ['Late', r.late], ['New leads', r.leads], ['Posts drafted', r.drafts], ['Posts published', r.published]]) assert.ok(text.includes(`- ${label}: ${n}`), label);
});
