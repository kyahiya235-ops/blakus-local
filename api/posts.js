import { PLATFORMS } from '../lib/config.js';
import { bossOnly, body, json } from '../lib/http.js';
import { InputError } from '../lib/runner.js';
import { sheet } from '../lib/sheet.js';
import { stamp } from '../lib/time.js';

// The Boss posted a draft and adds the link. Only now it counts as published.
export const POST = bossOnly(async (request) => {
  const { id = '', platform = '', link = '' } = await body(request);
  if (!PLATFORMS.includes(platform)) throw new InputError('Choose the platform.');
  let url;
  try { url = new URL(String(link)); } catch { throw new InputError('Paste the full link of the post. It starts with https://'); }
  if (url.protocol !== 'https:' || url.href.length > 500) throw new InputError('Paste the full link of the post. It starts with https://');
  const { saved } = await sheet('publishPost', { id: String(id), platform, link: url.href, time: stamp() });
  return saved ? json({ id }) : json({ error: 'This post is not in the Sheet.' }, 404);
});
