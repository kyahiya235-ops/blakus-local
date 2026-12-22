// Shared by all files in api/: JSON answers, the login check and clear errors.
import { isBoss } from './auth.js';
import { InputError } from './runner.js';
import { SheetError } from './sheet.js';

export const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });

export const open = (work) => async (request) => {
  try {
    return await work(request);
  } catch (e) {
    if (e instanceof InputError) return json({ error: e.message }, 400);
    if (e instanceof SheetError) return json({ error: e.message }, 502);
    console.error(e);
    return json({ error: /is missing/.test(e.message) ? e.message : 'Something went wrong on the server. Please try again.' }, 500);
  }
};
// Every api needs the login.
export const bossOnly = (work) => open((request) => (isBoss(request) ? work(request) : json({ error: 'Please log in.' }, 401)));

export async function body(request) {
  if (!(request.headers.get('content-type') || '').includes('application/json')) throw new InputError('Send JSON.');
  const text = await request.text();
  if (text.length > 20000) throw new InputError('The text is too long.');
  try {
    const data = JSON.parse(text);
    if (data && typeof data === 'object') return data;
  } catch { /* falls through */ }
  throw new InputError('Send JSON.');
}
