// Anna, Presence Checker: can guests find the place on OpenStreetMap, with a website and opening hours?
import { findOnMap, similar } from '../../lib/sources.js';
import { countOf, newestFirst } from '../../lib/read-task.js';
import { Blocked } from '../../lib/blocked.js';

function placesFor(text, leads) {
  const named = leads.filter((l) => l.Name.length > 3 && text.toLowerCase().includes(l.Name.toLowerCase()));
  if (named.length) return named.map((l) => ({ id: l['Record ID'], name: l.Name, town: l.Place, notes: l.Notes, status: l.Status }));
  if (/\bleads?\b/i.test(text)) {
    const want = Math.min(countOf(text, 'leads?') ?? 5, 10);
    const fresh = leads.filter((l) => l.Status === 'New').slice(-want);
    if (!fresh.length) throw new Blocked('There is no new lead to check.', 'a task for the Opening Scout first, or the name of a place.');
    return fresh.map((l) => ({ id: l['Record ID'], name: l.Name, town: l.Place, notes: l.Notes, status: l.Status }));
  }
  const quoted = text.match(/["“]([^"”\n]{2,80})["”]/);
  if (quoted) return [{ name: quoted[1].trim(), town: text.match(/\b(?:in|town(?: is)?:?)\s+(\p{Lu}\p{L}+)/u)?.[1] || '' }];
  const m = text.match(/(?:presence of|check(?: if)?|for|of)\s+(?:the\s+)?(?:caf[eé] |bakery |restaurant |place )?["“]?([\p{Lu}\d][^"”\n,.?]*?)["”]?(?:\s+(?:in|on)\s+([\p{Lu}][\p{L}]+))?\s*(?:$|[.,?\n]|\bis\b|\bhas\b)/u);
  if (!m) throw new Blocked('I do not see which place to check.', 'the name and the town, for example: Check the online presence of "Rocket Bean" in Rīga.');
  return [{ name: m[1].trim(), town: m[2] || '' }];
}

export default async function work(task, { state }) {
  const text = newestFirst(task['Task Description']);
  if (/^\W*(?:please\s+)?(write|draft|make|create|plan|design)\b/i.test(text)) throw new Blocked('This is not my job. I only check if guests can find a place.', 'another employee, for example the Content Writer.');
  const site = text.match(/\b(instagram|facebook|tiktok|linkedin|google)\b/i);
  if (site) throw new Blocked(`I check only OpenStreetMap, not ${site[0]}.`, 'a task like: Check the online presence of "Rocket Bean" in Rīga.');
  const leads = state.records.filter((r) => r.Type === 'Lead');
  const places = placesFor(text, leads);
  const results = [];
  let problem = '';
  for (const place of places) {
    try {
      const map = await findOnMap(place.name, place.town);
      const gaps = map.found ? [!map.website && 'no website', !map.hours && 'no opening hours'].filter(Boolean) : ['not on the map'];
      results.push({ ...place, map, gaps });
    } catch (e) { problem = e.message; }
  }
  if (!results.length) throw new Blocked(problem, 'the map must work again. Press "Try again" later.');

  const yes = (v) => (v ? 'yes' : 'no');
  const body = [
    `# Online presence of ${results.length} place${results.length === 1 ? '' : 's'}`, '',
    '| Place | Town | On the map | Website | Opening hours | Link |', '|---|---|---|---|---|---|',
    ...results.map((r) => `| ${r.name} | ${r.town || '-'} | ${yes(r.map.found)} | ${r.map.found ? yes(r.map.website) : 'unknown'} | ${r.map.found ? yes(r.map.hours) : 'unknown'} | [${r.map.found ? 'Map entry' : 'Map search'}](${r.map.link}) |`),
    '', results.length < places.length ? `Note: ${places.length - results.length} place(s) could not be checked. ${problem}` : '',
    '**Source:** OpenStreetMap. Data © OpenStreetMap contributors, licence ODbL.',
    '**Limit:** a place can use another name than its company. "No" means that it is missing on OpenStreetMap, not on every other site.',
  ].join('\n');
  return {
    title: results.length === 1 ? `Presence check: ${results[0].name}` : `Presence check of ${results.length} places`, body,
    kpis: { places_checked: results.length, gaps_found: results.reduce((n, r) => n + r.gaps.length, 0) },
    updates: results.filter((r) => r.id).map((r) => ({ id: r.id, fields: { ...(r.status === 'New' ? { Status: 'Checked' } : {}), Notes: `${r.notes.split(' | ')[0]} | Map check: ${r.gaps.join(', ') || 'complete'}` } })),
  };
}
