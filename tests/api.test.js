import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { call, fresh, setTime, until } from './help.js';
import * as login from '../api/login.js';
import * as password from '../api/password.js';
import * as state from '../api/state.js';
import * as tasks from '../api/tasks.js';
import * as output from '../api/output.js';
import * as posts from '../api/posts.js';
import * as chat from '../api/chat.js';
import * as daily from '../api/daily.js';

let who = 0;
const enter = async (password = 'test-password', ip = `10.0.0.${++who}`) => login.POST(call('POST', 'login', { data: { username: 'boss', password }, headers: { 'x-real-ip': ip } }));
const cookieOf = (res) => res.headers.get('set-cookie').split(';')[0];

test('login: right password, HttpOnly cookie, logout', async () => {
  fresh();
  const res = await enter();
  assert.equal(res.status, 200);
  assert.match(res.headers.get('set-cookie'), /HttpOnly; SameSite=Strict.*Secure/);
  const cookie = cookieOf(res);
  assert.equal((await state.GET(call('GET', 'state', { cookie }))).status, 200);
  assert.equal((await state.GET(call('GET', 'state', { cookie: cookie + 'x' }))).status, 401);
  assert.match((await login.DELETE(call('DELETE', 'login'))).headers.get('set-cookie'), /Max-Age=0/);
  setTime('2026-12-23T10:00:00Z');
  assert.equal((await state.GET(call('GET', 'state', { cookie }))).status, 401, 'the login ends after 12 hours');
});

test('wrong tries are slowed down and then stopped', async () => {
  fresh();
  for (let i = 0; i < 5; i++) assert.equal((await enter('wrong', 'bad')).status, 401);
  assert.equal((await enter('test-password', 'bad')).status, 429);
  assert.equal((await enter('test-password', 'good')).status, 200);
});

test('login with the username or the Gmail address', async () => {
  fresh();
  process.env.BOSS_EMAIL = 'boss@gmail.com';
  const as = (username) => login.POST(call('POST', 'login', { data: { username, password: 'test-password' }, headers: { 'x-real-ip': `10.0.1.${++who}` } }));
  assert.equal((await as(' Boss ')).status, 200);
  assert.equal((await as('BOSS@gmail.com')).status, 200);
  assert.equal((await as('other@gmail.com')).status, 401);
  delete process.env.BOSS_EMAIL;
  assert.equal((await as('')).status, 401, 'an empty name never fits');
});

test('the Boss writes an own password: needs the login and the old password, spaces at the ends do not matter', async () => {
  fresh();
  const cookie = (await enter()).headers.get('set-cookie').split(';')[0];
  const put = async (data, headers = { cookie }) => (await password.PUT(call('PUT', 'password', { data, headers: { 'x-real-ip': `10.0.2.${++who}`, ...headers } }))).status;
  assert.equal(await put({ old: 'test-password', password: 'my own password' }, {}), 401, 'not logged in');
  assert.equal(await put({ old: 'wrong', password: 'my own password' }), 400);
  assert.equal(await put({ old: 'test-password', password: 'short' }), 400);
  assert.equal((await enter('test-password')).status, 200, 'nothing has changed yet');
  assert.equal(await put({ old: 'test-password', password: 'my own password' }), 200);
  assert.equal((await enter('test-password')).status, 401);
  assert.equal((await enter(' my own password ')).status, 200);
});

test('forgot password: the code from the email changes the password, one time', async () => {
  const s = fresh();
  const ask = (username) => password.POST(call('POST', 'password', { data: { username } }));
  const change = async (code, word = 'my new password') => (await password.PATCH(call('PATCH', 'password', { data: { code, password: word } }))).status;
  const wrong = await ask('stranger'), right = await ask('boss');
  assert.equal(s.mails.length, 1, 'a wrong name sends no email');
  assert.deepEqual(await wrong.json(), await right.json());
  assert.equal(s.mails[0].to, 'owner@example.com');
  const code = s.mails[0].body.match(/code: (\w{8})/)[1];
  assert.equal((await ask('boss')).status, 429, 'not two codes at once');
  assert.equal(await change('WRONG'), 400);
  assert.equal(await change(''), 400);
  assert.equal(await change(code, 'short'), 400);
  assert.equal(await change(code.toLowerCase()), 200);
  assert.equal(await change(code), 400, 'a code works one time');
  assert.equal((await enter('test-password')).status, 401, 'the old password is dead');
  assert.equal((await enter('my new password')).status, 200);
  assert.doesNotMatch(JSON.stringify([s.tabs, s.props]), /my new password/, 'the password is saved nowhere');
});

test('a reset code dies after 15 minutes and after five wrong tries', async () => {
  const s = fresh();
  const ask = () => password.POST(call('POST', 'password', { data: { username: 'boss' } }));
  const change = async (code) => (await password.PATCH(call('PATCH', 'password', { data: { code, password: 'my new password' } }))).status;
  const code = () => s.mails.at(-1).body.match(/code: (\w{8})/)[1];
  await ask();
  setTime('2026-12-22T10:16:00Z');
  assert.equal(await change(code()), 400);
  await ask();
  for (let i = 0; i < 5; i++) assert.equal(await change('BAD'), 400);
  assert.equal(await change(code()), 400);
  assert.equal(await change(''), 400);
  for (const t of ['11', '12', '13']) { setTime(`2026-12-22T${t}:00:00Z`); assert.equal((await ask()).status, 200); }
  setTime('2026-12-22T14:00:00Z');
  assert.equal((await ask()).status, 429, 'only 5 codes per day');
});

test('every api needs the login', async () => {
  fresh();
  const all = { state: [state, 'GET'], tasks: [tasks, 'POST', 'PATCH'], output: [output, 'GET'], posts: [posts, 'POST'], chat: [chat, 'GET', 'POST'], daily: [daily, 'GET'] };
  assert.deepEqual(readdirSync('api').map((f) => f.replace('.js', '')).sort(), [...Object.keys(all), 'login', 'password'].sort());
  for (const [name, [api, ...methods]] of Object.entries(all)) for (const m of methods) assert.equal((await api[m](call(m, name))).status, 401, `${m} ${name}`);
});

test('give a task, see it finish, open the result, publish a post', async () => {
  fresh();
  const cookie = cookieOf(await enter());
  const get = async () => (await state.GET(call('GET', 'state', { cookie }))).json();
  const res = await tasks.POST(call('POST', 'tasks', { cookie, data: { title: 'Tea', description: 'Write 1 LinkedIn post about tea', employee: 'Content Writer', priority: 'High', deadline: '2026-12-24' } }));
  assert.equal(res.status, 201);
  await until(async () => (await get()).tasks[0].Status === 'Completed');
  const s = await get();
  assert.equal(s.reports.today.completed, 1);
  assert.match((await (await output.GET(call('GET', 'output?id=O-0001', { cookie }))).json()).output.Content, /LinkedIn/);
  const id = s.records[0]['Record ID'];
  assert.equal((await posts.POST(call('POST', 'posts', { cookie, data: { id, platform: 'LinkedIn', link: 'javascript:alert(1)' } }))).status, 400);
  assert.equal((await posts.POST(call('POST', 'posts', { cookie, data: { id, platform: 'LinkedIn', link: 'https://linkedin.com/x' } }))).status, 200);
  assert.equal((await get()).reports.today.published, 1);
});

test('the chat creates the task and is saved', async () => {
  fresh();
  const cookie = cookieOf(await enter());
  const res = await (await chat.POST(call('POST', 'chat', { cookie, data: { with: 'project-manager', text: 'Assign a new task to the Content Writer: write 3 LinkedIn posts about our new service, due tomorrow.' } }))).json();
  assert.match(res.messages[1].Text, /I made task T-0001 for the Content Writer/);
  await until(async () => (await (await state.GET(call('GET', 'state', { cookie }))).json()).tasks[0].Status === 'Completed');
  const again = cookieOf(await enter());
  const saved = await (await chat.GET(call('GET', 'chat?with=project-manager', { cookie: again }))).json();
  assert.equal(saved.messages.length, 2);
  assert.equal((await (await chat.GET(call('GET', 'chat?with=content-writer', { cookie }))).json()).messages.length, 0);
});

test('a clear error when the Sheet is not connected', async () => {
  fresh();
  const cookie = cookieOf(await enter());
  delete process.env.SHEET_WEBHOOK_URL;
  const res = await state.GET(call('GET', 'state', { cookie }));
  assert.equal(res.status, 502);
  assert.match((await res.json()).error, /not connected. Add SHEET_WEBHOOK_URL/);
});

test('the daily start needs CRON_SECRET', async () => {
  const s = fresh();
  assert.equal((await daily.GET(call('GET', 'daily', { headers: { authorization: 'Bearer no' } }))).status, 401);
  assert.equal((await daily.GET(call('GET', 'daily', { headers: { authorization: 'Bearer cron-test' } }))).status, 202);
  await until(() => s.mails.length === 1);
});

test('the live code never loads pretend data', () => {
  for (const dir of ['api', 'lib', 'dashboard']) for (const f of readdirSync(dir)) assert.doesNotMatch(readFileSync(`${dir}/${f}`, 'utf8'), /pretend/i, `${dir}/${f}`);
});
