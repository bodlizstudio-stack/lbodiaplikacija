import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { HabitCheckRow, isGymRecord } from '../../src/components/HabitCheckRow';
import { AUTHENTIC_BIBLE_VERSES } from '../../src/data/seedData';
import {
  DAILY_REFLECTION_QUESTIONS,
  DEFAULT_DASHBOARD_SECTIONS,
  DEFAULT_DISCIPLINE_PRIVACY,
} from '../../src/data/faithData';
import {
  calculateCompletedDaysStreak,
  calculateNext14DayReminder,
  calculateNoFapStreak,
  getDailyReflectionIndex,
  getDailyScriptureIndex,
  getLjubljanaHour,
  isEveningHour,
} from '../../src/utils/dateUtils';
import { DashboardSectionId } from '../../src/types';
import {
  Badge,
  Button,
  Carousel,
  Card,
  CardHeader,
  Dialog,
  EmptyState,
  Icon,
  IconName,
  NavLink,
  ProgressBar,
  ProgressRing,
  Switch,
  cx,
  useGo,
  slDays,
  useLang,
  useToast,
} from '../../src/ui';

function formatLongDate(dateStr: string, lang: 'sl' | 'en') {
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Intl.DateTimeFormat(lang === 'sl' ? 'sl-SI' : 'en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(y, m - 1, d, 12)));
  } catch {
    return dateStr;
  }
}

export default function TodayScreen() {
  const go = useGo();
  const toast = useToast();
  const { lang, L } = useLang();
  const {
    state,
    todayDateStr,
    toggleHabitCompletion,
    toggleGymRestDay,
    getGymRestDaysUsedThisWeek,
    toggleFavoriteVerse,
    saveDailyReflection,
    updateDashboardSections,
    pushInAppNotification,
  } = useApp();

  const tz = state.settings.timezone || 'Europe/Ljubljana';
  const hour = getLjubljanaHour(new Date(), tz);
  const isEvening = isEveningHour(tz);
  const name = (state.settings.profileName || 'Luka').split(' ')[0];
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const greeting =
    hour < 11 ? L(`Dobro jutro, ${name}`, `Good morning, ${name}`) : hour < 18 ? L(`Dober dan, ${name}`, `Good afternoon, ${name}`) : L(`Dober večer, ${name}`, `Good evening, ${name}`);
  const greetingSub = isEvening
    ? L('Zaključi dan v miru, hvaležnosti in molitvi.', 'Close the day in peace, gratitude and prayer.')
    : L('Bog ti je podaril nov dan. Danes je nova priložnost za rast.', 'God has given you a new day — another chance to grow.');

  /* ----------------------------- Today's habits ----------------------------- */
  const todayRecords = useMemo(
    () => state.dailyHabitRecords.filter((r) => r.date === todayDateStr),
    [state.dailyHabitRecords, todayDateStr]
  );
  const completed = todayRecords.filter((r) => r.completed).length;
  const scheduled = todayRecords.length;
  const pct = scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0;
  const streak = useMemo(
    () => calculateCompletedDaysStreak(state.dailySummaries, todayDateStr),
    [state.dailySummaries, todayDateStr]
  );
  const restUsed = getGymRestDaysUsedThisWeek(todayDateStr);
  const [showAllHabits, setShowAllHabits] = useState(false);
  const orderedRecords = useMemo(
    () => [...todayRecords].sort((a, b) => Number(a.completed) - Number(b.completed)),
    [todayRecords]
  );
  const visibleRecords = showAllHabits ? orderedRecords : orderedRecords.slice(0, 6);

  const handleRest = async (habitId: string) => {
    const res = await toggleGymRestDay(todayDateStr, habitId);
    if (!res.ok) {
      toast.error(L('Ta teden sta oba dneva počitka že porabljena (2/2).', 'Both rest days are already used this week (2/2).'));
    }
  };

  /* -------------------------------- Scripture ------------------------------- */
  const verse = useMemo(() => {
    const idx = getDailyScriptureIndex(todayDateStr, AUTHENTIC_BIBLE_VERSES.length);
    return AUTHENTIC_BIBLE_VERSES[idx] || AUTHENTIC_BIBLE_VERSES[0];
  }, [todayDateStr]);
  const verseSaved = state.favoriteVerseIds.includes(verse.id);

  /* ------------------------------- Reflection ------------------------------- */
  const question = useMemo(() => {
    const idx = getDailyReflectionIndex(todayDateStr, DAILY_REFLECTION_QUESTIONS.length);
    return DAILY_REFLECTION_QUESTIONS[idx] || DAILY_REFLECTION_QUESTIONS[0];
  }, [todayDateStr]);
  const questionText = lang === 'sl' ? question.sl : question.en;
  const savedReflection = state.dailyReflections?.[todayDateStr];
  const [answer, setAnswer] = useState(savedReflection?.answer || '');
  const [savingReflection, setSavingReflection] = useState(false);
  useEffect(() => {
    setAnswer(savedReflection?.answer || '');
  }, [savedReflection?.answer, todayDateStr]);
  const reflectionDirty = answer.trim() !== (savedReflection?.answer || '').trim();

  const saveReflection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answer.trim()) return;
    setSavingReflection(true);
    try {
      await saveDailyReflection(todayDateStr, questionText, answer.trim());
      toast.success(L('Razmislek je shranjen.', 'Reflection saved.'));
    } catch {
      toast.error(L('Shranjevanje ni uspelo. Poskusi znova.', 'Could not save. Please try again.'));
    } finally {
      setSavingReflection(false);
    }
  };

  /* ------------------------------ Vision / misc ----------------------------- */
  const disciplinePrivacy = state.settings.disciplinePrivacy || DEFAULT_DISCIPLINE_PRIVACY;
  const latestVision = state.visionVersions?.[0];
  const visionText = latestVision?.visionStatement || state.visionDraft?.visionStatement || '';
  const anchorDate = state.settings.visionReminderAnchorDate || todayDateStr;
  const biweekly = useMemo(() => calculateNext14DayReminder(anchorDate, todayDateStr), [anchorDate, todayDateStr]);

  useEffect(() => {
    if (!biweekly.isDueToday) return;
    pushInAppNotification({
      reminderType: 'biweekly_vision',
      date: todayDateStr,
      title: L('14-dnevni pregled vizije', '14-day vision review'),
      body: L(
        'Minilo je 14 dni. Poglej svojo vizijo in preveri, ali te navade vodijo v pravo smer.',
        '14 days have passed. Revisit your vision and check your habits are leading the right way.'
      ),
      route: '/modals/vision',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [biweekly.isDueToday, todayDateStr]);

  /* --------------------------- Section configuration ------------------------ */
  const sectionConfigs = useMemo(() => {
    const raw = state.settings.dashboardSections;
    // Nutrition was removed from the app; hide its legacy section config.
    return (raw && raw.length > 0 ? raw : DEFAULT_DASHBOARD_SECTIONS).filter((s) => s.id !== 'nutrition');
  }, [state.settings.dashboardSections]);

  const sectionLabels: Record<DashboardSectionId, string> = {
    scripture: L('Božja beseda dneva', 'Daily scripture'),
    dailyReflection: L('Vprašanje dneva', 'Daily question'),
    dailyProgress: L('Današnje navade', "Today's habits"),
    quickActions: L('Hitri dostop', 'Quick access'),
    discipline: disciplinePrivacy.customTitle || L('Disciplina in čistost', 'Purity & self-control'),
    vision: L('Moja vizija', 'My vision'),
    nutrition: L('Prehrana danes', 'Nutrition today'),
    eveningReflection: L('Večerni zaključek', 'Evening wind-down'),
  };

  const orderedIds = useMemo(() => {
    const ids = sectionConfigs.filter((s) => s.enabled).map((s) => s.id);
    if (isEvening && ids.includes('eveningReflection')) {
      const rest = ids.filter((id) => id !== 'eveningReflection');
      // In the evening, the wind-down section moves to the top.
      return ['eveningReflection', ...rest] as DashboardSectionId[];
    }
    return ids;
  }, [sectionConfigs, isEvening]);

  const moveSection = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= sectionConfigs.length) return;
    const copy = [...sectionConfigs];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    updateDashboardSections(copy);
  };

  const toggleSection = (id: DashboardSectionId) =>
    updateDashboardSections(sectionConfigs.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)));

  /* --------------------------------- Render --------------------------------- */
  const renderSection = (id: DashboardSectionId) => {
    switch (id) {
      case 'dailyProgress':
        return (
          <Card key={id} padded={false}>
            <div className="flex items-center gap-5 p-4 sm:p-5">
              <ProgressRing value={pct} size={76} stroke={7} label={L(`${pct} % opravljeno`, `${pct}% done`)}>
                <span className="tabular text-lg font-semibold">{pct}%</span>
              </ProgressRing>
              <div className="min-w-0 flex-1">
                <h2 className="text-section">{sectionLabels.dailyProgress}</h2>
                <p className="mt-0.5 text-sm text-fg-2">
                  {scheduled === 0
                    ? L('Za danes ni načrtovanih navad.', 'No habits scheduled today.')
                    : completed === scheduled
                    ? L('Vse opravljeno. Hvala Bogu za zvestobo.', 'All done. Thank God for faithfulness.')
                    : L(`Opravljeno ${completed} od ${scheduled}`, `${completed} of ${scheduled} done`)}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Badge tone={streak > 0 ? 'accent' : 'neutral'} icon="flame">
                    {L(`${slDays(streak)} zapored`, `${streak}-day streak`)}
                  </Badge>
                  <Badge icon="bed-double">{L(`Počitek ${restUsed}/2`, `Rest ${restUsed}/2`)}</Badge>
                </div>
              </div>
              <NavLink href="/habits" className="hidden shrink-0 text-sm font-medium text-fg-2 hover:text-fg sm:block">
                {L('Vse navade', 'All habits')}
              </NavLink>
            </div>
            {scheduled === 0 ? (
              <div className="border-t border-line">
                <EmptyState
                  compact
                  icon="list-checks"
                  title={L('Ni navad za danes', 'Nothing scheduled')}
                  description={L('Dodaj navado ali izberi predlogo.', 'Add a habit or pick a template.')}
                  action={
                    <Button size="sm" variant="outline" icon="plus" onClick={() => go('/habits')}>
                      {L('Dodaj navado', 'Add habit')}
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="border-t border-line p-1.5">
                {visibleRecords.map((rec) => (
                  <HabitCheckRow
                    key={rec.id}
                    record={rec}
                    lang={lang}
                    showCategory={false}
                    onToggle={() => toggleHabitCompletion(todayDateStr, rec.habitId)}
                    rest={isGymRecord(rec) ? { used: restUsed, onToggle: () => handleRest(rec.habitId) } : undefined}
                  />
                ))}
                {orderedRecords.length > 6 ? (
                  <button
                    type="button"
                    onClick={() => setShowAllHabits((v) => !v)}
                    className="flex w-full items-center justify-center gap-1 rounded-lg py-2 text-xs font-medium text-fg-2 hover:bg-surface-2/70 hover:text-fg"
                  >
                    {showAllHabits ? L('Pokaži manj', 'Show less') : L(`Pokaži še ${orderedRecords.length - 6}`, `Show ${orderedRecords.length - 6} more`)}
                    <Icon name={showAllHabits ? 'chevron-up' : 'chevron-down'} size={14} />
                  </button>
                ) : null}
              </div>
            )}
          </Card>
        );

      case 'scripture':
        return (
          <Card key={id} as="article">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-xs font-medium text-fg-3">
                <Icon name="cross" size={13} strokeWidth={2} className="text-accent-text" />
                {sectionLabels.scripture}
              </p>
              <span className="text-xs text-fg-3">{lang === 'sl' ? verse.translationSl || 'Chráska' : verse.translationEn || 'KJV'}</span>
            </div>
            <blockquote className="scripture mt-3 text-[21px] leading-[1.45] sm:text-[23px]">
              “{lang === 'sl' ? verse.textSl : verse.textEn}”
            </blockquote>
            <p className="mt-2 text-sm font-medium text-accent-text">{lang === 'sl' ? verse.referenceSl : verse.referenceEn}</p>
            {(lang === 'sl' ? verse.reflectionSl : verse.reflectionEn) ? (
              <p className="mt-3 border-t border-line pt-3 text-sm text-fg-2">{lang === 'sl' ? verse.reflectionSl : verse.reflectionEn}</p>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={verseSaved ? 'secondary' : 'outline'}
                icon={verseSaved ? 'bookmark-check' : 'bookmark'}
                aria-pressed={verseSaved}
                onClick={() => {
                  toggleFavoriteVerse(verse.id);
                  toast.success(verseSaved ? L('Odstranjeno iz shranjenih.', 'Removed from saved.') : L('Verz je shranjen.', 'Verse saved.'));
                }}
              >
                {verseSaved ? L('Shranjeno', 'Saved') : L('Shrani', 'Save')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => go('/faith')}>
                {L('Odpri Vero', 'Open Faith')}
              </Button>
            </div>
          </Card>
        );

      case 'dailyReflection':
        return (
          <Card key={id}>
            <form onSubmit={saveReflection}>
              <p className="text-xs font-medium text-fg-3">{sectionLabels.dailyReflection}</p>
              <label htmlFor="daily-reflection" className="mt-1.5 block text-base font-medium text-fg">
                {questionText}
              </label>
              <textarea
                id="daily-reflection"
                rows={2}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder={L('Kratek, iskren odgovor …', 'A short, honest answer…')}
                className="input mt-3"
              />
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-xs text-fg-3">
                  {savedReflection && !reflectionDirty ? (
                    <span className="inline-flex items-center gap-1 text-success">
                      <Icon name="circle-check" size={13} /> {L('Shranjeno', 'Saved')}
                    </span>
                  ) : null}
                </span>
                <Button type="submit" size="sm" variant="primary" disabled={!answer.trim() || !reflectionDirty} loading={savingReflection}>
                  {L('Shrani', 'Save')}
                </Button>
              </div>
            </form>
          </Card>
        );

      case 'quickActions': {
        const actions: { label: string; sub: string; icon: IconName; href: string }[] = [
          { label: L('Molitev', 'Prayer'), sub: L('Pogovor z Bogom', 'Talk with God'), icon: 'heart', href: '/faith?tab=prayer' },
          { label: L('Hvaležnost', 'Gratitude'), sub: L('Trije blagoslovi', 'Three blessings'), icon: 'hand-heart', href: '/modals/gratitude' },
          { label: L('Dnevnik', 'Journal'), sub: L('Refleksija dneva', 'Daily reflection'), icon: 'notebook-pen', href: '/modals/journal' },
          { label: L('Cilji', 'Goals'), sub: L('Smer in mejniki', 'Direction & milestones'), icon: 'flag', href: '/modals/goals' },
          { label: L('Fokus', 'Focus'), sub: L('Globoko delo', 'Deep work'), icon: 'timer', href: '/modals/focus' },
          { label: 'LBODI AI', sub: L('Premišljen nasvet', 'Thoughtful advice'), icon: 'sparkles', href: '/modals/ai-assistant' },
          { label: L('Trening', 'Training'), sub: L('Vadba in počutje', 'Workout & check-in'), icon: 'dumbbell', href: '/modals/fitness' },
          { label: L('Skozi leta', 'Through years'), sub: L('Primerjaj slike', 'Compare photos'), icon: 'history', href: '/modals/through-years' },
          { label: L('Vizija', 'Vision'), sub: L('Kdo postajam', 'Who I am becoming'), icon: 'compass', href: '/modals/vision' },
        ];
        return (
          <section key={id} aria-label={sectionLabels.quickActions}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-section">{sectionLabels.quickActions}</h2>
              <span className="flex items-center gap-1 text-xs text-fg-3 md:hidden">
                {L('Podrsaj', 'Swipe')}
                <Icon name="arrow-right" size={13} />
              </span>
            </div>
            <Carousel label={sectionLabels.quickActions} itemWidth="minmax(148px, 42%)" prevLabel={L('Nazaj', 'Previous')} nextLabel={L('Naprej', 'Next')}>
              {actions.map((a) => (
                <NavLink key={a.href} href={a.href} className="card group flex h-full flex-col gap-4 p-4">
                  <span className="tile-icon h-11 w-11 transition-transform duration-slow ease-out group-hover:-rotate-6 group-hover:scale-110">
                    <Icon name={a.icon} size={20} strokeWidth={2} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-fg">{a.label}</span>
                    <span className="mt-0.5 block truncate text-xs text-fg-2">{a.sub}</span>
                  </span>
                </NavLink>
              ))}
            </Carousel>
          </section>
        );
      }

      case 'discipline':
        if (disciplinePrivacy.hideFromDashboard) return null;
        return <DisciplineCard key={id} title={sectionLabels.discipline} startIso={state.nofapState.startTimestamp} />;

      case 'vision':
        return (
          <Card key={id}>
            <CardHeader
              title={sectionLabels.vision}
              icon="compass"
              action={
                <Badge tone={biweekly.isDueToday ? 'accent' : 'neutral'}>
                  {biweekly.isDueToday ? L('Pregled danes', 'Review today') : L(`Pregled čez ${biweekly.daysUntil} d`, `Review in ${biweekly.daysUntil}d`)}
                </Badge>
              }
            />
            <p className={cx('mt-3 line-clamp-3 text-sm', visionText ? 'text-fg' : 'text-fg-2')}>
              {visionText || L('Opiši življenje, ki ga z Božjo pomočjo gradiš vsak dan.', 'Describe the life you are building with God, day by day.')}
            </p>
            <Button size="sm" variant="outline" className="mt-4" iconRight="arrow-right" onClick={() => go('/modals/vision')}>
              {visionText ? L('Odpri vizijo', 'Open vision') : L('Zapiši vizijo', 'Write your vision')}
            </Button>
          </Card>
        );

      case 'eveningReflection':
        return (
          <Card key={id} className={cx(isEvening && 'border-accent/30')}>
            <CardHeader
              title={sectionLabels.eveningReflection}
              icon="moon-star"
              description={L(
                'Zahvali se Gospodu za blagoslove dneva, zapiši kratko molitev in pripravi srce na jutri.',
                'Thank the Lord for the day, pray briefly and prepare your heart for tomorrow.'
              )}
              action={isEvening ? <Badge tone="accent">{L('Zdaj', 'Now')}</Badge> : undefined}
            />
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Button variant="outline" icon="hand-heart" onClick={() => go('/modals/gratitude')}>
                {L('Hvaležnost', 'Gratitude')}
              </Button>
              <Button variant="outline" icon="heart" onClick={() => go('/faith?tab=prayer')}>
                {L('Molitev', 'Prayer')}
              </Button>
              <Button variant="outline" icon="activity" onClick={() => go('/modals/fitness')}>
                {L('Dnevni check-in', 'Daily check-in')}
              </Button>
            </div>
          </Card>
        );
    }
  };

  return (
    <AppShell
      title={L('Danes', 'Today')}
      header={
        <div className="mb-6 flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm capitalize text-fg-2">
              <span className="live-dot" aria-hidden="true" />
              {formatLongDate(todayDateStr, lang)}
            </p>
            <h1 className="mt-2 text-title">{greeting}</h1>
            <p className="mt-1 text-sm text-fg-2">{greetingSub}</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            icon="sliders-horizontal"
            onClick={() => setCustomizeOpen(true)}
            aria-label={L('Prilagodi začetni zaslon', 'Customize home')}
            className="shrink-0"
          >
            <span className="hidden sm:inline">{L('Prilagodi', 'Customize')}</span>
          </Button>
        </div>
      }
    >
      {orderedIds.length === 0 ? (
        <Card>
          <EmptyState
            icon="layout-grid"
            title={L('Vsi razdelki so skriti', 'All sections are hidden')}
            description={L('Vklopi razdelke, ki jih želiš videti na začetnem zaslonu.', 'Turn on the sections you want on your home screen.')}
            action={
              <Button variant="outline" size="sm" onClick={() => setCustomizeOpen(true)}>
                {L('Prilagodi', 'Customize')}
              </Button>
            }
          />
        </Card>
      ) : (
        orderedIds.map((id) => renderSection(id))
      )}

      <Dialog
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        title={L('Prilagodi začetni zaslon', 'Customize home')}
        description={L('Izberi razdelke in njihov vrstni red. Spremembe se shranijo takoj.', 'Choose sections and their order. Changes save instantly.')}
        footer={
          <Button variant="primary" onClick={() => setCustomizeOpen(false)}>
            {L('Končano', 'Done')}
          </Button>
        }
      >
        <ul className="divide-y divide-line rounded-lg border border-line">
          {sectionConfigs.map((sec, idx) => (
            <li key={sec.id} className="flex items-center gap-2 py-1.5 pl-3.5 pr-1.5">
              <Switch className="flex-1" checked={sec.enabled} onChange={() => toggleSection(sec.id)} label={sectionLabels[sec.id]} />
              <div className="flex">
                <Button size="sm" variant="ghost" iconOnly icon="arrow-up" aria-label={L('Premakni gor', 'Move up')} disabled={idx === 0} onClick={() => moveSection(idx, -1)} />
                <Button
                  size="sm"
                  variant="ghost"
                  iconOnly
                  icon="arrow-down"
                  aria-label={L('Premakni dol', 'Move down')}
                  disabled={idx === sectionConfigs.length - 1}
                  onClick={() => moveSection(idx, 1)}
                />
              </div>
            </li>
          ))}
        </ul>
      </Dialog>
    </AppShell>
  );
}

/** Live streak counter — isolated so only this card re-renders on each tick. */
function DisciplineCard({ title, startIso }: { title: string; startIso: string }) {
  const { L } = useLang();
  const go = useGo();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);
  const s = useMemo(() => calculateNoFapStreak(startIso, now), [startIso, now]);

  return (
    <Card>
      <CardHeader
        title={title}
        icon="shield"
        action={
          <Button size="sm" variant="ghost" onClick={() => go('/modals/nofap')}>
            {L('Odpri', 'Open')}
          </Button>
        }
      />
      <dl className="mt-4 grid grid-cols-3 divide-x divide-line rounded-lg border border-line">
        {[
          { v: s.days, k: L('dni', 'days') },
          { v: String(s.hours).padStart(2, '0'), k: L('ur', 'hours') },
          { v: String(s.minutes).padStart(2, '0'), k: L('minut', 'minutes') },
        ].map((x) => (
          <div key={x.k} className="px-3 py-3 text-center">
            <dd className="tabular text-2xl font-semibold tracking-tight">{x.v}</dd>
            <dt className="text-xs text-fg-3">{x.k}</dt>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-fg-2">
        {L('Ko pride skušnjava, se obrni na Gospoda.', 'When temptation comes, turn to the Lord.')}
      </p>
      <Button variant="primary" block className="mt-4" icon="zap" onClick={() => go('/modals/nofap?emergency=1')}>
        {L('Potrebujem moč', 'I need strength')}
      </Button>
    </Card>
  );
}
