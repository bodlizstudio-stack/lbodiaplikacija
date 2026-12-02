import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { calculateNext14DayReminder } from '../../src/utils/dateUtils';
import { IdealDayPlan, LifestyleVisionSections } from '../../src/types';
import { Badge, Button, Card, CardHeader, EmptyState, Input, Notice, Segmented, Select, Stat, Textarea, slDays, useLang, useToast } from '../../src/ui';

type Tab = 'vision' | 'review' | 'history';

const EMPTY_REVIEW = { closerToPerson: '', spaceForGod: '', accomplishments: '', challenges: '', doDifferently: '', habitToImprove: '', gratitude: '' };

export default function LifestyleVisionScreen() {
  const { state, todayDateStr, saveVisionDraft, publishVisionVersion, saveBiweeklyVisionReview, updateSettings } = useApp();
  const { lang, L } = useLang();
  const toast = useToast();
  const versions = state.visionVersions || [];
  const reviews = state.biweeklyVisionReviews || [];

  const [tab, setTab] = useState<Tab>('vision');
  const [sections, setSections] = useState<LifestyleVisionSections>(
    state.visionDraft?.sections || { faith: '', bodyHealth: '', discipline: '', workPurpose: '', relationships: '', personalIdentity: '' }
  );
  const [idealDay, setIdealDay] = useState<IdealDayPlan>(
    state.visionDraft?.idealDay || { morning: '', workStudy: '', fitness: '', meals: '', prayer: '', evening: '', sleep: '' }
  );
  const [statement, setStatement] = useState(state.visionDraft?.visionStatement || '');
  const [autosaved, setAutosaved] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [review, setReview] = useState(EMPTY_REVIEW);
  const [savingReview, setSavingReview] = useState(false);

  const [compareAId, setCompareAId] = useState(versions[versions.length - 1]?.id || '');
  const [compareBId, setCompareBId] = useState(versions[0]?.id || '');

  const anchorDate = state.settings.visionReminderAnchorDate || versions[0]?.createdAt?.slice(0, 10) || todayDateStr;
  const reminderTime = state.settings.visionReminderTime || '19:00';
  const schedule = useMemo(() => calculateNext14DayReminder(anchorDate, todayDateStr), [anchorDate, todayDateStr]);

  // Debounced autosave of the draft (skips the initial mount).
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    setAutosaved(false);
    const t = setTimeout(() => {
      saveVisionDraft({ sections, idealDay, visionStatement: statement });
      setAutosaved(true);
    }, 900);
    return () => clearTimeout(t);
  }, [sections, idealDay, statement, saveVisionDraft]);

  const PILLARS: [keyof LifestyleVisionSections, string, string][] = [
    ['faith', L('Vera', 'Faith'), L('Odnos z Bogom in Jezusom Kristusom', 'Relationship with God and Jesus Christ')],
    ['bodyHealth', L('Telo in zdravje', 'Body & health'), L('Energija, trening, spanec, prehrana', 'Energy, training, sleep, nutrition')],
    ['discipline', L('Disciplina', 'Discipline'), L('Navade, čistost, odprava škodljivih vzorcev', 'Habits, purity, breaking harmful patterns')],
    ['workPurpose', L('Delo in poslanstvo', 'Work & purpose'), L('Delo, izobrazba, klic', 'Work, education, calling')],
    ['relationships', L('Odnosi', 'Relationships'), L('Družina, prijatelji, ljubezen, potrpežljivost', 'Family, friends, love, patience')],
    ['personalIdentity', L('Identiteta', 'Identity'), L('Kakšen človek postajam', 'The person I am becoming')],
  ];
  const DAY: [keyof IdealDayPlan, string][] = [
    ['morning', L('Jutro', 'Morning')],
    ['workStudy', L('Delo in študij', 'Work & study')],
    ['fitness', L('Gibanje', 'Movement')],
    ['meals', L('Prehrana in voda', 'Food & water')],
    ['prayer', L('Molitev čez dan', 'Prayer during the day')],
    ['evening', L('Večer', 'Evening')],
    ['sleep', L('Spanec', 'Sleep')],
  ];

  const compose = () => {
    const text = PILLARS.map(([k, label]) => (sections[k] ? `${label}: ${sections[k]}` : ''))
      .filter(Boolean)
      .join('\n');
    if (!text) {
      toast.info(L('Najprej izpolni vsaj eno področje.', 'Fill in at least one area first.'));
      return;
    }
    setStatement(text);
  };

  const refineWithAI = async () => {
    setAiLoading(true);
    setAiError('');
    try {
      const prompt = `${L(
        'Na podlagi mojih odgovorov oblikuj jasen, miren, krščanski osebni zapis življenjske vizije v prvi osebi (slovenščina), brez spreminjanja pomena:',
        'Based on my answers, write a clear, calm, Christian personal life-vision statement in the first person (English), without changing the meaning:'
      )}\n\n${PILLARS.map(([k, label]) => `${label}: ${sections[k]}`).join('\n')}`;
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: prompt }], language: lang }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        setAiError(
          json.code === 'AI_NOT_CONFIGURED'
            ? L('AI pomočnik na strežniku še ni nastavljen. Izjavo lahko urediš ročno.', 'The AI assistant is not configured on the server yet. You can edit the statement manually.')
            : L('AI pomoč trenutno ni dosegljiva. Poskusi znova kasneje.', 'AI help is unavailable right now. Try again later.')
        );
      } else if (json.reply) {
        setStatement(json.reply);
        toast.success(L('Predlog AI je vstavljen. Preglej ga pred shranjevanjem.', 'AI suggestion inserted. Review it before saving.'));
      }
    } catch {
      setAiError(L('Ni povezave s strežnikom.', 'Could not reach the server.'));
    } finally {
      setAiLoading(false);
    }
  };

  const publish = async () => {
    if (!statement.trim()) {
      toast.error(L('Izjava vizije je prazna.', 'The vision statement is empty.'));
      return;
    }
    setPublishing(true);
    await publishVisionVersion({ sections, idealDay, visionStatement: statement.trim() });
    setPublishing(false);
    toast.success(L('Nova različica vizije je shranjena.', 'New vision version saved.'));
  };

  const recent14 = useMemo(() => {
    const d = new Date(todayDateStr + 'T12:00:00');
    d.setDate(d.getDate() - 13);
    const cutoff = d.toISOString().slice(0, 10);
    const recs = state.dailyHabitRecords.filter((r) => r.date >= cutoff && r.date <= todayDateStr);
    return { completed: recs.filter((r) => r.completed).length, total: recs.length };
  }, [state.dailyHabitRecords, todayDateStr]);

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Object.values(review).some((v) => v.trim())) {
      toast.error(L('Odgovori vsaj na eno vprašanje.', 'Answer at least one question.'));
      return;
    }
    setSavingReview(true);
    await saveBiweeklyVisionReview({
      date: todayDateStr,
      visionVersionId: versions[0]?.id || 'vision_v1',
      closerToPerson: review.closerToPerson.trim(),
      spaceForGod: review.spaceForGod.trim(),
      doDifferently: review.doDifferently.trim(),
      habitToImprove: review.habitToImprove.trim(),
      accomplishments: review.accomplishments.trim(),
      challenges: review.challenges.trim(),
      gratitude: review.gratitude.trim(),
    });
    setSavingReview(false);
    setReview(EMPTY_REVIEW);
    toast.success(L('Dvotedenski pregled je shranjen.', 'Two-week review saved.'));
  };

  const verA = versions.find((v) => v.id === compareAId) || versions[versions.length - 1];
  const verB = versions.find((v) => v.id === compareBId) || versions[0];
  const versionOptions = versions.map((v) => ({ value: v.id, label: `v${v.versionNumber} · ${v.createdAt.slice(0, 10)}` }));

  const REVIEW_Q: [keyof typeof EMPTY_REVIEW, string][] = [
    ['closerToPerson', L('Ali sem se približal človeku, kakršen želim postati?', 'Am I closer to the person I want to become?')],
    ['spaceForGod', L('Sem v zadnjih dveh tednih dal dovolj prostora Bogu?', 'Did I give God enough room in the past two weeks?')],
    ['accomplishments', L('Glavni dosežki zadnjih 14 dni', 'Main accomplishments of the last 14 days')],
    ['challenges', L('Največji izzivi', 'Biggest challenges')],
    ['doDifferently', L('Kaj bi naredil drugače?', 'What would I do differently?')],
    ['habitToImprove', L('Katero navado bom izboljšal v naslednjih 14 dneh?', 'Which habit will I improve in the next 14 days?')],
    ['gratitude', L('Za kaj sem v tem obdobju hvaležen Gospodu?', 'What am I grateful to the Lord for in this period?')],
  ];

  return (
    <AppShell
      title={L('Vizija življenja', 'Life vision')}
      description={L(
        `Naslednji pregled: ${schedule.nextDate} (čez ${slDays(schedule.daysUntil)})`,
        `Next review: ${schedule.nextDate} (in ${schedule.daysUntil} days)`
      )}
      back
      section={L('Več', 'More')}
    >
      <Segmented
        label={L('Pogled', 'View')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'vision', label: L('Vizija', 'Vision') },
          { value: 'review', label: L('Pregled na 14 dni', '14-day review') },
          { value: 'history', label: L('Različice', 'Versions'), count: versions.length },
        ]}
      />

      {tab === 'vision' ? (
        <>
          <Card>
            <CardHeader
              title={L('Področja življenja', 'Areas of life')}
              action={autosaved ? <span className="text-xs text-fg-3" role="status">{L('Osnutek shranjen', 'Draft saved')}</span> : null}
            />
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {PILLARS.map(([k, label, hint]) => (
                <Textarea key={k} label={label} hint={hint} rows={3} value={sections[k]} onChange={(e) => setSections({ ...sections, [k]: e.target.value })} />
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title={L('Moj idealen dan', 'My ideal day')} />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {DAY.map(([k, label]) => (
                <Input key={k} label={label} value={idealDay[k]} onChange={(e) => setIdealDay({ ...idealDay, [k]: e.target.value })} />
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader
              title={L('Izjava vizije', 'Vision statement')}
              description={L('Shrani jo kot novo različico – stare ostanejo v zgodovini.', 'Save it as a new version – old ones stay in history.')}
            />
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" icon="file-text" onClick={compose}>
                {L('Sestavi iz odgovorov', 'Compose from answers')}
              </Button>
              <Button size="sm" variant="outline" icon="sparkles" loading={aiLoading} onClick={refineWithAI}>
                {L('Uredi z LBODI AI', 'Refine with LBODI AI')}
              </Button>
            </div>
            {aiError ? (
              <Notice tone="warning" className="mt-3">
                {aiError}
              </Notice>
            ) : null}
            <Textarea className="mt-4" aria-label={L('Izjava vizije', 'Vision statement')} rows={6} value={statement} onChange={(e) => setStatement(e.target.value)} />
            <div className="mt-4 flex justify-end">
              <Button variant="primary" icon="bookmark-check" loading={publishing} onClick={publish}>
                {L('Shrani novo različico', 'Save new version')}
              </Button>
            </div>
          </Card>
        </>
      ) : null}

      {tab === 'review' ? (
        <>
          <Card>
            <CardHeader
              title={L('Opomnik na 14 dni', '14-day reminder')}
              description={L('Poglej svojo vizijo in razmisli, ali te navade vodijo v pravo smer.', 'Look at your vision and consider whether your habits lead the right way.')}
            />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Input type="date" label={L('Začetni datum cikla', 'Cycle start date')} value={anchorDate} onChange={(e) => e.target.value && updateSettings({ visionReminderAnchorDate: e.target.value })} />
              <Input type="time" label={L('Ura opomnika', 'Reminder time')} value={reminderTime} onChange={(e) => e.target.value && updateSettings({ visionReminderTime: e.target.value })} />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-3">
              <Stat label={L('Naslednji pregled', 'Next review')} value={schedule.nextDate} hint={`${reminderTime} · ${state.settings.timezone || 'Europe/Ljubljana'}`} />
              <Stat label={L('Navade (14 dni)', 'Habits (14 days)')} value={`${recent14.completed}/${recent14.total}`} />
              <Stat label={L('Aktivni cilji', 'Active goals')} value={state.goals.filter((g) => !g.completed).length} />
            </div>
          </Card>

          <Card>
            <form onSubmit={submitReview} noValidate className="space-y-4">
              <CardHeader title={L('Dvotedenski pregled poti', 'Two-week review')} />
              <div className="grid gap-4 md:grid-cols-2">
                {REVIEW_Q.map(([k, label]) => (
                  <Textarea key={k} label={label} rows={3} value={review[k]} onChange={(e) => setReview({ ...review, [k]: e.target.value })} />
                ))}
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="primary" loading={savingReview}>
                  {L('Shrani pregled', 'Save review')}
                </Button>
              </div>
            </form>
          </Card>

          {reviews.length > 0 ? (
            <section aria-labelledby="vision-reviews" className="space-y-3">
              <h2 id="vision-reviews" className="text-section">
                {L('Pretekli pregledi', 'Past reviews')}
              </h2>
              <Card padded={false}>
                <ul className="divide-y divide-line">
                  {reviews.map((r) => (
                    <li key={r.id} className="px-4 py-3 sm:px-5">
                      <span className="tabular text-sm font-medium text-fg">{r.date}</span>
                      {r.closerToPerson ? <p className="mt-0.5 text-sm text-fg-2">{r.closerToPerson}</p> : null}
                      {r.spaceForGod ? <p className="mt-0.5 text-sm text-fg-3">{r.spaceForGod}</p> : null}
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ) : null}
        </>
      ) : null}

      {tab === 'history' ? (
        versions.length === 0 ? (
          <Card>
            <EmptyState icon="history" title={L('Še ni shranjenih različic', 'No saved versions yet')} description={L('Različico shraniš v zavihku Vizija.', 'Save a version from the Vision tab.')} />
          </Card>
        ) : (
          <>
            {versions.length >= 2 && verA && verB ? (
              <Card>
                <CardHeader title={L('Primerjava različic', 'Compare versions')} />
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {[
                    { v: verA, set: setCompareAId, label: L('Prej', 'Before') },
                    { v: verB, set: setCompareBId, label: L('Potem', 'After') },
                  ].map(({ v, set, label }) => (
                    <div key={label} className="space-y-3">
                      <Select label={label} value={v.id} onChange={(e) => set(e.target.value)} options={versionOptions} />
                      <p className="whitespace-pre-line rounded-lg border border-line bg-surface-2 p-3 text-sm leading-relaxed text-fg">{v.visionStatement}</p>
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}
            <Card padded={false}>
              <ul className="divide-y divide-line">
                {versions.map((v, i) => (
                  <li key={v.id} className="px-4 py-4 sm:px-5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-fg">{L(`Različica ${v.versionNumber}`, `Version ${v.versionNumber}`)}</span>
                      <span className="tabular text-xs text-fg-3">{v.createdAt.slice(0, 10)}</span>
                      {i === 0 ? <Badge tone="accent">{L('Trenutna', 'Current')}</Badge> : null}
                    </div>
                    <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-fg-2">{v.visionStatement}</p>
                  </li>
                ))}
              </ul>
            </Card>
          </>
        )
      ) : null}
    </AppShell>
  );
}
