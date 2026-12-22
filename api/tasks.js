import { waitUntil } from '@vercel/functions';
import { bossOnly, body, json } from '../lib/http.js';
import { InputError, createTask, runTask } from '../lib/runner.js';
import { sheet } from '../lib/sheet.js';

// The Boss gives a new task. The answer goes back at once, the employee keeps working.
export const POST = bossOnly(async (request) => {
  const { title, description, employee, priority, deadline } = await body(request);
  const id = await createTask({ title, description, employee, priority, deadline });
  waitUntil(runTask(id).catch((e) => console.error(e)));
  return json({ id }, 201);
});

// Try a blocked task again, with an optional note.
export const PATCH = bossOnly(async (request) => {
  const { id = '', note = '' } = await body(request);
  if (String(note).length > 1000) throw new InputError('The note is too long. Use up to 1000 characters.');
  const { saved } = await sheet('retryTask', { id: String(id), note: String(note).trim() });
  if (!saved) return json({ error: 'Only a blocked task can be tried again.' }, 409);
  waitUntil(runTask(String(id)).catch((e) => console.error(e)));
  return json({ id });
});
