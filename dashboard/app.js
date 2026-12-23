// The Boss Command Center. It shows what /api/state sends. All counting is done on the server (lib/numbers.js).
import { safe, toCsv, toHtml } from './text.js';
import { countNumbers, party, readNumbers, sky, smooth, watchCards } from './motion.js';

const $ = (q, from = document) => from.querySelector(q);
const FILTERS = { employee: '', status: '', priority: '', date: '' };
let data = null;
let reportName = 'today';
let chatWith = 'project-manager';
let chats = {};
let drafts = {}; // text in the message box, per employee
let timer = 0;
let openBox = '';
let taskDraft = ''; // text of a new task, so it is not lost when the login ends

async function api(path, method = 'GET', body) {
  let res;
  try {
    res = await fetch('/api/' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  } catch { throw new Error('No connection. Check your internet and try again.'); }
  const answer = await res.json().catch(() => ({ error: `The server answered with error ${res.status}. Try again in a minute.` }));
  if (res.status === 401 && path !== 'login' && path !== 'password') { showLogin(); throw new Error('Your login has ended. Please log in again.'); }
  if (!res.ok) throw new Error(answer.error);
  return answer;
}
const toast = (text) => { $('#toast').textContent = text; clearTimeout(toast.t); toast.t = setTimeout(() => { $('#toast').textContent = ''; }, 5000); };
const cls = (status) => status.replace(' ', '');
const person = (title) => data.options.employees.find((e) => e.title === title) || { name: '?', title };
const short = (t) => safe((t || '').slice(0, 16));
const options = (list, now, first) => (first ? `<option value="">${first}</option>` : '') + list.map((o) => `<option value="${safe(o.value ?? o)}" ${(o.value ?? o) === now ? 'selected' : ''}>${safe(o.label ?? o)}</option>`).join('');
const people = () => data.options.employees.map((e) => ({ value: e.title, label: `${e.title} (${e.name})` }));

/* ---------- login and updates ---------- */
function showLogin() {
  clearTimeout(timer);
  data = null; chats = {};
  if ($('#box').open) $('#box').close();
  $('#app').hidden = true; $('#login').hidden = false;
  showForm('#login-form');
}
// The login page has three small forms. Only one is visible.
function showForm(id, message = '') {
  for (const form of document.querySelectorAll('#login form')) {
    form.hidden = '#' + form.id !== id;
    $('.error', form).textContent = '';
    for (const b of form.querySelectorAll('.eye')) see(b, false);
  }
  const done = $(id + ' .done');
  if (done) done.textContent = message;
  $(id + ' input').focus();
}
function see(button, on) { // the eye: shows or hides the password
  button.previousElementSibling.type = on ? 'text' : 'password';
  button.setAttribute('aria-pressed', on);
  button.setAttribute('aria-label', on ? 'Hide the password' : 'Show the password');
}
const onSubmit = (id, work) => $(id).addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target, button = $('.main', form);
  button.disabled = true; $('.error', form).textContent = ''; if ($('.done', form) && form.id === 'login-form') $('.done', form).textContent = '';
  try {
    await work(Object.fromEntries(new FormData(form)));
    form.reset();
  } catch (err) { $('.error', form).textContent = err.message; }
  button.disabled = false;
});
onSubmit('#login-form', async (values) => {
  await api('login', 'POST', values);
  $('#login').classList.add('open'); // the two doors open, then the board appears
  await new Promise((r) => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 750));
  $('#login').classList.remove('open');
  start();
});
onSubmit('#code-form', async (values) => { const r = await api('password', 'POST', values); showForm('#reset-form', r.message); });
onSubmit('#reset-form', async (values) => { const r = await api('password', 'PATCH', values); $('#login-form').reset(); showForm('#login-form', r.message); });
document.addEventListener('click', (e) => { const eye = e.target.closest('.eye'); if (eye) see(eye, eye.getAttribute('aria-pressed') !== 'true'); });
$('#login').addEventListener('click', (e) => {
  if (e.target.id === 'forgot') { $('#code-name').value = $('#login-name').value; showForm('#code-form'); }
  if (e.target.closest('.back')) showForm('#login-form');
});
$('#logout').addEventListener('click', async () => {
  try { await api('login', 'DELETE'); taskDraft = ''; drafts = {}; showLogin(); } catch (err) { toast('You are still logged in. ' + err.message); }
});

function start() {
  $('#login').hidden = true; $('#app').hidden = false;
  $('#page').innerHTML = '<p class="empty">Reading the Google Sheet...</p>';
  update();
}
let loading = null;
function update() {
  loading ??= load().finally(() => { loading = null; });
  return loading;
}
async function load() {
  clearTimeout(timer);
  let ok = true;
  try {
    const fresh = await api('state');
    const before = data;
    data = fresh;
    $('#problem').hidden = true;
    $('#sheet-link').href = data.sheetUrl || '#'; $('#sheet-link').hidden = !data.sheetUrl;
    const same = before && JSON.stringify({ ...before, now: 0 }) === JSON.stringify({ ...fresh, now: 0 });
    // An employee has finished a task since the last look: say it and let the paper rain.
    const done = before ? fresh.tasks.filter((t) => t.Status === 'Completed' && before.tasks.some((o) => o['Task ID'] === t['Task ID'] && o.Status !== 'Completed')) : [];
    if (done.length) { party(); toast(done.map((t) => `${person(t['Agent Name']).name} finished ${t['Task ID']}.`).join(' ')); }
    if (same && pageName() === 'home') openOffice();
    if (!same) { if (before) smooth(() => draw(false)); else draw(true); }
    // An open task window follows its task. A note that is being typed stays.
    const row = (d) => JSON.stringify(d?.tasks.find((t) => 'task ' + t['Task ID'] === openBox));
    if (before && openBox.startsWith('task ') && !$('#retry') && row(before) !== row(fresh)) showTask(openBox.slice(5));
    else if ($('#clock')) $('#clock').textContent = data.now.slice(11, 16);
  } catch (err) {
    ok = false;
    office3d?.lostConnection();
    if (!$('#app').hidden) { $('#problem').textContent = err.message; $('#problem').hidden = false; if (!data) $('#page').innerHTML = '<div><button class="main" data-do="reload">Try again</button></div>'; }
  }
  if ($('#app').hidden) return;
  const busy = data?.tasks.some((t) => t.Status === 'Queued' || t.Status === 'In Progress');
  timer = setTimeout(() => (document.hidden ? null : update()), !ok ? 30000 : busy ? 4000 : 15000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && data) update(); });

/* ---------- pages ---------- */
const PAGES = { home, board, reports, chat, team };
const pageName = () => (PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'home');
function draw(first) {
  if (!data) return;
  const name = pageName();
  if (!first && name === 'chat' && $('#messages')) { $('#crew').innerHTML = crew(); return drawPeople(); } // do not disturb typing
  if (!first && name === 'home' && office3d?.isFull()) return openOffice(); // a new page would close the full screen
  // keep the place and the focus of the reader
  const active = document.activeElement?.closest?.('#page') ? document.activeElement : null;
  const again = active && (active.id ? '#' + active.id : active.dataset.id ? `[data-id="${active.dataset.id}"]` : null);
  document.title = `${name[0].toUpperCase() + name.slice(1)} | ${data.agency}`;
  for (const a of document.querySelectorAll('nav a')) a.toggleAttribute('aria-current', a.hash === '#' + name);
  const old = readNumbers();
  $('#tip').hidden = true;
  $('#page').classList.toggle('fresh', Boolean(first)); // things move only when a page opens, not at every update
  $('#crew').innerHTML = crew();
  $('#page').innerHTML = PAGES[name]();
  countNumbers(old, first);
  watchCards();
  if (again) $('#page ' + again)?.focus({ preventScroll: true });
  if (name === 'chat') openChat();
  if (name === 'home') openOffice();
}
addEventListener('hashchange', () => office3d?.closeFull());
addEventListener('hashchange', () => smooth(() => { draw(true); scrollTo(0, 0); showCard(); }, true));
document.addEventListener('fullscreenchange', () => { if (data && office3d && !office3d.isFull()) draw(false); });

const numbers = (list) => `<dl class="numbers">${list.map(([label, n, alert, note]) => `<div class="${alert && n ? 'alert' : ''}"><dt>${label}${note ? `<small>${note}</small>` : ''}</dt><dd>${n}</dd></div>`).join('')}</dl>`;

function home() {
  const r = data.reports.today, w = data.reports.week, hour = Number(data.now.slice(11, 13));
  return `
  <section class="hero">${sky()}<div class="hello"><h1>Good ${hour < 5 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}, Boss</h1><p><i class="live"></i>Live from the Google Sheet.<br>Last update <span id="clock">${data.now.slice(11, 16)}</span></p><button class="main" data-do="new-task">New task</button></div>${street()}</section>
  ${numbers([['Completed today', r.completed, false, `${w.completed} this week`], ['In progress', r.inProgress], ['Waiting', r.queued], ['Blocked', r.blocked, true], ['Late', r.late, true], ['New leads today', r.leads, false, `${w.leads} this week`]])}
  ${office()}
  <div class="mix">${city(w.team)}${latest()}</div>
  <div class="three">${dayChart('Completed tasks, last 7 days', r.days, 'completed', 'completed')}${dayChart('New leads, last 7 days', r.days, 'leads', 'new leads')}${ring()}</div>`;
}
// Every employee has one colour, the same on every page and in the 3D office.
const COLORS = { 'project-manager': '#0b6150', 'opening-scout': '#c2571a', 'presence-checker': '#2b6ca3', 'calendar-planner': '#7a4fa8', 'content-writer': '#946200', 'offer-maker': '#4d5b66', 'quality-guard': '#a8323c', 'results-analyst': '#b03a7a' };
const me = (title) => `--me:${COLORS[person(title).id] || '#4d5b66'}`;

// The live 3D office. The people do what the tasks in the Sheet say.
let office3d = null, no3d = false;
const office = () => (no3d ? '' : `<section class="card office no-print" id="office"><div class="top"><div><h2>The live office</h2><p class="soft small">The people do only what the Google Sheet says now. Click a person to open the page, drag to turn the room.</p></div>
  <div class="row"><button class="main" data-do="all-tasks">Give everyone a real task</button><button id="film" data-do="film"></button><button id="sound" data-do="sound" aria-pressed="false">Sound: off</button></div></div>
  <div class="office-stage"><p class="soft">The office opens...</p></div></section>`);
// The 3D files load only when the block comes on the screen.
const officeEyes = new IntersectionObserver((list) => { if (list.some((x) => x.isIntersecting)) { officeEyes.disconnect(); openOffice(true); } }, { rootMargin: '150px' });
async function openOffice(load) {
  const box = $('#office');
  if (!box || no3d) return;
  filmButton();
  if (!office3d && !load) { officeEyes.disconnect(); officeEyes.observe(box); return; }
  try {
    office3d ??= await import('./office.js');
    if (!$('#office')) return; // another page is open now
    const r = data.reports.today, who = (t) => person(t['Agent Name']).id;
    office3d.showOffice($('#office .office-stage'), {
      agency: data.agency, now: data.now, numbers: { done: r.completed, open: r.inProgress + r.queued, blocked: r.blocked },
      team: data.options.employees.map((e) => ({ id: e.id, name: e.name, color: COLORS[e.id] })),
      tasks: data.tasks.filter((t) => COLORS[who(t)]).map((t) => ({ id: t['Task ID'], who: who(t), name: person(t['Agent Name']).name, title: t.Title, status: t.Status, started: t.Started, finished: t['Completion Time'] })),
      open: openEmployee, ended: filmButton,
    });
    filmButton();
  } catch (err) { console.warn('No 3D: ' + err.message); no3d = true; $('#office')?.remove(); }
}
// The replay: all tasks finished today. Before the first task of the day: the last working day, with its date.
function filmTasks() {
  const list = data.tasks.filter((t) => t.Status === 'Completed' && t.Started && t['Completion Time'] && COLORS[person(t['Agent Name']).id]);
  const day = list.map((t) => t['Completion Time'].slice(0, 10)).sort().at(-1) || '';
  return { day, list: list.filter((t) => t['Completion Time'].startsWith(day)).map((t) => ({ who: person(t['Agent Name']).id, title: t.Title, started: t.Started, finished: t['Completion Time'] })) };
}
function filmButton() {
  const b = $('#film');
  if (!b) return;
  const { day, list } = filmTasks();
  b.hidden = !list.length;
  b.textContent = office3d?.filmRuns() ? 'Back to live' : day === data.today ? 'Replay today' : `Replay ${day}`;
}
// The page of one employee: the card on the Team page.
let teamCard = '';
function openEmployee(id) {
  office3d.closeFull();
  teamCard = id;
  if (pageName() === 'team') showCard(); else location.hash = 'team';
}
function showCard() {
  const card = teamCard && $('#e-' + teamCard);
  teamCard = '';
  if (card) { card.scrollIntoView({ block: 'center' }); card.focus({ preventScroll: true }); card.classList.add('mark'); }
}
// Asks first. Then every free employee gets the daily task as a new real task.
const freeEmployees = () => data.options.employees.filter((e) => !data.tasks.some((t) => t['Agent Name'] === e.title && ['Queued', 'In Progress'].includes(t.Status))).sort((a, b) => (a.id === 'project-manager') - (b.id === 'project-manager')); // the manager checks the others, so last
function askAllTasks() {
  const free = freeEmployees();
  if (!free.length) return toast('Everybody has a task already.');
  show('Give everyone a real task?', `<p>This makes ${free.length} real task${free.length > 1 ? 's' : ''} in the Google Sheet. The employees start at once.</p><ul>${free.map((e) => `<li><b>${safe(e.name)}</b>: ${safe(e.daily)}</li>`).join('')}</ul>${free.length < 8 ? '<p class="soft">Employees who have a task already are not on this list.</p>' : ''}<div class="row"><button class="main" id="all-yes" data-do="all-yes">Yes, start the work</button><button data-do="close">No</button></div>`);
}
async function giveAll(button) {
  button.disabled = true;
  const free = freeEmployees(), failed = [];
  $('#box').close();
  toast(`${free.length} real tasks are starting.`);
  for (const e of free) { // one after the other, because the Sheet can save only one thing at a time
    try { await api('tasks', 'POST', { description: e.daily, employee: e.title }); update(); } catch (err) { failed.push(`${e.name}: ${err.message}`); if (!data) return; }
  }
  if (failed.length) toast(`Not all tasks were given. ${failed.join(' ')}`);
}

// The menu shows who works now: 8 small doors.
function crew() {
  const team = data.reports.today.team, n = team.filter((e) => e.active).length;
  return `<div class="doors" aria-hidden="true">${team.map((e) => `<span class="gate white ${e.active ? 'open' : ''}" style="${me(e.title)}"><i class="room"></i><i class="leaf"></i></span>`).join('')}</div><p>${n ? `${n} of ${team.length} working now` : 'Nobody is working right now'}</p>`;
}
// The 3D city: one house per employee. The height is the number of tasks completed this week.
function city(team) {
  const max = Math.max(1, ...team.map((e) => e.completed));
  return `<section class="card"><h2>The city of this week</h2><p class="soft small">One house per employee. It grows with every completed task.</p>
    <div class="city-box tilt"><div class="city"><div class="swing">${team.map((e, i) => `<span class="house-3d ${data.reports.today.team[i].active ? 'busy' : ''}" style="--i:${i};${me(e.title)};--h:${e.completed ? Math.round(18 + (e.completed / max) * 72) : 5}px" data-tip="${safe(`${person(e.title).name}, ${e.title}: ${e.completed} completed this week`)}"><i class="wall"></i><i class="wall side"></i><i class="roof">${e.completed}</i></span>`).join('')}<i class="car"></i><i class="car two"></i></div></div></div>
    <ul class="names">${team.map((e, i) => `<li style="${me(e.title)}"><i></i>${safe(person(e.title).name)}<b>${e.completed}</b></li>`).join('')}</ul></section>`;
}
function latest() {
  const list = data.tasks.filter((t) => t['Completion Time']).sort((a, b) => b['Completion Time'].localeCompare(a['Completion Time'])).slice(0, 6);
  return `<section class="card"><h2>Latest work</h2>${list.length ? `<ol class="latest">${list.map((t, i) => `<li style="--i:${i};${me(t['Agent Name'])}"><button data-do="task" data-id="${safe(t['Task ID'])}"><b>${safe(person(t['Agent Name']).name)}</b> finished "${safe(t.Title)}"<small>${short(t['Completion Time'])}</small></button></li>`).join('')}</ol><a href="#board">See all tasks</a>` : '<p class="empty">No finished task yet. Press "New task" to start.</p>'}</section>`;
}

function board() {
  const list = data.tasks.filter((t) => (!FILTERS.employee || t['Agent Name'] === FILTERS.employee) && (!FILTERS.status || t.Status === FILTERS.status) && (!FILTERS.priority || t.Priority === FILTERS.priority) && (!FILTERS.date || [t.Timestamp, t['Completion Time']].some((d) => d.startsWith(FILTERS.date)))).reverse();
  const filtered = Object.values(FILTERS).some(Boolean);
  const columns = FILTERS.status ? [FILTERS.status] : data.options.statuses;
  return `
  <div class="top"><div><h1>Board</h1><p class="soft"><i class="live"></i>Live from the Google Sheet. Last update <span id="clock">${data.now.slice(11, 16)}</span></p></div><button class="main" data-do="new-task">New task</button></div>
  <div class="filters">
    <label>Employee <select id="f-employee">${options(people(), FILTERS.employee, 'All employees')}</select></label>
    <label>Status <select id="f-status">${options(data.options.statuses, FILTERS.status, 'All statuses')}</select></label>
    <label>Priority <select id="f-priority">${options(data.options.priorities, FILTERS.priority, 'All priorities')}</select></label>
    <label>Date <input id="f-date" type="date" value="${FILTERS.date}"></label>
    ${filtered ? '<button data-do="clear">Clear filters</button>' : ''}
  </div>
  ${!data.tasks.length ? '<p class="empty">There is no task yet. Press "New task" and choose an employee. A good first task: "Find 5 new leads" for the Opening Scout.</p>'
    : !list.length ? '<p class="empty">No task fits these filters. Press "Clear filters" to see all tasks.</p>'
      : `<div class="board" ${columns.length === 1 ? 'style="grid-template-columns:1fr"' : ''}>${columns.map((s) => column(s, list.filter((t) => t.Status === s))).join('')}</div>`}`;
}
// The street: one door per employee. All of it is real: wide open = works now, half open = finished tasks this week, lamp on = finished a task today.
function street() {
  const week = data.reports.week.team;
  return `<div class="street-box"><div class="street tilt">${data.reports.today.team.map((n, i) => {
    const e = person(n.title), done = week[i].completed;
    const words = `${n.active ? 'working now' : 'no task right now'}, ${n.completed} completed today, ${done} this week`;
    return `<button class="shop ${n.active ? 'open' : done ? 'half' : ''} ${n.completed ? 'lit' : ''}" style="--i:${i};${me(n.title)}" data-do="talk" data-id="${e.id}" data-tip="${safe(`${e.title}: ${words}`)}" aria-label="${safe(`${e.name}, ${e.title}: ${words}. Open the chat.`)}">
      <i class="lamp"></i><span class="gate white"><i class="room">${done}</i><i class="leaf"></i></span><b>${safe(e.name)}</b><small>${safe(e.title)}</small></button>`;
  }).join('')}</div><p class="key">Door wide open: working now. Half open: finished tasks this week, the number is inside. Lamp on: finished a task today.</p></div>`;
}
// The ring: how many tasks have each status now.
function ring() {
  const all = data.tasks.length;
  let start = 0;
  const parts = data.options.statuses.map((s) => {
    const n = data.tasks.filter((t) => t.Status === s).length, size = all ? (n / all) * 100 : 0;
    const part = { s, n, size, start, percent: Math.round(size) };
    start += size;
    return part;
  });
  const gap = parts.filter((p) => p.n).length > 1 ? 1 : 0;
  return `<section class="card tilt"><h2>Tasks by status</h2><div class="ring"><svg viewBox="0 0 120 120" role="img" aria-label="${parts.map((p) => `${p.s}: ${p.n}`).join(', ')}"><circle class="track" cx="60" cy="60" r="48"/>${parts.filter((p) => p.n).map((p) => `<circle class="${cls(p.s)}" data-tip="${p.s}: ${p.n} of ${all} tasks (${p.percent}%)" cx="60" cy="60" r="48" pathLength="100" stroke-dasharray="${p.size - gap} ${100 - p.size + gap}" stroke-dashoffset="${-p.start}"/>`).join('')}<text x="60" y="62">${all}</text><text class="under" x="60" y="80">${all === 1 ? 'task' : 'tasks'}</text></svg>
    <ul>${parts.map((p) => `<li class="${cls(p.s)}"><i></i>${p.s}<b>${p.n}</b></li>`).join('')}</ul></div></section>`;
}
const SHOW = 12;
const more = {};
const column = (status, list) => `<section class="column ${cls(status)}"><h2>${status} <span>${list.length}</span></h2>${list.slice(0, more[status] || SHOW).map(card).join('') || '<p class="soft small">Nothing here.</p>'}${list.length > (more[status] || SHOW) ? `<button data-do="more" data-status="${status}">Show more</button>` : ''}</section>`;
const isLate = (t) => t.Deadline && t.Deadline < data.today && t.Status !== 'Completed';
const card = (t, i) => `<button class="task tilt" style="--i:${Math.min(i, 8)};view-transition-name:${safe(t['Task ID'])}" data-do="task" data-id="${safe(t['Task ID'])}"><b>${safe(t.Title)}</b>
  ${t.Status === 'Blocked' ? `<span class="why">${safe(t['Blocked Reason'])}</span>` : ''}
  <span class="meta"><span>${safe(t['Task ID'])}</span><span>${safe(t['Agent Name'])}</span><span class="${t.Priority === 'High' ? 'high' : ''}">${safe(t.Priority)}</span>${t.Deadline ? `<span class="${isLate(t) ? 'high' : ''}">${isLate(t) ? 'Late, due' : 'Due'} ${safe(t.Deadline)}</span>` : ''}</span></button>`;

function reports() {
  const r = data.reports[reportName];
  const inside = (d) => d && d.slice(0, 10) >= r.from && d.slice(0, 10) <= r.to;
  const leads = data.records.filter((x) => x.Type === 'Lead' && inside(x.Created)).reverse();
  const posts = data.records.filter((x) => (x.Type === 'Post' || x.Type === 'Offer') && (inside(x.Created) || inside(x['Published At']))).reverse();
  return `
  <div class="top"><div><h1>${reportName === 'today' ? 'Daily' : 'Weekly'} report</h1><p class="soft">${r.from === r.to ? r.from : `${r.from} to ${r.to}`}</p></div>
    <div class="row no-print"><div class="switch"><button id="r-today" data-do="report" data-name="today" aria-pressed="${reportName === 'today'}">Today</button><button id="r-week" data-do="report" data-name="week" aria-pressed="${reportName === 'week'}">This week</button></div>
    <button data-do="csv">Download CSV</button><button data-do="print">Print or save PDF</button></div></div>
  ${numbers([['Tasks completed', r.completed], ['In progress now', r.inProgress], ['Waiting now', r.queued], ['Blocked now', r.blocked, true], ['New leads', r.leads], ['Posts drafted', r.drafts], ['Posts published', r.published]])}
  ${way(r, leads, data.records.filter((x) => x.Type === 'Post' && inside(x.Created)))}
  <div class="two">
    ${barChart('Completed tasks per employee', r.team.map((e) => [e.title, e.completed, e.completed]), 'completed')}
    ${barChart('Average time per task', r.team.map((e) => [e.title, e.average || 0, e.averageText]), 'per task')}
    ${dayChart('Completed tasks, last 7 days', r.days, 'completed', 'completed')}
    ${dayChart('New leads, last 7 days', r.days, 'leads', 'new leads')}
  </div>
  <section class="card"><h2>Employees</h2><div class="scroll" tabindex="0" role="region" aria-label="Employees"><table><thead><tr><th>Employee<th class="n">Completed<th class="n">Pending<th class="n">Blocked<th>Average time<th>KPIs</tr></thead><tbody>
    ${r.team.map((e) => `<tr><td><b>${e.title}</b><td class="n">${e.completed}<td class="n">${e.pending}<td class="n">${e.blocked}<td>${e.averageText}<td>${e.kpis.map((k) => `${k.label}: <b>${k.value}</b>`).join('<br>')}</tr>`).join('')}</tbody></table></div></section>
  <section class="card"><h2>Leads (${leads.length})</h2>${leads.length ? `<div class="scroll" tabindex="0" role="region" aria-label="Leads"><table><thead><tr><th>Name<th>Town<th>Status<th>Notes<th>Source</tr></thead><tbody>
    ${leads.map((l) => `<tr><td><b>${safe(l.Name)}</b><br><span class="soft small">${safe(l.Company)}, ${safe(l['Record ID'])}</span><td>${safe(l.Place)}<td>${safe(l.Status)}<td>${safe(l.Notes)}<td>${link(l.Source, 'Register')}</tr>`).join('')}</tbody></table></div>` : `<p class="empty">No new leads ${r.label}. Give the Opening Scout a task: "Find 5 new leads".</p>`}</section>
  <section class="card"><h2>Posts and offers (${posts.length})</h2><p class="soft small">All texts are drafts. Post them yourself, then add the link here. Only then a post counts as published.</p>${posts.length ? `<div class="scroll" tabindex="0" role="region" aria-label="Posts and offers"><table><thead><tr><th>Title<th>Platform<th>Status<th>Time<th class="no-print"></tr></thead><tbody>
    ${posts.map((p) => `<tr><td><b>${safe(p.Name)}</b><br><span class="soft small">${safe(p['Record ID'])}</span><td>${safe(p.Platform || 'Offer')}<td>${safe(p.Status)}<td>${short(p['Published At'] || p.Created)}${p['Published Link'] ? '<br>' + link(p['Published Link'], 'Open post') : ''}<td class="no-print"><button data-do="post" data-id="${safe(p['Record ID'])}">Open</button></tr>`).join('')}</tbody></table></div>` : `<p class="empty">No posts ${r.label}. Give the Content Writer a task, for example "Write 3 LinkedIn posts about our new service".</p>`}</section>`;
}
// The way of the work: how far the leads and the posts of this period have come.
function way(r, leads, posts) {
  const row = (name, steps) => `<div class="way"><h3>${name}</h3><ol>${steps.map(([label, n], i) => `<li style="--i:${i}" class="${n ? 'on' : ''}"><b>${n}</b><span>${label}</span></li>`).join('')}</ol></div>`;
  return `<section class="card"><h2>The way of the work</h2>${row('Leads', [['Found', leads.length], ['Checked online', leads.filter((l) => l.Status !== 'New').length], ['Offer drafted', leads.filter((l) => l.Status === 'Offer drafted').length]])}${row('Posts', [['Drafted', posts.length], ['Passed the check', posts.filter((p) => p.Status === 'Approved' || p.Status === 'Published').length], ['Published', r.published]])}</section>`;
}
const link = (url, text) => (/^https:\/\//.test(url) ? `<a href="${safe(url)}" target="_blank" rel="noopener">${text}</a>` : '');
// Two kinds of graphs. The longest bar is the biggest number, all others are a part of it.
function dayChart(title, days, key, unit) {
  const max = Math.max(1, ...days.map((d) => d[key]));
  return `<section class="card tilt"><h2>${title}</h2><div class="days">${days.map((d, i) => {
    const date = new Date(d.day + 'T12:00:00');
    return `<div style="--i:${i}" class="${d.day === data.today ? 'now' : ''}" data-tip="${date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}: ${d[key]} ${unit}"><span><b>${d[key]}</b><i style="height:${(d[key] / max) * 80}%"></i></span><small>${date.toLocaleDateString('en-GB', { weekday: 'short' })}<br>${Number(d.day.slice(8))}</small></div>`;
  }).join('')}</div></section>`;
}
function barChart(title, rows, unit) {
  const max = Math.max(...rows.map((r) => r[1])) || 1;
  return `<section class="card tilt"><h2>${title}</h2><div class="bars ${unit === 'completed' ? '' : 'wide'}">${rows.map(([name, n, text], i) => `<div style="--i:${i}" data-tip="${name}: ${text} ${text === 'no data yet' ? '' : unit}"><span>${name}</span><u><i style="width:${(n / max) * 100}%"></i></u><b>${text}</b></div>`).join('')}</div></section>`;
}

function team() {
  return `<div><h1>Team</h1><p class="soft" style="margin:4px 0 0">One Project Manager and seven specialists.</p></div><div class="team">${data.reports.today.team.map((n, i) => {
    const e = person(n.title), week = data.reports.week.team[i];
    return `<section class="card person tilt" id="e-${e.id}" tabindex="-1" style="--i:${i};${me(n.title)}"><header><span class="face">${safe(e.name[0])}</span><div><h2>${safe(e.title)}</h2><span class="soft">${safe(e.name)}</span></div></header>
      <p>${safe(e.does)}</p><p><span class="badge ${n.active ? 'InProgress' : ''}">${n.active ? 'Active' : 'Idle'}</span> ${n.current ? safe(`${n.current.id} ${n.current.title}`) : '<span class="soft">No task right now</span>'}</p>
      <dl><dt>Results made today</dt><dd>${n.outputsToday}</dd><dt>Completed today</dt><dd>${n.completed}</dd><dt>Completed this week</dt><dd>${week.completed}</dd><dt>Pending</dt><dd>${n.pending}</dd><dt>Blocked</dt><dd>${n.blocked}</dd></dl>
      <div class="row"><button data-do="new-task" data-employee="${safe(e.title)}">Give a task</button><button data-do="talk" data-id="${e.id}">Chat</button></div></section>`;
  }).join('')}</div>`;
}

/* ---------- chat ---------- */
const HINTS = ['How many projects/tasks are currently running?', 'What is the status of the sales team? How many leads were generated today? Give me the details.', 'How many posts were published today, and on which platforms?', 'Which tasks are blocked, and why?', 'Which employee completed the most tasks this week?', 'Assign a new task to the Content Writer: write 3 LinkedIn posts about our new service, due tomorrow.'];
function chat() {
  const e = data.options.employees.find((x) => x.id === chatWith);
  return `<h1>Chat</h1><div class="chat"><div class="people" role="group" aria-label="Chat with">${peopleHtml()}</div>
  <section class="card talk"><h2 class="who"><span class="gate white" id="door" aria-hidden="true"><i class="room"></i><i class="leaf"></i></span>${safe(e.name)}, ${safe(e.title)}</h2><div id="messages" tabindex="0" role="log" aria-label="Messages"></div>
  <div class="hints" role="group" aria-label="Example questions">${HINTS.map((h) => `<button data-do="hint">${safe(h)}</button>`).join('')}</div>
  <form class="send" id="send"><input id="message" aria-label="Your message" placeholder="Write a message to ${safe(e.name)}" maxlength="2000" autocomplete="off" value="${safe(drafts[chatWith] || '')}"><button class="main">Send</button></form><p class="soft small">The Sheet is public. Do not write names, phones or emails of private people.</p></section></div>`;
}
const peopleHtml = () => data.reports.today.team.map((n) => { const e = person(n.title); return `<button data-do="talk" data-id="${e.id}" aria-pressed="${e.id === chatWith}" style="${me(n.title)}"><span class="face">${safe(e.name[0])}</span><span>${safe(e.title)}<br><span class="soft small">${n.active ? 'Active' : 'Idle'}</span></span></button>`; }).join('');
function drawPeople() {
  const had = document.activeElement?.closest('.people') && document.activeElement.dataset.id;
  $('.people').innerHTML = peopleHtml();
  if (had) $(`.people [data-id="${had}"]`)?.focus();
}
async function openChat() {
  const id = chatWith;
  drawMessages();
  if (chats[id]) return;
  $('#messages').innerHTML = '<p class="soft">Reading the messages...</p>';
  try { chats[id] = (await api('chat?with=' + id)).messages; } catch (err) { if ($('#messages')) $('#messages').innerHTML = `<p class="error">${safe(err.message)}</p>`; return; }
  if (id === chatWith) drawMessages();
}
function drawMessages(waiting) {
  const box = $('#messages');
  if (!box) return;
  $('#door').classList.toggle('open', Boolean(waiting)); // the door is open while the employee looks for the answer
  const list = chats[chatWith] || [];
  const seen = box.dataset.with === chatWith ? Number(box.dataset.n) : list.length; // only new messages jump in
  box.dataset.with = chatWith; box.dataset.n = list.length;
  box.innerHTML = list.map((m, i) => `<div class="msg ${m.From === 'Boss' ? 'me' : ''} ${i >= seen ? 'new' : ''}">${m.From === 'Boss' ? `<p>${safe(m.Text)}</p>` : toHtml(m.Text)}<time>${short(m.Time)}</time></div>`).join('') + (waiting ? '<div class="msg typing" role="status" aria-label="Reading the Google Sheet"><i></i><i></i><i></i></div>' : '') || '<p class="empty">No messages yet. Choose an example question below, or write your own.</p>';
  box.scrollTop = box.scrollHeight;
}
document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'send') return;
  e.preventDefault();
  const id = chatWith, input = $('#message'), text = input.value.trim(), button = $('button', e.target);
  if (!text || button.disabled) return;
  if (!chats[id]) { toast('Please wait, the messages are still loading.'); openChat(); return; }
  button.disabled = true; input.value = ''; drafts[id] = '';
  const old = chats[id];
  chats[id] = [...old, { From: 'Boss', Text: text, Time: data.now }];
  drawMessages(true);
  try { chats[id] = [...old, ...(await api('chat', 'POST', { with: id, text })).messages]; } catch (err) { chats[id] = old; drafts[id] = text; if (id === chatWith && $('#message')) $('#message').value = text; toast(err.message); }
  button.disabled = false;
  if (id === chatWith) drawMessages();
  $('#message')?.focus();
  update();
});
document.addEventListener('input', (e) => { if (e.target.id === 'message') drafts[chatWith] = e.target.value; if (e.target.name === 'description') taskDraft = e.target.value; });

/* ---------- windows ---------- */
function show(title, html, key = '') {
  const box = $('#box');
  openBox = key;
  box.innerHTML = `<div class="box"><div class="top"><h2 id="box-title">${safe(title)}</h2><button data-do="close">Close</button></div>${html}</div>`;
  if (!box.open) box.showModal();
  box.scrollTop = 0;
}
$('#box').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$('#box').addEventListener('close', () => { openBox = ''; if (location.search) history.replaceState(null, '', location.pathname + location.hash); });

function newTask(employee = 'Project Manager') {
  show('New task', `<form id="task-form" class="box" style="padding:0">
    <label>Employee <select name="employee">${options(people(), employee)}</select></label>
    <label>Title <input name="title" maxlength="200" placeholder="Leads for this week"></label>
    <label>What should the employee do? <textarea name="description" maxlength="5000" required placeholder="Find 5 new bakeries in Rīga">${safe(taskDraft)}</textarea></label>
    <p class="soft small">The Sheet is public. Do not write names, phones or emails of private people.</p>
    <div class="fields"><label>Priority <select name="priority">${options(data.options.priorities, 'Medium')}</select></label><label>Deadline <input name="deadline" type="date" min="${data.today}"></label></div>
    <p class="error" role="alert"></p><button class="main">Give task</button></form>`);
  $('#task-form textarea').focus();
}
async function showTask(id) {
  const t = data.tasks.find((x) => x['Task ID'] === id);
  if (!t) return;
  const facts = [['Status', `<span class="badge ${safe(cls(t.Status))}">${safe(t.Status)}</span>`], ['Employee', safe(t['Agent Name'])], ['Task', safe(t['Task Description'])], ['Priority', safe(t.Priority)], ['Given by', safe(t['Assigned By'])], ['Given at', safe(t.Timestamp)], ['Deadline', safe(t.Deadline) || 'none'], ['Started', safe(t.Started) || 'not yet'], ['Completed', safe(t['Completion Time']) || 'not yet'], ['KPIs', safe(t.KPIs.replace(/_/g, ' ').replace(/=/g, ': ').replace(/; /g, ', ')) || 'none yet']];
  const output = data.outputs.filter((o) => o['Task ID'] === id).at(-1);
  show(`${id} ${t.Title}`, `${t.Status === 'Blocked' ? `<form class="note" id="retry" data-id="${id}"><p><b>Blocked.</b> ${safe(t['Blocked Reason'])}</p><label>Your note (optional) <input name="note" maxlength="1000" placeholder="For example: about winter opening hours"></label><p class="error" role="alert"></p><div><button class="main">Try again</button></div></form>` : ''}
    <dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl><div class="text" id="result"><p class="soft">${output ? 'Opening the result...' : t.Status === 'Blocked' ? 'There is no result yet.' : 'The employee is still working. The result will appear here.'}</p></div>`, 'task ' + id);
  if (output) await showOutput(output['Output ID']);
}
async function showOutput(id) {
  try { const { output } = await api('output?id=' + encodeURIComponent(id)); if ($('#result')) $('#result').innerHTML = toHtml(output.Content); } catch (err) { if ($('#result')) $('#result').innerHTML = `<p class="error">${safe(err.message)}</p>`; }
}
function showPost(id) {
  const p = data.records.find((x) => x['Record ID'] === id);
  show(p.Name, `<dl class="facts"><dt>Status</dt><dd>${safe(p.Status)}</dd>${p.Platform ? `<dt>Platform</dt><dd>${safe(p.Platform)}</dd>` : ''}<dt>Written</dt><dd>${short(p.Created)}</dd></dl><div class="text" style="white-space:pre-wrap">${safe(p.Notes)}</div><div><button data-do="copy" data-id="${id}">Copy the text</button></div>
  ${p.Type !== 'Post' ? '' : p.Status === 'Published' ? `<p>Published ${short(p['Published At'])}. ${link(p['Published Link'], 'Open post')}</p>` : `<form id="publish" data-id="${id}" class="box" style="padding:16px 0 0;border-top:1px solid var(--line)"><h3>Did you post it?</h3><div class="fields"><label>Platform <select name="platform">${options(data.options.platforms, p.Platform)}</select></label><label>Link of the post <input name="link" type="url" required placeholder="https://"></label></div><p class="error" role="alert"></p><div><button class="main">Mark as published</button></div></form>`}`);
}
// All forms inside the window work the same way.
const SEND = { 'task-form': (v) => api('tasks', 'POST', v), retry: (v, id) => api('tasks', 'PATCH', { id, ...v }), publish: (v, id) => api('posts', 'POST', { id, ...v }) };
const DONE = { 'task-form': (r) => `Task ${r.id} was given.`, retry: (r) => `${r.id} starts again.`, publish: () => 'Saved as published.' };
$('#box').addEventListener('submit', async (e) => {
  const send = SEND[e.target.id];
  if (!send) return;
  e.preventDefault();
  const form = e.target, button = $('.main', form);
  button.disabled = true; $('.error', form).textContent = '';
  try {
    const r = await send(Object.fromEntries(new FormData(form)), form.dataset.id);
    if (form.id === 'task-form') taskDraft = '';
    $('#box').close(); toast(DONE[form.id](r)); update();
  } catch (err) { $('.error', form).textContent = err.message; button.disabled = false; }
});

function csv() {
  const r = data.reports[reportName];
  const inside = (d) => d && d.slice(0, 10) >= r.from && d.slice(0, 10) <= r.to;
  const rows = [[data.agency, reportName === 'today' ? 'Daily report' : 'Weekly report', r.from, r.to], [],
    ['Tasks completed', r.completed], ['In progress now', r.inProgress], ['Waiting now', r.queued], ['Blocked now', r.blocked], ['Late now', r.late], ['New leads', r.leads], ['Posts drafted', r.drafts], ['Posts published', r.published], [],
    ['Employee', 'Completed', 'Pending', 'Blocked', 'Average time', 'KPIs'], ...r.team.map((e) => [e.title, e.completed, e.pending, e.blocked, e.averageText, e.kpis.map((k) => `${k.label}: ${k.value}`).join('; ')]), [],
    ['Lead', 'Company', 'Town', 'Status', 'Notes', 'Source'], ...data.records.filter((x) => x.Type === 'Lead' && inside(x.Created)).map((l) => [l.Name, l.Company, l.Place, l.Status, l.Notes, l.Source]), [],
    ['Post', 'Platform', 'Status', 'Written', 'Published', 'Link'], ...data.records.filter((x) => x.Type === 'Post' && (inside(x.Created) || inside(x['Published At']))).map((p) => [p.Name, p.Platform, p.Status, p.Created, p['Published At'], p['Published Link']])];
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' })), download: `blakus-local-${reportName}-${r.to}.csv` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- all clicks ---------- */
const DO = {
  'new-task': (b) => newTask(b.dataset.employee), task: (b) => showTask(b.dataset.id), post: (b) => showPost(b.dataset.id), close: () => $('#box').close(), reload: () => update(),
  clear: () => { for (const k in FILTERS) FILTERS[k] = ''; draw(false); }, more: (b) => { more[b.dataset.status] = (more[b.dataset.status] || SHOW) + 24; draw(false); },
  report: (b) => { reportName = b.dataset.name; draw(true); $('#r-' + reportName).focus(); }, csv, print: () => print(),
  talk: (b) => { chatWith = b.dataset.id; if (pageName() === 'chat') { draw(true); $('#message').focus(); } else location.hash = 'chat'; },
  film: () => { if (!office3d) return; const { list, day } = filmTasks(); if (office3d.filmRuns()) office3d.stopFilm(); else office3d.startFilm(list, day); filmButton(); },
  sound: (b) => { if (!office3d) return; const on = office3d.toggleSound(); b.textContent = on ? 'Sound: on' : 'Sound: off'; b.setAttribute('aria-pressed', on); },
  'all-tasks': askAllTasks, 'all-yes': giveAll,
  hint: (b) => { $('#message').value = drafts[chatWith] = b.textContent; $('#message').focus(); },
  copy: async (b) => { try { await navigator.clipboard.writeText(data.records.find((x) => x['Record ID'] === b.dataset.id).Notes); toast('Copied.'); } catch { toast('Copy did not work. Select the text and copy it yourself.'); } },
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) DO[b.dataset.do](b); });
document.addEventListener('change', (e) => { if (e.target.id === 'f-date' && e.target.value && e.target.value < '2000') return; /* the year is not finished */ if (e.target.id.startsWith('f-')) { FILTERS[e.target.id.slice(2)] = e.target.value; draw(false); } });

$('.scene').insertAdjacentHTML('afterbegin', sky());

const themeName = () => { $('#theme').textContent = document.documentElement.dataset.theme === 'dark' ? 'Light' : 'Dark'; };
$('#theme').addEventListener('click', () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; localStorage.setItem('theme', t); smooth(() => { document.documentElement.dataset.theme = t; themeName(); }); });
themeName();

// A link from the Sheet (?output=O-0001) opens the result after the login.
const wanted = new URLSearchParams(location.search).get('output');
api('login').then(async (r) => {
  if (!r.loggedIn) return showLogin();
  start();
}).catch((err) => { showLogin(); $('#login .error').textContent = err.message; });
if (wanted) { const wait = setInterval(() => { if (!data) return; clearInterval(wait); const o = data.outputs.find((x) => x['Output ID'] === wanted); if (o) showTask(o['Task ID']); }, 200); }
