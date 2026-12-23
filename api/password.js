// A new password for the Boss. POST: send a code to the Gmail of the owner. PATCH: use the code and save the new password.
// PUT: the Boss is logged in and writes the old and the new password. A password has no end date.
import { countTry, hashPassword, rightName, rightPassword } from '../lib/auth.js';
import { body, bossOnly, json, open } from '../lib/http.js';
import { InputError } from '../lib/runner.js';
import { sheet } from '../lib/sheet.js';

function check(password) {
  const word = String(password).trim();
  if (word.length < 10) throw new InputError('Use at least 10 characters for the new password.');
  if (word.length > 200) throw new InputError('The password is too long. Use up to 200 characters.');
  return word;
}

export const POST = open(async (request) => {
  const { username = '' } = await body(request);
  if (rightName(username)) {
    const { wait } = await sheet('forgotPassword');
    if (wait) return json({ error: wait }, 429);
  }
  // The same answer for a wrong name, so nobody can find out the right one.
  return json({ message: 'If the name is right, a code is on its way to the Gmail of the Boss. It works for 15 minutes.' });
});

export const PATCH = open(async (request) => {
  const { code = '', password = '' } = await body(request);
  const word = check(password);
  const { changed } = await sheet('resetPassword', { code: String(code).trim().toUpperCase(), hash: hashPassword(word) });
  if (!changed) return json({ error: 'The code is wrong or too old. Ask for a new code.' }, 400);
  return json({ message: 'The new password is saved. Log in with it now.' });
});

export const PUT = bossOnly(async (request) => {
  const { old = '', password = '' } = await body(request);
  const word = check(password);
  const tries = await countTry(request);
  if (tries.tries > 5) return json({ error: 'Too many wrong tries. Wait 15 minutes and try again.' }, 429);
  if (!rightPassword(process.env.BOSS_USERNAME, old, tries.saved)) return json({ error: 'The password you use now is wrong.' }, 400);
  await sheet('setPassword', { hash: hashPassword(word) });
  await tries.clear();
  return json({ message: 'Your new password is saved. Use it on all your devices.' });
});
