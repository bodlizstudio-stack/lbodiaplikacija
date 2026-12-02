import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useApp } from '../store/AppContext';
import { buildReminderSchedule, isReminderDay, localNow, minutesLate, pickBody, scheduleSignature } from '../services/reminders';
import { enableNotifications, getNotificationSupport, hasPushSubscription, isIOS, showLocalNotification, syncPushSchedule } from '../services/webPush';
import { Button, Dialog, Icon, useLang, useToast } from '../ui';

const PROMPT_KEY = 'lbodi-notif-prompt';
const PROMPT_SNOOZE_MS = 3 * 86400000;
/** Reminders missed by more than this are not added to the inbox. */
const INBOX_CATCH_UP_MIN = 180;
/** A local system notification is only shown when the reminder is this fresh. */
const LOCAL_ALERT_MIN = 10;

function promptSnoozed() {
  try {
    const v = localStorage.getItem(PROMPT_KEY);
    if (!v) return false;
    if (v === 'done') return true;
    return Date.now() - Number(v) < PROMPT_SNOOZE_MS;
  } catch {
    return false;
  }
}

function setPrompt(value: 'done' | 'later') {
  try {
    localStorage.setItem(PROMPT_KEY, value === 'done' ? 'done' : String(Date.now()));
  } catch {
    /* ignore */
  }
}

/**
 * Runs while the app is unlocked:
 *  - delivers due reminders into the in-app inbox (and as system notifications
 *    when this device has no server push subscription),
 *  - keeps the server's push schedule in sync with reminder settings,
 *  - asks for notification permission on first open (or explains how to
 *    install on iPhone, where web notifications require the home screen app).
 */
export function ReminderEngine() {
  const { state, pushInAppNotification } = useApp();
  const { L } = useLang();
  const toast = useToast();
  const web = Platform.OS === 'web' && typeof window !== 'undefined';

  const schedule = useMemo(() => buildReminderSchedule(state.settings), [state.settings]);
  const signature = useMemo(() => scheduleSignature(schedule), [schedule]);

  /* ------------------------------ Push status ------------------------------ */
  const pushActive = useRef(false);
  useEffect(() => {
    if (!web) return;
    hasPushSubscription().then((v) => (pushActive.current = v));
  }, [web]);

  /* --------------------------- Schedule → server --------------------------- */
  useEffect(() => {
    if (!web || state.settings.notificationsEnabled === false) return;
    const t = setTimeout(() => {
      syncPushSchedule(schedule).then((ok) => {
        if (ok) pushActive.current = true;
      });
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [web, signature, state.settings.notificationsEnabled]);

  /* ------------------------------ Local ticker ----------------------------- */
  const latest = useRef({ schedule, inbox: state.inAppNotifications || [], enabled: state.settings.notificationsEnabled });
  latest.current = { schedule, inbox: state.inAppNotifications || [], enabled: state.settings.notificationsEnabled };
  const fired = useRef(new Set<string>());

  useEffect(() => {
    if (!web) return;
    const tick = () => {
      const { schedule: s, inbox, enabled } = latest.current;
      if (enabled === false) return;
      const local = localNow(s.timezone);
      for (const r of s.reminders) {
        if (!isReminderDay(r, local)) continue;
        const late = minutesLate(r, local);
        if (late < 0 || late > INBOX_CATCH_UP_MIN) continue;
        const key = `${local.date}|${r.type}`;
        if (fired.current.has(key) || inbox.some((n) => n.date === local.date && n.reminderType === r.type)) continue;
        fired.current.add(key);
        const body = pickBody(r, local.date);
        pushInAppNotification({ reminderType: r.type, title: r.title, body, date: local.date, route: r.url });
        if (late <= LOCAL_ALERT_MIN && !pushActive.current) showLocalNotification(r.title, body, r.url, `lbodi-${r.id}`);
      }
    };
    tick();
    const id = setInterval(tick, 30000);
    const onVis = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [web, pushInAppNotification]);

  /* ---------------------------- First-open prompt --------------------------- */
  const [prompt, setPromptOpen] = useState<null | 'ask' | 'install'>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!web || promptSnoozed()) return;
    const support = getNotificationSupport();
    if (support !== 'default' && support !== 'needs-install') return;
    const t = setTimeout(() => setPromptOpen(support === 'needs-install' ? 'install' : 'ask'), 1200);
    return () => clearTimeout(t);
  }, [web]);

  const later = () => {
    setPrompt('later');
    setPromptOpen(null);
  };

  const enable = async () => {
    setBusy(true);
    const res = await enableNotifications(schedule);
    setBusy(false);
    if (res.permission === 'granted') {
      setPrompt('done');
      setPromptOpen(null);
      if (res.push === 'subscribed') {
        pushActive.current = true;
        toast.success(L('Opomniki so vklopljeni. Prišli bodo tudi, ko je aplikacija zaprta.', 'Reminders are on. They will arrive even when the app is closed.'));
      } else {
        toast.success(L('Obvestila so dovoljena.', 'Notifications allowed.'));
        if (res.push === 'server-not-configured') {
          toast.info(L('Strežnik za potisna obvestila še ni nastavljen, zato opomniki zaenkrat delujejo le pri odprti aplikaciji.', 'The push server is not set up yet, so reminders only work while the app is open for now.'));
        }
      }
    } else if (res.permission === 'denied') {
      setPrompt('done');
      setPromptOpen(null);
      toast.error(
        L(
          'Obvestila so zavrnjena. Vklopiš jih lahko v nastavitvah telefona (Nastavitve → Obvestila → LBODI).',
          'Notifications were blocked. You can enable them in your phone settings (Settings → Notifications → LBODI).'
        )
      );
    } else {
      setBusy(false);
    }
  };

  const enabledCount = schedule.reminders.length;

  return (
    <Dialog
      open={prompt !== null}
      onClose={later}
      dismissible={!busy}
      title={prompt === 'install' ? L('Namesti LBODI na začetni zaslon', 'Add LBODI to your home screen') : L('Vklopi opomnike', 'Turn on reminders')}
      description={
        prompt === 'install'
          ? L('Na iPhonu obvestila delujejo samo, ko aplikacijo odpreš z začetnega zaslona.', 'On iPhone, notifications only work when the app is opened from the home screen.')
          : L(
              `LBODI te bo opomnil na molitev, hvaležnost in navade ob pravem času (${enabledCount} aktivnih opomnikov).`,
              `LBODI will remind you about prayer, gratitude and habits at the right time (${enabledCount} active reminders).`
            )
      }
      footer={
        prompt === 'install' ? (
          <Button variant="primary" onClick={later}>
            {L('Razumem', 'Got it')}
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={later} disabled={busy}>
              {L('Kasneje', 'Later')}
            </Button>
            <Button variant="primary" icon="bell-ring" onClick={enable} loading={busy}>
              {L('Vklopi obvestila', 'Enable notifications')}
            </Button>
          </>
        )
      }
    >
      {prompt === 'install' ? (
        <ol className="space-y-3 text-sm text-fg-2">
          {[
            { icon: 'upload' as const, text: L('V Safariju tapni gumb Deli (kvadrat s puščico).', 'In Safari, tap the Share button (square with an arrow).') },
            { icon: 'plus' as const, text: L('Izberi »Dodaj na začetni zaslon«.', 'Choose “Add to Home Screen”.') },
            { icon: 'house' as const, text: L('Odpri LBODI z ikone na začetnem zaslonu. Takrat te bo vprašal za obvestila.', 'Open LBODI from the home screen icon. It will then ask for notifications.') },
          ].map((s, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
                <Icon name={s.icon} size={16} />
              </span>
              <span className="pt-1.5">
                <span className="font-semibold text-fg">{i + 1}.</span> {s.text}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <ul className="space-y-2 text-sm text-fg-2">
          {schedule.reminders.slice(0, 6).map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2/60 px-3 py-2">
              <span className="truncate text-fg">{r.title}</span>
              <span className="tabular shrink-0 text-fg-3">{r.time}</span>
            </li>
          ))}
          {isIOS() ? (
            <li className="pt-1 text-xs text-fg-3">
              {L('Po tapu na gumb te bo iPhone vprašal za dovoljenje. Izberi »Dovoli«.', 'After tapping the button, iPhone will ask for permission. Choose “Allow”.')}
            </li>
          ) : null}
        </ul>
      )}
    </Dialog>
  );
}
