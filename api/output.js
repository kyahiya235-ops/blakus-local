import { bossOnly, json } from '../lib/http.js';
import { sheet } from '../lib/sheet.js';

export const GET = bossOnly(async (request) => {
  const { output } = await sheet('output', { id: new URL(request.url).searchParams.get('id') || '' });
  return output ? json({ output }) : json({ error: 'This result is not in the Sheet.' }, 404);
});
