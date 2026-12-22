// Does each employee do exactly what the task says? Many of these went wrong in a review.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh } from './help.js';
import { createTask, runTask } from '../lib/runner.js';
import { runDaily } from '../lib/daily.js';
import { readAll, sheet } from '../lib/sheet.js';

const give = async (employee, description) => { const id = await createTask({ employee, description }); return runTask(id); };
const retry = async (id, note) => { await sheet('retryTask', { id, note }); return runTask(id); };
const dates = (r) => [...r.body.matchAll(/^\| (\d{4}-\d\d-\d\d) \| \w+ \| (\w+)/gm)].map((m) => [m[1], m[2]]);
fresh(); // 2026-12-22, a Tuesday

test('the Project Manager passes on a polite order', async () => {
  fresh();
  const r = await give('Project Manager', 'Can you write a post about winter?');
  assert.equal(r.title, 'Passed on to the Content Writer');
  assert.equal(r.passed[0].status, 'Completed');
});

test('a note from the Boss helps', async () => {
  fresh();
  for (const [employee, text, note, title] of [
    ['Content Writer', 'Write 10 posts about Jāņi', 'Then write only 5 posts', /^5 posts about Jāņi/], ['Content Writer', 'Write a LinkedIn post in Latvian about Christmas', 'Write it in English please', /^1 LinkedIn post about Christmas/],
    ['Content Writer', 'Write a poem about coffee', 'Then write a post', /^1 post about coffee/], ['Content Writer', 'Write 3 slogans for a bakery in Cēsis', 'fresh bread', /^3 slogans about fresh bread/], ['Content Writer', 'Write 2 posts', 'about oat milk', /^2 posts about oat milk/],
    ['Opening Scout', 'Find 3 hotels', 'Sorry, I mean cafés', /new leads?/], ['Presence Checker', 'Check my place', 'The name is "Miit Coffee", the town is Rīga', /Miit Coffee/],
  ]) {
    const first = await give(employee, text);
    assert.equal(first.status, 'Blocked', text);
    const second = await retry(first.id, note);
    assert.equal(second.status, 'Completed', `${text} + ${note}: ${second.reason}`);
    assert.match(second.title, title);
  }
});

test('the calendar follows month, week, weekend, number and platform', async () => {
  fresh();
  const january = dates(await give('Calendar Planner', 'Plan content for January'));
  assert.deepEqual([january.length, january[0][0], january.at(-1)[0]], [31, '2027-01-01', '2027-01-31']);
  const five = dates(await give('Calendar Planner', 'Plan 5 Instagram ideas for next week'));
  assert.deepEqual([five.length, five[0][0], new Set(five.map((d) => d[1])).size, five[0][1]], [5, '2026-12-28', 1, 'Instagram']);
  const two = dates(await give('Calendar Planner', 'Make a two week campaign for LinkedIn only'));
  assert.ok(two.length === 14 && two.every((d) => d[1] === 'LinkedIn'));
  const weekend = await give('Calendar Planner', 'Plan 3 posts for the weekend');
  assert.deepEqual(dates(weekend).map((d) => d[0]), ['2026-12-26', '2026-12-27']);
  assert.match(weekend.body, /You asked for 3 ideas/);
  assert.equal(dates(await give('Calendar Planner', 'Plan content ideas for the next 7 days')).length, 7);
});

test('the writer writes the right number, and follows wishes or names them', async () => {
  fresh();
  const mix = await give('Content Writer', 'Write 2 LinkedIn posts and 1 Facebook post about oat milk');
  assert.deepEqual(mix.body.match(/^## .*/gm), ['## 1. LinkedIn', '## 2. LinkedIn', '## 3. Facebook']);
  assert.match((await give('Content Writer', 'Write a dozen slogans about croissants')).reason, /not 12/);
  assert.match((await give('Content Writer', 'Write 2 emails to new café owners about our service')).reason, /only 1 different email/);
  assert.match((await give('Content Writer', 'Write a post about our email campaign, make it funny')).body, /^# 1 post about our email campaign\n[\s\S]*cannot follow this wish: funny/);
  assert.match((await give('Content Writer', 'Write a post on the topic of free wifi in cafés')).title, /about free wifi in cafés$/);
  const short = await give('Content Writer', 'Write 2 posts about Christmas. Keep them under 200 characters and do not use hashtags.');
  assert.doesNotMatch(short.body, /#newcafe/);
  for (const r of (await readAll()).records.slice(-2)) assert.ok(r.Notes.length <= 200, String(r.Notes.length));
});

test('nobody does the work of another employee, and private data is refused', async () => {
  fresh();
  for (const [employee, text, re] of [['Presence Checker', 'Write a post for Rocket Bean', /not my job/], ['Presence Checker', 'Check the Instagram page of Rocket Bean', /only OpenStreetMap, not Instagram/], ['Opening Scout', 'Get me the phone numbers of 3 café owners', /do not collect private/], ['Opening Scout', 'Write a post about cafés', /does not look like a search/]]) assert.match((await give(employee, text)).reason || 'Completed', re, text);
  await give('Content Writer', 'Write a LinkedIn post about our service, call +371 29123456 or anna@inbox.lv');
  assert.doesNotMatch(JSON.stringify(await readAll()), /29123456|anna@inbox/);
});

test('the scout counts words and says when nothing fits the time', async () => {
  fresh();
  assert.match((await give('Opening Scout', 'Find me a couple of pizzerias')).title, /^2 new leads/);
  assert.match((await give('Opening Scout', 'Find 2 companies registered yesterday')).reason, /registered yesterday/);
});

test('the guard checks only what was asked', async () => {
  fresh();
  await give('Content Writer', 'Write 4 posts about tea');
  assert.match((await give('Quality Guard', 'Check the newest 2 posts')).title, /of 2 drafts/);
  assert.match((await give('Quality Guard', 'Proofread: We is open every day and we have the best coffee in town')).title, /of 1 draft/);
});

test('the analyst reports the asked date and employee', async () => {
  fresh();
  await give('Content Writer', 'Write 1 post about tea');
  assert.match((await give('Results Analyst', 'Report for 2026-12-20')).title, /^Results on 2026-12-20$/);
  const one = await give('Results Analyst', 'Report on the Content Writer for today');
  assert.match(one.title, /of the Content Writer today/);
  assert.doesNotMatch(one.body, /\| Opening Scout \|/);
});

test('one calendar post per date over six days', async () => {
  fresh();
  const RealDate = Date;
  try {
    for (let d = 22; d <= 27; d++) {
      const now = RealDate.parse(`2026-12-${d}T14:00:00Z`);
      globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } };
      const r = await runDaily();
      assert.equal(r.results[3].status, 'Completed', `writer on ${d}: ${r.results[3].reason}`);
    }
  } finally { globalThis.Date = RealDate; }
  const keys = (await readAll()).records.filter((r) => r.Type === 'Post').map((r) => r.Key.slice(0, 10));
  assert.equal(new Set(keys).size, keys.length);
});

test('a published post stays published, and lost answers do no harm', async () => {
  const p = fresh();
  await give('Content Writer', 'Write 1 post about tea');
  const id = await createTask({ employee: 'Quality Guard', description: 'Check all drafts' });
  await sheet('startTask', { id, time: '2026-12-22 12:00:00' });
  await sheet('publishPost', { id: 'R-0001', platform: 'LinkedIn', link: 'https://x.test/1', time: '2026-12-22 12:00:01' });
  await sheet('finishTask', { id, started: '2026-12-22 12:00:00', time: '2026-12-22 12:00:02', output: { Title: 'x', Content: 'x' }, updates: [{ id: 'R-0001', fields: { Status: 'Approved' } }] });
  assert.equal((await readAll()).records[0].Status, 'Published');
  assert.equal((await sheet('claimDay', { day: '2026-12-22', run: 'a' })).claimed, true);
  assert.equal((await sheet('claimDay', { day: '2026-12-22', run: 'a' })).claimed, true);
  assert.equal((await sheet('claimDay', { day: '2026-12-22', run: 'b' })).claimed, false);
});
