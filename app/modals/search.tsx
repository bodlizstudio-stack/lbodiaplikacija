import React, { useMemo, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { AUTHENTIC_BIBLE_VERSES } from '../../src/data/seedData';
import { Badge, Card, EmptyState, Icon, IconName, habitDisplayTitle, useGo, useLang } from '../../src/ui';

interface Hit {
  kind: string;
  icon: IconName;
  title: string;
  snippet: string;
  route: string;
}

/** Highlight the first match of `q` inside `text`. */
function Highlight({ text, q }: { text: string; q: string }) {
  const i = text.toLowerCase().indexOf(q);
  if (!q || i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-sm bg-accent-soft px-0.5 text-accent-text">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

export default function UnifiedSearchScreen() {
  const { state } = useApp();
  const { lang, L } = useLang();
  const go = useGo();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    if (q.length < 2) return [];
    const hits: Hit[] = [];
    const has = (s?: string) => !!s && s.toLowerCase().includes(q);

    (state.gratitudeEntries || []).forEach((g) => {
      if (has(g.mainText) || has(g.dailyPrayer))
        hits.push({ kind: L('Hvaležnost', 'Gratitude'), icon: 'hand-heart', title: g.date, snippet: has(g.mainText) ? g.mainText : g.dailyPrayer || '', route: '/modals/gratitude' });
    });
    (state.prayerEntries || []).forEach((p) => {
      if (has(p.title) || has(p.text))
        hits.push({ kind: L('Molitev', 'Prayer'), icon: 'church', title: p.title, snippet: p.text, route: '/faith?tab=prayer' });
    });
    Object.values(state.dailyJournals).forEach((j) => {
      if (has(j.wentWell) || has(j.feelings) || has(j.gratitude))
        hits.push({
          kind: L('Dnevnik', 'Journal'),
          icon: 'notebook-pen',
          title: j.date,
          snippet: [j.wentWell, j.feelings, j.gratitude].find((x) => has(x)) || j.wentWell,
          route: '/modals/journal',
        });
    });
    state.goals.forEach((g) => {
      if (has(g.title) || has(g.description))
        hits.push({ kind: L('Cilj', 'Goal'), icon: 'target', title: habitDisplayTitle(g.title, lang), snippet: g.description, route: '/modals/goals' });
    });
    state.habits.forEach((h) => {
      if (has(h.title))
        hits.push({ kind: L('Navada', 'Habit'), icon: 'list-checks', title: habitDisplayTitle(h.title, lang), snippet: '', route: '/habits?tab=manage' });
    });
    AUTHENTIC_BIBLE_VERSES.forEach((v) => {
      if (has(v.textSl) || has(v.textEn) || has(v.referenceSl))
        hits.push({
          kind: L('Sveto pismo', 'Scripture'),
          icon: 'book-open',
          title: lang === 'en' ? v.referenceEn || v.referenceSl : v.referenceSl,
          snippet: lang === 'en' ? v.textEn : v.textSl,
          route: '/modals/bible',
        });
    });
    return hits.slice(0, 40);
  }, [q, state, L, lang]);

  return (
    <AppShell title={L('Iskanje', 'Search')} back section={L('Več', 'More')}>
      <div className="relative">
        <Icon name="search" size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-3" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={L('Išči po hvaležnosti, molitvah, dnevniku, ciljih, navadah in Svetem pismu', 'Search gratitude, prayers, journal, goals, habits and Scripture')}
          aria-label={L('Iskanje', 'Search')}
          className="input h-12 pl-11 text-base"
          autoFocus
        />
      </div>

      {q.length >= 2 ? (
        <p className="text-sm text-fg-2" role="status" aria-live="polite">
          {results.length === 0
            ? L('Ni zadetkov.', 'No results.')
            : L(`Zadetki: ${results.length}`, `${results.length} results`)}
        </p>
      ) : null}

      {q.length < 2 ? (
        <Card>
          <EmptyState
            icon="search"
            title={L('Kaj iščeš?', 'What are you looking for?')}
            description={L('Vpiši vsaj dve črki. Iskanje poteka samo na tej napravi.', 'Type at least two letters. Search runs only on this device.')}
          />
        </Card>
      ) : results.length > 0 ? (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {results.map((r, i) => (
              <li key={`${r.route}-${i}`}>
                <a
                  href={r.route}
                  onClick={(e) => {
                    e.preventDefault();
                    go(r.route);
                  }}
                  className="flex items-start gap-3 px-4 py-3 transition-colors duration-fast hover:bg-surface-2/70 sm:px-5"
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-fg-2">
                    <Icon name={r.icon} size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-fg">
                        <Highlight text={r.title} q={q} />
                      </span>
                      <Badge className="shrink-0">{r.kind}</Badge>
                    </span>
                    {r.snippet ? (
                      <span className="mt-0.5 line-clamp-2 block text-sm text-fg-2">
                        <Highlight text={r.snippet} q={q} />
                      </span>
                    ) : null}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </AppShell>
  );
}
