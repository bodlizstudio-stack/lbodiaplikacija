import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { DEFAULT_DISCIPLINE_PRIVACY } from '../../src/data/faithData';
import { NOFAP_MILESTONES } from '../../src/data/seedData';
import { calculateNoFapStreak, getDayOfWeek, parseDateStringUTCNoon } from '../../src/utils/dateUtils';
import { Badge, Button, Card, CardHeader, Dialog, Icon, Input, ProgressBar, Stat, Switch, Textarea, cx, slDays, useGo, useLang, useToast } from '../../src/ui';

/** ISO (UTC) → value for <input type="datetime-local"> in local time. */
function toLocalInput(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Isolated 1s ticker so the rest of the page doesn't re-render every second. */
function LiveCounter({ startIso }: { startIso: string }) {
  const { L } = useLang();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = calculateNoFapStreak(startIso, now);
  const cells = [
    { v: String(s.days), l: L('dni', 'days') },
    { v: String(s.hours).padStart(2, '0'), l: L('ur', 'hrs') },
    { v: String(s.minutes).padStart(2, '0'), l: 'min' },
    { v: String(s.seconds).padStart(2, '0'), l: L('sek', 'sec') },
  ];
  return (
    <div className="grid grid-cols-4 gap-px overflow-hidden rounded-lg border border-line bg-line" role="timer" aria-live="off">
      {cells.map((c) => (
        <div key={c.l} className="bg-surface-2 px-2 py-4 text-center">
          <span className="tabular block text-3xl font-semibold tracking-tight text-fg sm:text-4xl">{c.v}</span>
          <span className="text-xs text-fg-3">{c.l}</span>
        </div>
      ))}
    </div>
  );
}

const WEEKDAYS_SL = ['P', 'T', 'S', 'Č', 'P', 'S', 'N'];
const WEEKDAYS_EN = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function DisciplinePurityScreen() {
  const params = useLocalSearchParams<{ emergency?: string }>();
  const { state, todayDateStr, setNoFapStartDate, resetNoFapStreak, updateDisciplinePrivacy } = useApp();
  const { lang, L } = useLang();
  const toast = useToast();
  const go = useGo();
  const privacy = state.settings.disciplinePrivacy || DEFAULT_DISCIPLINE_PRIVACY;
  const startIso = state.nofapState.startTimestamp;

  // Day-resolution values (recomputed on render; the live counter ticks separately).
  const streak = calculateNoFapStreak(startIso, Date.now());
  const longestDays = Math.floor(Math.max(state.nofapState.longestStreakSeconds, streak.totalSeconds) / 86400);
  const totalDays = Math.floor((state.nofapHistory.reduce((a, h) => a + h.durationSeconds, 0) + streak.totalSeconds) / 86400);
  const next = NOFAP_MILESTONES.find((m) => m.days > streak.days) || NOFAP_MILESTONES[NOFAP_MILESTONES.length - 1];
  const prev = [...NOFAP_MILESTONES].reverse().find((m) => m.days <= streak.days);
  const toNextPct = prev ? ((streak.days - prev.days) / Math.max(1, next.days - prev.days)) * 100 : (streak.days / next.days) * 100;
  const goalDays = privacy.personalGoalDays || 365;

  // Settings dialog
  const [setupOpen, setSetupOpen] = useState(false);
  const [startInput, setStartInput] = useState('');
  const [reason, setReason] = useState(privacy.personalReason);
  const [goalInput, setGoalInput] = useState(String(goalDays));
  const [titleInput, setTitleInput] = useState(privacy.customTitle);
  const [setupErrors, setSetupErrors] = useState<{ date?: string; goal?: string }>({});

  // Reset dialog
  const [resetOpen, setResetOpen] = useState(false);
  const [resetReason, setResetReason] = useState('');
  const [encouragement, setEncouragement] = useState(false);

  // Support ("I need strength")
  const [supportOpen, setSupportOpen] = useState(params.emergency === '1');
  const [breathLeft, setBreathLeft] = useState(60);
  const [breathing, setBreathing] = useState(params.emergency === '1');
  const breathEnd = useRef<number | null>(null);
  useEffect(() => {
    if (!supportOpen || !breathing) return;
    breathEnd.current = Date.now() + breathLeft * 1000;
    const id = setInterval(() => {
      const left = Math.max(0, Math.round(((breathEnd.current || 0) - Date.now()) / 1000));
      setBreathLeft(left);
      if (left === 0) setBreathing(false);
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supportOpen, breathing]);
  const breathPhase = (() => {
    const t = (60 - breathLeft) % 14;
    return t < 4 ? L('Vdihni', 'Breathe in') : t < 8 ? L('Zadrži', 'Hold') : L('Izdihni', 'Breathe out');
  })();

  // Calendar
  const todayObj = parseDateStringUTCNoon(todayDateStr);
  const [calYear, setCalYear] = useState(todayObj.getUTCFullYear());
  const [calMonth, setCalMonth] = useState(todayObj.getUTCMonth());
  const cells = useMemo(() => {
    const first = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-01`;
    const dow = getDayOfWeek(first);
    const lead = dow === 0 ? 6 : dow - 1;
    const count = new Date(Date.UTC(calYear, calMonth + 1, 0)).getUTCDate();
    const list: (string | null)[] = Array(lead).fill(null);
    for (let d = 1; d <= count; d++) list.push(`${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    return list;
  }, [calYear, calMonth]);
  const startDay = startIso.slice(0, 10);
  const setbacks = useMemo(() => new Set(state.nofapHistory.map((h) => h.endTimestamp.slice(0, 10))), [state.nofapHistory]);
  const monthLabel = new Date(Date.UTC(calYear, calMonth, 15)).toLocaleDateString(L('sl-SI', 'en-GB'), { month: 'long', year: 'numeric' });
  const shiftMonth = (d: number) => {
    const m = calMonth + d;
    setCalYear(calYear + Math.floor(m / 12));
    setCalMonth(((m % 12) + 12) % 12);
  };

  const openSetup = () => {
    setStartInput(toLocalInput(startIso));
    setReason(privacy.personalReason);
    setGoalInput(String(goalDays));
    setTitleInput(privacy.customTitle);
    setSetupErrors({});
    setSetupOpen(true);
  };

  const saveSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = new Date(startInput);
    const g = parseInt(goalInput, 10);
    const errs: typeof setupErrors = {};
    if (!startInput || isNaN(parsed.getTime()) || parsed.getTime() > Date.now()) errs.date = L('Vnesi veljaven datum in uro v preteklosti.', 'Enter a valid date and time in the past.');
    if (!(g > 0)) errs.goal = L('Cilj mora biti pozitivno število dni.', 'The goal must be a positive number of days.');
    setSetupErrors(errs);
    if (Object.keys(errs).length) return;
    if (parsed.toISOString() !== new Date(startIso).toISOString()) await setNoFapStartDate(parsed.toISOString());
    await updateDisciplinePrivacy({
      personalReason: reason.trim() || privacy.personalReason,
      personalGoalDays: g,
      customTitle: titleInput.trim() || L('Disciplina in čistost', 'Discipline & purity'),
    });
    setSetupOpen(false);
    toast.success(L('Nastavitve so shranjene.', 'Settings saved.'));
  };

  const confirmReset = async () => {
    await resetNoFapStreak(resetReason.trim());
    setResetReason('');
    setResetOpen(false);
    setEncouragement(true);
  };

  const title = privacy.customTitle || L('Disciplina in čistost', 'Discipline & purity');

  return (
    <AppShell
      title={title}
      description={L('Zasebna zaveza. Vidna samo tebi na tej napravi.', 'A private commitment. Visible only to you on this device.')}
      back
      section={L('Več', 'More')}
      actions={
        <Button variant="outline" icon="settings" onClick={openSetup}>
          {L('Nastavi', 'Set up')}
        </Button>
      }
    >
      {encouragement ? (
        <Card className="border-accent/40">
          <div className="flex items-start gap-3">
            <Icon name="heart" size={18} className="mt-1 shrink-0 text-accent-text" />
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold text-fg">{L('En padec ne izbriše vsega napredka. Vstani in nadaljuj.', 'One setback does not erase your progress. Rise and keep walking.')}</p>
              <p className="scripture mt-1 text-sm text-fg-2">
                {L('»Kajti sedemkrat pade pravični in spet vstane.« — Prg 24,16', '“For a just man falleth seven times, and riseth up again.” — Proverbs 24:16')}
              </p>
            </div>
            <Button size="sm" variant="ghost" iconOnly icon="x" aria-label={L('Zapri', 'Close')} onClick={() => setEncouragement(false)} />
          </div>
        </Card>
      ) : null}

      <Card>
        <LiveCounter startIso={startIso} />
        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between text-sm">
            <span className="text-fg-2">
              {L('Naslednji mejnik', 'Next milestone')}: <span className="font-medium text-fg">{lang === 'en' ? next.titleEn : next.titleSl}</span>
            </span>
            <span className="tabular text-fg-3">{Math.max(0, next.days - streak.days)} {L('dni do cilja', 'days to go')}</span>
          </div>
          <ProgressBar value={toNextPct} label={L('Napredek do naslednjega mejnika', 'Progress to next milestone')} />
        </div>
        <div className="mt-5 grid grid-cols-3 gap-4 border-t border-line pt-4">
          <Stat label={L('Začetek', 'Started')} value={<span className="text-base">{startDay}</span>} />
          <Stat label={L('Najdaljši niz', 'Longest streak')} value={lang === 'en' ? `${longestDays} d` : slDays(longestDays)} />
          <Stat label={L('Skupaj', 'Total')} value={lang === 'en' ? `${totalDays} d` : slDays(totalDays)} hint={L(`cilj ${goalDays}`, `goal ${goalDays}`)} />
        </div>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Button
            variant="primary"
            size="lg"
            icon="shield"
            className="sm:flex-1"
            onClick={() => {
              setBreathLeft(60);
              setBreathing(true);
              setSupportOpen(true);
            }}
          >
            {L('Potrebujem moč', 'I need strength')}
          </Button>
          <Button variant="outline" size="lg" onClick={() => setResetOpen(true)}>
            {L('Zabeleži padec', 'Record a setback')}
          </Button>
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-fg-3">
          <Icon name="compass" size={14} />
          {L('Zakaj sem začel', 'Why I started')}
        </div>
        <p className="scripture mt-2 text-lg text-fg">{privacy.personalReason}</p>
      </Card>

      <Card>
        <CardHeader
          title={monthLabel}
          action={
            <>
              <Button size="sm" variant="ghost" iconOnly icon="chevron-left" aria-label={L('Prejšnji mesec', 'Previous month')} onClick={() => shiftMonth(-1)} />
              <Button size="sm" variant="ghost" iconOnly icon="chevron-right" aria-label={L('Naslednji mesec', 'Next month')} onClick={() => shiftMonth(1)} />
            </>
          }
        />
        <div className="mt-4 grid grid-cols-7 gap-1 text-center">
          {(lang === 'en' ? WEEKDAYS_EN : WEEKDAYS_SL).map((d, i) => (
            <span key={i} className="pb-1 text-xs font-medium text-fg-3" aria-hidden="true">
              {d}
            </span>
          ))}
          {cells.map((d, i) => {
            if (!d) return <span key={`e${i}`} />;
            const setback = setbacks.has(d);
            const progress = !setback && d >= startDay && d <= todayDateStr;
            return (
              <span
                key={d}
                aria-label={`${d}: ${setback ? L('padec', 'setback') : progress ? L('dan zvestobe', 'faithful day') : L('ni podatka', 'no data')}`}
                className={cx(
                  'tabular flex aspect-square items-center justify-center rounded-md text-sm',
                  setback ? 'bg-danger-soft font-medium text-danger' : progress ? 'bg-success-soft font-medium text-success' : 'text-fg-3',
                  d === todayDateStr && 'ring-1 ring-fg'
                )}
              >
                {Number(d.slice(8))}
              </span>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-xs text-fg-2">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-success" />{L('Dan zvestobe', 'Faithful day')}</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-danger" />{L('Padec', 'Setback')}</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-surface-3" />{L('Ni podatka', 'No data')}</span>
        </div>
      </Card>

      <Card padded={false}>
        <div className="border-b border-line px-4 py-3 sm:px-5">
          <h2 className="text-section">{L('Mejniki', 'Milestones')}</h2>
        </div>
        <ul className="divide-y divide-line">
          {NOFAP_MILESTONES.map((m) => {
            const done = streak.days >= m.days;
            return (
              <li key={m.days} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                <Icon name={done ? 'circle-check' : 'circle'} size={18} className={done ? 'text-success' : 'text-fg-3'} />
                <span className={cx('flex-1 text-sm', done ? 'text-fg' : 'text-fg-2')}>{lang === 'en' ? m.titleEn : m.titleSl}</span>
                {done ? <Badge tone="success">{L('Doseženo', 'Reached')}</Badge> : <span className="tabular text-xs text-fg-3">{m.days} d</span>}
              </li>
            );
          })}
        </ul>
      </Card>

      {state.nofapHistory.length > 0 ? (
        <Card padded={false}>
          <div className="border-b border-line px-4 py-3 sm:px-5">
            <h2 className="text-section">{L('Pretekla obdobja', 'Previous periods')}</h2>
          </div>
          <ul className="divide-y divide-line">
            {state.nofapHistory.map((h) => {
              const days = Math.floor(h.durationSeconds / 86400);
              return (
                <li key={h.id} className="px-4 py-2.5 sm:px-5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-fg">{lang === 'en' ? `${days} days` : slDays(days)}</span>
                    <span className="tabular text-fg-3">{h.endTimestamp.slice(0, 10)}</span>
                  </div>
                  {h.resetReason ? <p className="mt-0.5 text-sm text-fg-2">{h.resetReason}</p> : null}
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      <Card>
        <CardHeader title={L('Zasebnost', 'Privacy')} icon="eye-off" />
        <Switch
          className="mt-4"
          checked={privacy.hideFromDashboard}
          onChange={(v) => updateDisciplinePrivacy({ hideFromDashboard: v })}
          label={L('Skrij kartico z zaslona Danes', 'Hide the card from Today')}
          description={L('Števec ostane dostopen samo tukaj.', 'The counter stays accessible only here.')}
        />
      </Card>

      {/* Support */}
      <Dialog
        open={supportOpen}
        onClose={() => {
          setBreathing(false);
          setSupportOpen(false);
        }}
        title={L('Skušnjava ni tvoja identiteta', 'Temptation is not your identity')}
        description={L('Danes se lahko odločiš drugače.', 'Today you can choose differently.')}
        size="md"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setBreathing(false);
                setSupportOpen(false);
                go('/');
              }}
            >
              {L('Na zaslon Danes', 'Go to Today')}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setBreathing(false);
                setSupportOpen(false);
              }}
            >
              {L('Zdržal sem', 'I held on')}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <p className="scripture text-base text-fg">
            {L(
              '»Bog je zvest in ne bo dopustil, da bi bili preizkušani čez svoje moči, ampak bo dal s preizkušnjo tudi izhod.« — 1 Kor 10,13',
              '“God is faithful, who will not suffer you to be tempted above that ye are able; but will with the temptation also make a way to escape.” — 1 Cor 10:13'
            )}
          </p>
          <div className="rounded-lg border border-line bg-surface-2 p-4 text-center">
            <p className="text-xs font-medium uppercase tracking-wide text-fg-3">{L('Umiri dihanje', 'Calm your breathing')}</p>
            <p className="tabular mt-2 text-4xl font-semibold text-fg">0:{String(breathLeft).padStart(2, '0')}</p>
            <p className="mt-1 text-sm font-medium text-accent-text" aria-live="polite">
              {breathing ? breathPhase : breathLeft === 0 ? L('Dobro opravljeno.', 'Well done.') : L('4 s vdih · 4 s zadrži · 6 s izdih', '4s in · 4s hold · 6s out')}
            </p>
            <Button
              size="sm"
              variant="outline"
              className="mt-3"
              icon={breathing ? 'pause' : 'play'}
              onClick={() => {
                if (breathLeft === 0) setBreathLeft(60);
                setBreathing((b) => !b);
              }}
            >
              {breathing ? L('Premor', 'Pause') : L('Začni', 'Start')}
            </Button>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-fg-3">{L('Kratka molitev', 'A short prayer')}</p>
            <p className="scripture mt-1.5 text-base text-fg-2">
              {L(
                'Gospod Jezus, v tem trenutku sem šibak, a Ti si moja moč. Umiri moje misli, očisti moje srce in mi daj pogum, da zaprem ta zaslon in stopim na svetlobo. Amen.',
                'Lord Jesus, right now I am weak, but You are my strength. Calm my thoughts, cleanse my heart, and give me courage to close this screen and step into the light. Amen.'
              )}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-fg-3">{L('Tvoj razlog', 'Your reason')}</p>
            <p className="mt-1.5 text-sm text-fg">{privacy.personalReason}</p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-fg-3">{L('Naredi zdaj', 'Do this now')}</p>
            <ul className="mt-1.5 space-y-1.5 text-sm text-fg">
              {[
                L('Odloži telefon v drug prostor za 15 minut.', 'Put your phone in another room for 15 minutes.'),
                L('Pojdi na kratek sprehod ali spij kozarec hladne vode.', 'Take a short walk or drink a glass of cold water.'),
                L('Pokliči ali piši prijatelju, ki mu zaupaš.', 'Call or text a friend you trust.'),
              ].map((x) => (
                <li key={x} className="flex gap-2">
                  <Icon name="check" size={15} className="mt-0.5 shrink-0 text-accent-text" />
                  {x}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Dialog>

      {/* Setup */}
      <Dialog
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        title={L('Začetek in namen', 'Start and purpose')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSetupOpen(false)}>
              {L('Prekliči', 'Cancel')}
            </Button>
            <Button variant="primary" type="submit" form="nofap-setup">
              {L('Shrani', 'Save')}
            </Button>
          </>
        }
      >
        <form id="nofap-setup" onSubmit={saveSetup} noValidate className="space-y-4">
          <Input type="datetime-local" label={L('Začetek (datum in ura)', 'Start (date and time)')} value={startInput} max={toLocalInput(new Date().toISOString())} error={setupErrors.date} onChange={(e) => setStartInput(e.target.value)} />
          <Textarea label={L('Zakaj sem začel?', 'Why did I start?')} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input type="number" inputMode="numeric" min={1} label={L('Osebni cilj (dni)', 'Personal goal (days)')} value={goalInput} error={setupErrors.goal} onChange={(e) => setGoalInput(e.target.value)} />
            <Input label={L('Naslov', 'Title')} hint={L('Lahko nevtralen, npr. »Disciplina«', 'Can be neutral, e.g. “Discipline”')} value={titleInput} onChange={(e) => setTitleInput(e.target.value)} />
          </div>
        </form>
      </Dialog>

      {/* Reset */}
      <Dialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={L('Iskren zapis padca', 'Record a setback honestly')}
        description={L(
          'Tvoj pretekli napredek in najdaljši niz ostaneta shranjena. Bog te ne meri po popolnosti.',
          'Your past progress and longest streak stay saved. God does not measure you by perfection.'
        )}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetOpen(false)}>
              {L('Prekliči', 'Cancel')}
            </Button>
            <Button variant="danger" onClick={confirmReset}>
              {L('Potrdi in začni znova', 'Confirm and restart')}
            </Button>
          </>
        }
      >
        <Textarea
          label={L('Kaj se lahko naučiš?', 'What can you learn?')}
          optionalLabel={L('neobvezno, zasebno', 'optional, private')}
          rows={3}
          value={resetReason}
          onChange={(e) => setResetReason(e.target.value)}
        />
      </Dialog>
    </AppShell>
  );
}
