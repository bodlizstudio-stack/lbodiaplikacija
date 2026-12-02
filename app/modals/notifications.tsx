import React, { useEffect, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { DEFAULT_REMINDER_CONFIGS_FALLBACK } from './_notificationsHelper';
import { buildReminderSchedule } from '../../src/services/reminders';
import { NotificationSupport, enableNotifications, getNotificationSupport, hasPushSubscription, sendTestPush } from '../../src/services/webPush';
import { ReminderType } from '../../src/types';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Icon,
  Input,
  Notice,
  Segmented,
  cx,
  useConfirm,
  useGo,
  useLang,
  useToast,
} from '../../src/ui';

const REMINDER_LABELS: Record<ReminderType, { sl: string; en: string; descSl: string; descEn: string }> = {
  morning: { sl: 'Jutranji opomnik', en: 'Morning reminder', descSl: 'Vera in namen za nov dan.', descEn: 'Faith and purpose for the new day.' },
  midday: { sl: 'Opoldanski opomnik', en: 'Midday reminder', descSl: 'Spomni se, zakaj si začel.', descEn: 'Remember why you started.' },
  evening: { sl: 'Večerni opomnik', en: 'Evening reminder', descSl: 'Hvaležnost in molitev pred spanjem.', descEn: 'Gratitude and prayer before sleep.' },
  biweekly_vision: { sl: 'Vizija na 14 dni', en: '14-day vision', descSl: 'Ali še gradiš življenje, ki si ga želiš?', descEn: 'Are you still building the life you want?' },
  morning_prayer: { sl: 'Jutranja molitev', en: 'Morning prayer', descSl: 'Tiha jutranja molitev.', descEn: 'A quiet morning prayer.' },
  bible_reading: { sl: 'Branje Svetega pisma', en: 'Bible reading', descSl: 'Dnevni odlomek.', descEn: 'Daily passage.' },
  gratitude: { sl: 'Dnevnik hvaležnosti', en: 'Gratitude journal', descSl: 'Zapiši blagoslove dneva.', descEn: 'Write down the day’s blessings.' },
  fitness: { sl: 'Trening in gibanje', en: 'Training & movement', descSl: 'Skrb za telo.', descEn: 'Care for your body.' },
  water: { sl: 'Pitje vode', en: 'Water', descSl: 'Opomnik za hidracijo.', descEn: 'Hydration reminder.' },
  study: { sl: 'Učenje in branje', en: 'Study & reading', descSl: 'Čas za osebno rast.', descEn: 'Time for personal growth.' },
  weekly_review: { sl: 'Nedeljski pregled tedna', en: 'Weekly review', descSl: 'Pregled navad in hvaležnosti.', descEn: 'Review habits and gratitude.' },
};

type Tab = 'inbox' | 'schedule' | 'library';

export default function NotificationsModalScreen() {
  const { state, updateReminderConfig, markNotificationRead, markAllNotificationsRead, addCustomReminderMessage, deleteCustomReminderMessage } =
    useApp();
  const { lang, L } = useLang();
  const toast = useToast();
  const confirm = useConfirm();
  const go = useGo();

  const configs =
    state.settings.reminderConfigs && state.settings.reminderConfigs.length > 0
      ? state.settings.reminderConfigs
      : DEFAULT_REMINDER_CONFIGS_FALLBACK;
  const inbox = state.inAppNotifications || [];
  const unread = inbox.filter((n) => !n.read).length;
  const messageLibrary = state.settings.customReminders || [];

  const [tab, setTab] = useState<Tab>('inbox');
  const [permStatus, setPermStatus] = useState<NotificationSupport>(() => getNotificationSupport());
  const [pushOn, setPushOn] = useState<boolean | null>(null);
  const [permBusy, setPermBusy] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const [pushInfo, setPushInfo] = useState<{ tone: 'success' | 'info' | 'warning'; text: string } | null>(null);
  const [newMsgSl, setNewMsgSl] = useState('');
  const [newMsgEn, setNewMsgEn] = useState('');
  const [msgError, setMsgError] = useState<string>();

  useEffect(() => {
    hasPushSubscription().then(setPushOn);
  }, []);

  const requestPermission = async () => {
    setPermBusy(true);
    const res = await enableNotifications(buildReminderSchedule(state.settings));
    setPermStatus(getNotificationSupport());
    setPermBusy(false);
    if (res.permission !== 'granted') {
      setPushInfo({
        tone: 'warning',
        text:
          res.permission === 'denied'
            ? L(
                'Obvestila so zavrnjena. Vklopi jih v nastavitvah telefona ali brskalnika (Obvestila → LBODI).',
                'Notifications are blocked. Enable them in your phone or browser settings (Notifications → LBODI).'
              )
            : L('Dovoljenje ni bilo podano.', 'Permission was not granted.'),
      });
      return;
    }
    setPushOn(res.push === 'subscribed');
    const text: Record<typeof res.push, { tone: 'success' | 'info' | 'warning'; text: string }> = {
      subscribed: { tone: 'success', text: L('Opomniki so vklopljeni in bodo prišli tudi, ko je aplikacija zaprta.', 'Reminders are on and will arrive even when the app is closed.') },
      'server-not-configured': {
        tone: 'info',
        text: L(
          'Obvestila so dovoljena, a strežnik za potisna obvestila še ni nastavljen. Do takrat opomniki delujejo le pri odprti aplikaciji.',
          'Notifications are allowed, but the push server is not set up yet. Until then reminders only work while the app is open.'
        ),
      },
      unavailable: {
        tone: 'info',
        text: L('Ta brskalnik ne podpira potisnih obvestil. Opomniki delujejo, ko je aplikacija odprta.', 'This browser does not support push. Reminders work while the app is open.'),
      },
      failed: { tone: 'warning', text: L('Prijava na potisna obvestila ni uspela. Poskusi znova čez trenutek.', 'Push registration failed. Try again in a moment.') },
    };
    setPushInfo(text[res.push]);
  };

  const sendTest = async () => {
    setTestBusy(true);
    const r = await sendTestPush(lang);
    setTestBusy(false);
    if (r === 'sent') toast.success(L('Testno obvestilo je poslano.', 'Test notification sent.'));
    else if (r === 'no-subscription') toast.error(L('Ta naprava še ni prijavljena na potisna obvestila.', 'This device is not subscribed to push yet.'));
    else toast.error(L('Pošiljanje ni uspelo.', 'Sending failed.'));
  };

  const permLabel: Record<NotificationSupport, string> = {
    granted: L('Dovoljeno', 'Allowed'),
    denied: L('Zavrnjeno', 'Blocked'),
    default: L('Ni še odločeno', 'Not decided'),
    unsupported: L('Ni podprto', 'Not supported'),
    'needs-install': L('Najprej dodaj na začetni zaslon', 'Add to home screen first'),
  };

  const addMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMsgSl.trim()) {
      setMsgError(L('Vpiši besedilo sporočila.', 'Enter the message text.'));
      return;
    }
    await addCustomReminderMessage(newMsgSl.trim(), newMsgEn.trim() || newMsgSl.trim());
    setNewMsgSl('');
    setNewMsgEn('');
    setMsgError(undefined);
    toast.success(L('Sporočilo je dodano.', 'Message added.'));
  };

  return (
    <AppShell
      title={L('Obvestila', 'Notifications')}
      description={L('Prejeti opomniki, urnik in knjižnica spodbud.', 'Received reminders, schedule and encouragement library.')}
      back
      section={L('Več', 'More')}
    >
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-fg-2">
              <Icon name="bell-ring" size={16} />
            </span>
            <div>
              <h2 className="text-section">{L('Obvestila na tej napravi', 'Notifications on this device')}</h2>
              <p className="mt-0.5 text-sm text-fg-2">
                {L('Stanje', 'Status')}:{' '}
                <span className={cx('font-medium', permStatus === 'granted' ? 'text-success' : permStatus === 'denied' ? 'text-danger' : 'text-fg')}>
                  {permLabel[permStatus] || permStatus}
                </span>
                {permStatus === 'granted' && pushOn !== null ? (
                  <span className="text-fg-3"> · {pushOn ? L('potisna obvestila vklopljena', 'push on') : L('samo pri odprti aplikaciji', 'only while open')}</span>
                ) : null}
              </p>
            </div>
          </div>
          {permStatus === 'default' || (permStatus === 'granted' && pushOn === false) ? (
            <Button variant="primary" icon="bell" onClick={requestPermission} loading={permBusy}>
              {permStatus === 'granted' ? L('Vklopi potisna obvestila', 'Enable push') : L('Dovoli obvestila', 'Allow notifications')}
            </Button>
          ) : permStatus === 'granted' && pushOn ? (
            <Button variant="outline" icon="send" onClick={sendTest} loading={testBusy}>
              {L('Pošlji test', 'Send test')}
            </Button>
          ) : null}
        </div>
        {permStatus === 'needs-install' ? (
          <Notice tone="info" className="mt-4" title={L('iPhone: dodaj na začetni zaslon', 'iPhone: add to home screen')}>
            {L(
              'V Safariju tapni Deli → »Dodaj na začetni zaslon«, nato odpri LBODI z ikone. Takrat lahko vklopiš obvestila.',
              'In Safari tap Share → “Add to Home Screen”, then open LBODI from the icon. You can then enable notifications.'
            )}
          </Notice>
        ) : null}
        {pushInfo ? (
          <Notice tone={pushInfo.tone} className="mt-4">
            {pushInfo.text}
          </Notice>
        ) : null}
      </Card>

      <Segmented
        label={L('Pogled', 'View')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'inbox', label: L('Prejeto', 'Inbox'), count: unread || undefined },
          { value: 'schedule', label: L('Urnik', 'Schedule') },
          { value: 'library', label: L('Spodbude', 'Messages'), count: messageLibrary.length },
        ]}
      />

      {tab === 'inbox' ? (
        <Card padded={false}>
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
            <h2 className="text-section">{L('Prejeti opomniki', 'Received reminders')}</h2>
            {unread > 0 ? (
              <Button size="sm" variant="ghost" icon="check" onClick={() => markAllNotificationsRead()}>
                {L('Označi vse kot prebrano', 'Mark all read')}
              </Button>
            ) : null}
          </div>
          {inbox.length === 0 ? (
            <EmptyState
              icon="bell-off"
              title={L('Ni obvestil', 'No notifications')}
              description={L('Opomniki, ki jih prejmeš, se bodo prikazali tukaj.', 'Reminders you receive will appear here.')}
            />
          ) : (
            <ul className="divide-y divide-line">
              {inbox.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={async () => {
                      await markNotificationRead(n.id);
                      if (n.route) go(n.route);
                    }}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors duration-fast hover:bg-surface-2/70 sm:px-5"
                  >
                    <span
                      aria-hidden="true"
                      className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-accent')}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className={cx('truncate text-sm', n.read ? 'text-fg-2' : 'font-medium text-fg')}>{n.title}</span>
                        <span className="tabular shrink-0 text-xs text-fg-3">{n.date}</span>
                      </span>
                      <span className="mt-0.5 block text-sm text-fg-2">{n.body}</span>
                    </span>
                    {!n.read ? <span className="sr-only">{L('Neprebrano', 'Unread')}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      {tab === 'schedule' ? (
        <Card padded={false}>
          <div className="border-b border-line px-4 py-3 sm:px-5">
            <h2 className="text-section">{L('Urnik opomnikov', 'Reminder schedule')}</h2>
            <p className="mt-0.5 text-sm text-fg-2">{L('Čas je v tvojem časovnem pasu.', 'Times use your time zone.')}</p>
          </div>
          <ul className="divide-y divide-line">
            {configs.map((rc) => {
              const info = REMINDER_LABELS[rc.type];
              const id = `rc-${rc.id}`;
              return (
                <li key={rc.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <label htmlFor={id} className="block text-sm font-medium text-fg">
                      {info ? L(info.sl, info.en) : rc.type}
                    </label>
                    <span className="block truncate text-xs text-fg-2">{info ? L(info.descSl, info.descEn) : ''}</span>
                  </div>
                  <input
                    id={id}
                    type="time"
                    value={rc.localTime}
                    disabled={!rc.enabled}
                    onChange={(e) => e.target.value && updateReminderConfig(rc.id, { localTime: e.target.value })}
                    className="input tabular h-9 w-[104px] px-2 text-center disabled:opacity-50"
                    aria-label={L('Čas', 'Time')}
                  />
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rc.enabled}
                    aria-label={info ? L(info.sl, info.en) : rc.type}
                    onClick={() => updateReminderConfig(rc.id, { enabled: !rc.enabled })}
                    className={cx(
                      'relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors duration-fast',
                      rc.enabled ? 'border-accent bg-accent' : 'border-line-strong bg-surface-3'
                    )}
                  >
                    <span
                      className={cx(
                        'inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-fast',
                        rc.enabled ? 'translate-x-[18px]' : 'translate-x-[3px]'
                      )}
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      {tab === 'library' ? (
        <>
          <Card>
            <form onSubmit={addMessage} noValidate className="space-y-3">
              <CardHeader
                title={L('Novo sporočilo', 'New message')}
                description={L('Opomniki naključno izberejo eno izmed teh spodbud.', 'Reminders pick one of these messages at random.')}
              />
              <Input
                label={L('Besedilo (slovensko)', 'Text (Slovenian)')}
                value={newMsgSl}
                error={msgError}
                onChange={(e) => {
                  setNewMsgSl(e.target.value);
                  setMsgError(undefined);
                }}
              />
              <Input
                label={L('Angleška različica', 'English version')}
                optionalLabel={L('neobvezno', 'optional')}
                value={newMsgEn}
                onChange={(e) => setNewMsgEn(e.target.value)}
              />
              <div className="flex justify-end">
                <Button type="submit" variant="primary" icon="plus">
                  {L('Dodaj', 'Add')}
                </Button>
              </div>
            </form>
          </Card>
          <Card padded={false}>
            {messageLibrary.length === 0 ? (
              <EmptyState icon="message-square" title={L('Knjižnica je prazna', 'Library is empty')} />
            ) : (
              <ul className="divide-y divide-line">
                {messageLibrary.map((m) => (
                  <li key={m.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-fg">{lang === 'sl' ? m.textSl : m.textEn}</p>
                      {m.scriptureRef ? (
                        <Badge tone="accent" className="mt-1.5">
                          {m.scriptureRef}
                        </Badge>
                      ) : null}
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      iconOnly
                      icon="trash-2"
                      aria-label={L('Izbriši sporočilo', 'Delete message')}
                      onClick={async () => {
                        const ok = await confirm({
                          title: L('Izbrišem sporočilo?', 'Delete message?'),
                          confirmLabel: L('Izbriši', 'Delete'),
                          tone: 'danger',
                        });
                        if (ok) deleteCustomReminderMessage(m.id);
                      }}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      ) : null}
    </AppShell>
  );
}
