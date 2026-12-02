import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { ManifestationSessionType } from '../../src/types';
import { Badge, Button, Card, CardHeader, EmptyState, Icon, Input, Segmented, Textarea, cx, useConfirm, useLang, useToast } from '../../src/ui';

const TEMPLATES: [string, string][] = [
  ['Hvaležen sem za svoje zdravo telo.', 'I am grateful for my healthy body.'],
  ['Sem finančno neodvisen.', 'I am financially independent.'],
  ['Sem discipliniran in dosleden.', 'I am disciplined and consistent.'],
  ['Dosegel sem telo, ki sem si ga želel.', 'I have achieved the physique I wanted.'],
  ['Vsak dan postajam boljša različica sebe.', 'I am becoming a better version of myself every day.'],
];

type Tab = 'write' | 'affirmations' | 'history';

export default function ManifestationModalScreen() {
  const { state, todayDateStr, saveManifestationEntry, toggleManifestationFavorite, deleteManifestationEntry, addAffirmation, deleteAffirmation } = useApp();
  const { L } = useLang();
  const toast = useToast();
  const confirm = useConfirm();

  const [tab, setTab] = useState<Tab>('write');
  const [session, setSession] = useState<ManifestationSessionType>(() => {
    const h = new Date().getHours();
    return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
  });
  const existing = useMemo(
    () => state.manifestations.find((m) => m.date === todayDateStr && m.session === session),
    [state.manifestations, todayDateStr, session]
  );
  const [form, setForm] = useState({ gratefulFor: '', alreadyHave: '', becoming: '', presentTenseStatement: '' });
  const [saving, setSaving] = useState(false);
  const [newAffirmation, setNewAffirmation] = useState('');
  const [query, setQuery] = useState('');
  const [onlyFav, setOnlyFav] = useState(false);

  useEffect(() => {
    setForm({
      gratefulFor: existing?.gratefulFor || '',
      alreadyHave: existing?.alreadyHave || '',
      becoming: existing?.becoming || '',
      presentTenseStatement: existing?.presentTenseStatement || '',
    });
    // Reload only when switching session/day, not after each save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, todayDateStr]);

  const todayCount = state.manifestations.filter((m) => m.date === todayDateStr).length;
  const sessions = [
    { id: 'morning' as const, label: L('Jutro', 'Morning'), time: state.settings.manifestationMorningTime, icon: 'sunrise' as const },
    { id: 'afternoon' as const, label: L('Opoldne', 'Midday'), time: state.settings.manifestationAfternoonTime, icon: 'sun' as const },
    { id: 'evening' as const, label: L('Večer', 'Evening'), time: state.settings.manifestationEveningTime, icon: 'moon-star' as const },
  ];
  const sessionLabel = (s: string) => sessions.find((x) => x.id === s)?.label || s;

  const history = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.manifestations.filter(
      (m) =>
        (!onlyFav || m.isFavorite) &&
        (!q || [m.gratefulFor, m.alreadyHave, m.becoming, m.presentTenseStatement, m.date].some((x) => (x || '').toLowerCase().includes(q)))
    );
  }, [state.manifestations, query, onlyFav]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Object.values(form).some((v) => v.trim())) {
      toast.error(L('Izpolni vsaj eno polje.', 'Fill in at least one field.'));
      return;
    }
    setSaving(true);
    await saveManifestationEntry(todayDateStr, session, {
      gratefulFor: form.gratefulFor.trim(),
      alreadyHave: form.alreadyHave.trim(),
      becoming: form.becoming.trim(),
      presentTenseStatement: form.presentTenseStatement.trim(),
    });
    setSaving(false);
    toast.success(L('Zapis je shranjen.', 'Entry saved.'));
  };

  return (
    <AppShell
      title={L('Manifestacija', 'Manifestation')}
      description={L('Hvaležnost in jasna podoba človeka, ki ga postajaš.', 'Gratitude and a clear picture of who you are becoming.')}
      back
      section={L('Več', 'More')}
      actions={<Badge tone={todayCount >= 3 ? 'success' : 'neutral'}>{L(`Danes ${todayCount}/3`, `Today ${todayCount}/3`)}</Badge>}
    >
      <Segmented
        label={L('Pogled', 'View')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'write', label: L('Zapis', 'Write') },
          { value: 'affirmations', label: L('Afirmacije', 'Affirmations'), count: state.affirmations.length },
          { value: 'history', label: L('Arhiv', 'Archive'), count: state.manifestations.length },
        ]}
      />

      {tab === 'write' ? (
        <>
          <div role="radiogroup" aria-label={L('Del dneva', 'Session')} className="grid grid-cols-3 gap-2">
            {sessions.map((s) => {
              const done = state.manifestations.some((m) => m.date === todayDateStr && m.session === s.id);
              const active = session === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSession(s.id)}
                  className={cx(
                    'card flex flex-col items-center gap-1 px-2 py-3 text-center transition-colors duration-fast',
                    active ? 'border-accent ring-1 ring-accent' : 'hover:border-line-strong'
                  )}
                >
                  <Icon name={done ? 'circle-check' : s.icon} size={18} className={done ? 'text-success' : active ? 'text-accent-text' : 'text-fg-3'} />
                  <span className="text-sm font-medium text-fg">{s.label}</span>
                  <span className="tabular text-xs text-fg-3">{s.time}</span>
                </button>
              );
            })}
          </div>

          <Card>
            <form onSubmit={save} noValidate className="space-y-4">
              <CardHeader title={`${sessionLabel(session)} · ${todayDateStr}`} description={existing ? L('Urejaš obstoječ zapis.', 'Editing an existing entry.') : undefined} />
              <Textarea label={L('Za kaj sem hvaležen?', 'What am I grateful for?')} rows={2} value={form.gratefulFor} onChange={(e) => setForm({ ...form, gratefulFor: e.target.value })} />
              <Textarea label={L('Kaj že imam?', 'What do I already have?')} rows={2} value={form.alreadyHave} onChange={(e) => setForm({ ...form, alreadyHave: e.target.value })} />
              <Textarea label={L('Kdo postajam?', 'Who am I becoming?')} rows={2} value={form.becoming} onChange={(e) => setForm({ ...form, becoming: e.target.value })} />
              <Textarea
                label={L('Izjava v sedanjiku', 'Present-tense statement')}
                rows={2}
                value={form.presentTenseStatement}
                onChange={(e) => setForm({ ...form, presentTenseStatement: e.target.value })}
              />
              <div>
                <span className="field-hint mb-1.5 block">{L('Predloge – klik doda besedilo:', 'Templates – click to add:')}</span>
                <div className="flex flex-wrap gap-1.5">
                  {TEMPLATES.map(([sl, en]) => {
                    const t = L(sl, en);
                    return (
                      <button
                        key={sl}
                        type="button"
                        className="chip text-left"
                        onClick={() => setForm((f) => ({ ...f, presentTenseStatement: f.presentTenseStatement ? `${f.presentTenseStatement} ${t}` : t }))}
                      >
                        <Icon name="plus" size={13} />
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="primary" loading={saving}>
                  {existing ? L('Posodobi', 'Update') : L('Shrani', 'Save')}
                </Button>
              </div>
            </form>
          </Card>
        </>
      ) : null}

      {tab === 'affirmations' ? (
        <Card>
          <form
            className="flex items-start gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newAffirmation.trim()) return;
              await addAffirmation(newAffirmation.trim());
              setNewAffirmation('');
            }}
          >
            <Input className="flex-1" aria-label={L('Nova afirmacija', 'New affirmation')} placeholder={L('Nova afirmacija v sedanjiku', 'New present-tense affirmation')} value={newAffirmation} onChange={(e) => setNewAffirmation(e.target.value)} />
            <Button type="submit" variant="primary" icon="plus" disabled={!newAffirmation.trim()}>
              {L('Dodaj', 'Add')}
            </Button>
          </form>
          {state.affirmations.length === 0 ? (
            <EmptyState compact icon="sparkles" title={L('Še ni afirmacij', 'No affirmations yet')} />
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {state.affirmations.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-sm text-fg">{a.text}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    iconOnly
                    icon="trash-2"
                    aria-label={L('Izbriši afirmacijo', 'Delete affirmation')}
                    onClick={async () => {
                      if (await confirm({ title: L('Izbrišem afirmacijo?', 'Delete affirmation?'), confirmLabel: L('Izbriši', 'Delete'), tone: 'danger' })) deleteAffirmation(a.id);
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      {tab === 'history' ? (
        <>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-3" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={L('Išči', 'Search')} aria-label={L('Išči po arhivu', 'Search archive')} className="input pl-9" />
            </div>
            <button type="button" aria-pressed={onlyFav} className="chip h-10" onClick={() => setOnlyFav((v) => !v)}>
              <Icon name="star" size={14} filled={onlyFav} />
              {L('Priljubljeni', 'Favorites')}
            </button>
          </div>
          <Card padded={false}>
            {history.length === 0 ? (
              <EmptyState compact icon="sparkles" title={L('Ni zapisov', 'No entries')} />
            ) : (
              <ul className="divide-y divide-line">
                {history.map((m) => (
                  <li key={m.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="tabular text-sm font-medium text-fg">{m.date}</span>
                        <Badge>{sessionLabel(m.session)}</Badge>
                      </div>
                      {m.gratefulFor ? <p className="mt-1 text-sm text-fg-2">{m.gratefulFor}</p> : null}
                      {m.presentTenseStatement ? <p className="scripture mt-1 text-sm text-fg">{m.presentTenseStatement}</p> : null}
                    </div>
                    <div className="flex shrink-0">
                      <button
                        type="button"
                        aria-pressed={!!m.isFavorite}
                        aria-label={m.isFavorite ? L('Odstrani iz priljubljenih', 'Remove from favorites') : L('Dodaj med priljubljene', 'Add to favorites')}
                        onClick={() => toggleManifestationFavorite(m.id)}
                        className={cx('btn btn-sm btn-ghost btn-icon', m.isFavorite && 'text-accent-text')}
                      >
                        <Icon name="star" size={15} filled={!!m.isFavorite} />
                      </button>
                      <Button
                        size="sm"
                        variant="ghost"
                        iconOnly
                        icon="trash-2"
                        aria-label={L('Izbriši zapis', 'Delete entry')}
                        onClick={async () => {
                          if (await confirm({ title: L('Izbrišem zapis?', 'Delete entry?'), confirmLabel: L('Izbriši', 'Delete'), tone: 'danger' })) {
                            await deleteManifestationEntry(m.id);
                            toast.info(L('Zapis je izbrisan.', 'Entry deleted.'));
                          }
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      ) : null}
    </AppShell>
  );
}
