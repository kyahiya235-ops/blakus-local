// Turns text from the Sheet into safe HTML. Everything is escaped first.
export const safe = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const words = (s) => safe(s)
  .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
  .replace(/(^|[\s(])(https:\/\/[^\s<)]+[^\s<).,])/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>')
  .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');

export function toHtml(markdown) {
  let html = '';
  let list = '';
  let table = [];
  const close = () => {
    if (list) html += `</${list}>`;
    if (table.length) {
      const [head, , ...rows] = table.map((r) => r.slice(1, -1).split(' | ').map((c) => words(c.trim())));
      html += `<div class="wide" tabindex="0" role="region" aria-label="Table"><table><thead><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    list = '';
    table = [];
  };
  for (const line of String(markdown ?? '').split('\n')) {
    let m;
    if (/^\|.*\|$/.test(line)) { if (list) close(); table.push(line); continue; }
    if ((m = line.match(/^(-|\d+\.) (.*)/))) {
      const kind = m[1] === '-' ? 'ul' : 'ol';
      if (list !== kind) { close(); html += `<${kind}>`; list = kind; }
      html += `<li>${words(m[2])}</li>`;
      continue;
    }
    close();
    if ((m = line.match(/^(#{1,3}) (.*)/))) html += `<h${m[1].length + 1}>${words(m[2])}</h${m[1].length + 1}>`;
    else if (line.trim()) html += `<p>${words(line)}</p>`;
  }
  close();
  return html;
}

// One CSV file. A cell that starts like a formula gets a ' in front, so Excel does not run it.
export function toCsv(rows) {
  const cell = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
}
