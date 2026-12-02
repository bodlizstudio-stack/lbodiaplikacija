// Vercel Serverless Function: sends due reminders as Web Push notifications (CommonJS).
// Call every 5 minutes from a scheduler with header:  Authorization: Bearer <CRON_SECRET>
// Idempotent: each reminder is sent at most once per local day per device.
const webpush = require('web-push');
const { kv, kvConfig, vapidConfig, SET_KEY, localNow, isDue, pickBody } = require('../_lib/push');

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    res.status(503).json({ ok: false, error: 'CRON_SECRET is not configured.' });
    return;
  }
  const authHeader = req.headers.authorization;
  const token = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (token !== `Bearer ${cronSecret}`) {
    res.status(401).json({ ok: false, error: 'Unauthorized.' });
    return;
  }

  const vapid = vapidConfig();
  if (!vapid || !kvConfig()) {
    res.status(503).json({ ok: false, error: 'Web Push is not configured (VAPID keys or KV store missing).' });
    return;
  }
  webpush.setVapidDetails(`https://${req.headers.host || 'localhost'}`, vapid.publicKey, vapid.privateKey);

  const now = new Date();
  let devices = 0;
  let sent = 0;
  let removed = 0;
  let failed = 0;

  try {
    const [keys] = await kv([['SMEMBERS', SET_KEY]]);
    const allKeys = Array.isArray(keys) ? keys : [];

    for (let i = 0; i < allKeys.length; i += 50) {
      const batch = allKeys.slice(i, i + 50);
      const [values] = await kv([['MGET', ...batch]]);
      const writes = [];

      await Promise.all(
        batch.map(async (key, idx) => {
          const raw = values && values[idx];
          if (!raw) {
            writes.push(['SREM', SET_KEY, key]);
            return;
          }
          let rec;
          try {
            rec = JSON.parse(raw);
          } catch {
            writes.push(['DEL', key], ['SREM', SET_KEY, key]);
            return;
          }
          devices += 1;
          const schedule = rec.schedule || { timezone: 'Europe/Ljubljana', reminders: [] };
          const local = localNow(schedule.timezone, now);
          const sentMap = rec.sent || {};
          let changed = false;
          let gone = false;

          for (const r of schedule.reminders || []) {
            if (gone || !isDue(r, local, sentMap[r.id])) continue;
            try {
              await webpush.sendNotification(
                rec.subscription,
                JSON.stringify({ title: r.title, body: pickBody(r, local.date), url: r.url, tag: `lbodi-${r.id}` }),
                { TTL: 3600, urgency: 'high' }
              );
              sentMap[r.id] = local.date;
              changed = true;
              sent += 1;
            } catch (err) {
              const code = err && err.statusCode;
              if (code === 404 || code === 410) {
                gone = true;
              } else {
                failed += 1;
              }
            }
          }

          if (gone) {
            removed += 1;
            writes.push(['DEL', key], ['SREM', SET_KEY, key]);
          } else if (changed) {
            writes.push(['SET', key, JSON.stringify({ ...rec, sent: sentMap })]);
          }
        })
      );

      if (writes.length) await kv(writes);
    }
  } catch {
    res.status(502).json({ ok: false, error: 'Reminder dispatch failed.' });
    return;
  }

  res.status(200).json({ ok: true, devices, sent, removed, failed, checkedAtUtc: now.toISOString() });
};
