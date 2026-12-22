// Free public data, no login. Every result keeps the link to its source.
import { TIME_ZONE } from './config.js';

const ME = { 'User-Agent': 'BlakusLocal/1.0 (student project)' }; // OpenStreetMap asks every program to say its name
const REGISTER = '25e80bf3-f107-4ab4-89ef-251b5b9374e9';
const REGISTER_API = 'https://data.gov.lv/dati/api/3/action/datastore_search';
export const REGISTER_PAGE = 'https://data.gov.lv/dati/dataset/uz';

async function getJson(name, url) {
  let res;
  try {
    res = await fetch(url, { headers: ME, signal: AbortSignal.timeout(30000) });
  } catch {
    throw new Error(`${name} did not answer.`);
  }
  if (!res.ok) throw new Error(`${name} answered with error ${res.status}.`);
  return res.json();
}

// 1. The Latvian company register (open data, licence CC0, updated every day).
export const FOOD_WORDS = ['cafe', 'coffee', 'kafejnīca', 'kafija', 'restorāns', 'bistro', 'beķereja', 'bakery', 'pizza', 'sushi', 'kebab', 'burger', 'konditoreja', 'ēdnīca', 'maiznīca'];
const registerLink = (code) => `${REGISTER_API}?resource_id=${REGISTER}&filters=${encodeURIComponent(JSON.stringify({ regcode: Number(code) }))}`;

export async function newCompanies(word, limit = 200) {
  const q = encodeURIComponent(JSON.stringify({ name: word + ':*' }));
  const data = await getJson('The company register (data.gov.lv)', `${REGISTER_API}?resource_id=${REGISTER}&plain=false&limit=${limit}&sort=${encodeURIComponent('registered desc')}&q=${q}`);
  return data.result.records
    // Only limited companies that are still open. Firms of one private person are left out on purpose.
    .filter((r) => r.type === 'SIA' && !r.terminated && !r.closed?.trim() && r.name_in_quotes)
    .map((r) => ({ code: String(r.regcode), name: r.name_in_quotes.trim().replace(/,$/, ''), registered: r.registered.slice(0, 10), place: r.address.split(',')[0].replace(' nov.', ' region'), town: townOf(r.address), link: registerLink(r.regcode) }));
}
// "Ogres nov., Ikšķile, Aizvēja iela 1" -> "Ikšķile". The street is not saved: it can be a private home.
function townOf(address) {
  const parts = address.split(',').map((x) => x.trim());
  if (!parts[0].endsWith('nov.')) return parts[0];
  return parts[1] ? parts[1].replace(' pag.', '') : parts[0].replace(' nov.', '');
}

// 2. OpenStreetMap search. The rule is one question per second, so we wait between questions.
export const MAP = { pause: 1100, last: -1e9 };
export async function findOnMap(name, town) {
  const wait = MAP.last + MAP.pause - performance.now();
  MAP.last = performance.now() + Math.max(wait, 0);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const q = encodeURIComponent(`${name}, ${town || 'Latvia'}`);
  const list = await getJson('OpenStreetMap', `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=lv&limit=5&extratags=1&q=${q}`);
  const hit = list.find((x) => ['amenity', 'shop', 'tourism', 'leisure', 'craft'].includes(x.category) && similar(x.name, name));
  if (!hit) return { found: false, link: `https://www.openstreetmap.org/search?query=${q}` };
  const tags = hit.extratags || {};
  return {
    found: true, name: hit.name, link: `https://www.openstreetmap.org/${hit.osm_type}/${hit.osm_id}`,
    website: Boolean(tags.website || tags['contact:website'] || tags.url), hours: Boolean(tags.opening_hours),
  };
}
const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
export function similar(a, b) {
  const x = plain(a), y = plain(b);
  return x.length > 2 && y.length > 2 && (` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `));
}

// 3. Holidays in Latvia.
export async function holidays(year) {
  const list = await getJson('The holiday calendar (date.nager.at)', `https://date.nager.at/api/v3/PublicHolidays/${year}/LV`);
  return list.map((h) => ({ date: h.date, name: h.name, dayOff: h.types.includes('Public') }));
}
export const HOLIDAY_PAGE = 'https://date.nager.at/PublicHoliday/Latvia';

// 4. The weather in Riga for the next 16 days.
export async function weather() {
  const data = await getJson('The weather service (open-meteo.com)', `https://api.open-meteo.com/v1/forecast?latitude=56.95&longitude=24.11&daily=temperature_2m_max,precipitation_sum&forecast_days=16&timezone=${encodeURIComponent(TIME_ZONE)}`);
  return Object.fromEntries(data.daily.time.map((d, i) => [d, { max: data.daily.temperature_2m_max[i], rain: data.daily.precipitation_sum[i] }]));
}
export const WEATHER_PAGE = 'https://open-meteo.com/';
