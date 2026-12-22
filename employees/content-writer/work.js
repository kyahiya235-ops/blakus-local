// Elīna, Content Writer: writes exactly what was asked. Only drafts, never published by itself.
import { MAX_POSTS, MAX_TEXTS, TAGS, writeOther, writePost } from './templates.js';
import { problemsOf } from '../quality-guard/rules.js';
import { readPlan } from '../calendar-planner/work.js';
import { HOLIDAY, STEPS } from '../calendar-planner/ideas.js';
import { countOf, mixOf, newestFirst, platformOf, topicOf } from '../../lib/read-task.js';
import { addDays } from '../../lib/time.js';
import { askClaude } from '../../lib/ai.js';
import { Blocked } from '../../lib/blocked.js';

const KINDS = [
  ['ad', /\bads?\b|\badvert/i, 'ads?|adverts?|advertisements?'],
  ['slogan', /\bslogans?\b|\btaglines?\b/i, 'slogans?|taglines?'],
  ['email', /\b(e-?mails?|newsletters?)\b/i, 'e-?mails?|newsletters?'],
  ['article', /\b(articles?|blog)\b/i, 'articles?|blog posts?|blogs?'],
  ['post', /\b(posts?|captions?|tweets?)\b/i, 'posts?|captions?|tweets?'],
];

export default async function work(task, ctx) {
  const text = newestFirst(task['Task Description']);
  const note = text.split('\n').length > 1 && task['Task Description'].includes('Note from the Boss') ? text.split('\n')[0].trim() : '';
  // Look for the kind in the order itself, not in its topic ("3 posts about our email service" = posts).
  const lines = text.split('\n').map((l) => l.split(/\babout\b/i)[0]);
  const order = lines.join('\n');
  const kind = lines.map((l) => KINDS.find(([, words]) => words.test(l))).find(Boolean);
  if (!kind) throw new Blocked('I do not see what kind of text you want.', 'one of these: posts, ads, slogans, emails or an article. Example: "Write 3 LinkedIn posts about winter opening hours".');
  const [name, , nouns] = kind;
  const mix = name === 'post' ? mixOf(order) : [];
  const count = mix.length || (countOf(order, nouns) ?? 1);
  if (count < 1 || count > MAX_POSTS) throw new Blocked(`I can write 1 to ${MAX_POSTS} different texts in one task, not ${count}.`, 'a smaller number, or two tasks.');
  const language = text.match(/\bin (english|latvian|russian|german|french|spanish|italian|lithuanian|estonian|polish|hindi)\b/i)?.[1].replace(/^english$/i, '');

  // The daily task uses the calendar of the Calendar Planner.
  let ideas = null;
  let topic = topicOf(text) || (note && !KINDS.some(([, words]) => words.test(note)) ? note.replace(/[.\s]+$/, '') : ''); // a note can be just the topic
  if (name === 'post' && !topic && /\bcalendar\b/i.test(text)) {
    const plan = await ctx.lastOutput('Calendar Planner');
    if (!plan) throw new Blocked('There is no content calendar yet.', 'a task for the Calendar Planner first, or a topic.');
    // One post per date, and not the same idea twice in a week.
    const old = ctx.state.records.filter((r) => r.Type === 'Post' && r.Key).map((r) => ({ date: r.Key.slice(0, 10), idea: r.Key.slice(11) }));
    const free = readPlan(plan.Content).filter((p) => p.date >= ctx.today && !old.some((o) => o.date === p.date));
    const fresh = free.filter((p) => !old.some((o) => o.idea === p.idea && o.date >= addDays(p.date, -7)));
    ideas = (fresh.length ? fresh : free).slice(0, count);
    if (!ideas.length) throw new Blocked('All ideas in the newest calendar already have a post.', 'a new calendar from the Calendar Planner.');
    topic = 'the newest calendar';
  }
  if (!topic) throw new Blocked('The topic is missing.', 'the word "about" and a topic. Example: "Write 3 LinkedIn posts about our new service".');

  const asked = platformOf(text);
  const platforms = Array.from({ length: ideas ? ideas.length : count }, (_, i) => (mix.length ? mix[i] : asked.length ? asked[i % asked.length] : ideas ? ideas[i].channel : ['LinkedIn', 'Facebook', 'Instagram'][i % 3]));

  let texts = await withClaude(name, text, topic, platforms, ideas, language);
  const byClaude = Boolean(texts);
  if (!texts) {
    if (language) throw new Blocked(`Without an AI key I can write only in English, not in ${language}.`, 'the English version, or an ANTHROPIC_API_KEY.');
    if (count > MAX_TEXTS[name]) throw new Blocked(`Without an AI key I can write only ${MAX_TEXTS[name]} different ${name}${MAX_TEXTS[name] === 1 ? '' : 's'} in one task.`, 'a smaller number, or an ANTHROPIC_API_KEY.');
    const old = new Set(ctx.state.records.map((r) => r.Notes)); // do not write the same post twice
    let turn = 0;
    texts = platforms.map((p, i) => {
      if (name !== 'post') return { head: `${name.charAt(0).toUpperCase() + name.slice(1)} ${i + 1}`, text: writeOther(name, topic, i) };
      if (ideas) return fromIdea(ideas[i], p, i);
      for (let tries = 0; tries < MAX_POSTS; tries++) {
        const post = writePost(topic, p, turn++);
        if (!old.has(post.text)) return post;
      }
      throw new Blocked(`I already wrote all my different ${p} posts about ${topic}.`, 'another topic, another platform, or an ANTHROPIC_API_KEY for new words.');
    });
  }

  // Wishes that also work without AI: a maximum length and no hashtags. Other wishes are named, not ignored.
  const wishes = [];
  if (!byClaude) {
    const max = text.match(/\b(?:under|below|max(?:imum)?|at most|up to|less than|no more than)\s+(\d{2,4})\s+(characters?|words?)/i);
    const long = (t) => (/^w/i.test(max[2]) ? t.split(/\s+/).length : t.length) > Number(max[1]);
    const noTags = /\b(?:no|without|not use|don't use)\s+(?:any\s+)?(?:hash)?tags\b/i.test(text);
    texts = texts.map((t) => {
      let out = noTags ? t.text.replace(TAGS, '') : t.text;
      if (max && long(out)) out = `${t.head}\n\n${out.replace(TAGS, '').split('\n\n').at(-1)}`;
      if (max && long(out)) out = t.head;
      if (max && long(out)) throw new Blocked(`I cannot write a useful text with so few ${max[2]}.`, 'a higher limit.');
      return { ...t, text: out };
    });
    const style = text.replace(topic, '').match(/\b(funny|humou?r|jokes?|formal|casual|serious|playful|poetic|rhymes?|emojis?|professional|friendly)\b/gi);
    if (style) wishes.push(`Note: the free templates cannot follow this wish: ${[...new Set(style)].join(', ')}.`);
  }
  if (name !== 'post') {
    const problems = [...new Set(texts.flatMap((t) => problemsOf(t.text)))].filter((x) => !x.startsWith('too short'));
    wishes.push(problems.length ? `Quality rules: needs work, ${problems.join('; ')}.` : 'Quality rules: passed.');
  }

  const label = { ad: 'ad', slogan: 'slogan', email: 'email', article: 'article', post: asked.length === 1 ? `${asked[0]} post` : 'post' }[name];
  const title = `${texts.length} ${label}${texts.length === 1 ? '' : 's'} about ${topic}`;
  const body = [
    `# ${title}`, 'Drafts only. Nothing was posted or sent.',
    ...(ideas && ideas.length < count && !/\bup to\b/i.test(text) ? [`Note: you asked for ${count}, but the calendar had only ${ideas.length} idea(s) left.`] : []), ...wishes, '',
    ...texts.flatMap((t, i) => [name === 'post' ? `## ${i + 1}. ${platforms[i]}${ideas ? ` for ${ideas[i].date}` : ''}` : `## ${i + 1}.`, '', t.text, '']),
    byClaude ? 'Written with Claude.' : 'Written with the free templates of the agency.',
  ].join('\n');
  return {
    title, body,
    kpis: { texts_written: texts.length, posts_drafted: name === 'post' ? texts.length : 0 },
    records: name !== 'post' ? [] : texts.map((t, i) => ({ Type: 'Post', Name: t.head, Platform: platforms[i], Status: 'Draft', Notes: t.text, Key: ideas ? `${ideas[i].date} ${ideas[i].idea}` : '' })),
  };
}

function fromIdea(idea, platform, i) {
  const [first, ...steps] = STEPS[idea.idea] || HOLIDAY;
  const why = STEPS[idea.idea] ? '' : ` ${idea.why}.`; // the date of the holiday
  const ends = ['Which step is the hardest in your place?', 'What would you add to this list?', 'Do the first step today. How did it go?'];
  const text = `${idea.idea}\n\n${first}${why}\n\nThree steps for a new café, bakery or restaurant:\n${steps.map((s) => '- ' + s).join('\n')}\n\n${ends[i % ends.length]}`;
  return { head: idea.idea, text: platform === 'Instagram' ? `${text}\n\n#newcafe #latvia #smallbusiness` : text };
}

// Returns null when there is no key, no answer, or an answer that breaks our own rules.
async function withClaude(name, order, topic, platforms, ideas, language) {
  const answer = await askClaude([
    `Write exactly ${platforms.length} ${name}(s) for Blakus Local, a marketing agency for newly opened cafes in Latvia.`,
    ideas ? `One for each idea: ${ideas.map((x) => x.idea).join(' / ')}` : `Topic: ${topic}`,
    name === 'post' ? `Platforms in this order: ${platforms.join(', ')}.` : '',
    `The order of the Boss, follow its wishes about length and style: ${order}`,
    `Language: ${language || 'simple English'}. No invented facts, prices, numbers or customers. No promises. No placeholders. No email or phone.`,
    'Give only the texts. Put a line with only === between two texts.',
  ].filter(Boolean).join('\n'));
  if (!answer) return null;
  const parts = answer.split(/^===\s*$/m).map((t) => t.trim()).filter(Boolean);
  if (parts.length !== platforms.length || (name === 'post' && parts.some((t, i) => problemsOf(t, platforms[i]).length))) return null;
  return parts.map((t) => ({ head: t.split('\n')[0].replace(/[#*]/g, '').trim().slice(0, 90), text: t }));
}
