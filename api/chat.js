import { waitUntil } from '@vercel/functions';
import { answer, chatPartner } from '../lib/chat.js';
import { bossOnly, body, json } from '../lib/http.js';
import { InputError, createTask, runTask } from '../lib/runner.js';
import { readAll, sheet } from '../lib/sheet.js';
import { stamp } from '../lib/time.js';

const partner = (id) => { const p = chatPartner(id); if (!p) throw new InputError('Choose an employee.'); return p; };

export const GET = bossOnly(async (request) => {
  const p = partner(new URL(request.url).searchParams.get('with'));
  return json(await sheet('chat', { chatWith: p.title }));
});

export const POST = bossOnly(async (request) => {
  const { text = '', with: id = '' } = await body(request);
  const p = partner(id);
  const question = String(text).trim();
  if (!question) throw new InputError('Write a message first.');
  if (question.length > 2000) throw new InputError('The message is too long. Use up to 2000 characters.');
  const asked = stamp();
  const result = answer(question, { state: await readAll(), chatWith: p.id }); // fresh from the Sheet
  let reply = result.text;
  if (result.task) {
    const taskId = await createTask(result.task);
    reply = `Done. I made task ${taskId} for the ${result.task.employee}:\n- ${result.task.description}\n- Priority: ${result.task.priority}\n- Deadline: ${result.task.deadline || 'none'}\nYou can follow it on the board.`;
    waitUntil(runTask(taskId).catch((e) => console.error(e)));
  }
  const messages = [{ Time: asked, 'Chat With': p.title, From: 'Boss', Text: question }, { Time: stamp(), 'Chat With': p.title, From: p.title, Text: reply }];
  // The answer is more important than the saved history. An error here would make the Boss send the order twice.
  await sheet('say', { messages }).catch((e) => console.error(e));
  return json({ messages });
});
