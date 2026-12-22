// Juris, Opening Scout: finds newly registered food businesses in the company register.
import { FOOD_WORDS, REGISTER_PAGE, newCompanies, similar } from '../../lib/sources.js';
import { countOf, newestFirst } from '../../lib/read-task.js';
import { period } from '../../lib/time.js';
import { Blocked } from '../../lib/blocked.js';

const FOOD = /lead|prospect|client|customer|compan|caf[eé]|coffee|baker|restaurant|pizz|bistro/i;
const OTHER = /\b(hotels?|hairdressers?|salons?|gyms?|dentists?|lawyers?|(?<!coffee )shops?|garages?)\b/i;
const KINDS = [
  [/bak(ery|eries)|beķerej/i, ['bakery', 'beķereja']],
  [/pizz/i, ['pizza']],
  [/restaurant|restorān/i, ['restorāns', 'bistro']],
  [/caf[eé]|coffee|kafejnīc/i, ['cafe', 'coffee', 'kafejnīca', 'kafija']],
];

export default async function work(task, { state, today }) {
  const text = newestFirst(task['Task Description']);
  if (/^\W*(?:please\s+)?(write|draft|plan|make an? (post|offer|ad))\b/i.test(text) || !(FOOD.test(text) || /\bfind\b/i.test(text))) {
    throw new Blocked('This does not look like a search for new businesses.', 'a task like "Find 5 new bakeries in Rīga".');
  }
  if (/\b(phones?|telephones?|e-?mails?|owners?|contact (details|data))\b/i.test(text)) throw new Blocked('I do not collect private contact data.', 'a task like "Find 5 new bakeries in Rīga". The result has a link to the public register.');
  const other = text.split('\n').find((l) => OTHER.test(l) || FOOD.test(l))?.match(OTHER);
  if (other) throw new Blocked(`I only search for cafés, bakeries and restaurants, not for "${other[0]}".`, 'a task about food businesses.');

  const asked = countOf(text, 'leads?|prospects?|clients?|customers?|companies|caf[eé]s?|bakeries|bakery|restaurants?|bistros?|pizzerias?|places|businesses') ?? 5;
  const want = Math.min(Math.max(asked, 1), 20);
  const words = KINDS.find(([kind]) => kind.test(text))?.[1] || FOOD_WORDS;
  if (/\boutside\b/i.test(text)) throw new Blocked('I can search in a town, not outside of one.', 'one or more towns, for example "in Ogre or Jelgava".');

  const answers = await Promise.allSettled(words.map((w) => newCompanies(w)));
  const failed = answers.filter((a) => a.status === 'rejected');
  if (failed.length === words.length) throw new Blocked(failed[0].reason.message, 'the source must work again. Press "Try again" later.');

  const seen = new Map();
  for (const a of answers) if (a.status === 'fulfilled') for (const c of a.value) seen.set(c.code, c);
  // Towns: words after "in", and every town from the register that the task names ("riga" works too).
  const written = text.match(/\b(?:in|from|near)\s+(\p{Lu}\p{L}+(?:(?:\s*,\s*|\s+(?:or|and)\s+)\p{Lu}\p{L}+)*)/u)?.[1].split(/\s*,\s*|\s+(?:or|and)\s+/) || [];
  const towns = [...new Set([...written, ...[...seen.values()].map((c) => c.town).filter((t) => similar(text, t) && !written.some((w) => similar(w, t)))])].filter((t) => !/^latvia$/i.test(t));
  const town = towns.join(' or ');
  // "registered this week" -> only companies from this time
  const word = /\b(registered|founded|opened)\b/i.test(text) && text.match(/\b(today|yesterday|last week|this week|this month)\b/i)?.[1].toLowerCase();
  const time = word ? period(word.replace('this ', ''), today) : null;
  const known = new Set(state.records.filter((r) => r.Type === 'Lead').map((r) => r.Key));
  const fresh = [...seen.values()]
    .filter((c) => !known.has(c.code) && (!towns.length || towns.some((t) => similar(c.town, t))) && (!time || (c.registered >= time.from && c.registered <= time.to)))
    .sort((a, b) => b.registered.localeCompare(a.registered))
    .slice(0, want);
  if (!fresh.length) throw new Blocked(`I read ${seen.size} open companies, but none is new to us${town ? ' in ' + town : ''}${time ? ' and registered ' + time.label : ''}.`, 'another town, another time or another kind of place.');

  const body = [
    `# ${fresh.length} new lead${fresh.length === 1 ? '' : 's'}${town ? ' in ' + town : ''}`,
    `The newest open companies with a food word in the name. Read on ${today}.`,
    '', '| Company | Town | Registered | Source |', '|---|---|---|---|',
    ...fresh.map((c) => `| ${c.name} | ${c.town} | ${c.registered} | [Register entry ${c.code}](${c.link}) |`),
    '', fresh.length < asked ? `You asked for ${asked}. ${asked > 20 && fresh.length === 20 ? 'The limit for one task is 20.' : 'I found only ' + fresh.length + ' that are new to us.'}` : '',
    failed.length ? `Note: ${failed.length} of ${words.length} searches got no answer, so some companies may be missing.` : '',
    `**Source:** [Latvian company register, open data](${REGISTER_PAGE}), licence CC0.`,
    '**Limit:** the register shows that a company exists. It does not show if the place is already open.',
  ].filter((l, i, all) => l !== '' || all[i - 1] !== '').join('\n');

  return {
    title: `${fresh.length} new leads`, body,
    kpis: { leads_found: fresh.length, companies_read: seen.size },
    records: fresh.map((c) => ({ Type: 'Lead', Name: c.name, Company: 'SIA', Place: c.town, Source: c.link, Status: 'New', Notes: 'Registered ' + c.registered, Key: c.code })),
  };
}
