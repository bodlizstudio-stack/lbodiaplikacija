import React from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { IconName, ListGroup, ListRow, SectionHeading, useLang } from '../../src/ui';

interface Item {
  href: string;
  icon: IconName;
  title: string;
  subtitle: string;
  meta?: string;
}

export default function MoreScreen() {
  const { state } = useApp();
  const { L } = useLang();
  const unread = (state.inAppNotifications || []).filter((n) => !n.read).length;

  const groups: { heading: string; items: Item[] }[] = [
    {
      heading: L('Vera in notranja rast', 'Faith & inner growth'),
      items: [
        { href: '/modals/gratitude', icon: 'hand-heart', title: L('Hvaležnost', 'Gratitude'), subtitle: L('Vsak dan prepoznaj Božje blagoslove.', 'Notice God’s blessings every day.') },
        { href: '/modals/bible', icon: 'book-marked', title: L('Sveto pismo', 'Scripture'), subtitle: L('Tematski verzi iz Stare in Nove zaveze.', 'Verses by theme from the Old and New Testament.') },
        { href: '/modals/vision', icon: 'compass', title: L('Vizija življenja', 'Life vision'), subtitle: L('Idealen dan, stebri vizije in pregled na 14 dni.', 'Ideal day, vision pillars and 14-day review.') },
        { href: '/modals/manifestation', icon: 'sunrise', title: L('Jutranja, popoldanska in večerna refleksija', 'Daily reflection sessions'), subtitle: L('Hvaležnost in izjave v sedanjiku.', 'Gratitude and present-tense statements.') },
        { href: '/modals/ai-assistant', icon: 'sparkles', title: 'LBODI AI', subtitle: L('Zasebni spremljevalec, ki pozna tvoj kontekst.', 'A private companion that knows your context.') },
      ],
    },
    {
      heading: L('Disciplina in zdravje', 'Discipline & health'),
      items: [
        { href: '/modals/nofap', icon: 'shield', title: state.settings.disciplinePrivacy?.customTitle || L('Disciplina in čistost', 'Purity & self-control'), subtitle: L('Niz, mejniki in podpora, ko jo potrebuješ.', 'Streak, milestones and support when you need it.') },
        { href: '/modals/fitness', icon: 'dumbbell', title: L('Trening in počutje', 'Fitness & check-in'), subtitle: L('Dnevnik treningov, spanec, energija in razpoloženje.', 'Workout log, sleep, energy and mood.') },
        { href: '/modals/focus', icon: 'timer', title: L('Fokus', 'Focus timer'), subtitle: L('25 ali 50 minut zbranega dela.', '25 or 50 minutes of deep work.') },
        { href: '/modals/through-years', icon: 'history', title: L('Skozi leta', 'Through the years'), subtitle: L('Slike skozi leta in primerjava prej/potem.', 'Photos over the years and before/after compare.') },
        { href: '/modals/past-self', icon: 'video', title: L('Moja pot', 'My journey'), subtitle: L('Posnetki in fotografije iz preteklosti.', 'Videos and photos from the past.') },
      ],
    },
    {
      heading: L('Cilji in pregledi', 'Goals & reviews'),
      items: [
        { href: '/modals/goals', icon: 'flag', title: L('Cilji', 'Goals'), subtitle: L('Cilji z mejniki, povezani z navadami.', 'Goals with milestones linked to habits.') },
        { href: '/modals/journal', icon: 'notebook-pen', title: L('Dnevnik', 'Journal'), subtitle: L('Refleksija, molitev in lekcije.', 'Reflection, prayer and lessons.') },
        { href: '/calendar', icon: 'calendar-days', title: L('Koledar navad', 'Habit calendar'), subtitle: L('Zgodovina dni in popravki za nazaj.', 'Day history and retroactive edits.') },
        { href: '/modals/weekly-review', icon: 'clipboard-check', title: L('Tedenski pregled', 'Weekly review'), subtitle: L('Dosežki, lekcije in cilj za naslednji teden.', 'Wins, lessons and next week’s focus.') },
        { href: '/modals/yearly-review', icon: 'history', title: L('Letni pregled', 'Year in review'), subtitle: L('Povzetek leta in izvoz.', 'Summary of the year and export.') },
        { href: '/modals/why-i-started', icon: 'zap', title: L('Zakaj sem začel', 'Why I started'), subtitle: L('Tvoj najgloblji namen.', 'Your deepest purpose.') },
      ],
    },
    {
      heading: L('Aplikacija', 'App'),
      items: [
        { href: '/modals/notifications', icon: 'bell', title: L('Obvestila in opomniki', 'Notifications & reminders'), subtitle: L('Urnik opomnikov in prejeta obvestila.', 'Reminder schedule and inbox.'), meta: unread ? L(`${unread} novih`, `${unread} new`) : undefined },
        { href: '/modals/settings', icon: 'settings', title: L('Nastavitve', 'Settings'), subtitle: L('Tema, jezik, zasebnost, PIN in varnostna kopija.', 'Theme, language, privacy, PIN and backup.') },
      ],
    },
  ];

  return (
    <AppShell title={L('Več', 'More')} description={L('Vsa orodja na enem mestu.', 'All your tools in one place.')}>
      {groups.map((g) => (
        <section key={g.heading} className="space-y-2.5">
          <SectionHeading title={g.heading} />
          <ListGroup>
            {g.items.map((it) => (
              <ListRow key={it.href} href={it.href} icon={it.icon} title={it.title} subtitle={it.subtitle} meta={it.meta} />
            ))}
          </ListGroup>
        </section>
      ))}
      <p className="pt-2 text-center font-serif text-sm italic text-fg-3">
        {L('»Postani to, za kar te je Bog ustvaril.«', '“Become who God created you to be.”')}
      </p>
    </AppShell>
  );
}
