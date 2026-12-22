import { countTry, emptyCookie, isBoss, makeCookie, rightPassword } from '../lib/auth.js';
import { body, json, open } from '../lib/http.js';

export const GET = open(async (request) => json({ loggedIn: isBoss(request) }));

export const POST = open(async (request) => {
  const { username = '', password = '' } = await body(request);
  const tries = await countTry(request);
  if (tries.tries > 5) return json({ error: 'Too many wrong tries. Wait 15 minutes and try again.' }, 429);
  if (!rightPassword(username, password, tries.saved)) {
    await new Promise((r) => setTimeout(r, 400 * tries.tries));
    return json({ error: 'The name or the password is wrong.' }, 401);
  }
  await tries.clear();
  return json({ loggedIn: true }, 200, { 'Set-Cookie': makeCookie(request) });
});

export const DELETE = open(async (request) => json({ loggedIn: false }, 200, { 'Set-Cookie': emptyCookie(request) }));
