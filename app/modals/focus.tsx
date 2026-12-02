import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { Button, Card, CardHeader, EmptyState, Input, ProgressBar, cx, useLang, useToast } from '../../src/ui';

const PRESETS = [15, 25, 50, 90];

export default function FocusModeScreen() {
  const { state, recordFocusSession, todayDateStr } = useApp();
  const { L } = useLang();
  const toast = useToast();

  const [minutes, setMinutes] = useState(25);
  const [custom, setCustom] = useState('');
  const [customError, setCustomError] = useState<string>();
  const [taskTitle, setTaskTitle] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  // Absolute end time so the timer doesn't drift when the tab is throttled.
  const endAt = useRef<number | null>(null);

  useEffect(() => {
    if (!running) return;
    endAt.current = Date.now() + secondsLeft * 1000;
    const id = setInterval(() => {
      const left = Math.max(0, Math.round(((endAt.current || 0) - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) setRunning(false);
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  // Record exactly once when a running session reaches zero.
  const prevLeft = useRef(secondsLeft);
  useEffect(() => {
    if (prevLeft.current > 0 && secondsLeft === 0) {
      recordFocusSession(minutes);
      toast.success(L(`Blok fokusa (${minutes} min) je končan.`, `Focus block (${minutes} min) complete.`));
    }
    prevLeft.current = secondsLeft;
  }, [secondsLeft, minutes, recordFocusSession, toast, L]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prev = document.title;
    if (running) document.title = `${fmt(secondsLeft)} · ${L('Fokus', 'Focus')}`;
    return () => {
      document.title = prev;
    };
  }, [running, secondsLeft, L]);

  const select = (m: number) => {
    setRunning(false);
    setMinutes(m);
    setSecondsLeft(m * 60);
  };

  const applyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseInt(custom, 10);
    if (!(n >= 1 && n <= 240)) {
      setCustomError(L('Vpiši 1–240 minut.', 'Enter 1–240 minutes.'));
      return;
    }
    setCustomError(undefined);
    select(n);
  };

  const total = minutes * 60;
  const progress = ((total - secondsLeft) / total) * 100;
  const completed = state.focusSessions.filter((s) => s.completed);
  const todayMinutes = completed
    .filter((s) => s.date === todayDateStr)
    .reduce((a, s) => a + s.durationMinutes, 0);

  return (
    <AppShell
      title={L('Fokus', 'Focus')}
      description={L('Zbrano delo v časovnih blokih brez motenj.', 'Deep work in distraction-free time blocks.')}
      back
      section={L('Več', 'More')}
    >
      <Card className="text-center">
        <Input
          label={L('Naloga za ta blok', 'Task for this block')}
          optionalLabel={L('neobvezno', 'optional')}
          value={taskTitle}
          onChange={(e) => setTaskTitle(e.target.value)}
          className="text-left"
        />
        <div className="py-8">
          <div
            className="tabular text-6xl font-semibold tracking-tight text-fg sm:text-7xl"
            role="timer"
            aria-live="off"
            aria-label={L('Preostali čas', 'Time remaining')}
          >
            {fmt(secondsLeft)}
          </div>
          {taskTitle ? <p className="mt-2 text-sm text-fg-2">{taskTitle}</p> : null}
          <ProgressBar value={progress} size="sm" className="mx-auto mt-6 max-w-xs" label={L('Napredek bloka', 'Block progress')} />
        </div>

        <div role="radiogroup" aria-label={L('Trajanje', 'Duration')} className="flex flex-wrap justify-center gap-1.5">
          {PRESETS.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={minutes === m} onClick={() => select(m)} className="chip tabular">
              {m} min
            </button>
          ))}
        </div>
        <form onSubmit={applyCustom} className="mx-auto mt-3 flex max-w-xs items-start gap-2 text-left" noValidate>
          <Input
            className="flex-1"
            type="number"
            inputMode="numeric"
            min={1}
            max={240}
            aria-label={L('Lastno trajanje v minutah', 'Custom duration in minutes')}
            placeholder={L('Lastno (min)', 'Custom (min)')}
            value={custom}
            error={customError}
            onChange={(e) => setCustom(e.target.value)}
          />
          <Button type="submit" variant="outline">
            {L('Nastavi', 'Set')}
          </Button>
        </form>

        <div className="mt-6 flex justify-center gap-2">
          <Button
            variant="primary"
            size="lg"
            icon={running ? 'pause' : 'play'}
            onClick={() => {
              if (secondsLeft === 0) setSecondsLeft(total);
              setRunning((r) => !r);
            }}
            className="min-w-[160px]"
          >
            {running ? L('Premor', 'Pause') : secondsLeft < total && secondsLeft > 0 ? L('Nadaljuj', 'Resume') : L('Začni', 'Start')}
          </Button>
          <Button
            variant="outline"
            size="lg"
            iconOnly
            icon="rotate-ccw"
            aria-label={L('Ponastavi', 'Reset')}
            onClick={() => {
              setRunning(false);
              setSecondsLeft(total);
            }}
          />
        </div>
      </Card>

      <Card padded={false}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
          <CardHeader title={L('Nedavne seje', 'Recent sessions')} />
          <span className="text-sm text-fg-2">
            {L('Danes', 'Today')}: <span className="tabular font-medium text-fg">{todayMinutes} min</span>
          </span>
        </div>
        {completed.length === 0 ? (
          <EmptyState compact icon="timer" title={L('Še ni opravljenih sej', 'No sessions yet')} />
        ) : (
          <ul className="divide-y divide-line">
            {completed.slice(0, 8).map((fs) => (
              <li key={fs.id} className={cx('flex items-center justify-between px-4 py-2.5 text-sm sm:px-5')}>
                <span className="tabular text-fg-2">{fs.date}</span>
                <span className="tabular font-medium text-fg">{fs.durationMinutes} min</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </AppShell>
  );
}

function fmt(s: number) {
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
