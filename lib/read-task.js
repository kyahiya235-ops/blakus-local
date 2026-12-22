// Small helpers that read what the Boss wrote.
import { PLATFORMS } from './config.js';
import { DUE } from './time.js';

// After a Blocked task the Boss adds a note. The newest words count most, so they come first.
export const newestFirst = (text) => text.split('\nNote from the Boss: ').reverse().join('\n');

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const NUMBER = `(\\d{1,3}|${WORDS.join('|')}|half a dozen|(?:a )?dozen|(?:a )?couple(?: of)?|an?(?!\\s+(?:few|couple|lot|dozen)))`;
const toNumber = (w) => (/^half/i.test(w) ? 6 : /dozen/i.test(w) ? 12 : /couple/i.test(w) ? 2 : /^an?$/i.test(w) ? 1 : /^\d+$/.test(w) ? Number(w) : WORDS.indexOf(w.toLowerCase()));

// "write 3 short LinkedIn posts", nouns = "posts?" -> 3. Returns null when no number is written.
export function countOf(text, nouns) {
  const m = text.match(new RegExp(`\\b${NUMBER}\\s+(?:[\\p{L}-]+\\s+){0,4}?(?:${nouns})\\b`, 'iu'));
  return m ? toNumber(m[1]) : null;
}

// "2 weeks", "two-week" -> 2. Here the number must stand directly before the word.
export function directCount(text, noun) {
  const m = text.match(new RegExp(`\\b${NUMBER}[\\s-]+${noun}s?\\b`, 'i'));
  return m ? toNumber(m[1]) : null;
}

// "2 LinkedIn posts and 1 Facebook post" -> [LinkedIn, LinkedIn, Facebook]
export function mixOf(text) {
  const pairs = [...text.matchAll(new RegExp(`\\b${NUMBER}\\s+(?:[a-z]+\\s+){0,2}?(${PLATFORMS.join('|')})\\b`, 'gi'))];
  return pairs.length < 2 ? [] : pairs.flatMap((m) => Array(toNumber(m[1])).fill(PLATFORMS.find((p) => p.toLowerCase() === m[2].toLowerCase())));
}

export function platformOf(text) {
  const found = PLATFORMS.filter((p) => (p === 'X' ? /\b(on|for|\d) X\b|\bX posts?\b|\btwitter\b|\btweets?\b/ : new RegExp(`\\b${p}\\b`, 'i')).test(text));
  return found;
}

export const withoutDeadline = (text) => text.replace(DUE, '').trim();

// The words after "about" are the topic. Wishes after it ("..., make it funny") are not.
export function topicOf(text) {
  const m = withoutDeadline(text).match(/\b(?:about|regarding|topic(?: of| is|:)?)\s+([^\n]+?)(?=[.!?](?:\s|$)|\n|$)/i);
  return m ? m[1].replace(/,\s*(?:and\s+|but\s+)?(?:make|keep|use|for|with|without|in|no|please|do not|don't|under)\b.*$/i, '').replace(/[,;:\s]+$/, '').slice(0, 160) : '';
}

export function titleOf(text) {
  const first = withoutDeadline(text).split('\n')[0].trim();
  const title = first.length > 80 ? first.slice(0, 77).replace(/\s+\S*$/, '') + '...' : first;
  return title.charAt(0).toUpperCase() + title.slice(1);
}

// Which employee fits these words? null = nobody clearly.
const JOBS = [
  ['content-writer', /\b(write|post|posts|caption|article|blog|slogans?|newsletter|ad text|ads?|copy|tweets?)\b/i],
  ['offer-maker', /\b(offers?|proposals?|pitch)\b/i],
  ['opening-scout', /\b(leads?|prospects?|find (new )?(clients?|customers?|caf[eé]s?|companies|bakeries|restaurants?)|new (caf[eé]s?|companies|bakeries|restaurants?))\b/i],
  ['quality-guard', /\b(review|proofread|quality|rules|check (the |this |all )?(drafts?|texts?|posts?|offers?))\b/i],
  ['calendar-planner', /\b(calendar|content ideas|plan|schedule|campaign|holidays?)\b/i],
  ['presence-checker', /\b(online presence|on the map|website|opening hours|check (the )?(place|caf[eé]|leads?|bakery|restaurant))\b/i],
  ['results-analyst', /\b(report|results?|kpis?|numbers|statistics|analy[sz]e|analysis|compare)\b/i],
];
export function routeFor(text) {
  if (/^\W*(?:please\s+)?(?:check|review|proofread)\b.*\b(drafts?|texts?|posts?|offers?)\b/i.test(text)) return 'quality-guard';
  if (/^\W*(?:please\s+)?plan\b/i.test(text)) return 'calendar-planner';
  if (/^\W*(?:please\s+)?check\b/i.test(text)) return 'presence-checker';
  if (/^\W*(?:please\s+)?(?:make|write|draft|prepare)\s+(?:an?\s+|\w+\s+)?(?:personal\s+)?offers?\b/i.test(text)) return 'offer-maker';
  if (/^\W*(?:please\s+)?(?:make|write|give me)\s+(?:an?\s+|the\s+)?(?:\w+\s+)?report\b/i.test(text)) return 'results-analyst';
  return JOBS.find(([, words]) => words.test(text))?.[0] || null;
}
