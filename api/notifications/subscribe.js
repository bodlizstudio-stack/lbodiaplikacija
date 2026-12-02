// Vercel Serverless Function: Web Push subscription store (CommonJS).
//   GET    -> readiness + public VAPID key
//   POST   -> { subscription, schedule }            store / update a device and its reminder schedule
//   POST   -> { subscription, action: 'test' }      send one test notification to that device
//   DELETE -> { subscription }                      remove a device
const webpush = require('web-push');
const { kv, kvConfig, vapidConfig, SET_KEY, subKey, validSubscription, sanitizeSchedule, readJson } = require('../_lib/push');

const MAX_BODY_BYTES = 48 * 1024;

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  const vapid = vapidConfig();
  const store = kvConfig();
  const webPushConfigured = Boolean(vapid && store);

  if (req.method === 'GET') {
    res.status(200).json({
      ok: true,
      webPushConfigured,
      hasVapidKeys: Boolean(vapid),
      hasStore: Boolean(store),
      vapidPublicKey: webPushConfigured ? vapid.publicKey : null,
    });
    return;
  }

  if (req.method !== 'POST' && req.method !== 'DELETE') {
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  const len = Number(req.headers['content-length'] || 0);
  if (len > MAX_BODY_BYTES) {
    res.status(413).json({ ok: false, error: 'Payload too large.' });
    return;
  }

  let body;
  try {
    body = readJson(req);
  } catch {
    res.status(400).json({ ok: false, error: 'Invalid JSON body.' });
    return;
  }

  const subscription = validSubscription(body.subscription);
  if (!subscription) {
    res.status(400).json({ ok: false, error: 'Missing or invalid push subscription.' });
    return;
  }

  if (!webPushConfigured) {
    res.status(503).json({ ok: false, code: 'PUSH_NOT_CONFIGURED', error: 'Web Push is not configured on the server.' });
    return;
  }

  const key = subKey(subscription.endpoint);

  try {
    if (req.method === 'DELETE') {
      await kv([
        ['DEL', key],
        ['SREM', SET_KEY, key],
      ]);
      res.status(200).json({ ok: true, removed: true });
      return;
    }

    if (body.action === 'test') {
      webpush.setVapidDetails(`https://${req.headers.host || 'localhost'}`, vapid.publicKey, vapid.privateKey);
      const lang = body.lang === 'en' ? 'en' : 'sl';
      await webpush.sendNotification(
        subscription,
        JSON.stringify({
          title: 'LBODI',
          body: lang === 'en' ? 'Notifications work. Reminders will arrive on time.' : 'Obvestila delujejo. Opomniki bodo prišli ob pravem času.',
          url: '/modals/notifications',
          tag: 'lbodi-test',
        }),
        { TTL: 600, urgency: 'high' }
      );
      res.status(200).json({ ok: true, sent: true });
      return;
    }

    const schedule = sanitizeSchedule(body.schedule);
    const [existingRaw] = await kv([['GET', key]]);
    let sent = {};
    try {
      sent = existingRaw ? JSON.parse(existingRaw).sent || {} : {};
    } catch {
      sent = {};
    }
    const record = { subscription, schedule, sent, updatedAt: new Date().toISOString() };
    await kv([
      ['SET', key, JSON.stringify(record)],
      ['SADD', SET_KEY, key],
    ]);
    res.status(200).json({ ok: true, stored: true, reminders: schedule.reminders.length });
  } catch (err) {
    const code = err && err.statusCode;
    if (code === 404 || code === 410) {
      await kv([
        ['DEL', key],
        ['SREM', SET_KEY, key],
      ]).catch(() => undefined);
      res.status(410).json({ ok: false, code: 'SUBSCRIPTION_EXPIRED', error: 'The push subscription has expired.' });
      return;
    }
    res.status(502).json({ ok: false, error: 'Push service request failed.' });
  }
};
