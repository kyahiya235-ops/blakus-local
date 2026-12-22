// Shared by the tests: a fixed day, a pretend Sheet and recorded answers for the public sources.
import { mock } from 'node:test';
import { connect, pretendSheet } from './pretend-sheet.js';
import { MAP } from '../lib/sources.js';

MAP.pause = 0; // the pretend map needs no pause

process.env.BOSS_USERNAME = 'boss';
process.env.BOSS_PASSWORD = 'test-password';
process.env.SESSION_SECRET = 'x'.repeat(40);
process.env.CRON_SECRET = 'cron-test';
delete process.env.ANTHROPIC_API_KEY;
process.env.SITE_URL = 'https://example.test';

const company = (n, over = {}) => ({ regcode: 40203000000 + n, name_in_quotes: `Test Cafe ${'ABCDEFGHIJKLMNOPQRST'[n]}`, type: 'SIA', terminated: null, closed: ' ', registered: `2026-11-${10 + n}T00:00:00`, address: n % 2 ? 'Rīga, Brīvības iela 1' : 'Ogres nov., Ikšķile, Skolas iela 2', ...over });
export const broken = new Set(); // names of sources that should fail
export function sources(url) {
  const fail = (name) => broken.has(name) && new Response('busy', { status: 502 });
  if (url.includes('data.gov.lv')) return fail('register') || Response.json({ result: { records: [...Array.from({ length: 14 }, (_, i) => company(i)), company(15, { type: 'IK', name_in_quotes: 'Private Person Cafe' }), company(16, { terminated: '2026-11-20', closed: 'L', name_in_quotes: 'Closed Cafe' })] } });
  if (url.includes('nominatim')) return fail('map') || Response.json(/Cafe%20[AB]/.test(url) ? [] : [{ name: decodeURIComponent(url).match(/q=(.*),/)[1], category: 'amenity', osm_type: 'node', osm_id: 1, extratags: { opening_hours: 'Mo-Fr 08:00-18:00' } }]);
  if (url.includes('nager')) return fail('holidays') || Response.json([{ date: '2026-12-25', name: 'Christmas Day', types: ['Public'] }, { date: '2026-12-26', name: 'Victims of War Remembrance', types: ['Observance'] }]);
  if (url.includes('open-meteo')) return fail('weather') || Response.json({ daily: { time: ['2026-12-23', '2026-12-24'], temperature_2m_max: [3, -2], precipitation_sum: [9, 0] } });
  throw new Error('A test tried to use the internet: ' + url);
}
export const setTime = (iso) => { mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: new Date(iso) }); };
export function fresh(iso = '2026-12-22T10:00:00Z', options = {}) { // Tuesday, 12:00 in Riga
  setTime(iso);
  broken.clear();
  const pretend = pretendSheet(options);
  connect(pretend, sources);
  return pretend;
}
export const call = (method, path, { data, cookie, headers = {} } = {}) => new Request('https://example.test/api/' + path, { method, headers: { ...(data ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: data && JSON.stringify(data) });
export const until = async (check) => { for (let i = 0; i < 400; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 10)); } throw new Error('It took too long'); };
