// npm run secrets: makes strong secrets in .env on this computer. It never shows them and never changes one that exists.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { makePassword } from '../lib/auth.js';

const make = { BOSS_USERNAME: () => 'yahya', BOSS_PASSWORD: makePassword, SESSION_SECRET: () => randomBytes(32).toString('hex'), CRON_SECRET: () => randomBytes(32).toString('hex') };
let text = existsSync('.env') ? readFileSync('.env', 'utf8') : readFileSync('.env.example', 'utf8');
for (const [name, value] of Object.entries(make)) {
  const empty = new RegExp(`^${name}=[ \\t]*$`, 'm');
  if (empty.test(text)) { text = text.replace(empty, `${name}=${value()}`); console.log(name + ': made'); } else console.log(name + ': already there, not changed');
}
writeFileSync('.env', text);
console.log('Saved in .env. Open that file yourself to read them. Never upload it.');
