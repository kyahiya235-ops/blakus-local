// Login: one Boss, a signed cookie, and a brake against password guessing.
import { createHmac, timingSafeEqual, createHash, randomBytes, randomInt, scryptSync } from 'node:crypto';
import { sheet } from './sheet.js';

const HOURS = 12;
const hash = (s) => createHash('sha256').update(String(s)).digest();
export const same = (a, b) => timingSafeEqual(hash(a), hash(b)); // takes the same time for every wrong word
const secret = () => {
  const s = process.env.SESSION_SECRET || '';
  if (s.length < 32) throw new Error('SESSION_SECRET is missing or shorter than 32 characters. Add it in the settings and redeploy.');
  return s;
};
// BOSS_PASSWORD is part of the key, so a new one in the settings ends every old login.
const sign = (text) => createHmac('sha256', secret() + (process.env.BOSS_PASSWORD || '')).update(text).digest('base64url');

export function makeCookie(request) {
  const text = String(Date.now() + HOURS * 36e5);
  return cookie(`${text}.${sign(text)}`, HOURS * 3600, request);
}
export const emptyCookie = (request) => cookie('', 0, request);
const cookie = (value, age, request) => `boss=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${new URL(request.url).hostname === 'localhost' ? '' : '; Secure'}`;

export function isBoss(request) {
  const value = (request.headers.get('cookie') || '').match(/(?:^|;\s*)boss=([^;]+)/)?.[1];
  if (!value) return false;
  const [until, signature] = value.split('.');
  return Boolean(signature) && same(signature, sign(until)) && Number(until) > Date.now();
}

// The Boss can log in with the username or with the Gmail address. Big and small letters are the same.
export function rightName(name) {
  const plain = (s) => String(s || '').trim().toLowerCase();
  const n = plain(process.env.BOSS_USERNAME), mail = plain(process.env.BOSS_EMAIL);
  if (!n) throw new Error('BOSS_USERNAME is missing. Add it in the settings and redeploy.');
  return same(plain(name), n) || Boolean(mail) && same(plain(name), mail);
}

// "saved" is the hash of a password that was changed later. Before that, BOSS_PASSWORD from the settings counts.
export function rightPassword(name, password, saved) {
  const p = process.env.BOSS_PASSWORD;
  if (!saved && !p) throw new Error('BOSS_PASSWORD is missing. Add it in the settings and redeploy.');
  // Phones often add a space when you paste. The password also counts without spaces at the ends.
  const right = [String(password), String(password).trim()].map((w) => (saved ? same(hashPassword(w, saved.split(':')[0]), saved) : same(w, p)));
  return rightName(name) && right.includes(true);
}

// A hash is a one-way code: it can check a password, but nobody can read the password from it.
export const hashPassword = (password, salt = randomBytes(16).toString('hex')) => `${salt}:${scryptSync(String(password), salt, 32).toString('hex')}`;

const LETTERS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'; // without letters that look the same
export const makePassword = () => Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('')).join('-');

// Counts tries before the password is checked. The Sheet script remembers them, because the server forgets.
const memory = new Map();
export async function countTry(request) {
  const ip = request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0] || 'local';
  const who = hash(ip).toString('hex').slice(0, 16);
  const old = memory.get(who);
  const mine = { n: old && old.until > Date.now() ? old.n + 1 : 1, until: Date.now() + 9e5 };
  memory.set(who, mine);
  const answer = await sheet('loginTry', { who }); // without the Sheet nobody can log in, because we cannot know the newest password
  return { tries: Math.max(mine.n, answer.tries), saved: answer.password, clear: async () => { memory.delete(who); await sheet('loginTry', { who, success: true }).catch(() => {}); } };
}
