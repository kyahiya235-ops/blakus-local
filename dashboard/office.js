// The 3D office on the Home page. Eight people, one per employee. They do what the tasks in the Google Sheet say:
// In Progress = the person works, Blocked = the person thinks, no task = the person rests.
// The film shows the last finished tasks again, in their real order. three.js draws the picture.
import * as T from './three.js';

const LOOKS = { // the place in the room, the job and the look of every person
  'project-manager': { x: -5.3, z: 2.5, job: 'walk', skin: '#e8b990', hair: '#5b3420', cut: 'bun', shirt: '#0b6150', legs: '#22302c' },
  'opening-scout': { x: -3.7, z: -2.2, job: 'map', skin: '#d79c6e', hair: '#231a16', cut: 'short', shirt: '#d9722e', legs: '#33415c' },
  'presence-checker': { x: -3.9, z: 0.35, job: 'search', skin: '#f0c8a4', hair: '#c98a3c', cut: 'long', shirt: '#3b7fb5', legs: '#22302c' },
  'calendar-planner': { x: 0.1, z: -2.2, job: 'plan', skin: '#c58a5c', hair: '#3a2a20', cut: 'beard', shirt: '#7a5ba8', legs: '#4a4033' },
  'content-writer': { x: -1.3, z: 0.35, job: 'type', skin: '#eebf98', hair: '#8f3b22', cut: 'long', shirt: '#f4b63f', legs: '#33415c' },
  'offer-maker': { x: 1.3, z: 0.35, job: 'write', skin: '#8f5c3a', hair: '#17110e', cut: 'short', shirt: '#f3f0e8', legs: '#22302c' },
  'quality-guard': { x: 3.9, z: 0.35, job: 'stamp', skin: '#f2cfb0', hair: '#7b7f84', cut: 'bun', shirt: '#a8323c', legs: '#4a4033' },
  'results-analyst': { x: 4, z: -2.2, job: 'chart', skin: '#dba97e', hair: '#4a3222', cut: 'glasses', shirt: '#1d8a72', legs: '#33415c' },
};
const ROUND = [[-5.3, 2.5], [5.4, 2.5], [5.4, -1], [-5.3, -1]]; // the way of the project manager around the desks
const SCENE_TIME = 4.5; // seconds per task in the film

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
// Joins all parts of one group to one shape with many colours. Drawing 100 shapes is much faster than drawing 400.
const colours = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
function join(top) {
  const groups = []; top.traverse((g) => { if (g.isGroup) groups.push(g); });
  for (const g of groups) {
    const parts = g.children.filter((m) => m.isMesh && !m.userData.own && [...paints.values()].includes(m.material));
    if (parts.length < 2) continue;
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
const box = (w, h, d, r = 0.02) => new T.RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
const ball = (r) => new T.SphereGeometry(r, 24, 16);
const tube = (r, h, r2 = r) => new T.CylinderGeometry(r, r2, h, 24);
const group = (parent, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; };

/* ---------- a person ---------- */
// An arm or a leg: two parts with a joint. Turn "top" to move the shoulder or hip, "low" for the elbow or knee.
function limb(parent, x, y, long, thick, color, color2) {
  const top = group(parent, x, y), low = group(top, 0, -long);
  add(top, new T.CapsuleGeometry(thick, long, 4, 12), color, 0, -long / 2);
  add(low, new T.CapsuleGeometry(thick * 0.88, long * 0.9, 4, 12), color2, 0, -long * 0.45);
  return { top, low };
}
function makePerson(room, look) {
  const sits = look.z === 0.35;
  const root = group(room, look.x, 0, look.z), hips = group(root, 0, sits ? 0.52 : 0.9), chest = group(hips);
  const body = add(chest, new T.CapsuleGeometry(0.17, 0.26, 6, 20), look.shirt, 0, 0.27); body.scale.set(1.12, 1, 0.78);
  const belt = add(hips, new T.CapsuleGeometry(0.14, 0.06, 4, 16), look.legs, 0, 0.04); belt.scale.set(1.15, 1, 0.9);
  add(chest, tube(0.055, 0.12), look.skin, 0, 0.56);
  const head = group(chest, 0, 0.76);
  add(head, ball(0.165), look.skin).scale.set(0.94, 1.08, 0.98);
  add(head, ball(0.026), look.skin, 0, -0.02, 0.165);
  const eyes = [-0.06, 0.06].map((x) => own(add(head, ball(0.02), '#1c1a19', x, 0.025, 0.15)));
  for (const x of [-0.06, 0.06]) add(head, box(0.055, 0.012, 0.015, 0.005), look.hair, x, 0.07, 0.153);
  for (const x of [-0.155, 0.155]) add(head, ball(0.032), look.skin, x, 0, 0);
  add(head, box(0.055, 0.012, 0.012, 0.005), '#9c4a3c', 0, -0.082, 0.146);
  // the hair
  const cap = add(head, new T.SphereGeometry(0.18, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), look.hair, 0, 0.03, -0.018); cap.rotation.x = -0.32;
  if (look.cut === 'long') add(head, new T.CapsuleGeometry(0.125, 0.16, 4, 16), look.hair, 0, -0.1, -0.09).scale.set(1.25, 1, 0.62);
  if (look.cut === 'bun') add(head, ball(0.075), look.hair, 0, 0.17, -0.12);
  if (look.cut === 'beard') add(head, new T.SphereGeometry(0.15, 20, 12, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), look.hair, 0, -0.022, 0.03);
  if (look.cut === 'glasses') for (const x of [-0.06, 0.06]) add(head, new T.TorusGeometry(0.042, 0.007, 8, 20), '#22302c', x, 0.025, 0.166);
  const arm = (side) => { const a = limb(chest, side * 0.225, 0.46, 0.25, 0.052, look.shirt, look.skin); a.hand = group(a.low, 0, -0.27); add(a.hand, ball(0.056), look.skin); return a; };
  const leg = (side) => { const l = limb(hips, side * 0.09, 0, 0.41, 0.072, look.legs, look.legs); add(l.low, box(0.11, 0.08, 0.24, 0.035), '#1a1f1e', 0, -0.43, 0.05); return l; };
  return { ...look, sits, root, hips, chest, head, eyes, left: arm(1), right: arm(-1), legL: leg(1), legR: leg(-1), stop: 0, wait: 0, cheer: 0, state: 'rest' };
}

/* ---------- the room ---------- */
const LATVIA = [[20.97, 56.2], [21, 56.8], [21.4, 57], [21.42, 57.4], [21.7, 57.57], [22.6, 57.76], [23.1, 57.35], [23.6, 57], [24.1, 57.05], [24.4, 57.3], [24.35, 57.85], [25, 58.05], [25.6, 57.92], [26, 57.82], [26.5, 57.53], [27.35, 57.54], [27.7, 57.3], [27.85, 56.85], [28.2, 56.2], [27.6, 55.8], [26.6, 55.68], [25.7, 56.15], [24.9, 56.42], [24, 56.3], [22.9, 56.4], [22, 56.4], [21.3, 56.2]];
function makeRoom(scene) {
  const room = group(scene), parts = { lamps: [] };
  add(room, box(12.4, 0.2, 7.2, 0.08), '#d9b98f', 0, -0.1, 0);
  for (let i = -5; i <= 5; i++) add(room, box(0.015, 0.005, 7.1, 0.001), '#c4a175', i * 1.12, 0.002, 0).castShadow = false;
  add(room, box(12.4, 3, 0.16), '#f2efe6', 0, 1.4, -3.5); add(room, box(0.16, 3, 7.2), '#e7e4d8', -6.12, 1.4, 0);
  add(room, box(12.2, 0.8, 0.04), '#0b6150', 0, 0.4, -3.4); add(room, box(0.04, 0.8, 6.9), '#0b6150', -6.02, 0.4, 0);
  const rug = add(room, new T.CircleGeometry(1, 48), '#cfe3dc', 0, 0.008, 0.9); rug.rotation.x = -Math.PI / 2; rug.scale.set(5.2, 1.25, 1); rug.castShadow = false;
  // two windows on the left wall and one plant
  parts.sky = new T.MeshBasicMaterial({ color: '#bfe3f2' });
  for (const z of [-1.5, 1.3]) { add(room, box(0.05, 1.4, 1.7), '#fff', -6.03, 1.75, z); add(room, box(0.06, 1.25, 1.55), parts.sky, -6.02, 1.75, z); add(room, box(0.08, 1.3, 0.05), '#fff', -6, 1.75, z); }
  add(room, tube(0.2, 0.35, 0.15), '#c4552d', 5.7, 0.18, -2.9);
  for (let i = 0; i < 7; i++) { const leaf = add(room, new T.CapsuleGeometry(0.07, 0.5, 4, 10), i % 2 ? '#1d8a72' : '#2f9d63', 5.7 + Math.sin(i) * 0.14, 0.72, -2.9 + Math.cos(i) * 0.14); leaf.rotation.set(Math.cos(i) * 0.45, 0, -Math.sin(i) * 0.45); leaf.scale.z = 0.4; }
  // the map of Latvia with pins
  add(room, box(2.6, 1.5, 0.06), '#fff', -3.7, 1.75, -3.38);
  const at = ([lon, lat]) => [(lon - 24.55) * 0.31, (lat - 56.87) * 0.53];
  const shape = new T.Shape(); LATVIA.forEach((p, i) => shape[i ? 'lineTo' : 'moveTo'](...at(p)));
  add(room, new T.ShapeGeometry(shape), '#8cc7b4', -3.7, 1.75, -3.34).castShadow = false;
  parts.pins = [[24.1, 56.95], [26.5, 55.87], [21.01, 56.5], [25.4, 57.54], [23.7, 56.65], [27.3, 56.5], [21.6, 57.39]].map((p) => { const [x, y] = at(p); return own(add(room, ball(0.055), '#d2402f', -3.7 + x, 1.75 + y, -3.3)); });
  // the content calendar with notes
  add(room, box(2, 1.5, 0.06), '#fff', 0.1, 1.75, -3.38); add(room, box(2, 0.22, 0.07), '#f4b63f', 0.1, 2.39, -3.375);
  parts.notes = Array.from({ length: 12 }, (_, i) => own(add(room, box(0.36, 0.28, 0.03), ['#ffe08a', '#a8dccb', '#f6b7a0', '#b9d3f0'][(i * 3) % 4], -0.56 + (i % 4) * 0.44, 2.04 - Math.floor(i / 4) * 0.4, -3.33)));
  // the screen with the bars
  add(room, box(2.3, 1.45, 0.08), '#17221f', 4, 1.75, -3.37);
  parts.bars = Array.from({ length: 6 }, (_, i) => { const bar = add(group(room, 3.2 + i * 0.32, 1.2, -3.3), box(0.2, 1, 0.03, 0.01), new T.MeshBasicMaterial({ color: i % 2 ? '#5cc8ae' : '#f4b63f' }), 0, 0.5); bar.castShadow = false; return bar.parent; });
  // four desks
  for (const x of [-3.9, -1.3, 1.3, 3.9]) {
    add(room, box(1.75, 0.06, 0.8), '#fbfaf6', x, 0.74, 1); for (const a of [-0.78, 0.78]) add(room, box(0.06, 0.72, 0.7), '#0d5445', x + a, 0.36, 1);
    add(room, box(0.5, 0.07, 0.48, 0.03), '#2b3835', x, 0.42, 0.33); add(room, box(0.48, 0.5, 0.06, 0.03), '#2b3835', x, 0.78, 0.06); add(room, tube(0.04, 0.4), '#8b9793', x, 0.2, 0.33); add(room, tube(0.24, 0.04), '#8b9793', x, 0.03, 0.33);
    add(room, tube(0.09, 0.03), '#17221f', x + 0.68, 0.785, 1.15); add(room, tube(0.012, 0.42), '#17221f', x + 0.68, 1, 1.15);
    const glow = new T.MeshStandardMaterial({ color: '#f4b63f', emissive: '#ffb52e', emissiveIntensity: 0 }); add(room, tube(0.05, 0.12, 0.12), glow, x + 0.68, 1.22, 1.15); parts.lamps.push(glow);
  }
  return { room, ...parts };
}
function laptop(room, x) {
  add(room, box(0.46, 0.02, 0.3), '#aab6b2', x, 0.78, 0.98);
  const lid = add(room, box(0.46, 0.28, 0.015), '#aab6b2', x, 0.9, 1.17); lid.rotation.x = 0.35;
  const screen = new T.MeshBasicMaterial({ color: '#17221f' }); const s = add(room, box(0.42, 0.24, 0.005), screen, x, 0.9, 1.158); s.rotation.x = 0.35; s.castShadow = false;
  return screen;
}
// Things on the desks and in the hands. Every person gets "tools": the things that belong to the job.
function giveTools(people, office) {
  const { room } = office, by = (job) => Object.values(people).find((p) => p.job === job);
  for (const job of ['type', 'search']) by(job).screen = laptop(room, by(job).x);
  const glass = group(by('search').right.hand, 0, -0.06, 0.04); add(glass, new T.TorusGeometry(0.085, 0.013, 10, 28), '#17221f', 0, -0.12); add(glass, tube(0.013, 0.1), '#c4552d', 0, 0); by('search').tool = glass;
  for (const job of ['write', 'stamp']) { const p = by(job); for (let i = 0; i < 6; i++) add(room, box(0.3, 0.012, 0.4, 0.003), '#fff', p.x + 0.45, 0.78 + i * 0.013, 0.98); p.page = own(add(room, box(0.3, 0.01, 0.4, 0.003), '#fff', p.x - 0.12, 0.777, 0.96)); }
  by('write').tool = own(add(by('write').right.hand, tube(0.011, 0.2), '#1b569b', 0, -0.08, 0.03));
  const stamp = group(by('stamp').right.hand, 0, -0.08); add(stamp, tube(0.03, 0.09), '#7a4a26'); add(stamp, tube(0.06, 0.03), '#1d8a72', 0, -0.06); by('stamp').tool = stamp;
  by('stamp').mark = own(add(room, tube(0.07, 0.004), '#1d8a72', by('stamp').x - 0.12, 0.785, 0.96));
  const pad = own(add(by('walk').left.hand, box(0.24, 0.32, 0.02), '#17221f', -0.08, -0.05, 0.05)); pad.rotation.x = 1.2; by('walk').tool = pad;
  for (const p of Object.values(people)) { p.cup = group(p.right.hand, 0, -0.03, 0.08); add(p.cup, tube(0.045, 0.1, 0.038), '#fff'); }
}

/* ---------- moving ---------- */
// "to" turns a joint softly to its new angle, so nobody jumps. x < 0 lifts an arm to the front.
let soft = 1;
const to = (part, x, z = 0, y = 0) => { const r = part.rotation; r.x += (x - r.x) * soft; r.z += (z - r.z) * soft; r.y += (y - r.y) * soft; };
const arm = (a, top, low, z = 0) => { to(a.top, top, z); to(a.low, low); };
const wave = (t, speed, size = 1) => Math.sin(t * speed) * size;
const turn = (p, angle) => { let d = (angle - p.root.rotation.y) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; p.root.rotation.y += d * soft; };

const JOBS = {
  type(p, t) { arm(p.left, -0.45 + wave(t, 17, 0.05), -1.2 + wave(t, 19, 0.09), -0.12); arm(p.right, -0.45 + wave(t, 15, 0.05), -1.2 - wave(t, 21, 0.09), 0.12); to(p.head, 0.22 + wave(t, 1.3, 0.05), 0, wave(t, 0.7, 0.12)); },
  search(p, t) { arm(p.left, -0.45, -1.2 + wave(t, 12, 0.05), -0.12); arm(p.right, -0.75 + wave(t, 1.1, 0.12), -1.15, 0.1 + wave(t, 1.6, 0.16)); to(p.head, 0.28, 0, wave(t, 1.6, 0.16)); to(p.chest, 0.14); },
  write(p, t) { arm(p.left, -0.5, -1.05, -0.2); arm(p.right, -0.5 + wave(t, 9, 0.04), -1.12 + wave(t, 7, 0.05), 0.1 + wave(t, 1.5, 0.12)); to(p.head, 0.34, 0, 0.12 + wave(t, 1.5, 0.08)); to(p.chest, 0.16); },
  stamp(p, t) { const up = Math.max(0, wave(t, 3.2)); arm(p.left, -0.55, -1, -0.25); arm(p.right, -0.5 - up * 0.65, -1.12 - up * 0.25, 0.05); to(p.head, 0.32 - up * 0.1); to(p.chest, 0.12); p.mark.scale.setScalar(Math.sin(t * 3.2) < 0 ? 1 : Math.max(0.01, 1 - ((t * 3.2) % Math.PI) / 2)); },
  map(p, t) { turn(p, Math.PI - 0.6); arm(p.right, -2.05 + wave(t, 1.4, 0.22), -0.25, wave(t, 0.9, 0.35)); arm(p.left, -0.35, -1.5, -0.1); to(p.head, -0.12, 0, wave(t, 0.9, 0.25)); },
  plan(p, t) { turn(p, Math.PI + 0.45); const reach = wave(t, 1.8, 0.35); arm(p.right, -1.95 + reach, -0.35 + reach * 0.4, 0.1); arm(p.left, -1.5 - reach * 0.6, -0.6, -0.1); to(p.head, -0.1 - reach * 0.2, 0, wave(t, 0.9, 0.2)); },
  chart(p, t) { turn(p, Math.PI - 0.75 + wave(t, 0.5, 0.35)); arm(p.right, -1.8 + wave(t, 1.2, 0.18), -0.2, wave(t, 0.8, 0.3)); arm(p.left, -0.4, -1.6, 0.1); to(p.head, -0.06, 0, wave(t, 0.6, 0.4)); },
  walk(p, t, dt) { // goes around, stops at a corner, looks at the team and writes on the tablet
    arm(p.left, -0.55, -1.25, -0.1);
    const [x, z] = ROUND[p.stop], dx = x - p.root.position.x, dz = z - p.root.position.z, far = Math.hypot(dx, dz);
    if (p.wait > 0) { p.wait -= dt; turn(p, Math.atan2(-p.root.position.x, -p.root.position.z)); stand(p); arm(p.right, -0.75 + wave(t, 6, 0.06), -1.3, 0.3); to(p.head, 0.2 + wave(t, 1.2, 0.2)); return; }
    if (far < 0.06) { p.stop = (p.stop + 1) % ROUND.length; p.wait = 2; return; }
    const step = Math.min(far, dt * 1.15);
    p.root.position.x += (dx / far) * step; p.root.position.z += (dz / far) * step;
    turn(p, Math.atan2(dx, dz));
    const s = wave(t, 7); to(p.legL.top, -s * 0.5); to(p.legL.low, Math.max(0, s) * 0.2 + Math.max(0, -Math.cos(t * 7 + 0.6)) * 0.55); to(p.legR.top, s * 0.5); to(p.legR.low, Math.max(0, -s) * 0.2 + Math.max(0, Math.cos(t * 7 + 0.6)) * 0.55);
    arm(p.right, s * -0.45, -0.3); p.hips.position.y = 0.9 + Math.abs(Math.cos(t * 7)) * 0.02; to(p.head, 0.1);
  },
};
const stand = (p) => { for (const l of [p.legL, p.legR]) { to(l.top, 0); to(l.low, 0); } };
function rest(p, t) { // drinks coffee, breathes, looks around
  const sip = Math.max(0, Math.sin(t * 0.55 + p.x)) ** 3;
  if (!p.sits) turn(p, 0.25 - p.x * 0.05);
  arm(p.left, p.sits ? -0.45 : 0.05, p.sits ? -1.05 : -0.2, p.sits ? -0.1 : 0.1); arm(p.right, -0.5 - sip * 0.75, -1.35 - sip * 0.75, 0.1 - sip * 0.15);
  to(p.head, sip * -0.12, wave(t, 0.4 + p.x * 0.02, 0.05), wave(t, 0.33, 0.5) * (1 - sip)); to(p.chest, p.sits ? -0.06 : 0);
}
function think(p, t) { // a blocked task: the hand is at the head
  if (!p.sits) turn(p, 0.2);
  arm(p.left, -0.5, -1.2, -0.1); arm(p.right, -1.75, -2.05 + wave(t, 5, 0.08), 0.35); to(p.head, 0.12, 0.16, wave(t, 1, 0.2)); to(p.chest, 0.05);
}
function happy(p, t) { if (!p.sits) turn(p, 0); arm(p.left, -2.75, -0.35 + wave(t, 9, 0.2), 0.25); arm(p.right, -2.75, -0.35 - wave(t, 9, 0.2), -0.25); to(p.head, -0.15, wave(t, 9, 0.08)); to(p.chest, 0); }

function move(p, t, dt) {
  const away = p.job === 'walk' && p.state === 'rest' && dt > 0 && Math.hypot(p.root.position.x - p.x, p.root.position.z - p.z) > 0.1; // after work: walk back to the own place
  const works = p.state === 'work' || away, job = JOBS[p.job];
  if (away) p.wait = 0;
  if (p.sits) for (const l of [p.legL, p.legR]) { to(l.top, -1.5); to(l.low, 1.45); } else if (!(works && p.job === 'walk')) { stand(p); p.hips.position.y = 0.9; }
  p.chest.scale.setScalar(1 + wave(t, 1.6 + p.x * 0.03, 0.006)); // breathing
  if (p.cheer > 0) { p.cheer -= dt; happy(p, t); } else if (works) { if (['type', 'map', 'plan', 'chart', 'walk'].includes(p.job)) to(p.chest, 0.03); job(p, t, dt); } else if (p.state === 'blocked') think(p, t); else rest(p, t);
  const blink = (t + p.x * 1.7) % 3.7 < 0.13 ? 0.1 : 1; for (const e of p.eyes) e.scale.y = blink;
  if (p.tool) p.tool.visible = works && p.cheer <= 0;
  p.cup.visible = !works && p.state === 'rest' && p.cheer <= 0;
  p.screen?.color.set(works ? (wave(t, 3) > -0.9 ? '#d8fff3' : '#9fe8d3') : '#2d3d38');
  if (p.page) p.page.visible = works; if (p.mark) p.mark.visible = works;
}

/* ---------- the block on the page ---------- */
let office = null, film = null, seen = false, running = false;

function build() {
  const view = document.createElement('div'); view.className = 'office-view';
  const gl = new T.WebGLRenderer({ antialias: true, alpha: true }); // an error here means: this browser cannot show 3D
  gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
  gl.domElement.setAttribute('aria-hidden', 'true');
  const names = document.createElement('div'); names.className = 'office-names';
  view.append(gl.domElement, names);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(26, 2, 1, 80), parts = makeRoom(scene), people = {};
  for (const id in LOOKS) people[id] = makePerson(parts.room, LOOKS[id]);
  giveTools(people, parts);
  join(parts.room);
  const day = new T.HemisphereLight('#ffffff', '#b89b76', 1.6), sun = new T.DirectionalLight('#fff1d6', 2.4);
  sun.position.set(5, 9, 7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7, far: 30 });
  const warm = [-3, 3].map((x) => { const l = new T.PointLight('#ffc268', 0, 9); l.position.set(x, 2.8, 0.6); scene.add(l); return l; });
  const ring = add(parts.room, new T.RingGeometry(0.42, 0.5, 48), new T.MeshBasicMaterial({ color: '#f4b63f' }), 0, 0.02, 0); ring.rotation.x = -Math.PI / 2; ring.castShadow = false;
  scene.add(day, sun);
  office = { ...parts, view, gl, names, scene, camera, people, day, sun, warm, ring, angle: 0.32, goal: 0.32, pick: '', last: 0, slow: 0, aim: { x: 0, z: 0, far: 17 } };
  // turn the room with the mouse or one finger
  let from = null;
  view.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) { from = { x: e.clientX, angle: office.goal }; view.setPointerCapture(e.pointerId); } });
  view.addEventListener('pointermove', (e) => { if (from) { office.goal = Math.max(-0.35, Math.min(1, from.angle - (e.clientX - from.x) * 0.005)); wake(); } });
  for (const name of ['pointerup', 'pointercancel']) view.addEventListener(name, () => { from = null; });
  new ResizeObserver(() => { if (view.clientWidth) { size(); wake(); } }).observe(view);
  new IntersectionObserver(([x]) => { seen = x.isIntersecting; wake(); }).observe(view);
}
function size() {
  const w = office.view.clientWidth, h = office.view.clientHeight;
  office.gl.setSize(w, h, false);
  office.camera.aspect = w / h; office.camera.updateProjectionMatrix();
}

// Who does what now? In the film: the person of this task works, all others rest. Else: exactly the tasks of the Sheet.
function play(now) {
  const { people, team } = office;
  if (film) {
    film.start ||= now; // the film begins with its first picture
    const n = Math.floor((now - film.start) / 1000 / SCENE_TIME), x = film.list[n], part = ((now - film.start) / 1000) % SCENE_TIME;
    if (!x) { film = null; office.ended(); return play(now); }
    for (const id in people) { people[id].state = id === x.id ? 'work' : 'rest'; people[id].cheer = id === x.id && part > SCENE_TIME - 1.1 ? 0.1 : 0; }
    office.pick = x.id;
    return say(`Film of the last work, ${n + 1} of ${film.list.length}. ${x.time}: ${x.name} finished "${x.text}".`, (now - film.start) / 10 / SCENE_TIME / film.list.length);
  }
  for (const e of team) people[e.id].state = e.state;
  const busy = team.filter((e) => e.state === 'work'), stuck = team.filter((e) => e.state === 'blocked'), list = busy.length ? busy : stuck;
  const x = list[Math.floor(now / 4000) % list.length];
  office.pick = x?.id || '';
  say(!x ? 'Live: nobody has a task right now, so everybody rests.' : `Live: ${x.name} ${x.state === 'work' ? 'is working on' : 'is blocked at'} "${x.text}".`, 0);
}
function say(text, percent) {
  const p = office.box.querySelector('.office-text'), bar = office.box.querySelector('.office-bar');
  if (p.textContent !== text) p.textContent = text;
  bar.hidden = !film; bar.firstChild.style.width = percent + '%';
}

function frame(now) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const o = office;
  if (!o.view.isConnected || !seen || document.hidden) { running = false; return; }
  const dt = Math.min(0.05, (now - o.last) / 1000), t = now / 1000;
  o.last = now; soft = calm ? 1 : 1 - Math.exp(-dt * 9);
  // a slow computer: after 40 slow pictures use fewer dots and no moving shadows
  o.slow = dt > 0.036 ? o.slow + 1 : Math.max(0, o.slow - 1);
  if (o.slow > 40 && !o.simple) { o.simple = true; o.gl.setPixelRatio(1); o.sun.castShadow = false; size(); }
  play(now);
  for (const p of Object.values(o.people)) move(p, calm ? 1 : t, calm ? 0 : dt);
  // the wall pictures grow while their person works
  const grow = (list, job, look) => { const p = Object.values(o.people).find((q) => q.job === job); list.forEach((x, i) => look(x, p.state === 'work' && !calm ? Math.max(0, Math.min(1, ((t * 1.6) % (list.length + 3)) - i)) : 1, i)); };
  grow(o.pins, 'map', (x, s) => x.scale.setScalar(Math.max(0.01, s)));
  grow(o.notes, 'plan', (x, s) => x.scale.setScalar(Math.max(0.01, s)));
  grow(o.bars, 'chart', (x, s, i) => { x.scale.y = Math.max(0.02, s * [0.35, 0.5, 0.42, 0.7, 0.62, 0.95][i]); });
  // day and evening follow the Light and Dark button
  const dark = document.documentElement.dataset.theme === 'dark';
  o.day.intensity = dark ? 0.75 : 1.6; o.sun.intensity = dark ? 0.7 : 2.4; o.sun.color.set(dark ? '#a9c4ff' : '#fff1d6'); o.sky.color.set(dark ? '#12344a' : '#bfe3f2');
  for (const l of o.warm) l.intensity = dark ? 22 : 0;
  o.lamps.forEach((g, i) => { g.emissiveIntensity = dark || Object.values(o.people).some((p) => p.sits && p.state === 'work' && Math.abs(p.x - [-3.9, -1.3, 1.3, 3.9][i]) < 0.1) ? 1.4 : 0; });
  // the camera: shows the whole room. In the film, and always on a phone, it goes closer and follows the person who works
  const pick = o.people[o.pick], phone = o.camera.aspect < 1.3, near = phone || (film && pick);
  const slow = calm ? 1 : 1 - Math.exp(-dt * 2), aim = o.aim, place = pick?.root.position;
  aim.x += ((near ? (place ? place.x * 0.85 : wave(calm ? 0 : t, 0.22, 3.4)) : -0.1) - aim.x) * slow;
  aim.z += ((near && place ? place.z * 0.5 : -0.2) - aim.z) * slow;
  aim.far += ((phone ? 15.5 : near ? 11.5 : Math.max(17.8, 31 / o.camera.aspect)) - aim.far) * slow;
  o.angle += (o.goal - o.angle) * (calm ? 1 : soft);
  const far = aim.far, a = o.angle + (calm ? 0 : wave(t, 0.25, 0.04));
  o.camera.position.set(aim.x + Math.sin(a) * far * 0.88, 0.7 + far * 0.45, aim.z + Math.cos(a) * far * 0.88); o.camera.lookAt(aim.x, near ? 1 : 0.25, aim.z);
  o.ring.visible = Boolean(pick);
  if (pick) { o.ring.position.set(pick.root.position.x, 0.02, pick.root.position.z); o.ring.scale.setScalar(1 + wave(t, 4, 0.06)); }
  o.gl.render(o.scene, o.camera);
  // the names over the heads are normal buttons, so they are sharp and work with the keyboard
  const w = o.view.clientWidth, h = o.view.clientHeight, v = new T.Vector3();
  for (const b of o.names.children) {
    const p = o.people[b.dataset.id];
    v.setFromMatrixPosition(p.head.matrixWorld); v.y += 0.42; v.project(o.camera);
    b.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
    b.className = p.state + (b.dataset.id === o.pick ? ' pick' : '');
  }
  if (calm) { running = false; if (film || o.team.filter((e) => e.state !== 'rest').length > 1) setTimeout(wake, 1000); } else requestAnimationFrame(frame);
}
function wake() { if (!running && office && seen) { running = true; office.last = performance.now(); requestAnimationFrame(frame); } }
document.addEventListener('visibilitychange', wake);

// Called at every update of the page. "team" comes from the Sheet: { id, name, title, state, text, done }.
export function showOffice(box, team, ended) {
  if (!office) build();
  for (const e of team) { const old = office.team?.find((x) => x.id === e.id); if (old && e.done > old.done) office.people[e.id].cheer = 4; } // a task is really finished
  Object.assign(office, { box, team, ended });
  if (film && team.some((e) => e.state === 'work')) film = null; // real work is more important than the film
  if (office.names.children.length !== team.length) office.names.innerHTML = team.map((e) => `<button data-do="talk" data-id="${e.id}"></button>`).join('');
  team.forEach((e, i) => { const b = office.names.children[i]; b.textContent = e.name; b.setAttribute('aria-label', `${e.name}, ${e.title}. Open the chat.`); });
  box.querySelector('.office-stage').replaceChildren(office.view);
  size(); wake();
}
export const filmRuns = () => Boolean(film);
export function startFilm(list) { film = list.length ? { list, start: 0 } : null; wake(); }
