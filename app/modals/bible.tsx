import React, { useMemo, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AUTHENTIC_BIBLE_VERSES } from '../../src/data/seedData';
import { AppShell } from '../../src/components/AppShell';
import { BibleCategory, BibleTestament } from '../../src/types';
import { Badge, Button, Card, EmptyState, Icon, Segmented, cx, useLang } from '../../src/ui';

const CATEGORY_LABELS: Record<BibleCategory, [string, string]> = {
  discipline: ['Disciplina', 'Discipline'],
  strength: ['Moč', 'Strength'],
  faith: ['Vera', 'Faith'],
  perseverance: ['Vztrajnost', 'Perseverance'],
  wisdom: ['Modrost', 'Wisdom'],
  gratitude: ['Hvaležnost', 'Gratitude'],
  patience: ['Potrpežljivost', 'Patience'],
  courage: ['Pogum', 'Courage'],
  hope: ['Upanje', 'Hope'],
  temptation: ['Skušnjava', 'Temptation'],
  self_control: ['Samokontrola', 'Self-control'],
  love: ['Ljubezen', 'Love'],
  forgiveness: ['Odpuščanje', 'Forgiveness'],
  anxiety: ['Skrb', 'Anxiety'],
  trust: ['Zaupanje', 'Trust'],
};

type Translation = 'both' | 'en_kjv' | 'sl';

export default function BibleVersesModalScreen() {
  const { state, toggleFavoriteVerse, updateSettings } = useApp();
  const { L } = useLang();
  const pref = (state.settings.bibleTranslationPreference || 'both') as Translation;
  const showSl = pref === 'sl' || pref === 'both';
  const showEn = pref === 'en_kjv' || pref === 'both';

  const [testament, setTestament] = useState<'ALL' | BibleTestament | 'SAVED'>('ALL');
  const [category, setCategory] = useState<BibleCategory | 'all'>('all');
  const [spotlightIdx, setSpotlightIdx] = useState(() => new Date().getDate() % AUTHENTIC_BIBLE_VERSES.length);
  const spotlight = AUTHENTIC_BIBLE_VERSES[spotlightIdx] || AUTHENTIC_BIBLE_VERSES[0];

  const presentCategories = useMemo(
    () => Array.from(new Set(AUTHENTIC_BIBLE_VERSES.map((v) => v.category))) as BibleCategory[],
    []
  );

  const verses = useMemo(
    () =>
      AUTHENTIC_BIBLE_VERSES.filter((v) => {
        if (testament === 'SAVED' && !state.favoriteVerseIds.includes(v.id)) return false;
        if ((testament === 'OT' || testament === 'NT') && v.testament !== testament) return false;
        if (category !== 'all' && v.category !== category) return false;
        return true;
      }),
    [testament, category, state.favoriteVerseIds]
  );

  const catLabel = (c: BibleCategory) => (CATEGORY_LABELS[c] ? L(CATEGORY_LABELS[c][0], CATEGORY_LABELS[c][1]) : c);
  const spotlightSaved = state.favoriteVerseIds.includes(spotlight.id);

  return (
    <AppShell
      title={L('Sveto pismo', 'Scripture')}
      description={L('Izbrane vrstice Stare in Nove zaveze.', 'Selected verses from the Old and New Testament.')}
      back
      section={L('Vera', 'Faith')}
    >
      <Card>
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium uppercase tracking-wide text-fg-3">{L('Izpostavljena vrstica', 'Spotlight verse')}</span>
          <Badge>
            {spotlight.testament === 'NT' ? L('Nova zaveza', 'New Testament') : L('Stara zaveza', 'Old Testament')} · {catLabel(spotlight.category)}
          </Badge>
        </div>
        {showSl ? <blockquote className="scripture mt-4 text-xl text-fg sm:text-2xl">{spotlight.textSl}</blockquote> : null}
        {showEn ? (
          <blockquote className={cx('scripture', showSl ? 'mt-3 text-base text-fg-2' : 'mt-4 text-xl text-fg sm:text-2xl')}>
            {spotlight.textEn}
          </blockquote>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <span className="text-sm font-medium text-accent-text">{showSl ? spotlight.referenceSl : spotlight.referenceEn}</span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              icon="shuffle"
              onClick={() => {
                let next = spotlightIdx;
                while (AUTHENTIC_BIBLE_VERSES.length > 1 && next === spotlightIdx) next = Math.floor(Math.random() * AUTHENTIC_BIBLE_VERSES.length);
                setSpotlightIdx(next);
              }}
            >
              {L('Druga vrstica', 'Another verse')}
            </Button>
            <Button
              size="sm"
              variant={spotlightSaved ? 'secondary' : 'outline'}
              icon={spotlightSaved ? 'bookmark-check' : 'bookmark'}
              aria-pressed={spotlightSaved}
              onClick={() => toggleFavoriteVerse(spotlight.id)}
            >
              {spotlightSaved ? L('Shranjeno', 'Saved') : L('Shrani', 'Save')}
            </Button>
          </div>
        </div>
      </Card>

      <div className="space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <Segmented
            label={L('Zaveza', 'Testament')}
            value={testament}
            onChange={setTestament}
            options={[
              { value: 'ALL', label: L('Vse', 'All') },
              { value: 'OT', label: L('Stara zaveza', 'Old Testament') },
              { value: 'NT', label: L('Nova zaveza', 'New Testament') },
              { value: 'SAVED', label: L('Shranjene', 'Saved'), count: state.favoriteVerseIds.length },
            ]}
          />
          <Segmented
            label={L('Prevod', 'Translation')}
            value={pref}
            onChange={(v) => updateSettings({ bibleTranslationPreference: v })}
            options={[
              { value: 'sl', label: 'SL' },
              { value: 'en_kjv', label: 'EN (KJV)' },
              { value: 'both', label: 'SL + EN' },
            ]}
          />
        </div>
        <div role="radiogroup" aria-label={L('Tema', 'Topic')} className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
          <button type="button" role="radio" aria-checked={category === 'all'} className="chip shrink-0" onClick={() => setCategory('all')}>
            {L('Vse teme', 'All topics')}
          </button>
          {presentCategories.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={category === c} className="chip shrink-0" onClick={() => setCategory(c)}>
              {catLabel(c)}
            </button>
          ))}
        </div>
      </div>

      {verses.length === 0 ? (
        <Card>
          <EmptyState
            icon={testament === 'SAVED' ? 'bookmark' : 'book-open'}
            title={testament === 'SAVED' ? L('Ni shranjenih vrstic', 'No saved verses') : L('Ni vrstic za ta filter', 'No verses for this filter')}
            description={testament === 'SAVED' ? L('Vrstico shraniš z ikono zaznamka.', 'Save a verse with the bookmark icon.') : undefined}
          />
        </Card>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {verses.map((v) => {
            const saved = state.favoriteVerseIds.includes(v.id);
            return (
              <li key={v.id} className="card flex flex-col p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge>{v.testament === 'NT' ? L('NZ', 'NT') : L('SZ', 'OT')}</Badge>
                    <Badge>{catLabel(v.category)}</Badge>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFavoriteVerse(v.id)}
                    aria-pressed={saved}
                    aria-label={saved ? L('Odstrani iz shranjenih', 'Remove from saved') : L('Shrani vrstico', 'Save verse')}
                    className={cx('btn btn-sm btn-ghost btn-icon -mr-1.5 -mt-1', saved && 'text-accent-text')}
                  >
                    <Icon name={saved ? 'bookmark-check' : 'bookmark'} size={16} />
                  </button>
                </div>
                {showSl ? <p className="scripture mt-3 text-base text-fg">{v.textSl}</p> : null}
                {showEn ? <p className={cx('scripture mt-2', showSl ? 'text-sm text-fg-2' : 'text-base text-fg')}>{v.textEn}</p> : null}
                <p className="mt-auto pt-3 text-sm font-medium text-accent-text">{showSl ? v.referenceSl : v.referenceEn}</p>
              </li>
            );
          })}
        </ul>
      )}
    </AppShell>
  );
}
