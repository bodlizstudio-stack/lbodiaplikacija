import React, { useMemo, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { AUTHENTIC_BIBLE_VERSES } from '../../src/data/seedData';
import { BIBLE_READING_PLANS } from '../../src/data/faithData';
import { getDailyScriptureIndex } from '../../src/utils/dateUtils';
import { PrayerCategory, PrayerEntry, PrayerStatus } from '../../src/types';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ChipGroup,
  EmptyState,
  Icon,
  Input,
  ProgressBar,
  Segmented,
  Textarea,
  Tone,
  cx,
  useConfirm,
  useGo,
  useLang,
  useToast,
} from '../../src/ui';

type Tab = 'word' | 'prayer' | 'plans' | 'saved';

const STATUS: Record<PrayerStatus, { sl: string; en: string; tone: Tone }> = {
  in_prayer: { sl: 'V molitvi', en: 'Praying', tone: 'accent' },
  still_praying: { sl: 'Še molim', en: 'Still praying', tone: 'info' },
  answered: { sl: 'Uslišano', en: 'Answered', tone: 'success' },
  closed: { sl: 'Zaključeno', en: 'Closed', tone: 'neutral' },
};

const CATEGORIES: { value: PrayerCategory; sl: string; en: string }[] = [
  { value: 'guidance', sl: 'Vodstvo', en: 'Guidance' },
  { value: 'strength', sl: 'Moč', en: 'Strength' },
  { value: 'gratitude', sl: 'Zahvala', en: 'Gratitude' },
  { value: 'family', sl: 'Družina', en: 'Family' },
  { value: 'forgiveness', sl: 'Odpuščanje', en: 'Forgiveness' },
  { value: 'other', sl: 'Drugo', en: 'Other' },
];

function shortDate(d: string, lang: 'sl' | 'en') {
  const [y, m, day] = d.split('-').map(Number);
  if (!y) return d;
  return new Intl.DateTimeFormat(lang === 'sl' ? 'sl-SI' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, day, 12))
  );
}

export default function FaithScreen() {
  const go = useGo();
  const toast = useToast();
  const confirm = useConfirm();
  const { lang, L } = useLang();
  const params = useLocalSearchParams<{ tab?: string }>();
  const {
    state,
    todayDateStr,
    toggleFavoriteVerse,
    saveVerseNote,
    savePrayerEntry,
    updatePrayerStatus,
    deletePrayerEntry,
    toggleBibleReadingDay,
  } = useApp();

  const [tab, setTab] = useState<Tab>(
    params.tab === 'prayer' || params.tab === 'plans' || params.tab === 'saved' ? (params.tab as Tab) : 'word'
  );

  const verse = useMemo(() => {
    const idx = getDailyScriptureIndex(todayDateStr, AUTHENTIC_BIBLE_VERSES.length);
    return AUTHENTIC_BIBLE_VERSES[idx] || AUTHENTIC_BIBLE_VERSES[0];
  }, [todayDateStr]);
  const verseSaved = state.favoriteVerseIds.includes(verse.id);

  /* --------------------------------- Prayer --------------------------------- */
  const [mode, setMode] = useState<'journal' | 'morning' | 'evening'>('journal');
  const [editingId, setEditingId] = useState<string | undefined>();
  const [pTitle, setPTitle] = useState('');
  const [pText, setPText] = useState('');
  const [pCat, setPCat] = useState<PrayerCategory>('guidance');
  const [pError, setPError] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'answered' | 'all'>('active');
  const [morningText, setMorningText] = useState('');
  const [ev, setEv] = useState({ thanks: '', good: '', love: '', surrender: '' });
  const [busy, setBusy] = useState(false);

  const resetPrayerForm = () => {
    setEditingId(undefined);
    setPTitle('');
    setPText('');
    setPCat('guidance');
    setPError('');
  };

  const submitPrayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pTitle.trim() && !pText.trim()) {
      setPError(L('Zapiši naslov ali besedilo molitve.', 'Write a title or prayer text.'));
      return;
    }
    setBusy(true);
    const existing = editingId ? (state.prayerEntries || []).find((p) => p.id === editingId) : undefined;
    await savePrayerEntry({
      id: editingId,
      title: pTitle.trim() || L('Osebna molitev', 'Personal prayer'),
      text: pText.trim(),
      date: existing?.date || todayDateStr,
      category: pCat,
      status: existing?.status || 'in_prayer',
      reflection: existing?.reflection,
    });
    setBusy(false);
    toast.success(editingId ? L('Molitev je posodobljena.', 'Prayer updated.') : L('Molitev je shranjena.', 'Prayer saved.'));
    resetPrayerForm();
  };

  const editPrayer = (p: PrayerEntry) => {
    setMode('journal');
    setEditingId(p.id);
    setPTitle(p.title);
    setPText(p.text);
    setPCat(p.category);
    setPError('');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const removePrayer = async (p: PrayerEntry) => {
    const ok = await confirm({
      title: L('Izbrišem molitev?', 'Delete prayer?'),
      description: L(`»${p.title}« bo trajno izbrisana.`, `“${p.title}” will be permanently deleted.`),
      confirmLabel: L('Izbriši', 'Delete'),
      tone: 'danger',
    });
    if (!ok) return;
    await deletePrayerEntry(p.id);
    if (editingId === p.id) resetPrayerForm();
    toast.success(L('Molitev je izbrisana.', 'Prayer deleted.'));
  };

  const saveMorning = async () => {
    setBusy(true);
    await savePrayerEntry({
      title: L(`Jutranja molitev (${todayDateStr})`, `Morning prayer (${todayDateStr})`),
      text: morningText.trim() || L('Gospod Jezus Kristus, izročam Ti današnji dan in vse svoje odločitve. Amen.', 'Lord Jesus Christ, I give You this day and all my decisions. Amen.'),
      date: todayDateStr,
      category: 'guidance',
      status: 'in_prayer',
    });
    setBusy(false);
    setMorningText('');
    toast.success(L('Jutranja molitev je shranjena.', 'Morning prayer saved.'));
  };

  const evQuestions = [
    { k: 'thanks' as const, sl: 'Za kaj sem danes hvaležen?', en: 'What am I thankful for today?', prefixSl: 'Hvaležnost', prefixEn: 'Gratitude' },
    { k: 'good' as const, sl: 'Kje sem danes ravnal dobro?', en: 'Where did I do well today?', prefixSl: 'Dobro danes', prefixEn: 'Went well' },
    { k: 'love' as const, sl: 'Kje bi lahko pokazal več ljubezni ali potrpežljivosti?', en: 'Where could I have shown more love or patience?', prefixSl: 'Več ljubezni', prefixEn: 'More love' },
    { k: 'surrender' as const, sl: 'Kaj želim izročiti Bogu?', en: 'What do I want to give to God?', prefixSl: 'Izročam Bogu', prefixEn: 'I give to God' },
  ];

  const saveEvening = async () => {
    const text = evQuestions
      .filter((q) => ev[q.k].trim())
      .map((q) => `${lang === 'sl' ? q.prefixSl : q.prefixEn}: ${ev[q.k].trim()}`)
      .join('\n');
    if (!text) {
      toast.error(L('Odgovori na vsaj eno vprašanje.', 'Answer at least one question.'));
      return;
    }
    setBusy(true);
    await savePrayerEntry({
      title: L(`Večerna molitev (${todayDateStr})`, `Evening prayer (${todayDateStr})`),
      text,
      date: todayDateStr,
      category: 'gratitude',
      status: 'in_prayer',
    });
    setBusy(false);
    setEv({ thanks: '', good: '', love: '', surrender: '' });
    toast.success(L('Večerna molitev je shranjena.', 'Evening prayer saved.'));
  };

  const prayers = useMemo(() => {
    const all = state.prayerEntries || [];
    if (statusFilter === 'all') return all;
    if (statusFilter === 'answered') return all.filter((p) => p.status === 'answered');
    return all.filter((p) => p.status === 'in_prayer' || p.status === 'still_praying');
  }, [state.prayerEntries, statusFilter]);

  /* ---------------------------------- Plans --------------------------------- */
  const [planId, setPlanId] = useState(BIBLE_READING_PLANS[0].id);
  const plan = BIBLE_READING_PLANS.find((p) => p.id === planId) || BIBLE_READING_PLANS[0];
  const planDone = (state.bibleReadingProgress?.[plan.id] || []) as number[];

  /* ---------------------------------- Saved --------------------------------- */
  const [query, setQuery] = useState('');
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const savedVerses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return AUTHENTIC_BIBLE_VERSES.filter((v) => {
      if (!state.favoriteVerseIds.includes(v.id)) return false;
      if (!q) return true;
      return [v.referenceSl, v.referenceEn, v.textSl, v.textEn, v.category].some((s) => s.toLowerCase().includes(q));
    });
  }, [state.favoriteVerseIds, query]);

  return (
    <AppShell
      title={L('Vera', 'Faith')}
      description={L('Vsak dan bližje Jezusu Kristusu.', 'Closer to Jesus Christ every day.')}
      actions={
        <>
          <Button variant="outline" icon="hand-heart" onClick={() => go('/modals/gratitude')}>
            {L('Hvaležnost', 'Gratitude')}
          </Button>
          <Button variant="outline" icon="book-marked" onClick={() => go('/modals/bible')}>
            {L('Sveto pismo', 'Scripture')}
          </Button>
        </>
      }
    >
      <Segmented
        label={L('Razdelki vere', 'Faith sections')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'word', label: L('Beseda', 'Word') },
          { value: 'prayer', label: L('Molitev', 'Prayer'), count: (state.prayerEntries || []).length || undefined },
          { value: 'plans', label: L('Bralni načrti', 'Reading plans') },
          { value: 'saved', label: L('Shranjeno', 'Saved'), count: state.favoriteVerseIds.length || undefined },
        ]}
      />

      {tab === 'word' && (
        <div className="space-y-6">
          <Card as="article" className="sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-xs font-medium text-fg-3">
                <Icon name="cross" size={13} strokeWidth={2} className="text-accent-text" />
                {L('Verz dneva', 'Verse of the day')}
              </p>
              <span className="text-xs text-fg-3">{lang === 'sl' ? verse.translationSl || 'Chráska (1914)' : verse.translationEn || 'KJV'}</span>
            </div>
            <blockquote className="scripture mt-4 text-2xl leading-[1.4] sm:text-[28px]">“{lang === 'sl' ? verse.textSl : verse.textEn}”</blockquote>
            <p className="mt-3 text-sm font-medium text-accent-text">{lang === 'sl' ? verse.referenceSl : verse.referenceEn}</p>

            {(lang === 'sl' ? verse.reflectionSl : verse.reflectionEn) ? (
              <div className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
                <p className="text-xs font-medium text-fg-3">{L('Razmislek (ni del Svetega pisma)', 'Reflection (not part of Scripture)')}</p>
                <p className="text-fg-2">{lang === 'sl' ? verse.reflectionSl : verse.reflectionEn}</p>
                {(lang === 'sl' ? verse.applicationSl : verse.applicationEn) ? (
                  <p className="text-fg">
                    <span className="font-medium">{L('Danes: ', 'Today: ')}</span>
                    {lang === 'sl' ? verse.applicationSl : verse.applicationEn}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={verseSaved ? 'secondary' : 'outline'}
                icon={verseSaved ? 'bookmark-check' : 'bookmark'}
                aria-pressed={verseSaved}
                onClick={() => toggleFavoriteVerse(verse.id)}
              >
                {verseSaved ? L('Shranjeno', 'Saved') : L('Shrani verz', 'Save verse')}
              </Button>
              <Button size="sm" variant="ghost" icon="notebook-pen" onClick={() => go('/modals/journal')}>
                {L('Zapiši razmislek', 'Write a reflection')}
              </Button>
            </div>
          </Card>

          <section className="space-y-2.5">
            <div className="flex items-end justify-between">
              <h2 className="text-sm font-semibold">{L('Izbrani odlomki', 'Selected passages')}</h2>
              <Button size="sm" variant="ghost" iconRight="arrow-right" onClick={() => go('/modals/bible')}>
                {L('Vsi verzi', 'All verses')}
              </Button>
            </div>
            <ul className="card divide-y divide-line">
              {AUTHENTIC_BIBLE_VERSES.slice(0, 8).map((v) => {
                const saved = state.favoriteVerseIds.includes(v.id);
                return (
                  <li key={v.id} className="flex gap-3 px-4 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="scripture text-[17px] leading-relaxed">“{lang === 'sl' ? v.textSl : v.textEn}”</p>
                      <p className="mt-1.5 text-xs font-medium text-accent-text">
                        {lang === 'sl' ? v.referenceSl : v.referenceEn}
                        <span className="font-normal text-fg-3"> · {v.testament === 'OT' ? L('Stara zaveza', 'Old Testament') : L('Nova zaveza', 'New Testament')}</span>
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      iconOnly
                      icon={saved ? 'bookmark-check' : 'bookmark'}
                      aria-pressed={saved}
                      aria-label={saved ? L('Odstrani iz shranjenih', 'Remove from saved') : L('Shrani verz', 'Save verse')}
                      onClick={() => toggleFavoriteVerse(v.id)}
                      className={saved ? 'text-accent-text' : undefined}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}

      {tab === 'prayer' && (
        <div className="space-y-6">
          <Segmented
            label={L('Vrsta molitve', 'Prayer type')}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'journal', label: L('Prošnje', 'Requests'), icon: 'heart' },
              { value: 'morning', label: L('Jutro', 'Morning'), icon: 'sunrise' },
              { value: 'evening', label: L('Večer', 'Evening'), icon: 'moon-star' },
            ]}
          />

          {mode === 'morning' && (
            <Card>
              <CardHeader title={L('Začni dan z molitvijo', 'Begin the day with prayer')} icon="sunrise" />
              <p className="scripture mt-4 rounded-lg border border-line bg-surface-2/60 p-4 text-[17px] italic leading-relaxed">
                {L(
                  '»Gospod Jezus Kristus, hvala Ti za to novo jutro. Izročam Ti svoje misli, delo, telo in odnose. Podari mi srce, polno hvaležnosti, trezen um, potrpežljivost z bližnjimi in zvestobo Tvoji besedi. Amen.«',
                  '“Lord Jesus Christ, thank You for this new morning. I give You my thoughts, work, body and relationships. Give me a grateful heart, a sober mind, patience with others and faithfulness to Your word. Amen.”'
                )}
              </p>
              <Textarea
                className="mt-4"
                label={L('Tvoje besede', 'Your own words')}
                optionalLabel={L('neobvezno', 'optional')}
                rows={3}
                value={morningText}
                onChange={(e) => setMorningText(e.target.value)}
              />
              <div className="mt-4 flex justify-end">
                <Button variant="primary" onClick={saveMorning} loading={busy}>
                  {L('Shrani jutranjo molitev', 'Save morning prayer')}
                </Button>
              </div>
            </Card>
          )}

          {mode === 'evening' && (
            <Card>
              <CardHeader
                title={L('Večerni pregled in molitev', 'Evening review & prayer')}
                description={L('Odgovori na vprašanja, ki ti pomagajo. Ni treba na vsa.', 'Answer the questions that help you. Not all are needed.')}
                icon="moon-star"
              />
              <div className="mt-4 space-y-4">
                {evQuestions.map((q) => (
                  <Textarea key={q.k} label={lang === 'sl' ? q.sl : q.en} rows={2} value={ev[q.k]} onChange={(e) => setEv((s) => ({ ...s, [q.k]: e.target.value }))} />
                ))}
              </div>
              <div className="mt-4 flex justify-end">
                <Button variant="primary" onClick={saveEvening} loading={busy}>
                  {L('Zaključi dan z molitvijo', 'Close the day in prayer')}
                </Button>
              </div>
            </Card>
          )}

          {mode === 'journal' && (
            <>
              <Card>
                <form onSubmit={submitPrayer} className="space-y-4" noValidate>
                  <CardHeader
                    title={editingId ? L('Uredi molitev', 'Edit prayer') : L('Nova molitvena prošnja', 'New prayer request')}
                    action={
                      editingId ? (
                        <Button size="sm" variant="ghost" onClick={resetPrayerForm}>
                          {L('Prekliči', 'Cancel')}
                        </Button>
                      ) : undefined
                    }
                  />
                  <Input label={L('Naslov', 'Title')} value={pTitle} onChange={(e) => { setPTitle(e.target.value); setPError(''); }} placeholder={L('npr. Za zdravje mame', 'e.g. For my mother’s health')} />
                  <ChipGroup label={L('Kategorija', 'Category')} value={pCat} onChange={setPCat} options={CATEGORIES.map((c) => ({ value: c.value, label: lang === 'sl' ? c.sl : c.en }))} />
                  <Textarea label={L('Molitev', 'Prayer')} rows={3} value={pText} error={pError} onChange={(e) => { setPText(e.target.value); setPError(''); }} />
                  <div className="flex justify-end">
                    <Button type="submit" variant="primary" loading={busy}>
                      {editingId ? L('Shrani spremembe', 'Save changes') : L('Shrani molitev', 'Save prayer')}
                    </Button>
                  </div>
                </form>
              </Card>

              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">{L('Moje molitve', 'My prayers')}</h2>
                  <Segmented
                    label={L('Filter', 'Filter')}
                    value={statusFilter}
                    onChange={setStatusFilter}
                    options={[
                      { value: 'active', label: L('Aktivne', 'Active') },
                      { value: 'answered', label: L('Uslišane', 'Answered') },
                      { value: 'all', label: L('Vse', 'All') },
                    ]}
                  />
                </div>
                {prayers.length === 0 ? (
                  <Card>
                    <EmptyState
                      icon="heart"
                      title={statusFilter === 'answered' ? L('Še ni uslišanih molitev', 'No answered prayers yet') : L('Ni molitev', 'No prayers')}
                      description={L('Zapiši prvo prošnjo zgoraj. Ko bo uslišana, jo tako označi.', 'Write your first request above. Mark it answered when it is.')}
                    />
                  </Card>
                ) : (
                  <ul className="card divide-y divide-line">
                    {prayers.map((p) => (
                      <li key={p.id} className="px-4 py-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-medium">{p.title}</h3>
                              <Badge tone={STATUS[p.status].tone}>{lang === 'sl' ? STATUS[p.status].sl : STATUS[p.status].en}</Badge>
                            </div>
                            <p className="mt-0.5 text-xs text-fg-3">{shortDate(p.date, lang)}</p>
                          </div>
                          <div className="flex shrink-0">
                            <Button size="sm" variant="ghost" iconOnly icon="pencil" aria-label={L('Uredi', 'Edit')} onClick={() => editPrayer(p)} />
                            <Button size="sm" variant="danger-ghost" iconOnly icon="trash-2" aria-label={L('Izbriši', 'Delete')} onClick={() => removePrayer(p)} />
                          </div>
                        </div>
                        {p.text ? <p className="mt-2 whitespace-pre-line text-sm text-fg-2">{p.text}</p> : null}
                        <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label={L('Status molitve', 'Prayer status')}>
                          {(Object.keys(STATUS) as PrayerStatus[]).map((st) => (
                            <button key={st} type="button" role="radio" aria-checked={p.status === st} onClick={() => updatePrayerStatus(p.id, st)} className="chip h-7 px-2.5">
                              {lang === 'sl' ? STATUS[st].sl : STATUS[st].en}
                            </button>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {tab === 'plans' && (
        <div className="space-y-6">
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-3 md:px-0">
            {BIBLE_READING_PLANS.map((p) => {
              const d = (state.bibleReadingProgress?.[p.id] || []).length;
              const active = p.id === planId;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPlanId(p.id)}
                  className={cx(
                    'card min-w-[180px] shrink-0 p-3.5 text-left transition-colors duration-fast',
                    active ? 'border-accent/50 ring-1 ring-accent/30' : 'hover:border-line-strong'
                  )}
                >
                  <p className="text-sm font-medium">{lang === 'sl' ? p.titleSl : p.titleEn}</p>
                  <p className="tabular mt-1 text-xs text-fg-3">{L(`${d} od ${p.durationDays} dni`, `${d} of ${p.durationDays} days`)}</p>
                  <ProgressBar size="sm" className="mt-2" value={(d / p.durationDays) * 100} />
                </button>
              );
            })}
          </div>

          <Card padded={false}>
            <div className="px-4 pb-3 pt-4 sm:px-5">
              <h2 className="text-section">{lang === 'sl' ? plan.titleSl : plan.titleEn}</h2>
              <p className="mt-0.5 text-sm text-fg-2">{lang === 'sl' ? plan.descriptionSl : plan.descriptionEn}</p>
            </div>
            <ul className="divide-y divide-line border-t border-line">
              {plan.days.map((day) => {
                const done = planDone.includes(day.dayNumber);
                return (
                  <li key={day.dayNumber}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={done}
                      onClick={() => toggleBibleReadingDay(plan.id, day.dayNumber)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2/60 sm:px-5"
                    >
                      <span
                        className={cx(
                          'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                          done ? 'border-transparent bg-accent text-accent-fg' : 'border-line-strong'
                        )}
                      >
                        {done ? <Icon name="check" size={12} strokeWidth={3} /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">
                          <span className="tabular text-fg-3">{L('Dan', 'Day')} {day.dayNumber} · </span>
                          {lang === 'sl' ? day.referenceSl : day.referenceEn}
                        </span>
                        <span className="block truncate text-xs text-fg-2">{lang === 'sl' ? day.focusSl : day.focusEn}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      )}

      {tab === 'saved' && (
        <div className="space-y-4">
          <div className="relative">
            <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-3" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={L('Išči po shranjenih verzih …', 'Search saved verses…')}
              aria-label={L('Išči po shranjenih verzih', 'Search saved verses')}
              className="input pl-9"
            />
          </div>
          {savedVerses.length === 0 ? (
            <Card>
              <EmptyState
                icon="bookmark"
                title={query ? L('Ni zadetkov', 'No matches') : L('Še nimaš shranjenih verzov', 'No saved verses yet')}
                description={query ? undefined : L('Verze shraniš z ikono zaznamka.', 'Save verses with the bookmark icon.')}
                action={
                  !query ? (
                    <Button size="sm" variant="outline" onClick={() => go('/modals/bible')}>
                      {L('Brskaj po verzih', 'Browse verses')}
                    </Button>
                  ) : undefined
                }
              />
            </Card>
          ) : (
            <ul className="card divide-y divide-line">
              {savedVerses.map((v) => {
                const note = state.verseNotes?.[v.id] || '';
                const editing = noteFor === v.id;
                return (
                  <li key={v.id} className="px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-medium text-accent-text">{lang === 'sl' ? v.referenceSl : v.referenceEn}</p>
                      <Button size="sm" variant="ghost" onClick={() => toggleFavoriteVerse(v.id)}>
                        {L('Odstrani', 'Remove')}
                      </Button>
                    </div>
                    <p className="scripture mt-1 text-[17px] leading-relaxed">“{lang === 'sl' ? v.textSl : v.textEn}”</p>
                    {editing ? (
                      <form
                        className="mt-3 flex gap-2"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          await saveVerseNote(v.id, noteText.trim());
                          setNoteFor(null);
                          toast.success(L('Opomba je shranjena.', 'Note saved.'));
                        }}
                      >
                        <input
                          autoFocus
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          aria-label={L('Osebna opomba', 'Personal note')}
                          placeholder={L('Osebni razmislek …', 'Personal note…')}
                          className="input flex-1"
                        />
                        <Button type="submit" variant="primary">
                          {L('Shrani', 'Save')}
                        </Button>
                        <Button variant="ghost" onClick={() => setNoteFor(null)}>
                          {L('Prekliči', 'Cancel')}
                        </Button>
                      </form>
                    ) : (
                      <>
                        {note ? <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-sm text-fg-2">{note}</p> : null}
                        <button
                          type="button"
                          onClick={() => {
                            setNoteFor(v.id);
                            setNoteText(note);
                          }}
                          className="link mt-2 text-xs"
                        >
                          {note ? L('Uredi opombo', 'Edit note') : L('Dodaj osebno opombo', 'Add a personal note')}
                        </button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </AppShell>
  );
}
