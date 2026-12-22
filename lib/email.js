// BRIDGE 2: EMAIL. Google Apps Script builds and sends the report (sendReport in Code.gs).
// It goes only to the owner of the Sheet, and only once per day.
import { sheet } from './sheet.js';

export const sendDailyReport = () => sheet('report');
export const previewDailyReport = () => sheet('report', { preview: true });
