// The website on this computer: npm run dev. With no Sheet in .env it uses a pretend Sheet (only here, never online).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.PORT || 3000);
if (!process.env.SHEET_WEBHOOK_URL) {
  const { pretendSheet, connect } = await import('../tests/pretend-sheet.js');
  connect(pretendSheet({ file: 'data/pretend-sheet.json' }));
  process.env.BOSS_USERNAME = 'boss';
  process.env.BOSS_PASSWORD = 'practice'; // only for the pretend Sheet on this computer
  process.env.SESSION_SECRET ||= 'practice'.repeat(8);
  console.log('PRETEND SHEET: this is only for practice. Add SHEET_WEBHOOK_URL to .env for the real one. Login: boss / practice');
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (/^\/api\/[a-z]+$/.test(url.pathname)) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const api = await import(`..${url.pathname}.js`);
      const answer = api[req.method] ? await api[req.method](new Request(url, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined })) : new Response('', { status: 405 });
      res.writeHead(answer.status, Object.fromEntries(answer.headers));
      return res.end(Buffer.from(await answer.arrayBuffer()));
    }
    const path = normalize(url.pathname === '/' ? '/index.html' : url.pathname).replace(/^([\\/]|\.\.)+/, '');
    const file = await readFile(join('dashboard', path));
    res.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream' });
    res.end(file);
  } catch (e) {
    res.writeHead(e.code === 'ENOENT' ? 404 : 500);
    res.end(e.code === 'ENOENT' ? 'Not found' : 'Error');
    if (e.code !== 'ENOENT') console.error(e);
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Open http://localhost:${PORT}`));
