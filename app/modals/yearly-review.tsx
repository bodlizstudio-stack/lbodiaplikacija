import React, { useMemo } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { Button, Card, CardHeader, EmptyState, Stat, habitDisplayTitle, useLang, useToast } from '../../src/ui';

export default function YearlyReviewScreen() {
  const { state, todayDateStr } = useApp();
  const { lang, L } = useLang();
  const toast = useToast();
  const year = todayDateStr.slice(0, 4);

  const summary = useMemo(() => {
    const inYear = (d: string) => d.startsWith(year);
    return {
      habitsDone: state.dailyHabitRecords.filter((r) => inYear(r.date) && r.completed).length,
      gratitude: (state.gratitudeEntries || []).filter((g) => inYear(g.date)),
      workouts: (state.workoutLogs || []).filter((w) => inYear(w.date)).length,
      photos: state.physiqueEntries.filter((p) => inYear(p.date)).length,
      completedGoals: state.goals.filter((g) => g.completed),
      journals: Object.values(state.dailyJournals).filter((j) => inYear(j.date)),
    };
  }, [state, year]);

  const exportYear = () => {
    if (typeof document === 'undefined') return;
    const blob = new Blob([JSON.stringify({ year, summary }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lbodi-letni-pregled-${year}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(L('Letni pregled je prenesen.', 'Yearly review downloaded.'));
  };

  return (
    <AppShell
      title={L(`Letni pregled ${year}`, `Year in review ${year}`)}
      description={L('Kaj je Bog naredil s tvojo zvestobo v tem letu.', 'What God has done with your faithfulness this year.')}
      back
      section={L('Več', 'More')}
      actions={
        <Button variant="outline" icon="download" onClick={exportYear}>
          {L('Izvozi', 'Export')}
        </Button>
      }
    >
      <Card padded={false} className="grid grid-cols-2 gap-px overflow-hidden bg-line sm:grid-cols-3">
        {[
          { label: L('Opravljenih navad', 'Habits completed'), value: summary.habitsDone, icon: 'list-checks' as const },
          { label: L('Zapisov hvaležnosti', 'Gratitude entries'), value: summary.gratitude.length, icon: 'hand-heart' as const },
          { label: L('Vadb', 'Workouts'), value: summary.workouts, icon: 'dumbbell' as const },
          { label: L('Fotografij napredka', 'Progress photos'), value: summary.photos, icon: 'camera' as const },
          { label: L('Doseženih ciljev', 'Goals achieved'), value: summary.completedGoals.length, icon: 'target' as const },
          { label: L('Dnevniških zapisov', 'Journal entries'), value: summary.journals.length, icon: 'notebook-pen' as const },
        ].map((s) => (
          <Stat key={s.label} label={s.label} value={s.value} icon={s.icon} className="bg-surface p-4 sm:p-5" />
        ))}
      </Card>

      <Card>
        <CardHeader title={L('Poudarki hvaležnosti', 'Gratitude highlights')} icon="hand-heart" />
        {summary.gratitude.length === 0 ? (
          <EmptyState compact icon="hand-heart" title={L('V tem letu še ni zapisov hvaležnosti.', 'No gratitude entries this year yet.')} />
        ) : (
          <ul className="mt-4 space-y-3">
            {summary.gratitude.slice(0, 6).map((g) => (
              <li key={g.id} className="border-l-2 border-accent/40 pl-3">
                <span className="tabular text-xs text-fg-3">{g.date}</span>
                <p className="text-sm text-fg">{g.mainText}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {summary.completedGoals.length > 0 ? (
        <Card>
          <CardHeader title={L('Doseženi cilji', 'Goals achieved')} icon="trophy" />
          <ul className="mt-3 divide-y divide-line">
            {summary.completedGoals.map((g) => (
              <li key={g.id} className="py-2 text-sm text-fg">
                {habitDisplayTitle(g.title, lang)}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </AppShell>
  );
}
