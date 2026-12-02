import React, { useMemo, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { HabitCheckRow } from '../../src/components/HabitCheckRow';
import { addDays, getDayOfWeek, parseDateStringUTCNoon } from '../../src/utils/dateUtils';
import { Badge, Button, Card, EmptyState, Icon, Segmented, Textarea, cx, useLang } from '../../src/ui';

const WEEK_SL = ['Pon', 'Tor', 'Sre', 'Čet', 'Pet', 'Sob', 'Ned'];
const WEEK_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function formatDay(dateStr: string, lang: 'sl' | 'en') {
  return new Intl.DateTimeFormat(lang === 'sl' ? 'sl-SI' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(parseDateStringUTCNoon(dateStr));
}

export default function CalendarScreen() {
  const { state, todayDateStr, toggleHabitCompletion, updateDailySummaryNotes, ensureDateRecords } = useApp();
  const { lang, L } = useLang();
  const [selected, setSelected] = useState(todayDateStr);
  const [view, setView] = useState<'month' | 'week'>('month');
  const [editing, setEditing] = useState(false);

  const sel = useMemo(() => parseDateStringUTCNoon(selected), [selected]);
  const year = sel.getUTCFullYear();
  const month = sel.getUTCMonth();

  const monthCells = useMemo(() => {
    const first = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const dow = getDayOfWeek(first);
    const blanks = dow === 0 ? 6 : dow - 1;
    const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const cells: (string | null)[] = Array(blanks).fill(null);
    for (let d = 1; d <= days; d++) cells.push(`${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    return cells;
  }, [year, month]);

  const weekCells = useMemo(() => {
    const dow = getDayOfWeek(selected);
    const mon = addDays(selected, dow === 0 ? -6 : 1 - dow);
    return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  }, [selected]);

  const shift = (delta: number) => {
    if (view === 'week') {
      setSelected(addDays(selected, delta * 7));
      return;
    }
    const dt = new Date(Date.UTC(year, month + delta, 1, 12));
    setSelected(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-01`);
  };

  const periodStats = useMemo(() => {
    const calc = (n: number) => {
      let score = 0;
      let counted = 0;
      let perfect = 0;
      for (let i = 0; i < n; i++) {
        const s = state.dailySummaries[addDays(todayDateStr, -i)];
        if (s && s.scheduledCount > 0) {
          score += s.disciplineScore;
          counted++;
          if (s.completedCount >= s.scheduledCount) perfect++;
        }
      }
      return { avg: counted ? Math.round(score / counted) : null, perfect };
    };
    return [
      { label: L('7 dni', '7 days'), ...calc(7) },
      { label: L('30 dni', '30 days'), ...calc(30) },
      { label: L('90 dni', '90 days'), ...calc(90) },
      { label: L('365 dni', '365 days'), ...calc(365) },
    ];
  }, [state.dailySummaries, todayDateStr, L]);

  const status = (d: string): 'full' | 'partial' | 'missed' | 'none' => {
    const s = state.dailySummaries[d];
    if (!s || s.scheduledCount === 0) return 'none';
    if (s.completedCount >= s.scheduledCount) return 'full';
    if (s.completedCount > 0) return 'partial';
    return 'missed';
  };
  const statusDot = { full: 'bg-success', partial: 'bg-accent', missed: 'bg-danger', none: 'bg-transparent' };

  const records = useMemo(() => state.dailyHabitRecords.filter((r) => r.date === selected), [state.dailyHabitRecords, selected]);
  const done = records.filter((r) => r.completed).length;
  const summary = state.dailySummaries[selected];
  const manifestations = state.manifestations.filter((m) => m.date === selected);
  const isToday = selected === todayDateStr;
  const isFuture = selected > todayDateStr;
  const canEdit = isToday || (editing && !isFuture);

  const monthLabel = new Intl.DateTimeFormat(lang === 'sl' ? 'sl-SI' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(sel);

  return (
    <AppShell
      title={L('Koledar navad', 'Habit calendar')}
      description={L('Zgodovina tvojih dni. Izberi dan za podrobnosti ali popravek.', 'Your day history. Pick a day to see details or correct it.')}
      back="/habits"
      section={L('Navade', 'Habits')}
    >
      <dl className="card grid grid-cols-2 gap-px overflow-hidden bg-line sm:grid-cols-4">
        {periodStats.map((p) => (
          <div key={p.label} className="bg-surface px-4 py-3.5">
            <dt className="text-xs font-medium text-fg-3">{p.label}</dt>
            <dd className="tabular mt-1 text-xl font-semibold">{p.avg === null ? '—' : `${p.avg} %`}</dd>
            <dd className="text-xs text-fg-2">{L(`${p.perfect} popolnih dni`, `${p.perfect} perfect days`)}</dd>
          </div>
        ))}
      </dl>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" iconOnly icon="chevron-left" aria-label={L('Prejšnje', 'Previous')} onClick={() => shift(-1)} />
            <h2 className="min-w-[9rem] text-center text-sm font-semibold capitalize">{monthLabel}</h2>
            <Button size="sm" variant="ghost" iconOnly icon="chevron-right" aria-label={L('Naslednje', 'Next')} onClick={() => shift(1)} />
            {!isToday ? (
              <Button size="sm" variant="ghost" onClick={() => setSelected(todayDateStr)}>
                {L('Danes', 'Today')}
              </Button>
            ) : null}
          </div>
          <Segmented
            label={L('Pogled', 'View')}
            value={view}
            onChange={setView}
            options={[
              { value: 'month', label: L('Mesec', 'Month') },
              { value: 'week', label: L('Teden', 'Week') },
            ]}
          />
        </div>

        <div className="mt-4 grid grid-cols-7 text-center text-xs font-medium text-fg-3">
          {(lang === 'sl' ? WEEK_SL : WEEK_EN).map((d) => (
            <span key={d} className="py-1">
              {d}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1" role="grid" aria-label={monthLabel}>
          {(view === 'month' ? monthCells : weekCells).map((d, i) => {
            if (!d) return <div key={`b${i}`} className="h-11" />;
            const st = status(d);
            const active = d === selected;
            const today = d === todayDateStr;
            const future = d > todayDateStr;
            return (
              <button
                key={d}
                type="button"
                role="gridcell"
                aria-selected={active}
                aria-label={`${formatDay(d, lang)}${st !== 'none' ? ` — ${st === 'full' ? L('vse opravljeno', 'all done') : st === 'partial' ? L('delno', 'partial') : L('zamujeno', 'missed')}` : ''}`}
                onClick={() => {
                  setSelected(d);
                  setEditing(false);
                }}
                className={cx(
                  'relative flex h-11 flex-col items-center justify-center rounded-lg text-sm transition-colors duration-fast',
                  active ? 'bg-accent text-accent-fg' : 'hover:bg-surface-2',
                  !active && today && 'font-semibold text-accent-text ring-1 ring-inset ring-accent/40',
                  !active && future && 'text-fg-3'
                )}
              >
                <span className="tabular">{Number(d.slice(8))}</span>
                <span className={cx('mt-0.5 h-1 w-1 rounded-full', active ? (st === 'none' ? 'bg-transparent' : 'bg-accent-fg') : statusDot[st])} />
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-xs text-fg-2">
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-success" />{L('Vse opravljeno', 'All done')}</span>
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-accent" />{L('Delno', 'Partial')}</span>
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-danger" />{L('Zamujeno', 'Missed')}</span>
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full border border-line-strong" />{L('Ni podatkov', 'No data')}</span>
        </div>
      </Card>

      <Card padded={false}>
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-5">
          <div>
            <h2 className="text-section capitalize">{formatDay(selected, lang)}</h2>
            <p className="text-sm text-fg-2">
              {records.length
                ? L(`${done} od ${records.length} opravljenih · ocena ${summary?.disciplineScore ?? 0} %`, `${done} of ${records.length} done · score ${summary?.disciplineScore ?? 0}%`)
                : isFuture
                ? L('Prihodnji dan', 'Future day')
                : L('Za ta dan ni zapisov.', 'No records for this day.')}
            </p>
          </div>
          {!isToday && !isFuture ? (
            <Button
              size="sm"
              variant={editing ? 'secondary' : 'outline'}
              icon={editing ? 'check' : 'pencil'}
              onClick={async () => {
                if (!editing) await ensureDateRecords(selected);
                setEditing((v) => !v);
              }}
            >
              {editing ? L('Končaj popravke', 'Done editing') : L('Popravi dan', 'Correct day')}
            </Button>
          ) : null}
        </div>
        {editing ? (
          <p className="mx-4 mt-3 flex items-center gap-2 rounded-lg bg-accent-soft px-3 py-2 text-xs text-accent-text sm:mx-5">
            <Icon name="info" size={14} />
            {L('Klikni navado, da spremeniš njen status za ta dan.', 'Click a habit to change its status for this day.')}
          </p>
        ) : null}

        <div className="p-1.5">
          {records.length === 0 ? (
            <EmptyState compact icon="calendar" title={isFuture ? L('Ta dan še prihaja', 'This day is still ahead') : L('Ni zapisov', 'No records')} />
          ) : (
            records.map((rec) => (
              <div key={rec.id} className={cx(!canEdit && 'pointer-events-none')}>
                <HabitCheckRow record={rec} lang={lang} onToggle={() => toggleHabitCompletion(selected, rec.habitId)} />
              </div>
            ))
          )}
        </div>

        {manifestations.length > 0 ? (
          <div className="border-t border-line px-4 py-4 sm:px-5">
            <h3 className="text-sm font-semibold">{L('Refleksije', 'Reflections')} <span className="font-normal text-fg-3">{manifestations.length}/3</span></h3>
            <ul className="mt-2 space-y-2">
              {manifestations.map((m) => (
                <li key={m.id} className="flex gap-2 text-sm">
                  <Badge>{m.session === 'morning' ? L('Jutro', 'Morning') : m.session === 'afternoon' ? L('Popoldne', 'Afternoon') : L('Večer', 'Evening')}</Badge>
                  <span className="text-fg-2">{m.presentTenseStatement || m.gratefulFor}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {!isFuture ? (
          <div className="border-t border-line px-4 py-4 sm:px-5">
            <Textarea
              label={L('Zapiski dneva', 'Day notes')}
              rows={2}
              value={summary?.notes ?? ''}
              onChange={(e) => updateDailySummaryNotes(selected, e.target.value)}
              placeholder={L('Kaj se je zgodilo ta dan?', 'What happened that day?')}
            />
          </div>
        ) : null}
      </Card>
    </AppShell>
  );
}
