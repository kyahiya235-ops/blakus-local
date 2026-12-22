// Dace, Quality Guard: reads drafts and marks them "Approved" or "Needs work".
import { problemsOf } from './rules.js';
import { countOf, newestFirst } from '../../lib/read-task.js';
import { Blocked } from '../../lib/blocked.js';

export default async function work(task, { state }) {
  const text = newestFirst(task['Task Description']);
  const drafts = state.records.filter((r) => r.Type === 'Post' || r.Type === 'Offer');
  const ids = text.match(/\bR-\d{4,}\b/g) || [];
  const own = text.match(/^[^\n:]*\b(?:text|post|draft|ad|email|slogan|article|proofread)\b[^\n:]*:\s*([\s\S]{10,})/i);

  let list;
  if (ids.length) {
    list = drafts.filter((d) => ids.includes(d['Record ID']));
    if (!list.length) throw new Blocked(`I found no post or offer with the ID ${ids.join(', ')}.`, 'an ID from Reports > Posts and offers.');
  } else if (own) {
    list = [{ Name: 'Your text', Type: 'Text', Platform: '', Notes: own[1].trim() }];
  } else if (/draft|post|offer|quality|check|review/i.test(text)) {
    const posts = /\bposts?\b/i.test(text), offers = /\boffers?\b/i.test(text);
    list = drafts.filter((d) => d.Status === 'Draft' && (posts === offers || d.Type === (posts ? 'Post' : 'Offer')));
    const want = countOf(text, 'drafts?|posts?|offers?');
    if (want) list = list.slice(-want); // the newest ones
    if (!list.length) {
      return { title: 'No drafts to check', body: '# No drafts to check\nEvery post and offer is already checked. New drafts come from the Content Writer and the Offer Maker.', kpis: { drafts_checked: 0, drafts_passed: 0, problems_flagged: 0 } };
    }
  } else {
    throw new Blocked('I do not see which text to check.', 'an ID like R-0012, or a task like "Check this text: ...".');
  }

  const results = list.map((d) => ({ d, problems: problemsOf(d.Notes, d.Platform, drafts.filter((o) => o !== d && o.Type === d.Type && o.Platform === d.Platform).map((o) => o.Notes)) }));
  const passed = results.filter((r) => !r.problems.length).length;
  const flagged = results.reduce((n, r) => n + r.problems.length, 0);
  const body = [
    `# Quality check: ${passed} of ${results.length} passed`, '',
    '| ID | Draft | Type | Result |', '|---|---|---|---|',
    ...results.map(({ d, problems }) => `| ${d['Record ID'] || '-'} | ${d.Name.replace(/\|/g, '/')} | ${d.Platform || d.Type} | ${problems.length ? 'Needs work: ' + problems.join('; ') : 'Approved'} |`),
    '', '**What I check:** length for the platform, promises that we cannot prove, private contact data, empty places, shouting, and copies.',
    '**Limit:** I check rules, not taste. Please read a draft before you post it.',
  ].join('\n');
  return {
    title: `Quality check of ${results.length} draft${results.length === 1 ? '' : 's'}`, body,
    kpis: { drafts_checked: results.length, drafts_passed: passed, problems_flagged: flagged },
    updates: results.filter(({ d }) => d['Record ID'] && d.Status !== 'Published').map(({ d, problems }) => ({ id: d['Record ID'], fields: { Status: problems.length ? 'Needs work' : 'Approved' } })),
  };
}
