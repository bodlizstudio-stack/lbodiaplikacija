import React, { useMemo, useRef, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { VaultImage } from '../../src/components/VaultImage';
import { GratitudeCategory, GratitudeEntry } from '../../src/types';
import { deleteVaultMedia, saveMediaFileToVault } from '../../src/services/videoVaultService';
import { Badge, Button, Card, CardHeader, ChipGroup, EmptyState, Icon, Input, Segmented, Textarea, cx, useConfirm, useLang, useToast } from '../../src/ui';

const CATEGORIES: { id: GratitudeCategory; sl: string; en: string }[] = [
  { id: 'faith', sl: 'Vera', en: 'Faith' },
  { id: 'family', sl: 'Družina', en: 'Family' },
  { id: 'health', sl: 'Zdravje', en: 'Health' },
  { id: 'friends', sl: 'Prijatelji', en: 'Friends' },
  { id: 'opportunities', sl: 'Priložnosti', en: 'Opportunities' },
  { id: 'growth', sl: 'Osebna rast', en: 'Growth' },
  { id: 'small_joys', sl: 'Majhne radosti', en: 'Small joys' },
  { id: 'other', sl: 'Drugo', en: 'Other' },
];
const MAX_BYTES = 15 * 1024 * 1024;
type Tab = 'write' | 'history' | 'monthly';

export default function GratitudeModalScreen() {
  const { state, todayDateStr, saveGratitudeEntry, deleteGratitudeEntry, toggleGratitudeFavorite } = useApp();
  const { L } = useLang();
  const toast = useToast();
  const confirm = useConfirm();
  const entries = state.gratitudeEntries || [];
  const fileRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<Tab>('write');
  const [editingId, setEditingId] = useState<string>();
  const [entryDate, setEntryDate] = useState(todayDateStr);
  const [mainText, setMainText] = useState('');
  const [blessings, setBlessings] = useState<string[]>(['', '', '']);
  const [dailyPrayer, setDailyPrayer] = useState('');
  const [category, setCategory] = useState<GratitudeCategory>('faith');
  const [photoUri, setPhotoUri] = useState<string>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<GratitudeCategory | 'all'>('all');
  const [onlyFav, setOnlyFav] = useState(false);

  const catLabel = (id: string) => {
    const c = CATEGORIES.find((x) => x.id === id);
    return c ? L(c.sl, c.en) : id;
  };

  // "Remember your blessings": a real past entry, rotating daily.
  const remembered = useMemo(() => {
    const past = entries.filter((e) => e.date !== todayDateStr);
    if (!past.length) return null;
    const seed = Number(todayDateStr.replace(/-/g, '')) || 0;
    return past[seed % past.length];
  }, [entries, todayDateStr]);

  const reset = () => {
    setEditingId(undefined);
    setEntryDate(todayDateStr);
    setMainText('');
    setBlessings(['', '', '']);
    setDailyPrayer('');
    setCategory('faith');
    setPhotoUri(undefined);
    setError(undefined);
  };

  const pickPhoto = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    if (file.size > MAX_BYTES) {
      toast.error(L('Slika je večja od 15 MB.', 'The image is larger than 15 MB.'));
      return;
    }
    setUploading(true);
    try {
      setPhotoUri(await saveMediaFileToVault(file, 'gratitude'));
    } catch {
      toast.error(L('Slike ni bilo mogoče shraniti.', 'Could not save the image.'));
    }
    setUploading(false);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = blessings.map((b) => b.trim()).filter(Boolean);
    if (!mainText.trim() && clean.length === 0) {
      setError(L('Zapiši vsaj eno stvar, za katero si hvaležen.', 'Write at least one thing you are grateful for.'));
      return;
    }
    setSaving(true);
    const prev = editingId ? entries.find((x) => x.id === editingId) : undefined;
    await saveGratitudeEntry({
      id: editingId,
      date: entryDate || todayDateStr,
      mainText: mainText.trim() || clean[0] || '',
      threeBlessings: clean,
      dailyPrayer: dailyPrayer.trim() || undefined,
      category,
      photoUri,
      isFavorite: Boolean(prev?.isFavorite),
    });
    // Photo replaced or removed while editing → free the old blob.
    if (prev?.photoUri && prev.photoUri !== photoUri) deleteVaultMedia(prev.photoUri).catch(() => undefined);
    setSaving(false);
    toast.success(editingId ? L('Spremembe so shranjene.', 'Changes saved.') : L('Zapis hvaležnosti je shranjen.', 'Gratitude entry saved.'));
    reset();
  };

  const startEdit = (item: GratitudeEntry) => {
    setEditingId(item.id);
    setEntryDate(item.date);
    setMainText(item.mainText);
    const padded = [...(item.threeBlessings || [])];
    while (padded.length < 3) padded.push('');
    setBlessings(padded);
    setDailyPrayer(item.dailyPrayer || '');
    setCategory(item.category);
    setPhotoUri(item.photoUri);
    setError(undefined);
    setTab('write');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = async (item: GratitudeEntry) => {
    const ok = await confirm({
      title: L('Izbrišem zapis hvaležnosti?', 'Delete gratitude entry?'),
      description: L('Zapis in priložena slika bosta trajno izbrisana.', 'The entry and its attached photo will be permanently deleted.'),
      confirmLabel: L('Izbriši', 'Delete'),
      tone: 'danger',
    });
    if (!ok) return;
    if (item.photoUri) await deleteVaultMedia(item.photoUri).catch(() => undefined);
    await deleteGratitudeEntry(item.id);
    if (editingId === item.id) reset();
    toast.info(L('Zapis je izbrisan.', 'Entry deleted.'));
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...entries]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((e) => {
        if (catFilter !== 'all' && e.category !== catFilter) return false;
        if (onlyFav && !e.isFavorite) return false;
        if (!q) return true;
        return (
          e.mainText.toLowerCase().includes(q) ||
          (e.dailyPrayer || '').toLowerCase().includes(q) ||
          e.threeBlessings.some((b) => b.toLowerCase().includes(q)) ||
          e.date.includes(q)
        );
      });
  }, [entries, query, catFilter, onlyFav]);

  const month = todayDateStr.slice(0, 7);
  const monthly = useMemo(() => entries.filter((e) => e.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date)), [entries, month]);
  const monthlyByCat = useMemo(() => {
    const m: Record<string, number> = {};
    monthly.forEach((e) => (m[e.category] = (m[e.category] || 0) + 1));
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [monthly]);
  const monthName = new Date(todayDateStr + 'T12:00:00').toLocaleDateString(L('sl-SI', 'en-GB'), { month: 'long', year: 'numeric' });

  const renderEntry = (item: GratitudeEntry) => (
    <li key={item.id} className="card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="tabular text-sm font-medium text-fg">{item.date}</span>
          <Badge>{catLabel(item.category)}</Badge>
        </div>
        <div className="-mr-1.5 -mt-1 flex shrink-0">
          <button
            type="button"
            aria-pressed={!!item.isFavorite}
            aria-label={item.isFavorite ? L('Odstrani iz priljubljenih', 'Remove from favorites') : L('Dodaj med priljubljene', 'Add to favorites')}
            onClick={() => toggleGratitudeFavorite(item.id)}
            className={cx('btn btn-sm btn-ghost btn-icon', item.isFavorite && 'text-accent-text')}
          >
            <Icon name="star" size={15} filled={!!item.isFavorite} />
          </button>
          <Button size="sm" variant="ghost" iconOnly icon="pencil" aria-label={L('Uredi', 'Edit')} onClick={() => startEdit(item)} />
          <Button size="sm" variant="ghost" iconOnly icon="trash-2" aria-label={L('Izbriši', 'Delete')} onClick={() => remove(item)} />
        </div>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-fg">{item.mainText}</p>
      {item.threeBlessings.filter((b) => b !== item.mainText).length > 0 ? (
        <ul className="mt-2 space-y-1 text-sm text-fg-2">
          {item.threeBlessings
            .filter((b) => b !== item.mainText)
            .map((b, i) => (
              <li key={i} className="flex gap-2">
                <Icon name="heart" size={14} className="mt-0.5 shrink-0 text-accent-text" />
                {b}
              </li>
            ))}
        </ul>
      ) : null}
      {item.dailyPrayer ? <p className="scripture mt-3 border-l-2 border-accent/40 pl-3 text-sm text-fg-2">{item.dailyPrayer}</p> : null}
      {item.photoUri ? <VaultImage uri={item.photoUri} alt={L('Priložena slika', 'Attached photo')} className="mt-3 max-h-64 w-full rounded-lg border border-line object-cover" /> : null}
    </li>
  );

  return (
    <AppShell
      title={L('Hvaležnost', 'Gratitude')}
      description={L('Vsak dan prepoznaj blagoslove, ki ti jih daje Bog.', 'Recognize the blessings God gives you every day.')}
      back
      section={L('Vera', 'Faith')}
    >
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />

      <Segmented
        label={L('Pogled', 'View')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'write', label: editingId ? L('Urejanje', 'Editing') : L('Nov zapis', 'New entry') },
          { value: 'history', label: L('Zgodovina', 'History'), count: entries.length },
          { value: 'monthly', label: L('Ta mesec', 'This month') },
        ]}
      />

      {tab === 'write' ? (
        <>
          {remembered && !editingId ? (
            <Card>
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-fg-3">
                <Icon name="history" size={14} />
                {L('Spomni se svojih blagoslovov', 'Remember your blessings')} · <span className="tabular normal-case">{remembered.date}</span>
              </div>
              <p className="scripture mt-2 text-lg text-fg">{remembered.mainText}</p>
            </Card>
          ) : null}

          <Card>
            <form onSubmit={save} noValidate className="space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <CardHeader title={editingId ? L('Uredi zapis', 'Edit entry') : L('Za kaj si danes hvaležen Bogu?', 'What are you grateful to God for today?')} />
                <Input type="date" aria-label={L('Datum', 'Date')} value={entryDate} max={todayDateStr} onChange={(e) => setEntryDate(e.target.value)} className="sm:w-44" />
              </div>
              <Textarea
                aria-label={L('Zapis hvaležnosti', 'Gratitude entry')}
                rows={4}
                value={mainText}
                error={error}
                placeholder={L('Danes sem hvaležen za …', 'Today I am thankful for …')}
                onChange={(e) => {
                  setMainText(e.target.value);
                  setError(undefined);
                }}
              />
              <ChipGroup label={L('Področje', 'Category')} value={category} onChange={setCategory} options={CATEGORIES.map((c) => ({ value: c.id, label: L(c.sl, c.en) }))} />
              <div>
                <span className="field-label">
                  {L('Trije blagoslovi', 'Three blessings')} <span className="ml-1 font-normal text-fg-3">{L('neobvezno', 'optional')}</span>
                </span>
                <div className="space-y-2">
                  {blessings.map((val, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="tabular w-5 shrink-0 text-right text-sm text-fg-3">{idx + 1}.</span>
                      <input
                        className="input"
                        aria-label={L(`Blagoslov ${idx + 1}`, `Blessing ${idx + 1}`)}
                        value={val}
                        onChange={(e) => setBlessings((b) => b.map((x, i) => (i === idx ? e.target.value : x)))}
                      />
                    </div>
                  ))}
                </div>
                <Button size="sm" variant="ghost" icon="plus" className="mt-2" onClick={() => setBlessings((b) => [...b, ''])}>
                  {L('Dodaj vrstico', 'Add row')}
                </Button>
              </div>
              <Textarea
                label={L('Moja današnja molitev', 'My prayer today')}
                optionalLabel={L('neobvezno', 'optional')}
                rows={2}
                placeholder={L('Gospod, hvala Ti za …', 'Lord, thank You for …')}
                value={dailyPrayer}
                onChange={(e) => setDailyPrayer(e.target.value)}
              />
              <div>
                <span className="field-label">
                  {L('Slika', 'Photo')} <span className="ml-1 font-normal text-fg-3">{L('neobvezno, ostane na napravi', 'optional, stays on device')}</span>
                </span>
                {photoUri ? (
                  <div className="relative">
                    <VaultImage uri={photoUri} alt={L('Izbrana slika', 'Selected photo')} className="max-h-64 w-full rounded-lg border border-line object-cover" />
                    <Button size="sm" variant="secondary" icon="x" className="absolute right-2 top-2" onClick={() => setPhotoUri(undefined)}>
                      {L('Odstrani', 'Remove')}
                    </Button>
                  </div>
                ) : (
                  <Button variant="outline" icon="image-plus" loading={uploading} onClick={() => fileRef.current?.click()}>
                    {L('Priloži sliko', 'Attach photo')}
                  </Button>
                )}
              </div>
              <div className="flex justify-end gap-2">
                {editingId ? (
                  <Button variant="ghost" onClick={reset}>
                    {L('Prekliči', 'Cancel')}
                  </Button>
                ) : null}
                <Button type="submit" variant="primary" loading={saving}>
                  {editingId ? L('Shrani spremembe', 'Save changes') : L('Shrani', 'Save')}
                </Button>
              </div>
            </form>
          </Card>
        </>
      ) : null}

      {tab === 'history' ? (
        <>
          <div className="space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-3" />
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={L('Išči po zapisih in molitvah', 'Search entries and prayers')} aria-label={L('Išči', 'Search')} className="input pl-9" />
              </div>
              <button type="button" aria-pressed={onlyFav} className="chip h-10" onClick={() => setOnlyFav((v) => !v)}>
                <Icon name="star" size={14} filled={onlyFav} />
                <span className="hidden sm:inline">{L('Priljubljeni', 'Favorites')}</span>
              </button>
            </div>
            <div role="radiogroup" aria-label={L('Področje', 'Category')} className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
              <button type="button" role="radio" aria-checked={catFilter === 'all'} className="chip shrink-0" onClick={() => setCatFilter('all')}>
                {L('Vse', 'All')}
              </button>
              {CATEGORIES.map((c) => (
                <button key={c.id} type="button" role="radio" aria-checked={catFilter === c.id} className="chip shrink-0" onClick={() => setCatFilter(c.id)}>
                  {L(c.sl, c.en)}
                </button>
              ))}
            </div>
          </div>
          {filtered.length === 0 ? (
            <Card>
              <EmptyState
                icon="hand-heart"
                title={entries.length ? L('Ni zadetkov', 'No matches') : L('Še ni zapisov hvaležnosti', 'No gratitude entries yet')}
                action={
                  entries.length ? null : (
                    <Button variant="primary" onClick={() => setTab('write')}>
                      {L('Napiši prvi zapis', 'Write the first entry')}
                    </Button>
                  )
                }
              />
            </Card>
          ) : (
            <ul className="space-y-3">
              {filtered.map(renderEntry)}
            </ul>
          )}
        </>
      ) : null}

      {tab === 'monthly' ? (
        <>
          <Card>
            <CardHeader title={L('Kateri blagoslovi so zaznamovali ta mesec?', 'Which blessings defined this month?')} description={monthName} />
            <p className="mt-4 text-sm text-fg-2">
              {L('Zapisov ta mesec', 'Entries this month')}: <span className="tabular font-semibold text-fg">{monthly.length}</span>
            </p>
            {monthlyByCat.length ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {monthlyByCat.map(([c, n]) => (
                  <Badge key={c}>
                    {catLabel(c)} · {n}
                  </Badge>
                ))}
              </div>
            ) : null}
          </Card>
          {monthly.length ? (
            <ul className="space-y-3">
              {monthly.map(renderEntry)}
            </ul>
          ) : (
            <Card>
              <EmptyState compact icon="calendar" title={L('Ta mesec še ni zapisov', 'No entries this month yet')} />
            </Card>
          )}
        </>
      ) : null}
    </AppShell>
  );
}
