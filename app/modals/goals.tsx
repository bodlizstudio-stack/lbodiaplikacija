import React, { useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { Goal, GoalCategory, GoalTimeframe } from '../../src/types';
import {
  Badge,
  Button,
  Card,
  ChipGroup,
  Dialog,
  EmptyState,
  Icon,
  Input,
  ProgressBar,
  Segmented,
  Textarea,
  cx,
  habitDisplayTitle,
  useConfirm,
  useLang,
  useToast,
} from '../../src/ui';

const GOAL_CATEGORIES: { id: GoalCategory; sl: string; en: string }[] = [
  { id: 'vera', sl: 'Vera', en: 'Faith' },
  { id: 'zdravje', sl: 'Zdravje', en: 'Health' },
  { id: 'disciplina', sl: 'Disciplina', en: 'Discipline' },
  { id: 'izobrazba', sl: 'Izobrazba', en: 'Education' },
  { id: 'delo', sl: 'Delo', en: 'Work' },
  { id: 'odnosi', sl: 'Odnosi', en: 'Relationships' },
  { id: 'osebna_rast', sl: 'Osebna rast', en: 'Personal growth' },
];
const TIMEFRAMES: { id: GoalTimeframe; sl: string; en: string }[] = [
  { id: 'short', sl: 'Kratkoročno', en: 'Short-term' },
  { id: 'monthly', sl: 'Mesečno', en: 'Monthly' },
  { id: 'yearly', sl: 'Letno', en: 'Yearly' },
  { id: 'life', sl: 'Življenjsko', en: 'Lifetime' },
];

interface Draft {
  id?: string;
  title: string;
  description: string;
  category: GoalCategory;
  timeframe: GoalTimeframe;
  startDate: string;
  targetDate: string;
  milestonesText: string;
  linkedHabitIds: string[];
}

function addMonths(date: string, n: number) {
  const d = new Date(date + 'T12:00:00');
  d.setMonth(d.getMonth() + n);
  return d.toISOString().slice(0, 10);
}

export default function GoalsModalScreen() {
  const { state, todayDateStr, saveGoal, toggleGoalMilestone, deleteGoal } = useApp();
  const { lang, L } = useLang();
  const toast = useToast();
  const confirm = useConfirm();

  const [tf, setTf] = useState<'all' | GoalTimeframe>('all');
  const [cat, setCat] = useState<'all' | GoalCategory>('all');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<{ title?: string; date?: string }>({});
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setErrors({});
    setDraft({
      title: '',
      description: '',
      category: 'vera',
      timeframe: 'monthly',
      startDate: todayDateStr,
      targetDate: addMonths(todayDateStr, 3),
      milestonesText: '',
      linkedHabitIds: [],
    });
  };
  const openEdit = (g: Goal) => {
    setErrors({});
    setDraft({
      id: g.id,
      title: g.title,
      description: g.description,
      category: g.category || 'osebna_rast',
      timeframe: g.timeframe,
      startDate: g.startDate || todayDateStr,
      targetDate: g.targetDate,
      milestonesText: g.milestones.map((m) => m.title).join('\n'),
      linkedHabitIds: g.linkedHabitIds,
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const next: typeof errors = {};
    if (!draft.title.trim()) next.title = L('Vpiši naslov cilja.', 'Enter a goal title.');
    if (draft.targetDate && draft.startDate && draft.targetDate < draft.startDate)
      next.date = L('Ciljni datum ne more biti pred začetkom.', 'The target date cannot be before the start.');
    setErrors(next);
    if (Object.keys(next).length) return;

    const existing = draft.id ? state.goals.find((g) => g.id === draft.id) : undefined;
    const titles = draft.milestonesText.split('\n').map((s) => s.trim()).filter(Boolean);
    // Keep completion state of milestones whose title didn't change.
    const milestones = titles.map((t, idx) => {
      const prev = existing?.milestones.find((m) => m.title === t);
      return prev || { id: `ms_${Date.now()}_${idx}`, title: t, completed: false };
    });
    const done = milestones.filter((m) => m.completed).length;
    setSaving(true);
    await saveGoal({
      id: draft.id,
      title: draft.title.trim(),
      description: draft.description.trim(),
      category: draft.category,
      timeframe: draft.timeframe,
      startDate: draft.startDate || todayDateStr,
      targetDate: draft.targetDate,
      progressPct: milestones.length ? Math.round((done / milestones.length) * 100) : existing?.progressPct ?? 0,
      milestones,
      linkedHabitIds: draft.linkedHabitIds,
      completed: milestones.length ? done === milestones.length : existing?.completed ?? false,
      notes: existing?.notes ?? '',
    });
    setSaving(false);
    setDraft(null);
    toast.success(draft.id ? L('Cilj je posodobljen.', 'Goal updated.') : L('Cilj je ustvarjen.', 'Goal created.'));
  };

  const remove = async (g: Goal) => {
    const ok = await confirm({
      title: L('Izbrišem cilj?', 'Delete goal?'),
      description: L(`»${habitDisplayTitle(g.title, lang)}« in vsi njegovi mejniki bodo izbrisani.`, `“${habitDisplayTitle(g.title, lang)}” and all its milestones will be deleted.`),
      confirmLabel: L('Izbriši', 'Delete'),
      tone: 'danger',
    });
    if (!ok) return;
    await deleteGoal(g.id);
    toast.info(L('Cilj je izbrisan.', 'Goal deleted.'));
  };

  const goals = state.goals.filter((g) => (tf === 'all' || g.timeframe === tf) && (cat === 'all' || g.category === cat));
  const label = <T extends { sl: string; en: string }>(x?: T) => (x ? L(x.sl, x.en) : '');

  return (
    <AppShell
      title={L('Cilji', 'Goals')}
      description={L('Cilj določa smer, navade so dnevni koraki do njega.', 'Goals set the direction; habits are the daily steps.')}
      back
      section={L('Več', 'More')}
      actions={
        <Button variant="primary" icon="plus" onClick={openNew}>
          {L('Nov cilj', 'New goal')}
        </Button>
      }
    >
      <div className="space-y-3">
        <Segmented
          label={L('Časovni okvir', 'Timeframe')}
          value={tf}
          onChange={setTf}
          options={[{ value: 'all' as const, label: L('Vsi', 'All') }, ...TIMEFRAMES.map((t) => ({ value: t.id, label: L(t.sl, t.en) }))]}
        />
        <div role="radiogroup" aria-label={L('Področje', 'Area')} className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
          <button type="button" role="radio" aria-checked={cat === 'all'} className="chip shrink-0" onClick={() => setCat('all')}>
            {L('Vsa področja', 'All areas')}
          </button>
          {GOAL_CATEGORIES.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={cat === c.id} className="chip shrink-0" onClick={() => setCat(c.id)}>
              {L(c.sl, c.en)}
            </button>
          ))}
        </div>
      </div>

      {goals.length === 0 ? (
        <Card>
          <EmptyState
            icon="target"
            title={state.goals.length ? L('Ni ciljev za ta filter', 'No goals match this filter') : L('Še nimaš ciljev', 'No goals yet')}
            description={state.goals.length ? undefined : L('Postavi prvi cilj in ga razdeli na mejnike.', 'Set your first goal and break it into milestones.')}
            action={
              state.goals.length ? null : (
                <Button variant="primary" icon="plus" onClick={openNew}>
                  {L('Nov cilj', 'New goal')}
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {goals.map((g) => {
            const linked = state.habits.filter((h) => g.linkedHabitIds.includes(h.id));
            const overdue = !g.completed && g.targetDate && g.targetDate < todayDateStr;
            return (
              <li key={g.id} className="card flex flex-col p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {g.category ? <Badge>{label(GOAL_CATEGORIES.find((c) => c.id === g.category))}</Badge> : null}
                      <Badge>{label(TIMEFRAMES.find((t) => t.id === g.timeframe))}</Badge>
                      {g.completed || g.progressPct >= 100 ? (
                        <Badge tone="success" icon="check">
                          {L('Doseženo', 'Achieved')}
                        </Badge>
                      ) : null}
                    </div>
                    <h2 className="mt-2 text-base font-semibold text-fg">{habitDisplayTitle(g.title, lang)}</h2>
                    {g.description ? <p className="mt-0.5 text-sm text-fg-2">{g.description}</p> : null}
                  </div>
                  <div className="-mr-1.5 -mt-1 flex shrink-0">
                    <Button size="sm" variant="ghost" iconOnly icon="pencil" aria-label={L('Uredi cilj', 'Edit goal')} onClick={() => openEdit(g)} />
                    <Button size="sm" variant="ghost" iconOnly icon="trash-2" aria-label={L('Izbriši cilj', 'Delete goal')} onClick={() => remove(g)} />
                  </div>
                </div>

                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className={cx('tabular', overdue ? 'text-danger' : 'text-fg-3')}>
                      {g.targetDate ? `${L('Rok', 'Due')}: ${g.targetDate}` : ''}
                      {overdue ? ` · ${L('pretečeno', 'overdue')}` : ''}
                    </span>
                    <span className="tabular font-medium text-fg">{g.progressPct}%</span>
                  </div>
                  <ProgressBar value={g.progressPct} size="sm" tone={g.progressPct >= 100 ? 'success' : 'accent'} label={L('Napredek', 'Progress')} />
                </div>

                {g.milestones.length > 0 ? (
                  <ul className="mt-4 space-y-0.5 border-t border-line pt-3">
                    {g.milestones.map((m) => (
                      <li key={m.id}>
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={m.completed}
                          onClick={() => toggleGoalMilestone(g.id, m.id)}
                          className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm transition-colors duration-fast hover:bg-surface-2"
                        >
                          <span
                            className={cx(
                              'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                              m.completed ? 'border-accent bg-accent text-accent-fg' : 'border-line-strong'
                            )}
                          >
                            {m.completed ? <Icon name="check" size={12} strokeWidth={2.5} /> : null}
                          </span>
                          <span className={m.completed ? 'text-fg-3 line-through' : 'text-fg'}>{m.title}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}

                {linked.length > 0 ? (
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
                    {linked.map((h) => (
                      <Badge key={h.id} icon="list-checks">
                        {habitDisplayTitle(h.title, lang)}
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog
        open={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.id ? L('Uredi cilj', 'Edit goal') : L('Nov cilj', 'New goal')}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              {L('Prekliči', 'Cancel')}
            </Button>
            <Button variant="primary" type="submit" form="goal-form" loading={saving}>
              {L('Shrani', 'Save')}
            </Button>
          </>
        }
      >
        {draft ? (
          <form id="goal-form" onSubmit={submit} noValidate className="space-y-4">
            <Input label={L('Naslov', 'Title')} required value={draft.title} error={errors.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} autoFocus />
            <Textarea
              label={L('Opis in merilo uspeha', 'Description and measure of success')}
              optionalLabel={L('neobvezno', 'optional')}
              rows={2}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            />
            <ChipGroup label={L('Področje', 'Area')} value={draft.category} onChange={(v) => setDraft({ ...draft, category: v })} options={GOAL_CATEGORIES.map((c) => ({ value: c.id, label: L(c.sl, c.en) }))} />
            <ChipGroup label={L('Časovni okvir', 'Timeframe')} value={draft.timeframe} onChange={(v) => setDraft({ ...draft, timeframe: v })} options={TIMEFRAMES.map((t) => ({ value: t.id, label: L(t.sl, t.en) }))} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input type="date" label={L('Začetek', 'Start')} value={draft.startDate} onChange={(e) => setDraft({ ...draft, startDate: e.target.value })} />
              <Input type="date" label={L('Ciljni datum', 'Target date')} value={draft.targetDate} error={errors.date} onChange={(e) => setDraft({ ...draft, targetDate: e.target.value })} />
            </div>
            <Textarea
              label={L('Mejniki', 'Milestones')}
              hint={L('Vsak mejnik v svoji vrstici. Napredek se izračuna samodejno.', 'One milestone per line. Progress is calculated automatically.')}
              rows={4}
              value={draft.milestonesText}
              onChange={(e) => setDraft({ ...draft, milestonesText: e.target.value })}
            />
            {state.habits.length ? (
              <div>
                <span className="field-label">{L('Povezane navade', 'Linked habits')}</span>
                <div className="flex flex-wrap gap-1.5">
                  {state.habits.map((h) => {
                    const on = draft.linkedHabitIds.includes(h.id);
                    return (
                      <button
                        key={h.id}
                        type="button"
                        aria-pressed={on}
                        className="chip"
                        onClick={() =>
                          setDraft({ ...draft, linkedHabitIds: on ? draft.linkedHabitIds.filter((x) => x !== h.id) : [...draft.linkedHabitIds, h.id] })
                        }
                      >
                        {habitDisplayTitle(h.title, lang)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </form>
        ) : null}
      </Dialog>
    </AppShell>
  );
}
