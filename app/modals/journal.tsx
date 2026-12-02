import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { JournalEntryType } from '../../src/types';
import { Badge, Button, Card, CardHeader, ChipGroup, EmptyState, Icon, Input, Segmented, Textarea, useLang, useToast } from '../../src/ui';

const ENTRY_TYPES: { id: JournalEntryType; sl: string; en: string }[] = [
  { id: 'daily_reflection', sl: 'Dnevna refleksija', en: 'Daily reflection' },
  { id: 'gratitude', sl: 'Hvaležnost', en: 'Gratitude' },
  { id: 'prayer', sl: 'Molitev', en: 'Prayer' },
  { id: 'personal_thoughts', sl: 'Osebne misli', en: 'Personal thoughts' },
  { id: 'milestone', sl: 'Mejnik', en: 'Milestone' },
  { id: 'lessons_learned', sl: 'Nauki', en: 'Lessons learned' },
];

const SCALE = ['1', '2', '3', '4', '5'] as const;

export default function DailyJournalModalScreen() {
  const { state, todayDateStr, saveDailyJournal } = useApp();
  const { L } = useLang();
  const toast = useToast();

  const [selectedDate, setSelectedDate] = useState(todayDateStr);
  const [searchQuery, setSearchQuery] = useState('');
  const [view, setView] = useState<'active' | 'archived'>('active');
  const existing = state.dailyJournals[selectedDate];

  const blank = () => ({
    entryType: (existing?.entryType || 'daily_reflection') as JournalEntryType,
    wentWell: existing?.wentWell ?? '',
    wentWrong: existing?.wentWrong ?? '',
    doBetterTomorrow: existing?.doBetterTomorrow ?? '',
    feelings: existing?.feelings ?? '',
    gratitude: existing?.gratitude ?? '',
    prayerText: existing?.prayerText ?? '',
    moodRating: existing?.moodRating ?? 4,
    energyRating: existing?.energyRating ?? 4,
  });
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);

  // Reload the form only when the selected day changes (not after every save).
  useEffect(() => {
    setForm(blank());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate]);

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const original = blank();
  const dirty = (Object.keys(form) as (keyof typeof form)[]).some((k) => form[k] !== original[k]);
  const hasText = [form.wentWell, form.wentWrong, form.doBetterTomorrow, form.feelings, form.gratitude, form.prayerText].some((x) => x.trim());

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasText) {
      toast.error(L('Zapis je prazen. Izpolni vsaj eno polje.', 'The entry is empty. Fill in at least one field.'));
      return;
    }
    setSaving(true);
    await saveDailyJournal({
      date: selectedDate,
      entryType: form.entryType,
      wentWell: form.wentWell.trim(),
      wentWrong: form.wentWrong.trim(),
      doBetterTomorrow: form.doBetterTomorrow.trim(),
      feelings: form.feelings.trim(),
      gratitude: form.gratitude.trim(),
      prayerText: form.prayerText.trim() || undefined,
      archived: existing?.archived ?? false,
      moodRating: form.moodRating,
      energyRating: form.energyRating,
    });
    setSaving(false);
    toast.success(L('Zapis je shranjen.', 'Entry saved.'));
  };

  const toggleArchive = async (dateKey: string) => {
    const entry = state.dailyJournals[dateKey];
    if (!entry) return;
    await saveDailyJournal({ ...entry, archived: !entry.archived });
    toast.info(entry.archived ? L('Zapis je obnovljen.', 'Entry restored.') : L('Zapis je arhiviran.', 'Entry archived.'));
  };

  const all = Object.values(state.dailyJournals);
  const archivedCount = all.filter((e) => e.archived).length;
  const pastEntries = useMemo(() => {
    const list = all.filter((e) => (view === 'archived' ? !!e.archived : !e.archived)).sort((a, b) => b.date.localeCompare(a.date));
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((e) =>
      [e.date, e.wentWell, e.wentWrong, e.doBetterTomorrow, e.prayerText || '', e.gratitude, e.feelings].some((x) => x.toLowerCase().includes(q))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.dailyJournals, searchQuery, view]);

  const typeLabel = (id?: JournalEntryType) => {
    const t = ENTRY_TYPES.find((x) => x.id === id);
    return t ? L(t.sl, t.en) : '';
  };

  const fields: { key: 'wentWell' | 'wentWrong' | 'doBetterTomorrow' | 'feelings' | 'gratitude' | 'prayerText'; label: string }[] = [
    { key: 'wentWell', label: L('Kaj je šlo danes dobro?', 'What went well today?') },
    { key: 'wentWrong', label: L('Kje sem imel težave?', 'What was difficult?') },
    { key: 'doBetterTomorrow', label: L('Kaj bom jutri naredil bolje?', 'What will I do better tomorrow?') },
    { key: 'feelings', label: L('Moje misli in občutki', 'My thoughts and feelings') },
    { key: 'gratitude', label: L('Za kaj sem hvaležen Bogu?', 'What am I grateful to God for?') },
    { key: 'prayerText', label: L('Molitev', 'Prayer') },
  ];

  return (
    <AppShell
      title={L('Dnevnik', 'Journal')}
      description={L('Osebni in duhovni zapisi. Shranjeni samo na tej napravi.', 'Personal and spiritual notes. Stored only on this device.')}
      back
      section={L('Več', 'More')}
    >
      <Card>
        <form onSubmit={save} noValidate className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <CardHeader
              title={selectedDate === todayDateStr ? L('Današnji zapis', 'Today’s entry') : L('Zapis za dan', 'Entry for')}
              description={existing ? L('Urejaš obstoječ zapis.', 'Editing an existing entry.') : L('Nov zapis.', 'New entry.')}
            />
            <Input
              type="date"
              aria-label={L('Datum', 'Date')}
              value={selectedDate}
              max={todayDateStr}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="sm:w-44"
            />
          </div>

          <ChipGroup
            label={L('Vrsta zapisa', 'Entry type')}
            value={form.entryType}
            onChange={(v) => set('entryType', v)}
            options={ENTRY_TYPES.map((t) => ({ value: t.id, label: L(t.sl, t.en) }))}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <ChipGroup
              label={L('Počutje (1–5)', 'Mood (1–5)')}
              value={String(form.moodRating) as (typeof SCALE)[number]}
              onChange={(v) => set('moodRating', Number(v))}
              options={SCALE.map((n) => ({ value: n, label: n }))}
            />
            <ChipGroup
              label={L('Energija (1–5)', 'Energy (1–5)')}
              value={String(form.energyRating) as (typeof SCALE)[number]}
              onChange={(v) => set('energyRating', Number(v))}
              options={SCALE.map((n) => ({ value: n, label: n }))}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {fields.map((f) => (
              <Textarea
                key={f.key}
                label={f.label}
                optionalLabel={f.key === 'prayerText' ? L('neobvezno', 'optional') : undefined}
                rows={3}
                value={form[f.key]}
                onChange={(e) => set(f.key, e.target.value)}
              />
            ))}
          </div>

          <div className="flex items-center justify-end gap-3">
            {dirty ? <span className="text-xs text-fg-3">{L('Neshranjene spremembe', 'Unsaved changes')}</span> : null}
            <Button type="submit" variant="primary" loading={saving} disabled={!dirty && !!existing}>
              {L('Shrani zapis', 'Save entry')}
            </Button>
          </div>
        </form>
      </Card>

      <section aria-labelledby="journal-history" className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 id="journal-history" className="text-section">
            {L('Pretekli zapisi', 'Past entries')}
          </h2>
          <Segmented
            label={L('Filter', 'Filter')}
            value={view}
            onChange={setView}
            options={[
              { value: 'active', label: L('Aktivni', 'Active') },
              { value: 'archived', label: L('Arhiv', 'Archive'), count: archivedCount || undefined },
            ]}
          />
        </div>
        <div className="relative">
          <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-3" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={L('Išči po zapisih', 'Search entries')}
            aria-label={L('Išči po zapisih', 'Search entries')}
            className="input pl-9"
          />
        </div>
        <Card padded={false}>
          {pastEntries.length === 0 ? (
            <EmptyState
              icon="notebook-pen"
              title={searchQuery ? L('Ni zadetkov', 'No matches') : view === 'archived' ? L('Arhiv je prazen', 'Archive is empty') : L('Še ni zapisov', 'No entries yet')}
              description={!searchQuery && view === 'active' ? L('Prvi zapis ustvariš zgoraj.', 'Create your first entry above.') : undefined}
            />
          ) : (
            <ul className="divide-y divide-line">
              {pastEntries.map((entry) => (
                <li key={entry.date} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDate(entry.date);
                      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="tabular text-sm font-medium text-fg">{entry.date}</span>
                      {entry.entryType ? <Badge>{typeLabel(entry.entryType)}</Badge> : null}
                      <span className="text-xs text-fg-3">
                        {L('Počutje', 'Mood')} {entry.moodRating}/5
                      </span>
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-sm text-fg-2">
                      {entry.wentWell || entry.feelings || entry.gratitude || entry.prayerText}
                    </span>
                  </button>
                  <Button
                    size="sm"
                    variant="ghost"
                    iconOnly
                    icon={entry.archived ? 'rotate-ccw' : 'archive'}
                    aria-label={entry.archived ? L('Obnovi zapis', 'Restore entry') : L('Arhiviraj zapis', 'Archive entry')}
                    title={entry.archived ? L('Obnovi', 'Restore') : L('Arhiviraj', 'Archive')}
                    onClick={() => toggleArchive(entry.date)}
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
