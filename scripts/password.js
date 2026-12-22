// npm run password: makes a new strong password for the website and shows it one time, so you can save it.
// It works at once, also online. Nobody can read the password later: the Google script keeps only a hash of it.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { hashPassword, makePassword } from '../lib/auth.js';
import { sheet } from '../lib/sheet.js';

const password = makePassword();
try {
  await sheet('setPassword', { hash: hashPassword(password) });
} catch (e) {
  console.log('Nothing was changed. ' + e.message);
  process.exit(1);
}
if (existsSync('.env')) writeFileSync('.env', readFileSync('.env', 'utf8').replace(/^BOSS_PASSWORD=.*$/m, () => 'BOSS_PASSWORD=' + password));
console.log(`\nUsername:      ${process.env.BOSS_USERNAME}${process.env.BOSS_EMAIL ? `  (or ${process.env.BOSS_EMAIL})` : ''}\nNew password:  ${password}\n\nSave it now in a safe place. Do not send it in a chat. The old password does not work anymore.`);
