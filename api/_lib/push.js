// Shared helpers for Web Push (CommonJS). Files under api/_lib are not exposed as functions.
const crypto = require('crypto');

/* ------------------------------ Configuration ------------------------------ */

function kvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}

function vapidConfig() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  return publicKey && privateKey ? { publicKey, privateKey } : null;
}

/* --------------------------- Upstash / Vercel KV --------------------------- */

async function kv(commands) {
  const cfg = kvConfig();
  if (!cfg) throw new Error('KV_NOT_CONFIGURED');
  const res = await fetch(`${cfg.url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error(`KV_HTTP_${res.status}`);
  const out = await res.json();
  return out.map((r) => {
    if (r && r.error) throw new Error(`KV_ERROR`);
    return r ? r.result : null;
  });
}

const SET_KEY = 'lbodi:push:subs';
const subKey = (endpoint) => `lbodi:push:sub:${crypto.createHash('sha256').update(String(endpoint)).digest('hex').slice(0, 40)}`;

/* ------------------------------ Validation ------------------------------ */

const REMINDER_TYPES = new Set([
  'morning', 'midday', 'evening', 'biweekly_vision', 'morning_prayer', 'bible_reading',
  'gratitude', 'fitness', 'water', 'study', 'weekly_review',
]);

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

function isValidTimeZone(tz) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function validSubscription(sub) {
  if (!sub || typeof sub !== 'object') return null;
  const endpoint = str(sub.endpoint, 1000);
  if (!/^https:\/\//.test(endpoint)) return null;
  const p256dh = str(sub.keys && sub.keys.p256dh, 200);
  const auth = str(sub.keys && sub.keys.auth, 100);
  if (!p256dh || !auth) return null;
  return { endpoint, keys: { p256dh, auth } };
}

/** Sanitises the reminder schedule sent by the client. */
function sanitizeSchedule(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const timezone = isValidTimeZone(s.timezone) ? s.timezone : 'Europe/Ljubljana';
  const reminders = (Array.isArray(s.reminders) ? s.reminders : [])
    .slice(0, 30)
    .filter((r) => r && REMINDER_TYPES.has(r.type) && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time))
    .map((r) => ({
      id: str(r.id, 60) || r.type,
      type: r.type,
      time: r.time,
      recurrence: ['daily', 'weekly', 'every_14_days'].includes(r.recurrence) ? r.recurrence : 'daily',
      weekday: Number.isInteger(r.weekday) && r.weekday >= 0 && r.weekday <= 6 ? r.weekday : 0,
      anchorDate: /^\d{4}-\d{2}-\d{2}$/.test(r.anchorDate || '') ? r.anchorDate : '',
      title: str(r.title, 120) || 'LBODI',
      bodies: (Array.isArray(r.bodies) ? r.bodies : []).map((b) => str(b, 300)).filter(Boolean).slice(0, 40),
      url: /^\/[^\s]*$/.test(r.url || '') ? str(r.url, 200) : '/',
    }));
  return { timezone, reminders };
}

/* ------------------------------ Due checking ------------------------------ */

/** Local date (YYYY-MM-DD), weekday (0 = Sunday) and minutes since midnight in a time zone. */
function localNow(timezone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t) => (parts.find((p) => p.type === t) || {}).value;
  const date = `${get('year')}-${get('month')}-${get('day')}`;
  const minutes = Number(get('hour')) * 60 + Number(get('minute'));
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { date, minutes, weekday };
}

function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}

/** Minutes after the scheduled time during which a missed reminder is still sent. */
const LATE_WINDOW_MIN = 45;

function isDue(reminder, local, lastSentDate) {
  if (lastSentDate === local.date) return false;
  const [h, m] = reminder.time.split(':').map(Number);
  const at = h * 60 + m;
  const late = local.minutes - at;
  if (late < 0 || late > LATE_WINDOW_MIN) return false;
  if (reminder.recurrence === 'weekly') return local.weekday === reminder.weekday;
  if (reminder.recurrence === 'every_14_days') {
    if (!reminder.anchorDate) return false;
    const d = daysBetween(reminder.anchorDate, local.date);
    return d >= 0 && d % 14 === 0;
  }
  return true;
}

/** Deterministic pick so every device shows the same message for a given day. */
function pickBody(reminder, date) {
  const list = reminder.bodies.length ? reminder.bodies : [''];
  let h = 0;
  const seed = `${reminder.id}|${date}`;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return list[h % list.length];
}

/* -------------------------------- Requests -------------------------------- */

function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  return {};
}

module.exports = {
  kv,
  kvConfig,
  vapidConfig,
  SET_KEY,
  subKey,
  validSubscription,
  sanitizeSchedule,
  localNow,
  isDue,
  pickBody,
  readJson,
};
