// BRIDGE 1: SHEETS. The only file that talks to the Google Sheet (apps-script/Code.gs).
export class SheetError extends Error {}

// The Sheet is public, so emails and phone numbers are taken out before anything is saved.
// Years (2026-2027), price ranges (2500-3000) and numbers inside links stay.
export const hide = (text) => text.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '(email removed)')
  .replace(/\+\d[\d\s-]{6,14}\d|(?<![/=])\b(?!20\d\d[\s-]?20\d\d|[26]\d00-\d\d00\b)[26]\d{3}[\s-]?\d{4}\b|\b[26]\d[\s-]\d{3}[\s-]\d{3}\b/g, '(phone removed)');
const TEXTS = ['Task Description', 'Title', 'Content', 'Text', 'Name', 'Notes', 'note', 'reason'];
const cleanTexts = (key, value) => (TEXTS.includes(key) && typeof value === 'string' ? hide(value) : value);

export async function sheet(action, data = {}) {
  const url = process.env.SHEET_WEBHOOK_URL;
  const secret = process.env.WEBHOOK_SECRET;
  if (!url || !secret) throw new SheetError('The Google Sheet is not connected. Add SHEET_WEBHOOK_URL and WEBHOOK_SECRET, then redeploy.');
  // "ask" is the number of this request. If the answer gets lost, we ask again with the same number,
  // and the Sheet repeats its answer instead of doing the work twice.
  const body = JSON.stringify({ ...data, action, secret, ask: crypto.randomUUID() }, cleanTexts);
  const send = async () => (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body, signal: AbortSignal.timeout(45000) })).json();
  let answer;
  try {
    answer = await send().catch(send);
  } catch {
    throw new SheetError('The Google Sheet did not answer. Wait a minute and try again. If it stays like this, check SHEET_WEBHOOK_URL.');
  }
  // Apps Script always says 200, so the real result is in "ok".
  if (!answer.ok) {
    if (answer.error === 'wrong secret') throw new SheetError('The Google Sheet refused the secret. WEBHOOK_SECRET must be the same in Vercel and in Script properties.');
    throw new SheetError('The Google Sheet says: ' + answer.error);
  }
  return answer;
}

export const readAll = () => sheet('read');
