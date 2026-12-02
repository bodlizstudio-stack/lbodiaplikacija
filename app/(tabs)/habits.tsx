import React, { useMemo, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import {
  HABIT_CATEGORIES,
  HABIT_PRIORITIES,
  HabitCheckRow,
  categoryMeta,
  isGymRecord,
} from '../../src/components/HabitCheckRow';
import { HABIT_TEMPLATES, HabitTemplate } from '../../src/data/faithData';
import { calculateHabitStreak } from '../../src/utils/dateUtils';
import { Habit, HabitCategory, HabitPriority, HabitRepeatType } from '../../src/types';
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
  SectionHeading,
  Segmented,
  Textarea,
  cx,
  habitDisplayTitle,
  useConfirm,
  useGo,
  useLang,
  useToast,
} from '../../src/ui';

const WEEKDAYS = [
  { day: 1, sl: 'Pon', en: 'Mon' },
  { day: 2, sl: 'Tor', en: 'Tue' },
  { day: 3, sl: 'Sre', en: 'Wed' },
  { day: 4, sl: 'Čet', en: 'Thu' },
  { day: 5, sl: 'Pet', en: 'Fri' },
  { day: 6, sl: 'Sob', en: 'Sat' },
  { day: 0, sl: 'Ned', en: 'Sun' },
];

type Tab = 'today' | 'manage' | 'templates';

interface FormState {
  id?: string;
  title: string;
  description: string;
  category: HabitCategory;
  priority: HabitPriority;
  repeatType: HabitRepeatType;
  repeatDays: number[];
  reminderTime: string;
  targetValue: string;
  unit: string;
}

const EMPTY_FORM: FormState = {
  title: '',
  description: '',
  category: 'discipline',
  priority: 'high',
  repeatType: 'daily',
  repeatDays: [1, 2, 3, 4, 5, 6, 0],
  reminderTime: '',
  targetValue: '',
  unit: '',
};

export default function HabitsScreen() {
  const go = useGo();
  const toast = useToast();
  const confirm = useConfirm();
  const { lang, L } = useLang();
  const params = useLocalSearchParams<{ tab?: string }>();
  const {
    state,
    todayDateStr,
    toggleHabitCompletion,
    toggleGymRestDay,
    getGymRestDaysUsedThisWeek,
    saveHabit,
    deleteHabit,
    togglePauseHabit,
    updateDailySummaryNotes,
  } = useApp();

  const [tab, setTab] = useState<Tab>(
    params.tab === 'manage' || params.tab === 'templates' ? (params.tab as Tab) : 'today'
  );
  const restUsed = getGymRestDaysUsedThisWeek(todayDateStr);

  const todayRecords = useMemo(
    () => state.dailyHabitRecords.filter((r) => r.date === todayDateStr),
    [state.dailyHabitRecords, todayDateStr]
  );
  const open = todayRecords.filter((r) => !r.completed);
  const done = todayRecords.filter((r) => r.completed);
  const notes = state.dailySummaries[todayDateStr]?.notes || '';

  const analytics = useMemo(
    () =>
      state.habits
        .filter((h) => !h.isArchived)
        .map((h) => {
          const recs = state.dailyHabitRecords.filter((r) => r.habitId === h.id);
          const completed = recs.filter((r) => r.completed).length;
          const pct = recs.length > 0 ? Math.round((completed / recs.length) * 100) : 0;
          return { habit: h, pct, total: recs.length, ...calculateHabitStreak(h, state.dailyHabitRecords, todayDateStr) };
        }),
    [state.habits, state.dailyHabitRecords, todayDateStr]
  );

  const handleRest = async (habitId: string) => {
    const res = await toggleGymRestDay(todayDateStr, habitId);
    if (!res.ok) toast.error(L('Ta teden sta oba dneva počitka že porabljena (2/2).', 'Both rest days are already used this week (2/2).'));
  };

  /* --------------------------------- Editor --------------------------------- */
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<{ title?: string; days?: string; target?: string }>({});
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const openNew = () => {
    setForm(EMPTY_FORM);
    setErrors({});
    setEditorOpen(true);
  };

  const openEdit = (h: Habit) => {
    setForm({
      id: h.id,
      title: h.title,
      description: h.description,
      category: h.category,
      priority: h.priority,
      repeatType: h.repeatType,
      repeatDays: h.repeatDays?.length ? h.repeatDays : [1, 2, 3, 4, 5, 6, 0],
      reminderTime: h.reminderTime || '',
      targetValue: h.targetValue ? String(h.targetValue) : '',
      unit: h.unit || '',
    });
    setErrors({});
    setEditorOpen(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!form.title.trim()) next.title = L('Vnesi ime navade.', 'Enter a habit name.');
    if (form.repeatType === 'weekdays' && form.repeatDays.length === 0) next.days = L('Izberi vsaj en dan.', 'Pick at least one day.');
    if (form.targetValue && !(parseFloat(form.targetValue) > 0)) next.target = L('Cilj mora biti pozitivno število.', 'Target must be a positive number.');
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const existing = form.id ? state.habits.find((h) => h.id === form.id) : undefined;
      await saveHabit({
        id: form.id,
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        icon: existing?.icon || 'checkbox',
        priority: form.priority,
        color: existing?.color || '#F97316',
        repeatType: form.repeatType,
        repeatDays: form.repeatType === 'weekdays' ? form.repeatDays : [0, 1, 2, 3, 4, 5, 6],
        targetDate: form.repeatType === 'one_time' ? existing?.targetDate || todayDateStr : undefined,
        reminderTime: form.reminderTime.trim() || undefined,
        targetValue: form.targetValue ? parseFloat(form.targetValue) : undefined,
        unit: form.unit.trim() || undefined,
        isPaused: existing?.isPaused ?? false,
        isArchived: false,
      });
      setEditorOpen(false);
      toast.success(form.id ? L('Navada je posodobljena.', 'Habit updated.') : L('Navada je dodana.', 'Habit added.'));
    } catch {
      toast.error(L('Shranjevanje ni uspelo. Poskusi znova.', 'Could not save. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (h: Habit) => {
    const ok = await confirm({
      title: L('Izbrišem navado?', 'Delete habit?'),
      description: L(
        `»${habitDisplayTitle(h.title, lang)}« bo odstranjena. Pretekli zapisi ostanejo v zgodovini.`,
        `“${habitDisplayTitle(h.title, lang)}” will be removed. Past records stay in your history.`
      ),
      confirmLabel: L('Izbriši', 'Delete'),
      tone: 'danger',
    });
    if (!ok) return;
    await deleteHabit(h.id);
    toast.success(L('Navada je izbrisana.', 'Habit deleted.'));
  };

  const addTemplate = async (tpl: HabitTemplate) => {
    await saveHabit({
      title: `${tpl.titleSl} / ${tpl.titleEn}`,
      description: lang === 'sl' ? tpl.descriptionSl : tpl.descriptionEn,
      category: tpl.category,
      icon: 'checkbox',
      priority: tpl.priority,
      color: '#F97316',
      repeatType: tpl.repeatType,
      repeatDays: tpl.repeatDays,
      targetValue: tpl.targetValue,
      unit: tpl.unit,
      isPaused: false,
      isArchived: false,
    });
    toast.success(L(`Dodano: ${tpl.titleSl}`, `Added: ${tpl.titleEn}`));
  };

  const existingTitles = useMemo(() => new Set(state.habits.map((h) => h.title.toLowerCase())), [state.habits]);

  return (
    <AppShell
      title={L('Navade', 'Habits')}
      description={L('Vsakodnevni ritem, ki te vodi k cilju.', 'The daily rhythm that moves you forward.')}
      actions={
        <>
          <Button variant="outline" icon="calendar-days" onClick={() => go('/calendar')}>
            {L('Koledar', 'Calendar')}
          </Button>
          <Button variant="primary" icon="plus" onClick={openNew}>
            {L('Nova navada', 'New habit')}
          </Button>
        </>
      }
    >
      <Segmented
        label={L('Pogled navad', 'Habits view')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'today', label: L('Danes', 'Today'), count: todayRecords.length },
          { value: 'manage', label: L('Vse navade', 'All habits'), count: analytics.length },
          { value: 'templates', label: L('Predloge', 'Templates') },
        ]}
      />

      {tab === 'today' && (
        <div className="space-y-6">
          <Card padded={false}>
            <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-5">
              <div>
                <h2 className="text-section">{L('Za opraviti', 'To do')}</h2>
                <p className="text-sm text-fg-2">
                  {L(`${done.length} od ${todayRecords.length} opravljenih`, `${done.length} of ${todayRecords.length} done`)}
                </p>
              </div>
              <Badge icon="bed-double">{L(`Počitek ${restUsed}/2`, `Rest ${restUsed}/2`)}</Badge>
            </div>
            <ProgressBar
              className="mx-4 mt-3 w-auto sm:mx-5"
              value={todayRecords.length ? (done.length / todayRecords.length) * 100 : 0}
              label={L('Napredek danes', 'Progress today')}
            />
            <div className="p-1.5 pt-2">
              {todayRecords.length === 0 ? (
                <EmptyState
                  compact
                  icon="list-checks"
                  title={L('Za danes ni navad', 'No habits today')}
                  description={L('Dodaj svojo prvo navado ali izberi predlogo.', 'Add your first habit or choose a template.')}
                  action={
                    <Button size="sm" variant="outline" onClick={() => setTab('templates')}>
                      {L('Poglej predloge', 'Browse templates')}
                    </Button>
                  }
                />
              ) : open.length === 0 ? (
                <div className="flex items-center gap-2 px-3 py-3 text-sm text-success">
                  <Icon name="circle-check" size={16} />
                  {L('Vse načrtovano za danes je opravljeno. Hvala Bogu za zvestobo.', 'Everything planned today is done. Thank God for faithfulness.')}
                </div>
              ) : (
                open.map((rec) => (
                  <HabitCheckRow
                    key={rec.id}
                    record={rec}
                    lang={lang}
                    onToggle={() => toggleHabitCompletion(todayDateStr, rec.habitId)}
                    rest={isGymRecord(rec) ? { used: restUsed, onToggle: () => handleRest(rec.habitId) } : undefined}
                  />
                ))
              )}
            </div>
            {done.length > 0 ? (
              <div className="border-t border-line p-1.5">
                <p className="px-3 pb-1 pt-2 text-xs font-medium text-fg-3">{L('Opravljeno', 'Completed')}</p>
                {done.map((rec) => (
                  <HabitCheckRow
                    key={rec.id}
                    record={rec}
                    lang={lang}
                    onToggle={() => toggleHabitCompletion(todayDateStr, rec.habitId)}
                    rest={isGymRecord(rec) ? { used: restUsed, onToggle: () => handleRest(rec.habitId) } : undefined}
                  />
                ))}
              </div>
            ) : null}
          </Card>

          <Card>
            <Textarea
              label={L('Zapiski dneva', 'Notes for today')}
              hint={L('Shrani se samodejno.', 'Saves automatically.')}
              rows={3}
              value={notes}
              onChange={(e) => updateDailySummaryNotes(todayDateStr, e.target.value)}
              placeholder={L('Kaj je danes vplivalo na tvojo disciplino?', 'What affected your discipline today?')}
            />
          </Card>
        </div>
      )}

      {tab === 'manage' && (
        <section>
          {analytics.length === 0 ? (
            <Card>
              <EmptyState
                icon="list-checks"
                title={L('Še nimaš navad', 'No habits yet')}
                action={
                  <Button variant="primary" size="sm" icon="plus" onClick={openNew}>
                    {L('Nova navada', 'New habit')}
                  </Button>
                }
              />
            </Card>
          ) : (
            <ul className="card divide-y divide-line overflow-hidden">
              {analytics.map(({ habit: h, pct, current, longest, total }) => {
                const cat = categoryMeta(h.category);
                return (
                  <li key={h.id} className={cx('flex items-center gap-3 px-4 py-3.5', h.isPaused && 'opacity-60')}>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 text-fg-2">
                      <Icon name={cat.icon} size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-medium">{habitDisplayTitle(h.title, lang)}</p>
                        {h.isPaused ? <Badge>{L('Ustavljena', 'Paused')}</Badge> : null}
                      </div>
                      <p className="tabular mt-0.5 text-xs text-fg-2">
                        {total > 0
                          ? L(`Niz ${current} d · najdaljši ${longest} d · ${pct} % uspešnost`, `Streak ${current}d · best ${longest}d · ${pct}% success`)
                          : L('Še brez zgodovine', 'No history yet')}
                        {h.repeatType === 'weekdays'
                          ? ` · ${WEEKDAYS.filter((w) => h.repeatDays.includes(w.day))
                              .map((w) => (lang === 'sl' ? w.sl : w.en))
                              .join(', ')}`
                          : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0">
                      <Button size="sm" variant="ghost" iconOnly icon="pencil" aria-label={L('Uredi', 'Edit')} onClick={() => openEdit(h)} />
                      <Button
                        size="sm"
                        variant="ghost"
                        iconOnly
                        icon={h.isPaused ? 'play' : 'pause'}
                        aria-label={h.isPaused ? L('Nadaljuj', 'Resume') : L('Začasno ustavi', 'Pause')}
                        onClick={() => togglePauseHabit(h.id)}
                      />
                      <Button size="sm" variant="danger-ghost" iconOnly icon="trash-2" aria-label={L('Izbriši', 'Delete')} onClick={() => remove(h)} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {tab === 'templates' && (
        <section className="space-y-3">
          <SectionHeading
            title={L('Predlogi navad', 'Habit templates')}
            description={L('Neobvezni predlogi krščanskih in življenjskih navad. Dodaš jih z enim klikom.', 'Optional faith and life habits. Add them with one click.')}
          />
          <ul className="card divide-y divide-line overflow-hidden">
            {HABIT_TEMPLATES.map((tpl) => {
              const added = existingTitles.has(`${tpl.titleSl} / ${tpl.titleEn}`.toLowerCase());
              const cat = categoryMeta(tpl.category);
              return (
                <li key={tpl.id} className="flex items-center gap-3 px-4 py-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 text-fg-2">
                    <Icon name={cat.icon} size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{lang === 'sl' ? tpl.titleSl : tpl.titleEn}</p>
                    <p className="text-xs text-fg-2">{lang === 'sl' ? tpl.descriptionSl : tpl.descriptionEn}</p>
                  </div>
                  {added ? (
                    <Badge tone="success" icon="check">
                      {L('Dodano', 'Added')}
                    </Badge>
                  ) : (
                    <Button size="sm" variant="outline" icon="plus" onClick={() => addTemplate(tpl)}>
                      {L('Dodaj', 'Add')}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Dialog
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        dismissible={!saving}
        title={form.id ? L('Uredi navado', 'Edit habit') : L('Nova navada', 'New habit')}
        footer={
          <>
            <Button variant="outline" onClick={() => setEditorOpen(false)} disabled={saving}>
              {L('Prekliči', 'Cancel')}
            </Button>
            <Button variant="primary" type="submit" form="habit-form" loading={saving}>
              {form.id ? L('Shrani spremembe', 'Save changes') : L('Dodaj navado', 'Add habit')}
            </Button>
          </>
        }
      >
        <form id="habit-form" onSubmit={submit} className="space-y-5" noValidate>
          <Input
            label={L('Ime', 'Name')}
            required
            value={form.title}
            error={errors.title}
            onChange={(e) => set('title', e.target.value)}
            placeholder={L('npr. Jutranja molitev', 'e.g. Morning prayer')}
            maxLength={120}
          />
          <Textarea
            label={L('Opis', 'Description')}
            optionalLabel={L('neobvezno', 'optional')}
            rows={2}
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
          />
          <ChipGroup
            label={L('Kategorija', 'Category')}
            value={form.category}
            onChange={(v) => set('category', v)}
            options={HABIT_CATEGORIES.map((c) => ({ value: c.value, label: lang === 'sl' ? c.sl : c.en }))}
          />
          <ChipGroup
            label={L('Prioriteta', 'Priority')}
            value={form.priority}
            onChange={(v) => set('priority', v)}
            options={HABIT_PRIORITIES.map((p) => ({ value: p.value, label: lang === 'sl' ? p.sl : p.en }))}
          />
          <div>
            <ChipGroup
              label={L('Ponavljanje', 'Repeat')}
              value={form.repeatType}
              onChange={(v) => set('repeatType', v)}
              options={[
                { value: 'daily', label: L('Vsak dan', 'Every day') },
                { value: 'weekdays', label: L('Izbrani dnevi', 'Specific days') },
                { value: 'one_time', label: L('Samo danes', 'Today only') },
              ]}
            />
            {form.repeatType === 'weekdays' ? (
              <div className="mt-3">
                <div className="grid grid-cols-7 gap-1.5" role="group" aria-label={L('Dnevi v tednu', 'Days of week')}>
                  {WEEKDAYS.map((w) => {
                    const sel = form.repeatDays.includes(w.day);
                    return (
                      <button
                        key={w.day}
                        type="button"
                        aria-pressed={sel}
                        onClick={() =>
                          set('repeatDays', sel ? form.repeatDays.filter((d) => d !== w.day) : [...form.repeatDays, w.day])
                        }
                        className="chip px-0"
                      >
                        {lang === 'sl' ? w.sl : w.en}
                      </button>
                    );
                  })}
                </div>
                {errors.days ? (
                  <p className="field-error" role="alert">
                    <Icon name="circle-alert" size={13} /> {errors.days}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              label={L('Dnevni cilj', 'Daily target')}
              optionalLabel={L('neobv.', 'opt.')}
              value={form.targetValue}
              error={errors.target}
              onChange={(e) => set('targetValue', e.target.value)}
              placeholder="10000"
            />
            <Input
              label={L('Enota', 'Unit')}
              optionalLabel={L('neobv.', 'opt.')}
              value={form.unit}
              onChange={(e) => set('unit', e.target.value)}
              placeholder={L('korakov', 'steps')}
            />
            <Input
              type="time"
              className="col-span-2 sm:col-span-1"
              label={L('Opomnik', 'Reminder')}
              optionalLabel={L('neobv.', 'opt.')}
              value={form.reminderTime}
              onChange={(e) => set('reminderTime', e.target.value)}
            />
          </div>
        </form>
      </Dialog>
    </AppShell>
  );
}
