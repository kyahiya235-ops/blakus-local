// BRIDGE 4: CHAT. Turns a normal sentence into an answer. Every number comes from lib/numbers.js.
// It never guesses: if it does not understand, it says so.
import { EMPLOYEES, PRIORITIES, byId, byTitle, PM } from './config.js';
import { completedIn, draftsIn, employeeNumbers, lateTasks, leadsIn, publishedIn, report, withStatus, averageMinutes, minutesText } from './numbers.js';
import { DAYS, MONTHS, day, isDay, period, readDeadline } from './time.js';
import { platformOf, routeFor, withoutDeadline } from './read-task.js';

export const EXAMPLES = [
  'How many projects/tasks are currently running?',
  'What is the status of the sales team? How many leads were generated today? Give me the details.',
  'How many posts were published today, and on which platforms?',
  'Which tasks are blocked, and why?',
  'Which employee completed the most tasks this week?',
  'Assign a new task to the Content Writer: write 3 LinkedIn posts about our new service, due tomorrow.',
];
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const line = (t) => `- ${t['Task ID']} ${t.Title} (${t['Agent Name']}, ${t.Status})`;
const some = (list, make, max = 15) => list.slice(0, max).map(make).concat(list.length > max ? [`- and ${list.length - max} more on the website`] : []).join('\n');
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// All employees that a text names, by title, name or nickname.
export function employeesIn(text) {
  const names = EMPLOYEES.flatMap((e) => [...e.aliases, e.name.toLowerCase(), plain(e.name)].map((a) => [a, e])).sort((a, b) => b[0].length - a[0].length);
  const found = new Set();
  for (const [a, e] of names) {
    const re = new RegExp(`(?<![\\p{L}])${escape(a)}(?:'s|s)?(?![\\p{L}])`, 'iu');
    if (re.test(text)) { found.add(e); text = text.replace(re, ' '); }
  }
  return [...found];
}
export const employeeIn = (text) => employeesIn(text)[0] || null;
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const OTHER_TIMES = new RegExp(`\\b(last|past|previous|next) (month|year|week|few|two|three|\\d+)|\\bthis year\\b|\\bday before yesterday\\b|\\b\\d+ (days?|weeks?|months?) ago\\b|\\btomorrow\\b|\\b(since|between)\\b|\\b(${DAYS.join('|')})\\b|\\b(${MONTHS.filter((m) => m !== 'march' && m !== 'may').join('|')})\\b|\\b(in|on|\\d+) (march|may)\\b|\\b\\d{1,2}[./]\\d{1,2}[./]\\d{2,4}\\b|\\bin 20\\d\\d\\b`, 'i');
// The time in a question. null = a time that the chat cannot count.
function periodIn(text, fallback) {
  const date = text.match(/\b\d{4}-\d{2}-\d{2}\b/g);
  if (date) return date.length === 1 && isDay(date[0]) ? date[0] : null;
  const words = [['yesterday', /\byesterday/i], ['last week', /\blast week\b/i], ['week', /\b(this week|weekly|(?<!last |next )week)\b/i], ['month', /\b(this month|monthly)\b/i], ['today', /\btoday\b/i], ['all', /\b(in total|ever|all time|altogether|overall)\b/i]];
  if (OTHER_TIMES.test(text.replace(/\blast week\b/gi, ''))) return null;
  const found = words.filter(([, re]) => re.test(text)).map(([name]) => name);
  if (found.length > 1) return null; // "yesterday and today": one time per question
  return found[0] || (/\b(now|currently)\b/i.test(text) ? 'today' : fallback);
}

export const looksLikeQuestion = (text) => /\?\s*$/m.test(text) || /^\W*(how|what|which|who|when|where|is|are|did|do|does|has|have|show|list|give me|tell me)\b/i.test(text);

const VERBS = 'write|find|check|plan|draft|prepare|make|report|review|create|look for|search for|proofread|schedule|count|compare|analy[sz]e';
const POLITE = /^\W*(?:please|kindly|can you|could you|would you|will you|hey|hi|hello|ilze|i (?:want|need|would like) you to)\b[\s,:]*/i;
const PRIORITY = /[,;]?\s*\b(?:with\s+)?(?:(high|medium|low)[\s-]+priority|priority:?\s+(high|medium|low))\b\.?/i;

// "Assign a new task to the Content Writer: write 3 posts, due tomorrow" -> a task.
// Returns null when it is not an order, or { ask } when something is unclear.
export function readOrder(question, chatWith, today) {
  let text = question.trim();
  while (POLITE.test(text)) text = text.replace(POLITE, '');
  const polite = text !== question.trim();
  // These look like orders, but they are questions.
  if (/^\W*(?:how|what|which|who|when|where|why|is|are|was|were|did|does|has|show|list|tell me|give me (?!\d)|(?:have|do) (?:you|we|i|they)|find out|write down)\b/i.test(text)) return null;
  if (!polite && /^\W*(?:plan|draft|write|prepare|find)\b[^.]{0,40}\?\s*$/i.test(text)) return null;

  const inChat = chatWith !== PM.id ? byId(chatWith) : null;
  let who = null, head = '', what = '', m;
  if ((m = text.match(new RegExp(`^\\W*(?:(?:assign|give|create|add|make|start)\\b((?:(?!\\babout\\b)[^:\\n])*?)\\b|(?:a\\s+)?new\\s+)(?:task|job|work)\\b([^:\\n]*?)(?::\\s*|\\s+(?:to\\s+)?(?=(?:${VERBS})\\b))([\\s\\S]+)$`, 'i')))) {
    head = `${m[1] || ''} ${m[2]}`; what = m[3];
    if (/\bT-?\d+\b/i.test(head)) return null;
    who = employeeIn(head);
    const other = head.match(/\b(?:to|for)\s+(?:the\s+)?(?!me\b|us\b|you|today|tomorrow|now\b|this\b|next\b)(\p{L}{2,})/iu);
    if (!who && other) return { ask: `I do not know "${other[1]}". Please choose one of us:\n${EMPLOYEES.map((e) => `- ${e.title} (${e.name})`).join('\n')}` };
    who ||= inChat;
  } else if ((m = text.match(new RegExp(`^\\W*(?:ask|tell|have|get|let|assign|i want|i need|we need)\\s+(.{2,40}?)\\s+(?:to\\s+)?((?:${VERBS})\\b[\\s\\S]+)$`, 'i'))) && employeeIn(m[1])) {
    head = m[1]; what = m[2]; who = employeeIn(head);
  } else if ((m = text.match(new RegExp(`^\\W*(?:the\\s+)?([^\\n,:]{2,30}?)(\\s*[,:]\\s*|\\s+)(?:please\\s+)?((?:${VERBS})\\b\\s+[\\s\\S]+)$`, 'i'))) && employeeIn(m[1]) && m[1].split(' ').length < 4
    && (/[,:]/.test(m[2]) || !/^(report|review|plan|draft|schedule|check|count)\b/i.test(m[3]))) { // "sales report this week" is a question
    what = m[3]; who = employeeIn(m[1]);
  } else if (/^\W*(?:write|find|draft|plan|prepare|look for|search for|proofread|schedule)\s+\S/i.test(text) && !/\btasks?\b|\bstatus\b|\bT-?\d+\b/i.test(text)) {
    what = text; who = inChat || byId(routeFor(text));
  } else if (/^\W*(?:(?:make|create)\s+(?:an?\b|\d|two|three|four|five|six)|(?:get me|give me|get|i need|we need|i want)\s+(?:\d|two|three|four|five|six|an? (?:post|slogan|article|offer|calendar)))/i.test(text) && routeFor(text) && !/\btasks?\b|\bT-?\d+\b/i.test(text)) {
    what = text; who = inChat || byId(routeFor(text));
  } else return null;

  const priority = what.match(PRIORITY);
  const level = (priority || head.match(PRIORITY) || []).slice(1).find(Boolean)?.toLowerCase();
  if (priority) what = what.replace(priority[0], '');
  const deadline = readDeadline(what, today) || readDeadline(head, today);
  const description = withoutDeadline(what).replace(/^[\s,:]+|[\s,;?]+$/g, '');
  if (!description) return null;
  if (!deadline && /\b(due|deadline)\b/i.test(`${head} ${what}`)) return { ask: 'I did not understand the deadline, so I made no task. Please write it like this: due 2026-12-24.' };
  return { employee: (who || PM).title, description, deadline, priority: PRIORITIES.find((p) => p.toLowerCase() === level) || (/\burgent(ly)?\b|\basap\b/i.test(`${head} ${what}`) ? 'High' : 'Medium') };
}

const TYPOS = { taks: 'tasks', tsaks: 'tasks', runing: 'running', bloked: 'blocked', leeds: 'leads', compleated: 'completed', complated: 'completed', wich: 'which', mnay: 'many', publised: 'published' };
const ASSIGN = /^(\W*(?:(?:please|can you|could you)\s+)?)(?:asign|assing|asigne|asing)\b/i; // only the first word, so a topic is never changed

// Returns { understood, text } or { understood, task } when the Boss wants a new task.
export function answer(question, { state, today = day(), chatWith = PM.id }) {
  const say = (text) => ({ understood: true, text });
  const boss = byId(chatWith) || PM;
  question = question.replace(ASSIGN, '$1assign');
  const q = question.trim().replace(/\p{L}+/gu, (w) => TYPOS[w.toLowerCase()] || w);
  if (/\bwhat (can|do) you do\b|^\W*help\W*$|\bhow can you help\b|\bwhat can i ask\b|\bwho are you\b/i.test(q)) {
    return say(`I am ${boss.name}, ${boss.title}. ${boss.does}\nI read the Google Sheet when you ask. You can ask me things like:\n${EXAMPLES.map((e) => '- ' + e).join('\n')}\nI also know: yesterday, this week, last week, one employee, one task by its ID (T-0001), late tasks, who is idle, and the average time.`);
  }
  const order = readOrder(question, chatWith, today);
  if (order) return order.ask ? say(order.ask) : { understood: true, task: order };
  if (/^\W*(?:(?:please|can you|could you)\s+)?(?:assign|create|add|make|give(?! me\b| us\b))\b.*\b(?:task|job)\b(?! (?:list|report|overview|summary))/i.test(question) && !/\bT-?\d+\b/i.test(question)) {
    return say(`I made no task, because I do not know what to do. Please write it like this:\n- ${EXAMPLES.at(-1)}`);
  }

  // Two questions in one message: answer both.
  const pieces = q.split(/\?\s+|[,;]?\s+and\s+(?=(?:how|which|what|who|is|are)\b)/i).map((x) => x.trim()).filter((x) => x && !/^\W*(give me |with )?(the )?(details?|thanks?|thank you|please)(,?\s*please)?\W*$/i.test(x));
  if (pieces.length > 1) {
    let time = null; // "How many tasks yesterday? And leads?" -> both yesterday
    const answers = pieces.map((piece) => { const a = answerOne(piece, state, today, boss, time); time = periodIn(piece, time); return { piece, ...a }; });
    const good = answers.filter((a) => a.understood).map((a) => a.text);
    if (good.length > 1) {
      const texts = good.filter((t, i) => !good.some((o, j) => (o.includes(t) && o !== t) || (o === t && j < i)));
      return say([...texts, ...answers.filter((a) => !a.understood).map((a) => `I did not understand this part: "${a.piece}"`)].join('\n\n'));
    }
  }
  return answerOne(q, state, today, boss, null);
}

function answerOne(q, state, today, boss, time) {
  const say = (text) => ({ understood: true, text });
  const unknown = { understood: false, text: `I did not understand this, so I will not guess. You can ask:\n${EXAMPLES.map((e) => '- ' + e).join('\n')}` };

  const id = q.match(/(?:\bT-?|\btask\s*(?:no\.?|number)?\s*#?|#)(\d{1,6})\b/i);
  if (id) {
    const t = state.tasks.find((x) => Number(x['Task ID'].split('-')[1]) === Number(id[1]));
    if (!t) return say(`There is no task T-${id[1].padStart(4, '0')} in the Sheet.`);
    return say([/\b(cancel|delete|remove|move|change|mark|restart|again|reassign|retry)\b/i.test(q) && 'I cannot change a task in the chat. Nothing was changed. Please open it on the board.',
      `${t['Task ID']}: ${t.Title}`, `- Employee: ${t['Agent Name']}`, `- Status: ${t.Status}`, `- Priority: ${t.Priority}`, `- Given by ${t['Assigned By']} at ${t.Timestamp}`,
      t.Deadline && `- Deadline: ${t.Deadline}`, t.Started && `- Started: ${t.Started}`, t['Completion Time'] && `- Completed: ${t['Completion Time']}`, t['Blocked Reason'] && `- Blocked because: ${t['Blocked Reason']}`, t['Output / Result Link'] && `- Result: ${t['Output / Result Link']}`].filter(Boolean).join('\n'));
  }
  if (/^\W*(hi|hello|hey|good (morning|afternoon|evening))\b[^?]{0,20}$/i.test(q)) return say(`Hello Boss. I am ${boss.name}, ${boss.title}. Ask me about tasks, leads, posts or the team.`);
  if (/^\W*(thanks?|thank you|ok|okay|great|good)\W*$/i.test(q)) return say('You are welcome.');

  const people = employeesIn(q);
  const named = people[0] || null;
  const mine = named || (boss !== PM && /\b(you|your|yours)\b/i.test(q) ? boss : null);
  // One loose word is not enough ("the current president"). The question must be about the agency.
  const ours = mine || /\b(tasks?|projects?|jobs?|work|working|leads?|posts?|drafts|publish(ed)?|offers?|happened|team|employees?|agents?|staff|we|works|due|agency|average|running|progress|waiting|queued?|pending|idle|blocked|overdue|deadline|completed|finished|summary|overview|kpis?|numbers|status|everyone|everything|problems?)\b/i.test(q)
    || /^\W*(what|which|who|is|are|anything|anyone)('s| is| are)?( ones| one)?( is| are)?( anything| anyone)?\s+(late|stuck|free|available|busy|open|active)\b/i.test(q) || /^\W*(?:give me |show )?(?:the |a |an )?(?:daily |weekly |monthly |today'?s? )?(report|results)\b/i.test(q);
  if (!ours) return unknown;

  const only = (list) => (mine ? list.filter((t) => t['Agent Name'] === mine.title) : list);
  const forWho = mine ? ` for the ${mine.title}` : '';
  const when = periodIn(q, time);
  const strange = periodIn(q, 'none') === null;
  const oldTime = () => say('I can count for one time in each question: today, yesterday, this week, last week, this month, in total, or a date like 2026-12-22. Please choose one of these.');
  const open = state.tasks.filter((t) => t.Status !== 'Completed');

  if (/\b(due|deadlines?)\b/i.test(q) && (when === 'week' || when === 'month') && !/\b(late|overdue|past|missed)\b/i.test(q)) {
    const from = period(when, today).from, to = readDeadline(`due end of ${when}`, today);
    const list = only(open.filter((t) => t.Deadline >= from && t.Deadline <= to));
    return say(`${plural(list.length, 'open task has', 'open tasks have')} a deadline this ${when}${forWho}.${list.length ? '\n' + some(list, (t) => `${line(t)}, deadline ${t.Deadline}`) : ''}`);
  }
  if (/\b(due|deadlines?)\b/i.test(q) && readDeadline(q, today)) {
    const date = readDeadline(q, today), list = only(open.filter((t) => t.Deadline === date));
    return say(`${plural(list.length, 'open task is', 'open tasks are')} due on ${date}${forWho}.${list.length ? '\n' + some(list, line) : ''}`);
  }
  if (/\bhigh[ -]priority\b|\burgent\b/i.test(q)) {
    const list = only(open.filter((t) => t.Priority === 'High'));
    return say(`${plural(list.length, 'open task has', 'open tasks have')} high priority${forWho}.${list.length ? '\n' + some(list, line) : ''}`);
  }
  if (/\bblock(ed|ers?|ing)?\b|\bstuck\b|\bproblems?\b/i.test(q)) {
    const list = only(withStatus(state, 'Blocked'));
    if (!list.length) return say(`No task is blocked${forWho}.`);
    return say(`${plural(list.length, 'task is', 'tasks are')} blocked${forWho}:\n${some(list, (t) => `- ${t['Task ID']} ${t.Title} (${t['Agent Name']}). Reason: ${t['Blocked Reason']}`)}`);
  }
  if (/\b(late|overdue|past (the )?deadline|missed)\b/i.test(q)) {
    const list = only(lateTasks(state, today));
    if (!list.length) return say(`No task is late${forWho}.`);
    return say(`${plural(list.length, 'task is', 'tasks are')} late${forWho}:\n${some(list, (t) => `- ${t['Task ID']} ${t.Title} (${t['Agent Name']}), deadline ${t.Deadline}, ${t.Status}`)}`);
  }
  if (!mine && /\b(idle|free|available|busy|who is (working|active)|everyone (working|doing))\b/i.test(q)) {
    const team = report(state, 'today', today).team;
    const active = team.filter((e) => e.active), idle = team.filter((e) => !e.active);
    return say(`Active now: ${active.length ? active.map((e) => `${e.title} (${e.current.id} ${e.current.title})`).join(', ') : 'nobody'}.\nIdle now: ${idle.length ? idle.map((e) => e.title).join(', ') : 'nobody'}.`);
  }
  const contest = /\b(who|which|what) (employee|agent|person|specialist|team member)?\b.*\b(most|least|fewest|best|busiest)\b/i.test(q) || /\btop (employee|agent)\b/i.test(q);
  if (contest && /\b(leads?|posts?|offers?)\b/i.test(q)) return say('I can compare employees only by completed tasks. Ask for example: Which employee completed the most tasks this week?');
  if (contest) {
    if (strange) return oldTime();
    const r = report(state, when || 'week', today);
    if (!r.completed) return say(`No task was completed ${r.label}.`);
    const fewest = /\b(least|fewest)\b/i.test(q);
    const n = Math[fewest ? 'min' : 'max'](...r.team.map((e) => e.completed));
    const top = r.team.filter((e) => e.completed === n);
    return say(`The ${top.map((e) => e.title).join(' and the ')} completed the ${fewest ? 'fewest' : 'most'} tasks ${r.label}: ${n}${top.length > 1 ? ' each' : ''}.\nAll employees ${r.label}:\n${[...r.team].sort((a, b) => b.completed - a.completed).map((e) => `- ${e.title}: ${e.completed}`).join('\n')}`);
  }
  if (/\baverage\b|\bhow (long|fast|quick(ly)?)\b/i.test(q)) {
    if (strange) return oldTime();
    const p = period(when || 'week', today);
    const done = only(completedIn(state, p));
    return say(done.length ? `The average time from start to finish${forWho} ${p.label} is ${minutesText(averageMinutes(done))}, counted from ${plural(done.length, 'completed task')}.` : `No task was completed${forWho} ${p.label}, so there is no average time.`);
  }

  const parts = [];
  const about = people.length ? people : mine && !/\b(posts?|publish)/i.test(q) ? [mine] : [];
  if (/\bposts?\b|\bpublish(ed)?\b/i.test(q) || (/\bdrafts\b/i.test(q) && !people.length && !/\boffer/i.test(q))) {
    if (/\b(likes?|views|comments?|followers?|reach|clicks?)\b/i.test(q)) return say('I cannot see likes, views, comments or clicks. The Sheet has only the text, the platform, the status and the link of each post.');
    if (strange) return oldTime();
    const p = period(when || 'today', today);
    const on = platformOf(q); // "LinkedIn posts" -> only LinkedIn
    const here = (list) => list.filter((r) => !on.length || on.includes(r.Platform));
    const wanted = /\bapproved\b/i.test(q) ? 'Approved' : /\bneeds? (more )?work\b/i.test(q) ? 'Needs work' : '';
    if (wanted) {
      const list = here(state.records.filter((r) => r.Type === 'Post' && r.Status === wanted));
      return say(`${plural(list.length, 'post has', 'posts have')} the status ${wanted} now.${list.length ? '\n' + some(list, (r) => `- ${r['Record ID']} ${r.Name} (${r.Platform})`) : ''}`);
    }
    if (/\b(not (yet )?published|unpublished|to be published)\b/i.test(q) || (!when && /\b(all|which|list)\b.*\bdrafts\b/i.test(q))) {
      const left = here(state.records.filter((r) => r.Type === 'Post' && r.Status !== 'Published'));
      return say(`${plural(left.length, 'post is', 'posts are')} not published yet.${left.length ? '\n' + some(left, (r) => `- ${r['Record ID']} ${r.Name} (${r.Platform}, ${r.Status})`) : ''}`);
    }
    const out = here(publishedIn(state, p)), drafts = here(draftsIn(state, p));
    const by = {};
    for (const r of out) by[r.Platform] = (by[r.Platform] || 0) + 1;
    parts.push(out.length ? `${plural(out.length, 'post was', 'posts were')} published ${p.label}: ${Object.entries(by).map(([k, v]) => `${k} (${v})`).join(', ')}.\n${some(out, (r) => `- ${r.Platform}, ${r['Published At'].slice(0, 16)}: ${r.Name}, [open post](${r['Published Link']})`)}`
      : `0 ${on.length ? on.join(' and ') + ' ' : ''}posts were published ${p.label}${on.length ? '' : ', so there is no platform to name'}.`);
    parts.push(`${plural(drafts.length, 'post draft was', 'post drafts were')} written ${p.label}. A post counts as published only after you add its link in Reports.`);
  }
  if (/\bleads?\b/i.test(q) || named?.id === 'opening-scout') {
    if (strange) return oldTime();
    const p = period(when || 'today', today);
    // The status of the leads: new, checked, offer drafted.
    if (/\b(contacted|called|emailed)\b/i.test(q)) return say('I cannot know that. The agency never contacts a company by itself, and the Sheet does not say if a person did it.');
    const gap = /\bwebsites?\b/i.test(q) ? 'no website' : /\bhours\b/i.test(q) ? 'no opening hours' : /\bmap\b/i.test(q) ? 'not on the map' : '';
    if (gap) {
      const checked = state.records.filter((r) => r.Type === 'Lead' && (r.Notes || '').includes('Map check: ')), without = checked.filter((r) => r.Notes.includes(gap));
      return say(`${without.length} of ${plural(checked.length, 'checked lead')}: ${gap} (on OpenStreetMap).${without.length ? '\n' + some(without, (r) => `- ${r.Name}, ${r.Place}`) : ''}`);
    }
    const has = /\b(not (yet )?(been )?checked|unchecked)\b|\bleads (are|is) (still )?new\b/i.test(q) ? 'New' : /\bchecked\b/i.test(q) ? 'Checked' : /\b(got|get|has|have|with) (an? )?offers?\b/i.test(q) ? 'Offer drafted' : '';
    if (has) {
      const chosen = (when ? leadsIn(state, p) : state.records.filter((r) => r.Type === 'Lead')).filter((r) => r.Status === has);
      return say(`${plural(chosen.length, 'lead has', 'leads have')} the status ${has} now${when ? `, counted from the leads found ${p.label}` : ''}.${chosen.length ? '\n' + some(chosen, (r) => `- ${r.Name}, ${r.Place}`) : ''}`);
    }
    const list = leadsIn(state, p);
    for (const e of people) parts.push(status(state, e, when, today));
    parts.push(list.length ? `${plural(list.length, 'lead was', 'leads were')} generated ${p.label}:\n${some(list, (r) => `- ${r.Name}, ${r.Place}. Status: ${r.Status}. [Source](${r.Source})`)}` : `0 leads were generated ${p.label}.`);
  } else if (about.length && !parts.length) {
    if (strange) return oldTime();
    for (const e of about) parts.push(status(state, e, when, today));
  }
  if (parts.length) return say(parts.join('\n\n'));

  const nowText = () => {
    const run = withStatus(state, 'In Progress'), wait = withStatus(state, 'Queued'), stop = withStatus(state, 'Blocked');
    return `${plural(run.length, 'task is', 'tasks are')} running now (In Progress).${run.length ? '\n' + some(run, line) : ''}\n${plural(wait.length, 'task is', 'tasks are')} waiting (Queued) and ${stop.length} ${stop.length === 1 ? 'is' : 'are'} blocked.`;
  };
  const nowWords = /\b(running|in progress|current(ly)?|active|open|pending|waiting|working on|at the moment|queued?|unfinished|incomplete|not (yet )?(completed?|done|finished))\b/i.test(q);
  const doneWords = /\b(complete[d]?|done|finish(ed)?)\b/i.test(q);
  if (when && /\btasks?\b/i.test(q) && /\b(created|given|assigned|added|new)\b/i.test(q)) {
    const p = period(when, today);
    const list = state.tasks.filter((t) => t.Timestamp.slice(0, 10) >= p.from && t.Timestamp.slice(0, 10) <= p.to);
    return say(`${plural(list.length, 'task was', 'tasks were')} given ${p.label}.${list.length ? '\n' + some(list, line) : ''}`);
  }
  // "How many tasks last week?" has a time but no status, so it means the completed ones.
  if (!nowWords && (doneWords || ((when || strange) && /\b(tasks?|projects?|jobs?)\b/i.test(q)))) {
    if (strange) return oldTime();
    const p = period(when || (/\b(list|show|give)\b.*\ball\b/i.test(q) ? 'all' : 'today'), today);
    const list = completedIn(state, p);
    return say(`${plural(list.length, 'task was', 'tasks were')} completed ${p.label}.${list.length ? '\n' + some(list, line) : ''}${doneWords ? '' : '\n\n' + nowText()}`);
  }
  if (nowWords || /\bhow many (tasks|projects)\b/i.test(q)) return strange ? oldTime() : say(nowText());
  if (/\b(list|show|all)\b.*\btasks\b/i.test(q)) return say(`There ${state.tasks.length === 1 ? 'is 1 task' : `are ${state.tasks.length} tasks`} in the Sheet. The newest first:\n${some([...state.tasks].reverse(), line)}`);
  if (/\b(summary|report|overview|status|how are we|how did we do|achieve|how is (it|the agency|everything)|what happened|numbers|kpis?|results?)\b/i.test(q) || ((when || /\bdid\b/i.test(q)) && /\b(team|we|agency|everyone)\b.{0,15}\b(do|doing|achieved?)\b/i.test(q))) {
    if (strange) return oldTime();
    const r = report(state, when || 'today', today);
    return say(`The agency ${r.label}:\n- Tasks completed: ${r.completed}\n- In progress now: ${r.inProgress}\n- Waiting now: ${r.queued}\n- Blocked now: ${r.blocked}\n- Late: ${r.late}\n- New leads: ${r.leads}\n- Posts drafted: ${r.drafts}\n- Posts published: ${r.published}`);
  }
  if (/\b(team|employees?|agents|staff|who works)\b/i.test(q)) return say(`We are 8:\n${EMPLOYEES.map((e) => `- ${e.name}, ${e.title}: ${e.does}`).join('\n')}`);
  return unknown;
}

function status(state, e, when, today) {
  const p = period(when || 'today', today);
  const n = employeeNumbers(state, e, p, today);
  const last = state.tasks.filter((t) => t['Agent Name'] === e.title && t.Status === 'Completed').at(-1);
  return [`The ${e.title} (${e.name}) is ${n.active ? `active now with ${n.current.id} ${n.current.title}` : 'idle now'}.`,
    `- Completed ${p.label}: ${n.completed}`, `- Waiting or running: ${n.pending}`, `- Blocked: ${n.blocked}`, ...n.kpis.map((k) => `- ${k.label} ${p.label}: ${k.value}`),
    last ? `- Last finished: ${last['Task ID']} ${last.Title}, ${last['Completion Time']}` : '- Nothing finished yet'].join('\n');
}
export const chatPartner = (id) => byId(id) || byTitle(id) || null;
