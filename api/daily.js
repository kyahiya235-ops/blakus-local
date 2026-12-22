import { waitUntil } from '@vercel/functions';
import { same } from '../lib/auth.js';
import { runDaily } from '../lib/daily.js';
import { json, open } from '../lib/http.js';

// Vercel Cron calls this once a day and sends CRON_SECRET.
export const GET = open(async (request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || !same(request.headers.get('authorization') || '', `Bearer ${secret}`)) return json({ error: 'Not allowed.' }, 401);
  waitUntil(runDaily({ log: console.log }).catch((e) => console.error(e)));
  return json({ started: true }, 202);
});
