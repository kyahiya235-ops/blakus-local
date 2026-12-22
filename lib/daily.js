// The work of one day: seven employees, then the Project Manager, then the email.
import { DAILY, PM, SPECIALISTS } from './config.js';
import { sheet } from './sheet.js';
import { day } from './time.js';
import { createTask, runTask, siteUrl } from './runner.js';
import { sendDailyReport } from './email.js';

export async function runDaily({ again = false, log = () => {} } = {}) {
  const today = day();
  const claim = { day: today, site: siteUrl(), run: crypto.randomUUID() };
  const { claimed } = await sheet('claimDay', claim).catch(() => sheet('claimDay', claim)); // ask twice if the first answer got lost
  if (!claimed && !again) {
    log(`The daily work of ${today} already ran. It runs only once per day.`);
    return { ran: false, day: today, results: [] };
  }
  const results = [];
  for (const e of [...SPECIALISTS, PM]) {
    try {
      const id = await createTask({ description: e.daily, employee: e.title, by: DAILY, deadline: today });
      results.push(await runTask(id, log));
    } catch (err) { // one employee must never stop the others
      log(`${e.title}: ${err.message}`);
      results.push({ status: 'Blocked', employee: e.title, reason: err.message });
    }
  }
  let email;
  try {
    email = await sendDailyReport().catch(() => sendDailyReport()); // the Sheet never sends two emails on one day
    log(email.sent ? 'Email sent.' : email.off ? 'Emails are not switched on yet. Run startEmails in Apps Script.' : 'The email of today was already sent. No second email.');
    email.sent ||= Boolean(email.already);
  } catch (err) {
    email = { sent: false, error: err.message };
    log('Email not sent: ' + err.message);
    const pm = results.at(-1);
    if (pm.id) await sheet('blockTask', { id: pm.id, force: true, reason: `The daily email was not sent. ${err.message} What is needed: check the Apps Script. The evening timer will try again.` }).catch(() => {});
  }
  return { ran: true, day: today, results, email: { sent: Boolean(email.sent), error: email.error } };
}
