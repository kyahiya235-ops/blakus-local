// npm run run: the daily work in the terminal. It writes every result to data/out/ and one line per run to runlog.jsonl.
//   npm run run -- --again     run a second time on the same day (the email still goes only once)
//   npm run run -- --pretend   practice with a pretend Sheet, no email
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { runDaily } from '../lib/daily.js';
import { stamp } from '../lib/time.js';
import { byTitle } from '../lib/config.js';

const pretendMode = process.argv.includes('--pretend');
if (pretendMode) {
  const { pretendSheet, connect } = await import('../tests/pretend-sheet.js');
  connect(pretendSheet({ file: 'data/pretend-sheet.json' }));
  console.log('PRACTICE with a pretend Sheet. No real email.\n');
} else if (!process.env.SHEET_WEBHOOK_URL) {
  console.log('The Google Sheet is not connected. Add SHEET_WEBHOOK_URL and WEBHOOK_SECRET to the file .env.\nFor practice without it: npm run run -- --pretend');
  process.exit(1);
}
const { ran, day, results } = await runDaily({ again: process.argv.includes('--again'), log: (t) => console.log(stamp().slice(11), pretendMode ? t.replace('Email sent.', 'The email was built, but not sent (practice).') : t) });
if (!ran) { console.log('To run it again today: npm run run -- --again'); process.exit(0); }
const folder = `data/out/${day}`;
mkdirSync(folder, { recursive: true });
console.log('\nNew files:');
for (const r of results) {
  if (r.body) {
    const file = `${folder}/${r.id}-${byTitle(r.employee).id}.md`;
    writeFileSync(file, r.body + '\n');
    console.log('  ' + file);
  }
  if (!pretendMode) appendFileSync('runlog.jsonl', JSON.stringify({ time: stamp(), task: r.id, employee: r.employee, status: r.status, result: r.title || r.reason }) + '\n');
}
