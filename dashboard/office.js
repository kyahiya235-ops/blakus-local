// The live 3D office on the Home page. One person per employee.
// They do only what the tasks in the Google Sheet say. three.js draws the picture.
import * as T from './three.js';

const LOOKS = { // the place in the room, the face, and the thing on the desk
  'project-manager': { x: -4.7, z: 1.15, thing: 'list', skin: '#e8b990', hair: '#5b3420', cut: 'bun', legs: '#22302c' },
  'opening-scout': { x: -3.4, z: -2.5, thing: 'globe', skin: '#d79c6e', hair: '#231a16', cut: 'short', legs: '#33415c' },
  'presence-checker': { x: -0.6, z: -2.5, thing: 'glass', skin: '#f0c8a4', hair: '#c98a3c', cut: 'long', legs: '#22302c' },
  'calendar-planner': { x: 2.2, z: -2.5, thing: 'calendar', skin: '#c58a5c', hair: '#3a2a20', cut: 'beard', legs: '#4a4033' },
  'content-writer': { x: 5, z: -2.5, thing: 'pencil', skin: '#eebf98', hair: '#8f3b22', cut: 'long', legs: '#33415c' },
  'offer-maker': { x: -0.6, z: 0.95, thing: 'letter', skin: '#8f5c3a', hair: '#17110e', cut: 'short', legs: '#22302c' },
  'quality-guard': { x: 2.2, z: 0.95, thing: 'stamp', skin: '#f2cfb0', hair: '#7b7f84', cut: 'bun', legs: '#4a4033' },
  'results-analyst': { x: 5, z: 0.95, thing: 'chart', skin: '#dba97e', hair: '#4a3222', cut: 'glasses', legs: '#33415c' },
};
const BOSS_DESK = 'project-manager';
const FLOOR = -0.35; // the free way between the two rows of desks
const SHOW = 5000; // every task is shown for at least 5 seconds

/* ---------- small helpers ---------- */
const paints = new Map();
const paint = (color) => { if (!paints.has(color)) paints.set(color, new T.MeshStandardMaterial({ color, roughness: 0.75 })); return paints.get(color); };
function add(parent, shape, color, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(shape, typeof color === 'string' ? paint(color) : color);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
const own = (m) => { m.userData.own = true; return m; }; // this part moves alone, so do not join it
const box = (w, h, d, r = 0.02) => new T.RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
const ball = (r) => new T.SphereGeometry(r, 20, 14);
const tube = (r, h, r2 = r) => new T.CylinderGeometry(r, r2, h, r > 1 ? 72 : 20);
const group = (parent, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; };
// Joins all parts of one group to one shape with many colours. Drawing 100 shapes is much faster than drawing 500.
const colours = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
function join(top) {
  const groups = []; top.traverse((g) => { if (g.isGroup) groups.push(g); });
  for (const g of groups) {
    const parts = g.children.filter((m) => m.isMesh && !m.userData.own && [...paints.values()].includes(m.material));
    if (!parts.length) continue;
    const shapes = parts.map((m) => {
      m.updateMatrix();
      const s = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix), n = s.attributes.position.count, c = m.material.color;
      s.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
      return s;
    });
    const one = new T.Mesh(T.mergeGeometries(shapes), colours); one.castShadow = one.receiveShadow = true;
    g.remove(...parts); g.add(one);
  }
}
// A flat picture with text. Call .draw(...) to write it again.
function sign(room, w, h, x, y, z, paintIt) {
  const c = document.createElement('canvas'); c.width = w * 220; c.height = h * 220;
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  const m = own(add(room, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, transparent: true }), x, y, z)); m.castShadow = false;
  m.draw = (...words) => { const p = c.getContext('2d'); p.clearRect(0, 0, c.width, c.height); paintIt(p, c.width, c.height, ...words); map.needsUpdate = true; };
  return m;
}
const font = (size, weight = 700) => `${weight} ${size}px "Segoe UI", system-ui, Roboto, sans-serif`;

/* ---------- a person ---------- */
// An arm or a leg: two parts with a joint. Turn "top" to move the shoulder or hip, "low" for the elbow or knee.
function limb(parent, x, y, long, thick, color, color2) {
  const top = group(parent, x, y), low = group(top, 0, -long);
  add(top, new T.CapsuleGeometry(thick, long, 4, 12), color, 0, -long / 2);
  add(low, new T.CapsuleGeometry(thick * 0.88, long * 0.9, 4, 12), color2, 0, -long * 0.45);
  return { top, low };
}
function makePerson(room, id, look, color, i) {
  const root = group(room, look.x, 0, look.z), hips = group(root, 0, 0.52), chest = group(hips);
  add(chest, new T.CapsuleGeometry(0.17, 0.26, 6, 20), color, 0, 0.27).scale.set(1.12, 1, 0.78);
  add(hips, new T.CapsuleGeometry(0.14, 0.06, 4, 16), look.legs, 0, 0.04).scale.set(1.15, 1, 0.9);
  add(chest, tube(0.055, 0.12), look.skin, 0, 0.56);
  const head = group(chest, 0, 0.76);
  add(head, ball(0.165), look.skin).scale.set(0.94, 1.08, 0.98);
  add(head, ball(0.026), look.skin, 0, -0.02, 0.165);
  const eyes = group(head, 0, 0.025, 0.15); for (const x of [-0.06, 0.06]) add(eyes, ball(0.021), '#1c1a19', x);
  for (const x of [-0.06, 0.06]) add(head, box(0.055, 0.012, 0.015, 0.005), look.hair, x, 0.07, 0.153);
  for (const x of [-0.155, 0.155]) add(head, ball(0.032), look.skin, x);
  add(head, box(0.055, 0.012, 0.012, 0.005), '#9c4a3c', 0, -0.082, 0.146);
  add(head, new T.SphereGeometry(0.18, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), look.hair, 0, 0.03, -0.018).rotation.x = -0.32;
  if (look.cut === 'long') add(head, new T.CapsuleGeometry(0.125, 0.16, 4, 16), look.hair, 0, -0.1, -0.09).scale.set(1.25, 1, 0.62);
  if (look.cut === 'bun') add(head, ball(0.075), look.hair, 0, 0.17, -0.12);
  if (look.cut === 'beard') add(head, new T.SphereGeometry(0.15, 20, 12, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), look.hair, 0, -0.022, 0.03);
  if (look.cut === 'glasses') for (const x of [-0.06, 0.06]) add(head, new T.TorusGeometry(0.042, 0.007, 8, 20), '#22302c', x, 0.025, 0.166);
  const arm = (side) => { const a = limb(chest, side * 0.225, 0.46, 0.25, 0.052, color, look.skin); a.hand = group(a.low, 0, -0.27); add(a.hand, ball(0.056), look.skin); return a; };
  const leg = (side) => { const l = limb(hips, side * 0.09, 0, 0.41, 0.072, look.legs, look.legs); add(l.low, box(0.11, 0.08, 0.24, 0.035), '#1a1f1e', 0, -0.43, 0.05); return l; };
  const p = { ...look, id, i, seat: [look.x, look.z], root, hips, chest, head, eyes, left: arm(1), right: arm(-1), legL: leg(1), legR: leg(-1), state: 'rest', queue: [], cur: null, cheer: 0, path: [], sits: true };
  p.cup = group(p.right.hand, 0, -0.03, 0.08); add(p.cup, tube(0.045, 0.1, 0.038), '#fff');
  p.help = group(root, 0, 1.78); add(p.help, new T.CapsuleGeometry(0.05, 0.17, 4, 12), '#d92d20', 0, 0.14); add(p.help, ball(0.055), '#d92d20', 0, -0.06); // the red "!"
  return p;
}

/* ---------- the room ---------- */
function makeRoom(scene, words) {
  const room = group(scene), o = { room };
  add(room, box(14.6, 0.2, 7.9, 0.08), '#dcbc92', 0, -0.1, -0.5);
  for (let i = -6; i <= 6; i++) add(room, box(0.015, 0.005, 7.8, 0.001), '#c6a478', i * 1.12, 0.002, -0.5);
  add(room, box(14.6, 3.4, 0.16), '#f4f1e9', 0, 1.6, -4.4); add(room, box(0.16, 3.4, 7.9), '#ebe7dc', -7.22, 1.6, -0.5);
  add(room, box(14.4, 0.5, 0.04), '#0b6150', 0, 0.25, -4.3); add(room, box(0.04, 0.5, 7.7), '#0b6150', -7.12, 0.25, -0.5);
  // the manager sits on a round carpet
  add(room, tube(1.75, 0.012), '#cfe3dc', -4.7, 0.008, 1.5); add(room, tube(1.5, 0.014), '#e2efea', -4.7, 0.01, 1.5);
  // the big window. Its colour is the sky of the real time.
  o.sky = new T.MeshBasicMaterial({ color: '#bfe3f2' });
  own(add(room, box(0.05, 1.9, 4.2), o.sky, -7.12, 1.85, -0.2)).castShadow = false;
  for (const z of [-2.35, -0.9, 0.5, 1.95]) add(room, box(0.1, 2.05, 0.08), '#fff', -7.1, 1.85, z);
  for (const y of [0.86, 1.85, 2.84]) add(room, box(0.1, 0.08, 4.36), '#fff', -7.1, y, -0.2);
  // the coffee corner
  add(room, box(1.7, 0.85, 0.5), '#0d5445', -6.1, 0.43, -4); add(room, box(1.8, 0.06, 0.58), '#fbfaf6', -6.1, 0.88, -4);
  add(room, box(0.4, 0.5, 0.34, 0.05), '#2b3835', -6.45, 1.16, -4); add(room, box(0.28, 0.07, 0.36), '#8b9793', -6.45, 1.02, -3.9); add(room, ball(0.025), '#d92d20', -6.33, 1.32, -3.82);
  for (let i = 0; i < 3; i++) add(room, tube(0.05, 0.1, 0.042), ['#f4b63f', '#fff', '#b7432f'][i], -5.95 + i * 0.17, 0.96, -3.95);
  add(room, box(1.3, 0.05, 0.25), '#c49a66', -6.1, 1.9, -4.2); for (let i = 0; i < 4; i++) add(room, tube(0.055, 0.13), ['#c4552d', '#1d8a72', '#f4b63f', '#1b569b'][i], -6.5 + i * 0.26, 1.99, -4.2);
  // the bookshelf
  add(room, box(1.5, 2.3, 0.06), '#a87c4b', 6.35, 1.15, -4.26);
  for (const x of [5.6, 7.1]) add(room, box(0.06, 2.3, 0.36), '#b98a55', x, 1.15, -4.12);
  for (let s = 0; s < 5; s++) { add(room, box(1.5, 0.05, 0.36), '#b98a55', 6.35, 0.06 + s * 0.56, -4.12); if (s < 4) for (let i = 0; i < 9; i++) if ((i * 7 + s * 5) % 6) add(room, box(0.1, 0.3 + ((i * 3 + s) % 4) * 0.035, 0.22, 0.01), ['#0b6150', '#f4b63f', '#c4552d', '#1b569b', '#7a4fa8', '#e9e4d6'][(i * 5 + s * 3) % 6], 5.76 + i * 0.145, 0.25 + s * 0.56 + ((i * 3 + s) % 4) * 0.017, -4.1); }
  // plants
  for (const [x, z, size] of [[-6.6, 2.8, 1.15], [6.7, 2.7, 1], [4.9, -4, 0.85]]) {
    add(room, tube(0.2 * size, 0.36 * size, 0.15 * size), '#c4552d', x, 0.18 * size, z);
    for (let i = 0; i < 9; i++) { const l = add(room, new T.CapsuleGeometry(0.07 * size, 0.5 * size, 3, 8), i % 2 ? '#1d8a72' : '#2f9d63', x + Math.sin(i * 2.4) * 0.15 * size, (0.68 + (i % 3) * 0.1) * size, z + Math.cos(i * 2.4) * 0.15 * size); l.rotation.set(Math.cos(i * 2.4) * 0.5, 0, -Math.sin(i * 2.4) * 0.5); l.scale.z = 0.4; }
  }
  // the name of the agency
  sign(room, 4.4, 0.7, 0.6, 2.8, -4.3, (p, w, h) => { p.fillStyle = '#0b6150'; p.font = font(h * 0.72, 800); p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillText(words, w / 2, h / 2, w); }).draw();
  // the board with the numbers of today
  add(room, box(2.7, 1.2, 0.06), '#c49a66', -3.2, 2.4, -4.3);
  o.board = sign(room, 2.56, 1.06, -3.2, 2.4, -4.26, (p, w, h, n) => {
    p.fillStyle = '#17352d'; p.fillRect(0, 0, w, h); p.textAlign = 'center'; p.fillStyle = '#dff3ec'; p.font = font(h * 0.17); p.fillText('Today', w / 2, h * 0.22);
    [['done', n.done, '#7fe0c3'], ['open', n.open, '#ffd479'], ['blocked', n.blocked, '#ff9d92']].forEach(([word, value, color], i) => { const x = (w / 6) * (i * 2 + 1); p.fillStyle = color; p.font = font(h * 0.38); p.fillText(value, x, h * 0.66); p.font = font(h * 0.14, 600); p.fillText(word, x, h * 0.87); });
  });
  // the clock
  const clock = group(room, 3.7, 2.75, -4.28);
  add(clock, tube(0.36, 0.06), '#17221f').rotation.x = Math.PI / 2; add(clock, tube(0.32, 0.07), '#fff').rotation.x = Math.PI / 2;
  for (let i = 0; i < 12; i++) add(clock, box(0.02, i % 3 ? 0.04 : 0.07, 0.01, 0.002), '#17221f', Math.sin((i * Math.PI) / 6) * 0.27, Math.cos((i * Math.PI) / 6) * 0.27, 0.04);
  const hand = (long, thick, color) => { const g = group(clock, 0, 0, 0.05); add(g, box(thick, long, 0.012, 0.004), color, 0, long / 2 - 0.03); return g; };
  o.hands = [hand(0.19, 0.03, '#17221f'), hand(0.28, 0.022, '#17221f'), hand(0.28, 0.01, '#d92d20')];
  o.lamps = new T.MeshStandardMaterial({ color: '#ffe3a6', emissive: '#ffb52e', emissiveIntensity: 0 });
  for (const x of [-4.7, 0.8, 4.2]) { add(room, tube(0.01, 0.6), '#17221f', x, 3.5, -0.3); own(add(room, tube(0.07, 0.2, 0.24), o.lamps, x, 3.15, -0.3)).castShadow = false; }
  return o;
}
// A desk with a chair, a laptop and one thing that shows the job. The thing moves only while the person works.
function makeDesk(room, p, color) {
  const big = p.id === BOSS_DESK, w = big ? 2.2 : 1.55, x = p.x, z = p.z + 0.62;
  add(room, box(w, 0.06, big ? 0.95 : 0.8), big ? '#c08a52' : '#fbfaf6', x, 0.74, z); for (const a of [-1, 1]) add(room, box(0.06, 0.72, 0.68), '#0d5445', x + a * (w / 2 - 0.09), 0.36, z);
  add(room, box(w - 0.2, 0.09, 0.02), color, x, 0.67, z + (big ? 0.47 : 0.39));
  add(room, box(0.5, 0.07, 0.48, 0.03), '#2b3835', x, 0.42, p.z); add(room, box(0.48, 0.52, 0.06, 0.03), '#2b3835', x, 0.78, p.z - 0.27); add(room, tube(0.04, 0.4), '#8b9793', x, 0.2, p.z); add(room, tube(0.24, 0.04), '#8b9793', x, 0.03, p.z);
  add(room, box(0.46, 0.02, 0.3), '#aab6b2', x, 0.78, z - 0.02); add(room, box(0.46, 0.28, 0.015), '#aab6b2', x, 0.9, z + 0.17).rotation.x = 0.35;
  add(room, ball(0.025), color, x, 0.9, z + 0.185);
  p.screen = new T.MeshBasicMaterial({ color: '#2d3d38' }); const s = own(add(room, box(0.42, 0.24, 0.005), p.screen, x, 0.9, z + 0.158)); s.rotation.x = 0.35; s.castShadow = false;
  p.mug = group(room, x + 0.38, 0.82, z - 0.1); add(p.mug, tube(0.045, 0.1, 0.038), '#fff');
  const g = group(room, x - (big ? 0.72 : 0.52), 0.77, z + 0.08), part = (y = 0) => group(g, 0, y);
  p.act = THINGS[p.thing](g, part);
}
// Every thing gives back a function: s = seconds of work. It is called only while the person works.
const THINGS = {
  globe(g, part) { add(g, tube(0.1, 0.03), '#17221f', 0, 0.015); add(g, tube(0.012, 0.12), '#17221f', 0, 0.07); const a = part(0.28); add(a, ball(0.17), '#2f7fc1'); for (const [x, y, z, r] of [[0.1, 0.06, 0.09, 0.09], [-0.09, -0.02, 0.1, 0.08], [0, 0.03, -0.13, 0.1], [-0.11, 0.08, -0.05, 0.07], [0.12, -0.07, -0.04, 0.07]]) add(a, ball(r), '#3aa56b', x, y, z); a.rotation.z = 0.3; return (s) => { a.rotation.y = s * 1.6; }; },
  glass(g, part) { add(g, box(0.34, 0.012, 0.4, 0.003), '#fff', 0, 0.006); for (let i = 0; i < 4; i++) add(g, box(0.24, 0.004, 0.02, 0.001), '#8b9793', 0, 0.014, -0.12 + i * 0.08); const a = part(0.13); add(a, new T.TorusGeometry(0.11, 0.018, 10, 28), '#17221f'); add(a, tube(0.02, 0.18), '#c4552d', 0.13, -0.02, 0.0).rotation.z = 1.4; a.rotation.x = 0.7; return (s) => { a.position.set(Math.sin(s * 1.7) * 0.09, 0.15, Math.cos(s * 2.3) * 0.1); }; },
  calendar(g, part) { add(g, box(0.34, 0.32, 0.05), '#fff', 0, 0.17).rotation.x = -0.2; add(g, box(0.34, 0.07, 0.06), '#d92d20', 0, 0.32, -0.03).rotation.x = -0.2; const a = part(0.29); add(a, box(0.31, 0.25, 0.008, 0.002), '#ffe9b0', 0, -0.13, 0.045); return (s) => { const x = (s * 0.7) % 1; a.rotation.x = -0.2 - (x < 0.6 ? (x / 0.6) * 2.9 : 0); }; },
  pencil(g, part) { add(g, box(0.34, 0.012, 0.4, 0.003), '#fff', 0, 0.006); const a = part(); add(a, tube(0.028, 0.26), '#f4b63f', 0, 0.2); add(a, tube(0.028, 0.06, 0.004), '#e8c9a0', 0, 0.04); add(a, tube(0.029, 0.04), '#e07a8b', 0, 0.35); a.rotation.z = -0.35; return (s) => { a.position.set(((s * 0.5) % 1) * 0.2 - 0.12, Math.abs(Math.sin(s * 9)) * 0.012, Math.sin(s * 9) * 0.03); }; },
  letter(g, part) { const a = part(0.06); add(a, box(0.28, 0.24, 0.01, 0.003), '#fff', 0, 0.1); for (let i = 0; i < 3; i++) add(a, box(0.18, 0.015, 0.012, 0.002), '#8b9793', 0, 0.17 - i * 0.05, 0.004); add(g, box(0.36, 0.22, 0.03, 0.01), '#e6b562', 0, 0.12, 0.03); add(g, box(0.36, 0.22, 0.012, 0.005), '#d49e45', 0, 0.12, -0.025); return (s) => { a.position.y = 0.06 + (Math.sin(s * 2.2) + 1) * 0.08; }; },
  stamp(g, part) { add(g, box(0.34, 0.012, 0.4, 0.003), '#fff', 0, 0.006); add(g, tube(0.08, 0.004), '#1d8a72', 0, 0.014); const a = part(0.03); add(a, tube(0.085, 0.05), '#7a4a26', 0, 0.02); add(a, tube(0.03, 0.12), '#7a4a26', 0, 0.1); add(a, ball(0.05), '#7a4a26', 0, 0.18); return (s) => { a.position.y = 0.03 + Math.max(0, Math.sin(s * 3.4)) * 0.2; }; },
  chart(g, part) { add(g, box(0.44, 0.02, 0.18), '#17221f', 0, 0.01); const bars = [0.14, 0.22, 0.18, 0.32].map((h, i) => { const a = part(0.02); a.position.x = -0.15 + i * 0.1; add(a, box(0.075, h, 0.09, 0.008), ['#1d8a72', '#f4b63f', '#2f7fc1', '#b03a7a'][i], 0, h / 2); return a; }); return (s) => bars.forEach((a, i) => { a.scale.y = Math.max(0.08, Math.min(1, ((s * 0.9) % 4.5) - i * 0.6)); }); },
  list(g, part) { const b = part(); add(b, box(0.36, 0.46, 0.025), '#17221f', 0, 0.23); add(b, box(0.31, 0.38, 0.03), '#fff', 0, 0.22); b.rotation.x = -0.3; const ticks = [0, 1, 2, 3].map((i) => { add(b, box(0.16, 0.02, 0.035, 0.003), '#8b9793', 0.05, 0.35 - i * 0.085); const a = group(b, -0.1, 0.35 - i * 0.085, 0.018); add(a, box(0.05, 0.05, 0.01, 0.004), '#1d8a72'); return a; }); return (s) => ticks.forEach((a, i) => a.scale.setScalar(Math.max(0.05, Math.min(1, ((s * 1.2) % 6) - i)))); },
};

/* ---------- moving ---------- */
// "to" turns a joint softly to its new angle, so nobody jumps. x < 0 lifts an arm to the front.
let soft = 1;
const to = (part, x, z = 0, y = 0) => { const r = part.rotation; r.x += (x - r.x) * soft; r.z += (z - r.z) * soft; r.y += (y - r.y) * soft; };
const arm = (a, top, low, z = 0) => { to(a.top, top, z); to(a.low, low); };
const wave = (t, speed, size = 1) => Math.sin(t * speed) * size;
const turn = (p, angle) => { let d = (angle - p.root.rotation.y) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; p.root.rotation.y += d * soft; };

const POSES = {
  work(p, t) { arm(p.left, -0.45 + wave(t, 19, 0.06), -1.2 + wave(t, 23, 0.11), -0.12); arm(p.right, -0.45 + wave(t, 17, 0.06), -1.2 - wave(t, 25, 0.11), 0.12); to(p.head, 0.2 + wave(t, 1.3, 0.05), 0, wave(t, 0.7, 0.14)); to(p.chest, 0.05); },
  queued(p, t) { arm(p.left, -0.5, -1.1, -0.1); arm(p.right, -0.7 + wave(t, 3, 0.1), -1, 0.1); to(p.head, 0.05); to(p.chest, 0.04); }, // opens the laptop
  blocked(p, t) { arm(p.left, -0.5, -1.2, -0.1); arm(p.right, -1.75, -2.05 + wave(t, 5, 0.08), 0.35); to(p.head, 0.14, 0.16, wave(t, 1, 0.2)); to(p.chest, 0.05); },
  done(p, t) { arm(p.left, -2.75, -0.35 + wave(t, 9, 0.2), 0.25); arm(p.right, -2.75, -0.35 - wave(t, 9, 0.2), -0.25); to(p.head, -0.15, wave(t, 9, 0.08)); to(p.chest, 0); },
  coffee(p, t) { const sip = Math.max(0, Math.sin(t * 0.9 + p.i)) ** 3; arm(p.left, -0.45, -1.05, -0.1); arm(p.right, -0.5 - sip * 0.75, -1.35 - sip * 0.75, 0.1 - sip * 0.15); to(p.head, sip * -0.12, 0, wave(t, 0.4, 0.3) * (1 - sip)); to(p.chest, -0.06); },
  stretch(p, t) { arm(p.left, -2.9 + wave(t, 1.2, 0.12), -0.25, 0.35); arm(p.right, -2.9 + wave(t, 1.2, 0.12), -0.25, -0.35); to(p.head, -0.22, wave(t, 0.8, 0.12)); to(p.chest, -0.12, wave(t, 0.8, 0.07)); },
  look(p, t) { arm(p.left, -0.4, -1, -0.1); arm(p.right, -0.4, -1, 0.1); to(p.head, wave(t, 0.5, 0.06), 0, wave(t, 0.8, 0.75)); to(p.chest, -0.02, 0, wave(t, 0.8, 0.12)); },
  hello(p, t) { arm(p.left, -0.4, -1, -0.1); arm(p.right, -2.3, -0.55, -0.45 + wave(t, 9, 0.28)); to(p.head, -0.12, 0.06, office.angle - p.root.rotation.y); to(p.chest, -0.03); }, // the mouse is on this person
  beside(p, t) { arm(p.left, 0.05, -0.25, 0.1); arm(p.right, -0.75 + wave(t, 2.2, 0.12), -1, 0.15); to(p.head, 0.22 + wave(t, 1.8, 0.07)); to(p.chest, 0.05); }, // the manager looks and nods
};
const REST = ['coffee', 'look', 'stretch', 'look', 'coffee', 'look'];

// The manager walks through the free way between the desks and stands beside a desk, never in front of it.
const besideDesk = (p) => [p.x + 1.38, p.z + 0.25];
function route(p, [x, z]) {
  const { x: a, z: b } = p.root.position, path = [];
  if (p.sits) path.push([p.seat[0] + 1.42, b]); // step out from behind the own desk
  const from = path.at(-1) || [a, b];
  if (Math.abs(from[0] - x) > 0.05) path.push([from[0], FLOOR], [p.seat[0] === x ? x + 1.42 : x, FLOOR]);
  if (p.seat[0] === x) path.push([x + 1.42, z]);
  return [...path, [x, z]];
}
function walk(p, t, dt) {
  const [x, z] = p.path[0], dx = x - p.root.position.x, dz = z - p.root.position.z, far = Math.hypot(dx, dz), step = Math.min(far, dt * 1.7);
  p.sits = false;
  if (far < 0.04) { p.path.shift(); return; }
  p.root.position.x += (dx / far) * step; p.root.position.z += (dz / far) * step;
  turn(p, Math.atan2(dx, dz));
  const s = wave(t, 8.5), c = Math.cos(t * 8.5);
  to(p.legL.top, -s * 0.55); to(p.legL.low, 0.1 + Math.max(0, -c) * 0.6); to(p.legR.top, s * 0.55); to(p.legR.low, 0.1 + Math.max(0, c) * 0.6);
  arm(p.left, s * 0.45, -0.3, 0.05); arm(p.right, -s * 0.45, -0.3, -0.05); to(p.head, 0.05); to(p.chest, 0.05);
}
function manager(p, t, dt, now) {
  const busy = p.state === 'rest' ? Object.values(office.people).filter((q) => q !== p && q.state === 'work') : [];
  if (busy.length && (!busy.includes(p.visit) || now > p.until)) { p.visit = busy[(busy.indexOf(p.visit) + 1) % busy.length]; p.until = now + 9000; p.goal = besideDesk(p.visit); p.path = route(p, p.goal); }
  if (!busy.length && p.goal !== p.seat) { p.visit = null; p.goal = p.seat; if (!p.sits) p.path = route(p, p.seat); }
  if (p.path.length) { walk(p, t, dt); return true; }
  if (p.visit) { turn(p, Math.atan2(p.visit.x - p.root.position.x, p.visit.z - p.root.position.z)); stand(p); POSES.beside(p, t); return true; }
  p.sits = true; turn(p, 0);
  return false;
}
const stand = (p) => { for (const l of [p.legL, p.legR]) { to(l.top, 0); to(l.low, 0); } };

function move(p, t, dt, now) {
  const walks = p.id === BOSS_DESK && manager(p, t, dt, now);
  p.hips.position.y += ((p.sits ? 0.52 : 0.9) - p.hips.position.y) * soft;
  if (p.sits) for (const l of [p.legL, p.legR]) { to(l.top, -1.5); to(l.low, 1.45); }
  const rest = REST[Math.floor(t / 6 + p.i * 1.7) % REST.length], pose = p.state === 'rest' ? (office.hover === p.id ? 'hello' : rest) : p.state;
  if (!walks) POSES[pose](p, t);
  p.chest.scale.setScalar(1 + wave(t, 1.6 + p.i * 0.1, 0.006)); // breathing
  p.eyes.scale.y = (t + p.i * 1.7) % 3.7 < 0.13 ? 0.1 : 1; // blinking
  p.cup.visible = !walks && pose === 'coffee'; p.mug.visible = !p.cup.visible;
  p.help.visible = p.state === 'blocked'; p.help.position.y = 1.72 + Math.abs(wave(t, 3, 0.07));
  p.screen.color.set(p.state === 'work' ? (wave(t, 3) > -0.9 ? '#d8fff3' : '#9fe8d3') : p.state === 'queued' ? '#7fb8a8' : '#2d3d38');
  if (p.state === 'work') p.act(p.worked = (p.worked || 0) + dt);
}

// A letter flies from the person to the desk of the manager.
function sendLetter(p) {
  if (p.id === BOSS_DESK) return;
  const g = group(office.room); own(add(g, box(0.34, 0.22, 0.02, 0.005), '#fff')); own(add(g, box(0.05, 0.05, 0.03, 0.02), '#d92d20', 0, 0.01, 0.01));
  office.letters.push({ g, from: [p.x, 1.6, p.z + 0.3], part: 0 });
}
function flyLetters(dt) {
  const [x, z] = office.people[BOSS_DESK].seat;
  office.letters = office.letters.filter((l) => {
    l.part += dt / 2.2;
    if (l.part >= 1) { office.room.remove(l.g); return false; }
    const s = l.part * l.part * (3 - 2 * l.part), end = [x + 0.75, 0.85, z + 0.55];
    l.g.position.set(...l.from.map((a, i) => a + (end[i] - a) * s + (i === 1 ? Math.sin(l.part * Math.PI) * 1.3 : 0)));
    l.g.rotation.set(-0.4, l.part * 6, 0.2);
    return true;
  });
}

/* ---------- soft office sounds, off at the start ---------- */
let sound = null;
export function toggleSound() {
  if (sound) { sound.close(); sound = null; return false; }
  sound = new AudioContext();
  const noise = sound.createBuffer(1, sound.sampleRate, sound.sampleRate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  sound.noise = noise; hiss(200, 0.012, 0); // the quiet air of a room
  return true;
}
function hiss(tone, loud, long) { // noise through a filter: one key of a keyboard, or the air
  const s = sound.createBufferSource(), f = sound.createBiquadFilter(), g = sound.createGain();
  s.buffer = sound.noise; s.loop = !long; f.type = long ? 'bandpass' : 'lowpass'; f.frequency.value = tone; g.gain.value = loud;
  if (long) g.gain.exponentialRampToValueAtTime(0.0001, sound.currentTime + long);
  s.connect(f).connect(g).connect(sound.destination); s.start(0, Math.random() * 0.5); if (long) s.stop(sound.currentTime + long);
}

/* ---------- time ---------- */
// The Sheet writes the time of Riga: 2026-12-22 21:03:00
const ms = (stamp) => Date.parse(stamp.replace(' ', 'T') + 'Z');
const clockNow = () => office.time + (office.ok ? performance.now() - office.got : 0);
const text = (time) => new Date(time).toISOString().slice(11, 19);
const long = (time) => { const s = Math.max(0, Math.round(time / 1000)); return s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`; };
// How high is the sun in Riga now? Minus = under the horizon. (Riga: 57 degrees north. Noon is about 12:24, in summer time 13:24.)
function sunHeight(time) {
  const d = new Date(time), month = d.getUTCMonth(), day = month * 30.4 + d.getUTCDate(), noon = month > 2 && month < 9 ? 13.4 : 12.4, r = Math.PI / 180;
  const tilt = -23.4 * Math.cos(((day + 10) / 365) * 2 * Math.PI) * r, turned = (d.getUTCHours() + d.getUTCMinutes() / 60 - noon) * 15 * r;
  return Math.asin(Math.sin(57 * r) * Math.sin(tilt) + Math.cos(57 * r) * Math.cos(tilt) * Math.cos(turned)) / r;
}
const SKY = [[-12, '#0c2036'], [-4, '#35507a'], [1, '#f2a773'], [7, '#a9d5ee'], [20, '#c3e8f8']].map(([h, c]) => [h, new T.Color(c)]);
function light(time) {
  const h = sunHeight(time), i = Math.max(1, SKY.findIndex(([a]) => a > h)) || 1, [a, c] = h > 20 ? SKY[4] : SKY[i - 1], [b, e] = h > 20 ? SKY[4] : SKY[i];
  office.sky.color.copy(c).lerp(e, b === a ? 0 : Math.max(0, Math.min(1, (h - a) / (b - a))));
  const day = Math.max(0, Math.min(1, (h + 5) / 12)); // 0 = night, 1 = day
  office.day.intensity = 1.5 + day * 0.2; office.sun.intensity = 0.8 + day * 1.5; office.sun.color.set(day < 0.6 ? '#ffdcb0' : '#fff3dc');
  for (const l of office.warm) l.intensity = (1 - day) * 16;
  office.lamps.emissiveIntensity = (1 - day) * 1.6;
  const s = new Date(time), sec = s.getUTCSeconds(), min = s.getUTCMinutes() + sec / 60, hour = (s.getUTCHours() % 12) + min / 60;
  [hour / 12, min / 60, sec / 60].forEach((x, k) => { office.hands[k].rotation.z = -x * Math.PI * 2; });
}

/* ---------- the block on the page ---------- */
let office = null, film = null, seen = false, running = false;

function build(o) {
  const view = document.createElement('div'); view.className = 'office-view';
  const gl = new T.WebGLRenderer({ antialias: true, alpha: true }); // an error here means: this browser cannot show 3D
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.shadowMap.autoUpdate = false;
  gl.domElement.setAttribute('aria-hidden', 'true');
  view.innerHTML = '<div class="office-names"></div><p class="office-live"><i></i><b></b><span></span></p><button class="office-full" type="button">Full screen</button><div class="office-foot"><p class="office-text"></p><div class="office-bar" hidden><i></i></div></div>';
  view.prepend(gl.domElement);
  const scene = new T.Scene(), parts = makeRoom(scene, o.agency), people = {};
  o.team.forEach((e, i) => { const p = people[e.id] = makePerson(parts.room, e.id, LOOKS[e.id], e.color, i); p.name = e.name; makeDesk(parts.room, p, e.color); });
  join(parts.room);
  const day = new T.HemisphereLight('#ffffff', '#c9ad88', 1.6), sun = new T.DirectionalLight('#fff3dc', 2.2);
  sun.position.set(-4, 10, 7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, far: 30 });
  const warm = [-4.2, 3].map((x) => { const l = new T.PointLight('#ffc878', 0, 11); l.position.set(x, 2.9, -0.2); scene.add(l); return l; });
  scene.add(day, sun);
  const q = (s) => view.querySelector(s);
  office = { ...parts, view, gl, scene, camera: new T.PerspectiveCamera(26, 2, 1, 80), people, day, sun, warm, letters: [], names: q('.office-names'), live: q('.office-live'), bar: q('.office-bar'), foot: q('.office-text'),
    angle: 0.3, goal: 0.3, focus: null, aim: { x: 0, z: 0, far: 20 }, t: 0, last: 0, n: 0, sharp: Math.min(devicePixelRatio, 2), slow: [], ok: true, known: null };
  office.names.innerHTML = o.team.map((e) => `<button type="button" data-id="${e.id}" style="--me:${e.color}"><b></b><small></small><time></time></button>`).join('');
  for (const b of office.names.children) { b.firstChild.textContent = people[b.dataset.id].name; b.setAttribute('aria-label', `${people[b.dataset.id].name}. Open the page of this employee.`); }
  // drag = turn the room, click = open the page of the employee
  let from = null;
  view.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) from = { x: e.clientX, y: e.clientY, angle: office.goal }; });
  addEventListener('pointermove', (e) => { if (from) { office.goal = Math.max(-0.3, Math.min(1, from.angle - (e.clientX - from.x) * 0.005)); wake(); } });
  const nearest = (e) => { const r = view.getBoundingClientRect(); return Object.values(people).map((p) => { const [x, y] = place(p, -0.35); return [Math.hypot(x - e.clientX + r.left, (y - e.clientY + r.top) * 0.6), p.id]; }).sort((a, b) => a[0] - b[0]).find(([far]) => far < 45)?.[1] || ''; };
  view.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !from) { office.hover = e.target.closest('button')?.dataset.id || nearest(e); view.style.cursor = office.hover ? 'pointer' : ''; } });
  view.addEventListener('pointerleave', () => { office.hover = ''; });
  addEventListener('pointercancel', () => { from = null; });
  addEventListener('pointerup', (e) => {
    const id = from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 6 && nearest(e);
    if (id) office.open(id);
    from = null;
  });
  office.names.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) office.open(b.dataset.id); });
  // Full screen. If the browser says no (iPhone), the office fills the whole window.
  const full = q('.office-full'), word = () => { full.textContent = isFull() ? 'Close full screen' : 'Full screen'; };
  const window_ = (on) => {
    if (on === view.classList.contains('big')) return;
    view.classList.toggle('big', on); document.documentElement.classList.toggle('office-big', on);
    if (on) document.body.append(view); else office.stage.replaceChildren(view);
    word(); document.dispatchEvent(new Event('fullscreenchange'));
  };
  full.addEventListener('click', async () => {
    if (isFull()) return closeFull();
    try { await view.requestFullscreen(); } catch { window_(true); }
  });
  office.small = () => window_(false);
  document.addEventListener('fullscreenchange', word);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && view.classList.contains('big')) closeFull(); });
  new ResizeObserver(() => { if (view.clientWidth) { size(); wake(); } }).observe(view);
  new IntersectionObserver(([x]) => { seen = x.isIntersecting; wake(); }).observe(view);
}
export const isFull = () => Boolean(document.fullscreenElement || office?.view.classList.contains('big'));
export function closeFull() { if (document.fullscreenElement) document.exitFullscreen(); else office?.small(); }
function size() {
  const w = office.view.clientWidth, h = office.view.clientHeight;
  office.gl.setPixelRatio(office.sharp); office.gl.setSize(w, h, false);
  office.camera.aspect = w / h; office.camera.updateProjectionMatrix();
}
const v = new T.Vector3();
function place(p, up) { // where is this person in the picture?
  v.setFromMatrixPosition(p.head.matrixWorld); v.y += up; v.project(office.camera);
  return [((v.x + 1) / 2) * office.view.clientWidth, ((1 - v.y) / 2) * office.view.clientHeight];
}

/* ---------- the real tasks ---------- */
function begin(p, task, end, now) { p.cur = { task, end, start: now }; p.worked = 0; if (!office.focus || now > office.focus.until - 3000) office.focus = { id: p.id, until: now + 6500 }; }
function finish(p, status) { if (status === 'Completed') { p.cheer = 2.8; sendLetter(p); if (sound) hiss(1900, 0.12, 0.25); } p.last = p.cur?.task.id; p.cur = null; }
function live(p, now, dt) {
  const mine = office.tasks.filter((x) => x.who === p.id), run = mine.find((x) => x.status === 'In Progress' && x.id !== p.last);
  if (p.cur) {
    const i = p.queue.findIndex((x) => x.id === p.cur.task.id);
    if (i >= 0) p.cur = { ...p.cur, end: p.queue[i].status, task: p.queue.splice(i, 1)[0] };
    else if (!p.cur.end && run?.id !== p.cur.task.id) p.cur = null;
  }
  if (!p.cur && p.cheer <= 0) { const late = p.queue.shift(); if (late) begin(p, late, late.status, now); else if (run) begin(p, run, '', now); }
  if (p.cur?.end && now - p.cur.start >= SHOW) finish(p, p.cur.end);
  if (p.cheer > 0) p.cheer -= dt;
  const stuck = mine.find((x) => x.status === 'Blocked' && !p.queue.includes(x));
  p.state = p.cheer > 0 ? 'done' : p.cur ? 'work' : mine.some((x) => x.status === 'Queued') ? 'queued' : stuck ? 'blocked' : 'rest';
  const c = p.cur?.task;
  p.words = p.cheer > 0 ? 'Finished' : c ? c.title : p.state === 'queued' ? 'Starting' : p.state === 'blocked' ? 'Blocked: ' + stuck.title : '';
  p.timer = c?.started ? long((c.finished ? ms(c.finished) : clockNow()) - ms(c.started)) : '';
}
function replay(p, now, dt) { // the film uses the saved start and finish times
  const s = (now - film.start) / 1000, x = film.list.find((a) => a.who === p.id && s >= a.from && s < a.to), done = film.list.find((a) => a.who === p.id && s >= a.to && s < a.to + 2.4);
  if (x && p.film !== x) { p.worked = 0; office.focus = { id: p.id, until: now + 6500 }; }
  if (done && p.film !== 'done') sendLetter(p);
  p.film = x || (done ? 'done' : null);
  p.state = x ? 'work' : done ? 'done' : 'rest'; p.words = x ? x.title : done ? 'Finished' : '';
  p.timer = x ? long(Math.min(1, (s - x.from) / (x.to - x.from)) * (ms(x.finished) - ms(x.started))) : '';
}
function play(now, dt) {
  const all = Object.values(office.people);
  if (film) { film.start ||= now; if ((now - film.start) / 1000 > film.long) { stopFilm(); } }
  for (const p of all) (film ? replay : live)(p, now, dt);
  const busy = all.filter((p) => p.state === 'work'), x = busy[Math.floor(now / 4000) % busy.length], last = office.done, happy = all.find((p) => p.state === 'done');
  const count = busy.length > 1 ? `${busy.length} are working. ` : '';
  say(!office.ok ? `No connection to the Google Sheet. This picture stands still since ${text(office.time).slice(0, 5)}.`
    : x ? `${count}${x.name}: ${x.words}` : happy ? `${happy.name} has finished.` : film ? 'The next task comes...'
    : all.some((p) => p.state === 'queued') ? 'New tasks are starting...'
    : last ? `Nobody is working now. Last finished: ${last.name}, "${last.title}", ${last.finished.slice(0, 16)}.` : 'Nobody is working now.');
  const [mark, word, time] = !office.ok ? ['lost', 'NOT CONNECTED', ''] : film ? ['film', 'REPLAY', film.day] : ['', 'LIVE', text(clockNow())];
  if (office.live.className !== 'office-live ' + mark) { office.live.className = 'office-live ' + mark; office.live.children[1].textContent = word; }
  if (office.live.lastChild.textContent !== time) office.live.lastChild.textContent = time;
  office.view.classList.toggle('still', !office.ok);
  office.bar.hidden = !film; if (film) office.bar.firstChild.style.width = ((now - film.start) / 10 / film.long) + '%';
}
function say(words) { if (office.foot.textContent !== words) office.foot.textContent = words; }

// The signs are normal buttons over the picture. If two signs cover each other, one moves up.
function signs() {
  const w = office.view.clientWidth, h = office.view.clientHeight, small = w < 560, list = [], put = (b, k, words) => { if (b.children[k].textContent !== words) { b.children[k].textContent = words; b.w = 0; } };
  for (const b of office.names.children) {
    const p = office.people[b.dataset.id];
    if (b.title !== p.words) b.title = p.words;
    put(b, 1, !small ? p.words : ['queued', 'blocked'].includes(p.state) ? p.words.split(':')[0] : ''); // short signs on a phone
    put(b, 2, p.timer);
    if (b.className !== p.state) { b.className = p.state; b.w = 0; }
    b.w ||= b.offsetWidth; b.h = b.offsetHeight;
    const [x, y] = place(p, p.state === 'blocked' ? 0.74 : 0.3);
    list.push({ b, x, y, out: x < -10 || x > w + 10 || y < 0 || y > h });
  }
  list.sort((a, b) => b.y - a.y);
  list.forEach((a, i) => {
    a.b.style.visibility = a.out ? 'hidden' : '';
    if (a.out) return;
    a.x = Math.max(a.b.w / 2 + 4, Math.min(w - a.b.w / 2 - 4, a.x));
    for (let k = 0; k < i; k++) { const c = list[k]; if (!c.out && Math.abs(a.x - c.x) < (a.b.w + c.b.w) / 2 + 3 && a.y > c.y - c.b.h - 3 && a.y - a.b.h < c.y + 3) { a.y = c.y - c.b.h - 4; k = -1; } }
    a.b.style.transform = `translate(-50%, -100%) translate(${a.x.toFixed(1)}px, ${Math.max(a.b.h + 2, a.y).toFixed(1)}px)`;
  });
}

function frame(now) {
  const o = office, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, still = calm || !o.ok;
  if (!o.view.isConnected || !seen || document.hidden) { running = false; return; }
  const past = now - o.last, dt = Math.min(0.05, Math.max(0, past / 1000)), all = Object.values(o.people);
  o.last = now; o.n++; if (!still) o.t += dt;
  soft = calm ? 1 : 1 - Math.exp(-dt * 9);
  play(now, calm ? Math.min(1, past / 1000) : dt);
  if (o.ok) for (const p of all) move(p, calm ? 1 : o.t, calm ? 0.7 : dt, now);
  if (calm) for (const l of o.letters.splice(0)) o.room.remove(l.g); else if (o.ok) flyLetters(dt);
  if (sound && o.ok && all.some((p) => p.state === 'work') && Math.random() < dt * 9) hiss(2400 + Math.random() * 1500, 0.05, 0.05);
  light(clockNow());
  // the camera shows the whole room. It goes closer when somebody starts to work. On a phone it is always closer.
  const phone = o.camera.aspect < 1.3, look = o.focus && now < o.focus.until ? o.people[o.focus.id] : phone ? all.find((p) => p.state === 'work') : null, spot = look?.root.position, slow = calm ? 1 : 1 - Math.exp(-dt * 2);
  const aim = o.aim, want = [spot ? spot.x * 0.8 : phone ? wave(calm ? 0 : o.t, 0.2, 3.6) : 0, spot ? spot.z * 0.55 - 0.3 : -0.55, phone ? 15 : spot ? 12.5 : Math.max(21, 36 / o.camera.aspect)];
  aim.x += (want[0] - aim.x) * slow; aim.z += (want[1] - aim.z) * slow; aim.far += (want[2] - aim.far) * slow;
  o.angle += (o.goal - o.angle) * (calm ? 1 : 1 - Math.exp(-dt * 9));
  const a = o.angle + (calm ? 0 : wave(o.t, 0.25, 0.03));
  o.camera.position.set(aim.x + Math.sin(a) * aim.far * 0.87, 0.8 + aim.far * 0.48, aim.z + Math.cos(a) * aim.far * 0.87); o.camera.lookAt(aim.x, spot ? 0.75 : 0.45, aim.z);
  if (o.n % 2 || calm) o.gl.shadowMap.needsUpdate = true;
  o.gl.render(o.scene, o.camera);
  signs();
  // a slow computer: the picture gets less sharp, so the movement stays smooth
  if (past < 200) o.slow.push(past);
  if (o.slow.length === 50) { const middle = o.slow.sort((x, y) => x - y)[25]; o.slow = []; if (middle > 24 && o.sharp > 0.6) { o.sharp = Math.max(0.6, o.sharp * 0.8); size(); } }
  if (still) { running = false; if (o.ok && (film || o.letters.length || all.some((p) => p.state !== 'rest' && p.state !== 'blocked' || p.queue.length))) setTimeout(wake, 1000); } else requestAnimationFrame(frame);
}
function wake() { if (!running && office && seen) { running = true; if (office.last < performance.now() - 1500) office.last = performance.now(); requestAnimationFrame(frame); } }
document.addEventListener('visibilitychange', wake);

/* ---------- for app.js ---------- */
// Called at every answer of the server. tasks: { id, who, name, title, status, started, finished }
export function showOffice(stage, o) {
  if (!office) build(o);
  const old = office.known, fresh = ms(o.now);
  Object.assign(office, { tasks: o.tasks, open: o.open, ended: o.ended, ok: true, time: fresh, got: performance.now() });
  office.done = o.tasks.filter((t) => t.status === 'Completed').sort((a, b) => a.finished.localeCompare(b.finished)).at(-1);
  // tasks that ended since the last look, also the ones that were too fast to be seen
  if (old) for (const t of o.tasks) if (['Completed', 'Blocked'].includes(t.status) && old.get(t.id) !== t.status && (!t.finished || fresh - ms(t.finished) < 120000)) office.people[t.who].queue.push(t);
  office.known = new Map(o.tasks.map((t) => [t.id, t.status]));
  for (const t of o.tasks) if (t.status === 'In Progress' && office.people[t.who].last === t.id) office.people[t.who].last = ''; // the same task was started again
  if (film && o.tasks.some((t) => t.status === 'In Progress' || t.status === 'Queued')) stopFilm(); // real work is more important than the film
  const n = JSON.stringify(o.numbers); if (office.numbers !== n) { office.numbers = n; office.board.draw(o.numbers); }
  office.stage = stage;
  if (!isFull() && office.view.parentNode !== stage) stage.replaceChildren(office.view);
  size(); wake();
}
export function lostConnection() { if (office?.ok) { office.time = clockNow(); office.ok = false; wake(); } }
export const filmRuns = () => Boolean(film);
export function stopFilm() { film = null; if (office) { office.focus = null; for (const p of Object.values(office.people)) p.film = null; office.ended(); wake(); } }
// The film: real order, real overlaps. Empty time is cut out, and each task gets 5 to 9 seconds.
export function startFilm(list, day) {
  let before = null;
  const made = [...list].sort((a, b) => a.started.localeCompare(b.started)).map((x) => {
    const real = (ms(x.finished) - ms(x.started)) / 1000, gap = before ? (ms(x.started) - ms(before.started)) / 1000 : 0;
    const same = before && ms(x.started) < ms(before.finished); // both worked at the same time
    const start = before ? (same ? before.from + Math.min(3, Math.max(0.6, gap)) : Math.max(before.to - 1, before.from + 1)) : 0.5;
    before = { ...x, from: start, to: start + Math.max(5, Math.min(9, real)) };
    return before;
  });
  for (const id in LOOKS) { let end = 0; for (const x of made.filter((m) => m.who === id)) { const move = Math.max(0, end - x.from); x.from += move; x.to += move; end = x.to + 2.6; } } // one person, one task at a time
  film = made.length ? { list: made, day, start: 0, long: Math.max(...made.map((x) => x.to)) + 3 } : null;
  wake();
}
