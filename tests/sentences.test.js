// Normal, sloppy sentences of a Boss. Many of them went wrong in a review.
import test from 'node:test';
import assert from 'node:assert/strict';
import { answer } from '../lib/chat.js';
import { readDeadline } from '../lib/time.js';
import { hide } from '../lib/sheet.js';
import { problemsOf } from '../employees/quality-guard/rules.js';

const today = '2026-12-22'; // Tuesday
const task = (n, agent, status, done = '', more = {}) => ({ 'Task ID': `T-000${n}`, Title: `Job ${n}`, 'Task Description': `Job ${n}`, 'Agent Name': agent, 'Assigned By': 'Boss', Priority: 'Medium', Status: status, Timestamp: done || '2026-12-22 09:00:00', Started: done || (status === 'In Progress' ? '2026-12-22 09:00:00' : ''), 'Completion Time': done, Deadline: '', 'Blocked Reason': status === 'Blocked' ? 'The topic is missing.' : '', 'Output / Result Link': '', KPIs: '', ...more });
const lead = (n, created) => ({ 'Record ID': `R-000${n}`, Type: 'Lead', Name: `Cafe ${n}`, Place: 'Rīga', Source: 'https://data.gov.lv/x', Status: 'New', Created: created, Platform: '', 'Published At': '', 'Published Link': '' });
const post = (n, platform, published = '') => ({ 'Record ID': `R-001${n}`, Type: 'Post', Name: `Post ${n}`, Platform: platform, Status: published ? 'Published' : 'Draft', Created: '2026-12-21 10:00:00', 'Published At': published, 'Published Link': published && 'https://x.test/1' });
const state = {
  tasks: [task(1, 'Opening Scout', 'Completed', '2026-12-15 10:00:00'), task(2, 'Content Writer', 'Completed', '2026-12-21 10:00:00'), task(3, 'Content Writer', 'Completed', '2026-12-22 10:00:00'), task(4, 'Content Writer', 'Blocked'),
    task(5, 'Quality Guard', 'Queued', '', { Deadline: '2026-12-20', Priority: 'High' }), task(6, 'Results Analyst', 'In Progress'), task(7, 'Offer Maker', 'Queued', '', { Deadline: '2026-12-23' })],
  records: [lead(1, '2026-12-15 10:00:00'), lead(2, '2026-12-21 10:00:00'), lead(3, '2026-12-22 10:00:00'), lead(4, '2026-12-22 10:00:00'), post(1, 'LinkedIn', '2026-12-22 11:00:00'), post(2, 'Instagram', '2026-12-21 11:00:00'), post(3, 'Facebook')],
  outputs: [],
};
const ask = (q, chatWith) => answer(q, { state, today, chatWith });
const choose = /I can count for one time/;

test('a time that it cannot count is never read as "today"', () => {
  for (const q of ['how many leads in december?', 'how many leads on monday?', 'how many leads on December 15?', 'leads since monday', 'leads for the last two weeks', 'how many leads in 2025?', 'how many tasks were completed 21.12.2026?',
    'how many posts were published on 2026-12-32', 'leads the day before yesterday', 'how many leads will we have next week?', 'leads between 2026-12-15 and 2026-12-21', 'how many leads did we get yesterday and today?', 'compare leads this week and last week', 'leads last month']) assert.match(ask(q).text, choose, q);
});

test('questions never make a task', () => {
  for (const q of ['find out how many leads we have today', 'Can you find out which posts were published today?', 'write down how many leads we got today', 'find out why T-0004 is blocked', 'Have you given the content writer a task to write posts?', 'Give me the status of the job to check it',
    'Give me the task to review: T-0004', 'Plan of today?', 'plan status', 'find leads status', 'Find T-0004', 'write posts?', 'write', 'I need a summary of today', 'sales report this week', 'what can the writer write?', 'How is the plan to find leads going?']) assert.equal(ask(q).task, undefined, q);
});

test('normal orders make the right task', () => {
  for (const [q, employee, description, more] of [
    ['New task: write 2 posts about tea', 'Project Manager', 'write 2 posts about tea'],
    ['new task for content writer: write 2 posts about bread', 'Content Writer', 'write 2 posts about bread'],
    ['assign to the content writer: write 2 posts about bread', 'Content Writer', 'write 2 posts about bread'],
    ['assign the content writer to write 2 posts about bread', 'Content Writer', 'write 2 posts about bread'],
    ['Elina: write 2 posts about winter drinks', 'Content Writer', 'write 2 posts about winter drinks'],
    ['elina, write 2 posts about winter drinks', 'Content Writer', 'write 2 posts about winter drinks'],
    ['i want elina to write 2 posts about tea', 'Content Writer', 'write 2 posts about tea'],
    ['I need 3 posts about tea by Friday', 'Content Writer', 'I need 3 posts about tea', { deadline: '2026-12-25' }],
    ['make 2 instagram posts about cake', 'Content Writer', 'make 2 instagram posts about cake'],
    ['Could you please write 2 posts about tea?', 'Content Writer', 'write 2 posts about tea'],
    ['Hey Ilze, can you ask Elina to write 2 posts about tea?', 'Content Writer', 'write 2 posts about tea'],
    ['get me 5 new leads', 'Opening Scout', 'get me 5 new leads'], ['please can you find 4 leads', 'Opening Scout', 'find 4 leads'],
    ['Please assign Juris to find 5 leads', 'Opening Scout', 'find 5 leads'], ['juris find 5 bakeries in riga', 'Opening Scout', 'find 5 bakeries in riga'],
    ['Tell the sales team to look for 5 cafes', 'Opening Scout', 'look for 5 cafes'], ['ask dace to proofread all drafts', 'Quality Guard', 'proofread all drafts'], ['create task for juris find 5 leads', 'Opening Scout', 'find 5 leads'],
    ['Assign a new task to the Content Writer by Friday: write 3 posts about tea', 'Content Writer', 'write 3 posts about tea', { deadline: '2026-12-25' }],
    ['Give Elina an urgent task: write 3 posts about tea', 'Content Writer', 'write 3 posts about tea', { priority: 'High' }],
    ['Create a high priority task for the sales team: find 5 leads', 'Opening Scout', 'find 5 leads', { priority: 'High' }],
    ['Assign a high-priority task to Juris: find 5 leads due tomorrow', 'Opening Scout', 'find 5 leads', { priority: 'High', deadline: '2026-12-23' }],
  ]) {
    const t = ask(q).task;
    assert.ok(t, 'no task: ' + q);
    assert.deepEqual({ employee: t.employee, description: t.description }, { employee, description }, q);
    for (const k in more) assert.equal(t[k], more[k], `${k}: ${q}`);
  }
  assert.equal(ask('Assign a new task: write 2 posts about tea', 'content-writer').task.employee, 'Content Writer');
  assert.equal(ask('assign a new task to yourself: write 2 posts about tea', 'content-writer').task.employee, 'Content Writer');
});

test('an unknown person or deadline is asked, not guessed', () => {
  assert.match(ask('Assign a new task to Janis: write 2 posts about tea').text, /I do not know "Janis"/);
  assert.match(ask('Assign a new task to the designer: make a logo').text, /I do not know "designer"/);
  assert.match(ask('Assign a new task to Elina: write 2 posts about tea, due someday').text, /did not understand the deadline/);
});

test('deadlines', () => {
  for (const [t, date] of [['find 5 leads tomorrow', '2026-12-23'], ['posts about tea for tomorrow', '2026-12-23'], ['Deadline is Friday', '2026-12-25'], ['deadline 24.12.2026', '2026-12-24'], ['due December 24', '2026-12-24'], ['by 5 January', '2027-01-05'], ['due in 3 days', '2026-12-25'],
    ['by end of day', today], ['by the end of the month', '2026-12-31'], ['by end of the week', '2026-12-27'], ['due 2026-02-30', ''], ['Report the numbers for today', '']]) assert.equal(readDeadline(t, today), date, t);
});

test('the answer fits the question', () => {
  for (const [q, re] of [
    ['How many tasks were there last week?', /^1 task was completed last week/], ['how many tasks yesterday?', /^1 task was completed yesterday/], ['how many tasks on 2026-12-21', /^1 task was completed on 2026-12-21/], ['how many tasks in total', /^3 tasks were completed in total/], ['how many tasks compleated today', /^1 task was completed today/],
    ['How many posts were published today and which tasks are blocked?', /^1 post was published today[\s\S]*1 task is blocked/], ['how many leads today and how many posts yesterday?', /^2 leads were generated today[\s\S]*1 post was published yesterday/], ['how many tasks were completed yesterday? and leads?', /completed yesterday[\s\S]*1 lead was generated yesterday/],
    ['compare juris and elina', /Opening Scout \(Juris\)[\s\S]*Content Writer/], ['Which tasks are late and who is idle?', /1 task is late[\s\S]*Idle now/],
    ['task 4', /^T-0004/], ['#4', /^T-0004/], ['task #4', /^T-0004/], ['tell me about task 0004', /^T-0004/], ['is task 4 done?', /Status: Blocked/], ['cancel T-0005', /^I cannot change a task in the chat/], ['mark T-0004 as done', /Nothing was changed/],
    ['which employee found the most leads this week?', /only by completed tasks/], ['how many linkedin posts this week?', /^1 post was published this week: LinkedIn \(1\)/], ['how many posts are not published yet', /^1 post is not published yet/],
    ['what was finished this week?', /^2 tasks were completed this week/], ['completed yesterday', /^1 task was completed yesterday/], ['what did we achieve this week?', /^The agency this week/], ['how did we do last week?', /^The agency last week/], ['what is everyone working on', /^Active now: Results Analyst/], ['list all tasks', /^There are 7 tasks/],
    ['who works here', /^We are 8/], ['who are you?', /^I am Ilze/], ['what is due tomorrow?', /^1 open task is due on 2026-12-23/], ['which tasks are high priority?', /^1 open task has high priority/], ['any problems?', /^1 task is blocked/], ['How mnay taks are runing?', /^1 task is running/], ['wich tasks are bloked', /^1 task is blocked/], ['how many leeds did we get today', /^2 leads were generated today/],
  ]) { const a = ask(q); assert.match(a.text ?? 'TASK ' + JSON.stringify(a.task), re, q); }
});

test('nonsense is not answered', () => {
  for (const q of ['what is the current president of latvia?', 'Is the shop open today?', 'how long is the Daugava river?', 'how quickly can you run?', 'I feel stuck in life', 'am I late for lunch?', 'what is the quality of the coffee?', 'the weather in my calendar', 'what is the best coffee in riga?', 'which person won the most oscars?', 'who is the best football player this week?']) assert.equal(ask(q).understood, false, q);
});

test('private data is taken out, links and dates stay', () => {
  assert.equal(hide('Call +371 29123456 or 29 123 456 or 29123456, write to a.b@inbox.lv'), 'Call (phone removed) or (phone removed) or (phone removed), write to (email removed)');
  for (const t of ['2026-12-22 19:38:25', 'Register entry 40203797323', '2026-2027', 'T-0001 and R-0012']) assert.equal(hide(t), t);
});

test('questions about the status of leads, posts and tasks get the right number', () => {
  const s = structuredClone(state);
  s.records[2].Status = 'Checked'; s.records[3].Status = 'Offer drafted'; s.records[6].Status = 'Approved';
  const now = (q) => answer(q, { state: s, today }).text;
  for (const q of ['How many leads are new?', 'How many leads are not checked yet?']) assert.match(now(q), /^2 leads have the status New/, q);
  assert.match(now('How many leads are checked?'), /^1 lead has the status Checked/);
  s.records[2].Notes = 'x | Map check: no website, no opening hours'; s.records[3].Notes = 'x | Map check: not on the map';
  assert.match(now('Which leads have no website?'), /^1 of 2 checked leads: no website[\s\S]*Cafe 3/);
  assert.match(now('How many leads got an offer?'), /^1 lead has the status Offer drafted/);
  assert.match(now('How many new leads today?'), /^2 leads were generated today/);
  assert.match(now('How many leads were contacted today?'), /cannot know/);
  assert.match(now('How many posts have been approved?'), /^1 post has the status Approved/);
  assert.match(now('How many posts need work?'), /^0 posts have the status Needs work/);
  assert.match(now('Which posts are waiting to be published?'), /^1 post is not published yet/);
  assert.match(now('Show me all drafts'), /^1 post is not published yet/);
  assert.match(now('How many drafts were written yesterday?'), /3 post drafts were written yesterday/);
  assert.match(now('How many likes did our posts get today?'), /cannot see likes/);
  assert.match(now('How many tasks were created today?'), /^5 tasks were given today/);
  assert.match(now('What tasks have a deadline this week?'), /^1 open task has a deadline this week[\s\S]*T-0007/);
  assert.match(now('List all completed tasks'), /^3 tasks were completed in total/);
  assert.match(now('What projects are we working on at the moment?'), /^1 task is running now/);
  for (const q of ['What happened yesterday?', 'What did the team do yesterday?']) assert.match(now(q), /^The agency yesterday:\n- Tasks completed: 1/, q);
  assert.doesNotMatch(now('How is the sales team doing? How many leads did they generate today? Details please.'), /did not understand/);
});

test('a typo in an order still makes the task, and an empty order says so', () => {
  const r = ask('Asign a new task to the Content Writer: write 2 posts about Leeds, due tomorrow at 5pm');
  assert.equal(r.task.employee, 'Content Writer');
  assert.equal(r.task.description, 'write 2 posts about Leeds');
  assert.equal(r.task.deadline, '2026-12-23');
  for (const q of ['Assign a new task to the Content Writer', 'Create a task for the Content Writer']) assert.match(ask(q).text, /I made no task/, q);
  assert.doesNotMatch(ask('Give me the tasks of today').text, /I made no task/);
});

test('prices, years and links are not phone numbers', () => {
  for (const t of ['EUR 2500-3000', 'open 2000-2200', '2026-2027', 'https://www.facebook.com/a/posts/26543210']) { assert.equal(hide(t), t); assert.ok(!problemsOf(`This is our launch package, look: ${t}. See you soon!`).includes('contains a phone number'), t); }
  for (const t of ['call 2612 3456', 'call 26123456', '+371 26 123 456']) assert.match(hide(t), /\(phone removed\)/);
});
