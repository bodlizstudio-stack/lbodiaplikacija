import { ReminderConfig, ReminderType, UserSettings } from '../types';
import { RANDOM_MOTIVATION_MESSAGES } from '../data/seedData';
import { createDefaultReminderConfigs } from '../data/faithData';

/**
 * Reminder content and timing shared by the in-app reminder engine and the
 * Web Push schedule sent to the server (api/_lib/push.js mirrors `isReminderDue`).
 */

interface Copy {
  sl: string;
  en: string;
}

const CONTENT: Record<ReminderType, { title: Copy; body: Copy; url: string; motivational?: boolean }> = {
  morning: {
    title: { sl: 'Dobro jutro', en: 'Good morning' },
    body: { sl: 'Nov dan je darilo. Začni ga z namenom.', en: 'A new day is a gift. Start it with purpose.' },
    url: '/',
    motivational: true,
  },
  midday: {
    title: { sl: 'Opoldanski premislek', en: 'Midday check-in' },
    body: { sl: 'Ustavi se za trenutek in se spomni, zakaj si začel.', en: 'Pause for a moment and remember why you started.' },
    url: '/modals/why-i-started',
    motivational: true,
  },
  evening: {
    title: { sl: 'Večerni zaključek', en: 'Evening wind-down' },
    body: { sl: 'Zaključi dan s hvaležnostjo in molitvijo.', en: 'Close the day with gratitude and prayer.' },
    url: '/',
    motivational: true,
  },
  biweekly_vision: {
    title: { sl: 'Pregled vizije', en: 'Vision review' },
    body: { sl: 'Minilo je 14 dni. Ali še gradiš življenje, ki si ga želiš?', en: '14 days have passed. Are you still building the life you want?' },
    url: '/modals/vision',
  },
  morning_prayer: {
    title: { sl: 'Jutranja molitev', en: 'Morning prayer' },
    body: { sl: 'Začni dan v tišini z Bogom.', en: 'Begin the day in quiet with God.' },
    url: '/faith?tab=prayer',
  },
  bible_reading: {
    title: { sl: 'Sveto pismo', en: 'Bible reading' },
    body: { sl: 'Čas je za današnji odlomek.', en: 'Time for today’s passage.' },
    url: '/modals/bible',
  },
  gratitude: {
    title: { sl: 'Hvaležnost', en: 'Gratitude' },
    body: { sl: 'Zapiši tri stvari, za katere si danes hvaležen.', en: 'Write down three things you are grateful for today.' },
    url: '/modals/gratitude',
  },
  fitness: {
    title: { sl: 'Trening', en: 'Training' },
    body: { sl: 'Čas je za gibanje. Poskrbi za svoje telo.', en: 'Time to move. Take care of your body.' },
    url: '/modals/fitness',
  },
  water: {
    title: { sl: 'Voda', en: 'Water' },
    body: { sl: 'Popij kozarec vode.', en: 'Drink a glass of water.' },
    url: '/',
  },
  study: {
    title: { sl: 'Učenje', en: 'Study' },
    body: { sl: 'Vzemi si čas za osebno rast in fokus.', en: 'Make time for growth and focus.' },
    url: '/modals/focus',
  },
  weekly_review: {
    title: { sl: 'Pregled tedna', en: 'Weekly review' },
    body: { sl: 'Kaj si ta teden res dosegel? Bodi iskren do sebe.', en: 'What did you really achieve this week? Be honest with yourself.' },
    url: '/modals/weekly-review',
  },
};

export interface ScheduledReminder {
  id: string;
  type: ReminderType;
  time: string;
  recurrence: ReminderConfig['recurrence'];
  /** 0 = Sunday; used for weekly reminders. */
  weekday: number;
  anchorDate: string;
  title: string;
  bodies: string[];
  url: string;
}

export interface ReminderSchedule {
  timezone: string;
  reminders: ScheduledReminder[];
}

export function getReminderConfigs(settings: UserSettings): ReminderConfig[] {
  return settings.reminderConfigs && settings.reminderConfigs.length > 0
    ? settings.reminderConfigs
    : createDefaultReminderConfigs(settings.timezone || 'Europe/Ljubljana');
}

/** Builds the language-resolved schedule of enabled reminders. */
export function buildReminderSchedule(settings: UserSettings): ReminderSchedule {
  const en = settings.language === 'en';
  const pick = (c: Copy) => (en ? c.en : c.sl);
  const custom = (settings.customReminders || []).filter((m) => m.active !== false).map((m) => (en ? m.textEn || m.textSl : m.textSl));
  const motivation = RANDOM_MOTIVATION_MESSAGES.map((m) => (en ? m.en : m.sl));
  const timezone = settings.timezone || 'Europe/Ljubljana';

  const reminders = getReminderConfigs(settings)
    .filter((rc) => rc.enabled && /^\d{2}:\d{2}$/.test(rc.localTime))
    .map<ScheduledReminder>((rc) => {
      const c = CONTENT[rc.type];
      const base = pick(c.body);
      const bodies = c.motivational ? [base, ...custom, ...(custom.length ? [] : motivation.slice(0, 12))] : [base];
      return {
        id: rc.id,
        type: rc.type,
        time: rc.localTime,
        recurrence: rc.recurrence,
        weekday: rc.type === 'weekly_review' ? settings.weeklyReviewDay ?? 0 : 0,
        anchorDate: rc.anchorDate || settings.visionReminderAnchorDate || '',
        title: pick(c.title),
        bodies,
        url: c.url,
      };
    });
  return { timezone, reminders };
}

/** Stable key of everything the server needs, to avoid redundant uploads. */
export function scheduleSignature(s: ReminderSchedule) {
  return JSON.stringify(s);
}

/* --------------------------------- Timing --------------------------------- */

export function localNow(timezone: string, now = new Date()) {
  let tz = timezone;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    tz = 'Europe/Ljubljana';
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
    weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday')),
  };
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}

/** True when the reminder falls on this local day (ignores time of day). */
export function isReminderDay(r: ScheduledReminder, local: { date: string; weekday: number }) {
  if (r.recurrence === 'weekly') return local.weekday === r.weekday;
  if (r.recurrence === 'every_14_days') {
    if (!r.anchorDate) return false;
    const d = daysBetween(r.anchorDate, local.date);
    return d >= 0 && d % 14 === 0;
  }
  return true;
}

/** Minutes since the reminder's time today (negative = not yet). */
export function minutesLate(r: ScheduledReminder, local: { minutes: number }) {
  const [h, m] = r.time.split(':').map(Number);
  return local.minutes - (h * 60 + m);
}

/** Deterministic body for a given day (matches the server). */
export function pickBody(r: ScheduledReminder, date: string) {
  const list = r.bodies.length ? r.bodies : [''];
  let h = 0;
  const seed = `${r.id}|${date}`;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return list[h % list.length];
}
