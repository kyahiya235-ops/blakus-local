// All moving things of the website are here and in the last part of style.css.
// People who switch off animations in their computer settings see a calm page.
const $ = (q, from = document) => from.querySelector(q);
const calm = () => document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;

// Changes the page smoothly. The browser makes a picture before and after, and moves everything with the same
// "view-transition-name" from the old place to the new one. So a task card flies to its new column.
export function smooth(change, newPage = false) {
  if (calm() || !document.startViewTransition || $('#box').open) return change();
  document.documentElement.classList.toggle('turn', newPage); // only a new page slides in, a live update does not
  document.startViewTransition(change).ready.catch(() => {}); // a newer change came first: that is fine
}

// Stars and snow for the evening street. The place comes from the number i, so it looks random but is always the same.
export const sky = () => `<div class="sky" aria-hidden="true">${Array.from({ length: 18 }, (_, i) => `<i class="star" style="left:${(i * 37) % 100}%;top:${(i * 23) % 60}%;--d:${(i % 7) * -0.6}s"></i>`).join('')}${Array.from({ length: 22 }, (_, i) => `<i class="snow" style="left:${(i * 41 + 3) % 100}%;--size:${2 + (i % 3)}px;--t:${8 + (i % 5) * 2}s;--d:${-i * 1.7}s"></i>`).join('')}</div>`;

// Numbers count to the real value. After 0.8 seconds the exact number is always there.
export const readNumbers = () => new Map([...document.querySelectorAll('.numbers div')].map((d) => [$('dt', d).firstChild.textContent, Number($('dd', d).textContent)]));
export function countNumbers(old, first) {
  if (calm()) return;
  for (const box of document.querySelectorAll('.numbers div')) {
    const dd = $('dd', box), to = Number(dd.textContent), from = first ? 0 : old.get($('dt', box).firstChild.textContent) ?? to;
    if (from === to) continue;
    if (!first) box.classList.add('changed'); // a yellow light: this number is new
    const begin = performance.now();
    const step = (now) => {
      const part = Math.min(1, Math.max(0, now - begin) / 800);
      dd.textContent = Math.round(from + (to - from) * (1 - (1 - part) ** 3));
      if (part < 1 && dd.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { dd.textContent = to; }, 850);
  }
}

// Graphs start to grow when they come into view.
const eyes = new IntersectionObserver((list) => { for (const x of list) if (x.isIntersecting) { x.target.classList.add('seen'); eyes.unobserve(x.target); } }, { rootMargin: '0px 0px -60px' });
export function watchCards() {
  eyes.disconnect();
  for (const card of document.querySelectorAll('#page .card, #page .column')) eyes.observe(card);
}

// Paper rain when an employee has really finished a task.
export function party() {
  if (calm()) return;
  const box = document.createElement('div');
  box.className = 'party';
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = Array.from({ length: 40 }, (_, i) => `<i style="left:${(i * 29) % 100}%;--d:${(i % 8) * 0.09}s;--turn:${300 + (i % 5) * 140}deg;--side:${((i % 9) - 4) * 22}px"></i>`).join('');
  document.body.append(box);
  setTimeout(() => box.remove(), 4000);
}

// The small text beside the mouse, for everything with data-tip.
const tip = (e) => {
  const b = e.target.closest?.('[data-tip]'), box = $('#tip');
  box.hidden = !b;
  if (!b) return;
  box.textContent = b.dataset.tip;
  const r = b.getBoundingClientRect(), half = box.offsetWidth / 2;
  box.style.left = Math.min(innerWidth - half - 8, Math.max(half + 8, r.left + r.width / 2)) + 'px';
  box.style.top = Math.max(8, r.top - box.offsetHeight - 6) + 'px';
};
document.addEventListener('pointerover', tip);
document.addEventListener('focusin', tip);
addEventListener('scroll', () => { $('#tip').hidden = true; }, { passive: true });

// 3D: things with class "tilt" turn a little to the mouse. The CSS uses --x and --y (from -1 to 1).
document.addEventListener('pointermove', (e) => {
  const now = e.pointerType === 'mouse' ? e.target.closest?.('.tilt') : null;
  for (const t of document.querySelectorAll('.tilt[style*="--x"]')) if (t !== now) { t.style.removeProperty('--x'); t.style.removeProperty('--y'); }
  if (!now) return;
  const r = now.getBoundingClientRect();
  now.style.setProperty('--x', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(2));
  now.style.setProperty('--y', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(2));
});
