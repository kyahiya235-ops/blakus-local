// npm run sources: asks every public data source one question and says if it works.
import { findOnMap, holidays, newCompanies, weather } from '../lib/sources.js';

const tests = { 'Company register': async () => { const c = await newCompanies('cafe'); return `${c.length} open companies, newest: ${c[0].name} (${c[0].registered})`; },
  OpenStreetMap: async () => { const p = await findOnMap('Rocket Bean', 'Rīga'); return p.found ? `found ${p.name}, website ${p.website}, hours ${p.hours}` : 'works, but the test place was not found'; },
  Holidays: async () => `${(await holidays(new Date().getFullYear())).length} days`,
  Weather: async () => `${Object.keys(await weather()).length} days of forecast` };
await Promise.all(Object.entries(tests).map(async ([name, test]) => { try { console.log('OK   ', name + ':', await test()); } catch (e) { console.log('ERROR', name + ':', e.message); process.exitCode = 1; } }));
