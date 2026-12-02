import React, { useMemo, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { WorkoutExercise } from '../../src/types';
import { Badge, Button, Card, CardHeader, ChipGroup, EmptyState, Input, Segmented, useConfirm, useLang, useToast } from '../../src/ui';

const SCALE = [1, 2, 3, 4, 5];
const WORKOUT_TYPES = ['Moč / Fitnes', 'Tek', 'Kolo', 'Hoja', 'Plavanje', 'Mobilnost', 'Šport'];

export default function FitnessAndWellnessScreen() {
  const { state, todayDateStr, saveWorkoutLog, deleteWorkoutLog, saveDailyCheckIn } = useApp();
  const { L } = useLang();
  const toast = useToast();
  const confirm = useConfirm();
  const workouts = state.workoutLogs || [];
  const existing = state.dailyCheckIns?.[todayDateStr];

  const [tab, setTab] = useState<'checkin' | 'workout'>('checkin');

  // Daily check-in
  const [sleepHours, setSleepHours] = useState(existing?.sleepHours ? String(existing.sleepHours) : '');
  const [energy, setEnergy] = useState(existing?.energy || 3);
  const [mood, setMood] = useState(existing?.mood || 3);
  const [stress, setStress] = useState(existing?.stress || 3);
  const [mainPriority, setMainPriority] = useState(existing?.mainPriority || '');
  const [gratitudeQuick, setGratitudeQuick] = useState(existing?.gratitudeQuick || '');
  const [sleepError, setSleepError] = useState<string>();
  const [savingCheckIn, setSavingCheckIn] = useState(false);

  // Workout logger
  const [wDate, setWDate] = useState(todayDateStr);
  const [wCategory, setWCategory] = useState(WORKOUT_TYPES[0]);
  const [duration, setDuration] = useState('60');
  const [wNotes, setWNotes] = useState('');
  const [exercises, setExercises] = useState<WorkoutExercise[]>([]);
  const [ex, setEx] = useState({ name: '', sets: '3', reps: '10', weight: '' });
  const [wError, setWError] = useState<string>();
  const [savingWorkout, setSavingWorkout] = useState(false);

  const weeklyCount = useMemo(() => {
    const d = new Date(todayDateStr + 'T12:00:00');
    d.setDate(d.getDate() - 6);
    const cutoff = d.toISOString().slice(0, 10);
    return workouts.filter((w) => w.date >= cutoff && w.date <= todayDateStr).length;
  }, [workouts, todayDateStr]);

  const saveCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const sh = sleepHours ? parseFloat(sleepHours.replace(',', '.')) : undefined;
    if (sh !== undefined && !(sh >= 0 && sh <= 24)) {
      setSleepError(L('Vpiši število ur med 0 in 24.', 'Enter hours between 0 and 24.'));
      return;
    }
    setSleepError(undefined);
    setSavingCheckIn(true);
    await saveDailyCheckIn({
      date: todayDateStr,
      sleepHours: sh,
      energy,
      mood,
      stress,
      mainPriority: mainPriority.trim() || undefined,
      gratitudeQuick: gratitudeQuick.trim() || undefined,
    });
    setSavingCheckIn(false);
    toast.success(L('Dnevni pregled počutja je shranjen.', 'Daily check-in saved.'));
  };

  const addExercise = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ex.name.trim()) return;
    setExercises((list) => [
      ...list,
      {
        id: `ex_${Date.now()}`,
        name: ex.name.trim(),
        sets: Math.max(1, parseInt(ex.sets, 10) || 1),
        reps: ex.reps.trim() || '—',
        weightKg: ex.weight ? parseFloat(ex.weight.replace(',', '.')) || undefined : undefined,
      },
    ]);
    setEx({ name: '', sets: ex.sets, reps: ex.reps, weight: '' });
    setWError(undefined);
  };

  const saveWorkout = async () => {
    const mins = parseInt(duration, 10);
    if (!(mins > 0)) {
      setWError(L('Vpiši trajanje v minutah.', 'Enter the duration in minutes.'));
      return;
    }
    if (exercises.length === 0 && !wNotes.trim() && wCategory === WORKOUT_TYPES[0]) {
      setWError(L('Dodaj vsaj eno vajo ali opombo.', 'Add at least one exercise or a note.'));
      return;
    }
    setSavingWorkout(true);
    await saveWorkoutLog({
      date: wDate || todayDateStr,
      category: wCategory.trim() || WORKOUT_TYPES[0],
      exercises,
      durationMinutes: mins,
      notes: wNotes.trim() || undefined,
    });
    setSavingWorkout(false);
    setExercises([]);
    setWNotes('');
    setWError(undefined);
    toast.success(L('Vadba je zabeležena.', 'Workout logged.'));
  };

  const removeWorkout = async (id: string) => {
    const ok = await confirm({ title: L('Izbrišem vadbo?', 'Delete workout?'), confirmLabel: L('Izbriši', 'Delete'), tone: 'danger' });
    if (ok) {
      await deleteWorkoutLog(id);
      toast.info(L('Vadba je izbrisana.', 'Workout deleted.'));
    }
  };

  return (
    <AppShell
      title={L('Trening in počutje', 'Training & wellbeing')}
      description={L('Spanec, energija in vadba na enem mestu.', 'Sleep, energy and training in one place.')}
      back
      section={L('Več', 'More')}
    >
      <Segmented
        label={L('Pogled', 'View')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'checkin', label: L('Dnevni pregled', 'Daily check-in'), icon: 'gauge' },
          { value: 'workout', label: L('Vadba', 'Workouts'), icon: 'dumbbell', count: weeklyCount || undefined },
        ]}
      />

      {tab === 'checkin' ? (
        <Card>
          <form onSubmit={saveCheckIn} noValidate className="space-y-5">
            <CardHeader
              title={L('Kako si danes?', 'How are you today?')}
              description={existing ? L('Današnji pregled že obstaja. Lahko ga posodobiš.', 'Today’s check-in exists. You can update it.') : L('Traja 30 sekund.', 'Takes 30 seconds.')}
            />
            <Input
              type="number"
              inputMode="decimal"
              step="0.5"
              min={0}
              max={24}
              label={L('Ure spanja', 'Hours of sleep')}
              value={sleepHours}
              error={sleepError}
              onChange={(e) => setSleepHours(e.target.value)}
              className="max-w-[200px]"
            />
            <div className="grid gap-5 sm:grid-cols-3">
              <ChipGroup label={L('Energija', 'Energy')} value={energy} onChange={setEnergy} columns={5} options={SCALE.map((n) => ({ value: n, label: String(n) }))} />
              <ChipGroup label={L('Razpoloženje', 'Mood')} value={mood} onChange={setMood} columns={5} options={SCALE.map((n) => ({ value: n, label: String(n) }))} />
              <ChipGroup label={L('Stres (1 = miren)', 'Stress (1 = calm)')} value={stress} onChange={setStress} columns={5} options={SCALE.map((n) => ({ value: n, label: String(n) }))} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label={L('Glavna prioriteta dneva', 'Main priority today')} optionalLabel={L('neobvezno', 'optional')} value={mainPriority} onChange={(e) => setMainPriority(e.target.value)} />
              <Input label={L('Kratka zahvala Bogu', 'A short thanks to God')} optionalLabel={L('neobvezno', 'optional')} value={gratitudeQuick} onChange={(e) => setGratitudeQuick(e.target.value)} />
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="primary" loading={savingCheckIn}>
                {existing ? L('Posodobi', 'Update') : L('Shrani', 'Save')}
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader title={L('Nova vadba', 'New workout')} description={L(`Ta teden: ${weeklyCount}`, `This week: ${weeklyCount}`)} />
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <Input type="date" label={L('Datum', 'Date')} value={wDate} max={todayDateStr} onChange={(e) => setWDate(e.target.value)} />
              <Input label={L('Vrsta vadbe', 'Workout type')} list="workout-types" value={wCategory} onChange={(e) => setWCategory(e.target.value)} />
              <Input type="number" inputMode="numeric" min={1} label={L('Trajanje (min)', 'Duration (min)')} value={duration} onChange={(e) => setDuration(e.target.value)} />
              <datalist id="workout-types">
                {WORKOUT_TYPES.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>

            <div className="mt-5 border-t border-line pt-4">
              <span className="field-label">{L('Vaje', 'Exercises')}</span>
              {exercises.length ? (
                <ul className="mb-3 divide-y divide-line rounded-lg border border-line">
                  {exercises.map((x) => (
                    <li key={x.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                      <span className="min-w-0 truncate text-fg">{x.name}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="tabular text-fg-2">
                          {x.sets}×{x.reps}
                          {x.weightKg ? ` · ${x.weightKg} kg` : ''}
                        </span>
                        <Button size="sm" variant="ghost" iconOnly icon="x" aria-label={L(`Odstrani ${x.name}`, `Remove ${x.name}`)} onClick={() => setExercises((l) => l.filter((y) => y.id !== x.id))} />
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              <form onSubmit={addExercise} className="grid grid-cols-6 items-end gap-2" noValidate>
                <Input className="col-span-6 sm:col-span-3" aria-label={L('Vaja', 'Exercise')} placeholder={L('Vaja, npr. počepi', 'Exercise, e.g. squats')} value={ex.name} onChange={(e) => setEx({ ...ex, name: e.target.value })} />
                <Input className="col-span-2 sm:col-span-1" type="number" inputMode="numeric" min={1} aria-label={L('Serije', 'Sets')} placeholder={L('Serije', 'Sets')} value={ex.sets} onChange={(e) => setEx({ ...ex, sets: e.target.value })} />
                <Input className="col-span-2 sm:col-span-1" aria-label={L('Ponovitve', 'Reps')} placeholder={L('Pon.', 'Reps')} value={ex.reps} onChange={(e) => setEx({ ...ex, reps: e.target.value })} />
                <Input className="col-span-2 sm:col-span-1" type="number" inputMode="decimal" aria-label={L('Teža v kg', 'Weight in kg')} placeholder="kg" value={ex.weight} onChange={(e) => setEx({ ...ex, weight: e.target.value })} />
                <Button type="submit" variant="outline" icon="plus" className="col-span-6" disabled={!ex.name.trim()}>
                  {L('Dodaj vajo', 'Add exercise')}
                </Button>
              </form>
            </div>

            <Input className="mt-4" label={L('Opombe', 'Notes')} optionalLabel={L('neobvezno', 'optional')} value={wNotes} onChange={(e) => setWNotes(e.target.value)} />
            {wError ? <p className="field-error mt-3" role="alert">{wError}</p> : null}
            <div className="mt-4 flex justify-end">
              <Button variant="primary" onClick={saveWorkout} loading={savingWorkout}>
                {L('Shrani vadbo', 'Save workout')}
              </Button>
            </div>
          </Card>

          <section aria-labelledby="workout-history" className="space-y-3">
            <h2 id="workout-history" className="text-section">
              {L('Zgodovina vadb', 'Workout history')}
            </h2>
            <Card padded={false}>
              {workouts.length === 0 ? (
                <EmptyState compact icon="dumbbell" title={L('Še ni zabeleženih vadb', 'No workouts logged yet')} />
              ) : (
                <ul className="divide-y divide-line">
                  {workouts.map((w) => (
                    <li key={w.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="tabular text-sm font-medium text-fg">{w.date}</span>
                          <Badge>{w.category}</Badge>
                          <span className="tabular text-xs text-fg-3">{w.durationMinutes || 45} min</span>
                        </div>
                        {w.exercises.length ? (
                          <p className="mt-1 text-sm text-fg-2">
                            {w.exercises.map((x) => `${x.name} ${x.sets}×${x.reps}${x.weightKg ? ` @ ${x.weightKg} kg` : ''}`).join(' · ')}
                          </p>
                        ) : null}
                        {w.notes ? <p className="mt-0.5 text-sm text-fg-3">{w.notes}</p> : null}
                      </div>
                      <Button size="sm" variant="ghost" iconOnly icon="trash-2" aria-label={L('Izbriši vadbo', 'Delete workout')} onClick={() => removeWorkout(w.id)} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>
        </>
      )}
    </AppShell>
  );
}
