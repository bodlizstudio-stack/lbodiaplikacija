import React, { useMemo, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { computeWeeklyReviewStats, getWeekBounds } from '../../src/utils/dateUtils';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Checkbox,
  EmptyState,
  Notice,
  ProgressBar,
  Stat,
  Textarea,
  habitDisplayTitle,
  useConfirm,
  useLang,
  useToast,
} from '../../src/ui';

type Key = 'achievements' | 'failedGoals' | 'learned' | 'improveNextWeek' | 'proudOf' | 'topGoalNextWeek';

export default function WeeklyReviewModalScreen() {
  const { state, todayDateStr, submitWeeklyReview, deleteWeeklyReview } = useApp();
  const { lang, L } = useLang();
  const toast = useToast();
  const confirm = useConfirm();

  const { weekStart, weekEnd } = useMemo(() => getWeekBounds(todayDateStr), [todayDateStr]);
  const stats = useMemo(
    () =>
      computeWeeklyReviewStats(
        weekStart,
        weekEnd,
        state.dailyHabitRecords,
        Object.values(state.dailySummaries),
        state.manifestations,
        state.physiqueEntries
      ),
    [weekStart, weekEnd, state.dailyHabitRecords, state.dailySummaries, state.manifestations, state.physiqueEntries]
  );
  const existing = useMemo(() => state.weeklyReviews.find((r) => r.weekStartDate === weekStart), [state.weeklyReviews, weekStart]);

  const [achievedNothing, setAchievedNothing] = useState(existing?.achievedNothing ?? false);
  const [answers, setAnswers] = useState<Record<Key, string>>({
    achievements: existing?.achievements ?? '',
    failedGoals: existing?.failedGoals ?? '',
    learned: existing?.learned ?? '',
    improveNextWeek: existing?.improveNextWeek ?? '',
    proudOf: existing?.proudOf ?? '',
    topGoalNextWeek: existing?.topGoalNextWeek ?? '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const questions: { key: Key; label: string }[] = [
    { key: 'achievements', label: L('Kaj sem ta teden dejansko dosegel?', 'What did I actually achieve this week?') },
    { key: 'failedGoals', label: L('Katerih ciljev nisem izpolnil in zakaj?', 'Which goals did I miss, and why?') },
    { key: 'learned', label: L('Kaj sem se naučil?', 'What did I learn?') },
    { key: 'improveNextWeek', label: L('Kaj moram naslednji teden izboljšati?', 'What must I improve next week?') },
    { key: 'proudOf', label: L('Na kaj sem ponosen?', 'What am I proud of?') },
    { key: 'topGoalNextWeek', label: L('Moj najpomembnejši cilj za naslednji teden', 'My most important goal for next week') },
  ];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!achievedNothing && !answers.achievements.trim() && !answers.topGoalNextWeek.trim()) {
      setError(
        L(
          'Odgovori vsaj na prvo ali zadnje vprašanje ali iskreno označi, da ta teden nisi dosegel ničesar.',
          'Answer at least the first or last question, or honestly mark that you achieved nothing this week.'
        )
      );
      return;
    }
    setError('');
    setSaving(true);
    await submitWeeklyReview({
      weekStartDate: weekStart,
      weekEndDate: weekEnd,
      achievedNothing,
      achievements: answers.achievements.trim() || (achievedNothing ? L('Ta teden nisem dosegel ničesar.', 'I achieved nothing this week.') : ''),
      failedGoals: answers.failedGoals.trim(),
      learned: answers.learned.trim(),
      improveNextWeek: answers.improveNextWeek.trim(),
      proudOf: answers.proudOf.trim(),
      topGoalNextWeek: answers.topGoalNextWeek.trim(),
      statsSnapshot: stats,
    });
    setSaving(false);
    toast.success(existing ? L('Tedenski pregled je posodobljen.', 'Weekly review updated.') : L('Tedenski pregled je shranjen.', 'Weekly review saved.'));
  };

  return (
    <AppShell
      title={L('Tedenski pregled', 'Weekly review')}
      description={`${weekStart} – ${weekEnd}`}
      back
      section={L('Več', 'More')}
    >
      <Card>
        <CardHeader
          title={L('Ta teden v številkah', 'This week in numbers')}
          description={L('Samodejno izračunano iz tvojih zapisov.', 'Calculated automatically from your records.')}
          action={<Badge tone="accent">{stats.weeklyCompletionPct}%</Badge>}
        />
        <ProgressBar value={stats.weeklyCompletionPct} className="mt-4" label={L('Izvedba tedna', 'Weekly completion')} />
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label={L('Opravljene navade', 'Habits done')} value={`${stats.completedHabits}/${stats.totalScheduledHabits}`} />
          <Stat label={L('Povprečna disciplina', 'Avg. discipline')} value={`${stats.avgDisciplineScore}%`} />
          <Stat label={L('Manifestacije', 'Manifestations')} value={stats.manifestationSessionsCount} />
          <Stat label={L('Fotografija napredka', 'Progress photo')} value={stats.physiquePhotoTaken ? L('Da', 'Yes') : L('Ne', 'No')} />
        </div>
        <dl className="mt-5 grid gap-3 border-t border-line pt-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-fg-3">{L('Najbolj dosledno', 'Most consistent')}</dt>
            <dd className="mt-0.5 text-fg">{stats.mostConsistentHabit ? habitDisplayTitle(stats.mostConsistentHabit, lang) : '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-fg-3">{L('Največkrat izpuščeno', 'Most missed')}</dt>
            <dd className="mt-0.5 text-fg">{stats.mostMissedHabit ? habitDisplayTitle(stats.mostMissedHabit, lang) : '—'}</dd>
          </div>
        </dl>
      </Card>

      <Card>
        <form onSubmit={submit} noValidate className="space-y-4">
          <CardHeader
            title={L('Šest vprašanj', 'Six questions')}
            description={existing ? L('Pregled za ta teden že obstaja. Ob shranjevanju ga posodobiš.', 'A review for this week exists. Saving will update it.') : undefined}
          />
          <Checkbox
            checked={achievedNothing}
            onChange={setAchievedNothing}
            label={L('Ta teden nisem dosegel ničesar.', 'I achieved nothing this week.')}
            description={L('Iskrenost je začetek spremembe.', 'Honesty is where change begins.')}
          />
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <div className="grid gap-4 md:grid-cols-2">
            {questions.map((q, i) => (
              <Textarea
                key={q.key}
                label={`${i + 1}. ${q.label}`}
                rows={3}
                value={answers[q.key]}
                onChange={(e) => setAnswers((a) => ({ ...a, [q.key]: e.target.value }))}
              />
            ))}
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={saving}>
              {existing ? L('Posodobi pregled', 'Update review') : L('Shrani pregled', 'Save review')}
            </Button>
          </div>
        </form>
      </Card>

      <section aria-labelledby="past-reviews" className="space-y-3">
        <h2 id="past-reviews" className="text-section">
          {L('Pretekli pregledi', 'Past reviews')}
        </h2>
        <Card padded={false}>
          {state.weeklyReviews.length === 0 ? (
            <EmptyState compact icon="clipboard-check" title={L('Še ni pregledov', 'No reviews yet')} />
          ) : (
            <ul className="divide-y divide-line">
              {state.weeklyReviews.map((rev) => (
                <li key={rev.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular text-sm font-medium text-fg">
                        {rev.weekStartDate} – {rev.weekEndDate}
                      </span>
                      {rev.statsSnapshot ? <Badge>{rev.statsSnapshot.weeklyCompletionPct}%</Badge> : null}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-sm text-fg-2">{rev.achievements || rev.topGoalNextWeek}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    iconOnly
                    icon="trash-2"
                    aria-label={L('Izbriši pregled', 'Delete review')}
                    onClick={async () => {
                      const ok = await confirm({
                        title: L('Izbrišem tedenski pregled?', 'Delete weekly review?'),
                        description: L('Tega dejanja ni mogoče razveljaviti.', 'This cannot be undone.'),
                        confirmLabel: L('Izbriši', 'Delete'),
                        tone: 'danger',
                      });
                      if (ok) {
                        await deleteWeeklyReview(rev.id);
                        toast.info(L('Pregled je izbrisan.', 'Review deleted.'));
                      }
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </AppShell>
  );
}
