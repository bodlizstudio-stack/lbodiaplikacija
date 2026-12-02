import React, { useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { VaultImage } from '../../src/components/VaultImage';
import { ACHIEVEMENT_BADGES } from '../../src/data/seedData';
import { persistPrivatePhoto } from '../../src/services/securityService';
import { deleteVaultMedia, saveMediaFileToVault } from '../../src/services/videoVaultService';
import { addDays, calculateCompletedDaysStreak, formatTransformationElapsed } from '../../src/utils/dateUtils';
import { PhysiqueEntry, TransformationPhotoCategory } from '../../src/types';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Dialog,
  EmptyState,
  Icon,
  Input,
  ProgressBar,
  Segmented,
  Select,
  Textarea,
  cx,
  useConfirm,
  useGo,
  useLang,
  useToast,
} from '../../src/ui';

const PHOTO_CATEGORIES: { id: TransformationPhotoCategory; sl: string; en: string }[] = [
  { id: 'telesna_preobrazba', sl: 'Telesna preobrazba', en: 'Body transformation' },
  { id: 'obraz', sl: 'Obraz', en: 'Face' },
  { id: 'fitnes', sl: 'Fitnes', en: 'Fitness' },
  { id: 'zivljenjski_slog', sl: 'Življenjski slog', en: 'Lifestyle' },
  { id: 'spomini', sl: 'Spomini', en: 'Memories' },
  { id: 'drugo', sl: 'Drugo', en: 'Other' },
];

type Slot = 'front' | 'side' | 'back' | 'custom';
type Angle = 'frontPhotoUri' | 'sidePhotoUri' | 'backPhotoUri' | 'customPhotoUri';
const SLOT_KEY: Record<Slot, Angle> = { front: 'frontPhotoUri', side: 'sidePhotoUri', back: 'backPhotoUri', custom: 'customPhotoUri' };
const MAX_BYTES = 15 * 1024 * 1024;

interface EntryForm {
  id?: string;
  title: string;
  date: string;
  category: TransformationPhotoCategory;
  weightKg: string;
  waistCm: string;
  bodyFatPct: string;
  frontPhotoUri?: string;
  sidePhotoUri?: string;
  backPhotoUri?: string;
  customPhotoUri?: string;
  milestoneThen: string;
  milestoneNow: string;
  milestoneLearned: string;
  notes: string;
}

const emptyForm = (date: string): EntryForm => ({
  title: '',
  date,
  category: 'telesna_preobrazba',
  weightKg: '',
  waistCm: '',
  bodyFatPct: '',
  milestoneThen: '',
  milestoneNow: '',
  milestoneLearned: '',
  notes: '',
});

function fmtDate(d: string, lang: 'sl' | 'en', opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  const [y, m, day] = d.split('-').map(Number);
  if (!y || !m || !day) return d;
  return new Intl.DateTimeFormat(lang === 'sl' ? 'sl-SI' : 'en-GB', { ...opts, timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, day, 12)));
}

/** Minimal, dependency-free line chart for weight history. */
function WeightChart({ points, goal }: { points: { date: string; v: number }[]; goal?: number }) {
  if (points.length < 2) return null;
  const W = 600;
  const H = 160;
  const pad = 8;
  const vals = points.map((p) => p.v).concat(goal ? [goal] : []);
  const min = Math.min(...vals) - 1;
  const max = Math.max(...vals) + 1;
  const x = (i: number) => pad + (i / (points.length - 1)) * (W - pad * 2);
  const y = (v: number) => pad + (1 - (v - min) / (max - min)) * (H - pad * 2);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-40 w-full" preserveAspectRatio="none" role="img" aria-label="Weight trend">
      {goal ? (
        <line x1={0} x2={W} y1={y(goal)} y2={y(goal)} className="stroke-success" strokeDasharray="4 4" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      ) : null}
      <path d={`${d} L${x(points.length - 1)},${H} L${x(0)},${H} Z`} className="fill-accent/10" />
      <path d={d} fill="none" className="stroke-accent" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export default function ProgressScreen() {
  const go = useGo();
  const toast = useToast();
  const confirm = useConfirm();
  const { lang, L } = useLang();
  const { state, todayDateStr, savePhysiqueEntry, deletePhysiqueEntry } = useApp();
  const [tab, setTab] = useState<'overview' | 'photos' | 'weight' | 'milestones'>('overview');

  /* --------------------------------- Editor --------------------------------- */
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<EntryForm>(emptyForm(todayDateStr));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<Slot | 'multi' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const set = <K extends keyof EntryForm>(k: K, v: EntryForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  const multiInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const openNew = (preset?: Partial<EntryForm>) => {
    setForm({ ...emptyForm(todayDateStr), ...preset });
    setFormError(null);
    setEditorOpen(true);
  };

  const openEdit = (e: PhysiqueEntry) => {
    setForm({
      id: e.id,
      title: e.title || '',
      date: e.date,
      category: e.category || 'telesna_preobrazba',
      weightKg: e.weightKg ? String(e.weightKg) : '',
      waistCm: e.waistCm ? String(e.waistCm) : '',
      bodyFatPct: e.bodyFatPct ? String(e.bodyFatPct) : '',
      frontPhotoUri: e.frontPhotoUri,
      sidePhotoUri: e.sidePhotoUri,
      backPhotoUri: e.backPhotoUri,
      customPhotoUri: e.customPhotoUri,
      milestoneThen: e.milestoneThen || '',
      milestoneNow: e.milestoneNow || '',
      milestoneLearned: e.milestoneLearned || '',
      notes: e.notes || '',
    });
    setFormError(null);
    setEditorOpen(true);
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files).slice(0, 4);
    const tooBig = list.filter((f) => f.size > MAX_BYTES);
    if (tooBig.length) toast.error(L('Nekatere slike so večje od 15 MB in so bile izpuščene.', 'Some images exceed 15 MB and were skipped.'));
    const ok = list.filter((f) => f.size <= MAX_BYTES && f.type.startsWith('image/'));
    if (!ok.length) return;
    setUploading('multi');
    try {
      const uris: string[] = [];
      for (let i = 0; i < ok.length; i++) uris.push(await saveMediaFileToVault(ok[i], `physique_${i}`));
      // Always start a NEW entry (never overwrite a previously edited one).
      openNew({
        date: ok.length === 1 && ok[0].lastModified ? new Date(ok[0].lastModified).toISOString().slice(0, 10) : todayDateStr,
        frontPhotoUri: uris[0],
        sidePhotoUri: uris[1],
        backPhotoUri: uris[2],
        customPhotoUri: uris[3],
      });
    } catch {
      toast.error(L('Shranjevanje slik ni uspelo.', 'Could not store the images.'));
    } finally {
      setUploading(null);
    }
  };

  const pickImage = async (slot: Slot) => {
    if (Platform.OS === 'web') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = async (ev: any) => {
        const file: File | undefined = ev.target?.files?.[0];
        if (!file) return;
        if (file.size > MAX_BYTES) {
          toast.error(L('Slika je večja od 15 MB.', 'Image is larger than 15 MB.'));
          return;
        }
        setUploading(slot);
        try {
          set(SLOT_KEY[slot], await saveMediaFileToVault(file, slot));
        } catch {
          toast.error(L('Shranjevanje slike ni uspelo.', 'Could not store the image.'));
        } finally {
          setUploading(null);
        }
      };
      input.click();
      return;
    }
    try {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
      if (!res.canceled && res.assets?.[0]) set(SLOT_KEY[slot], await persistPrivatePhoto(res.assets[0].uri, slot));
    } catch {
      toast.error(L('Izbira slike ni uspela.', 'Could not pick the image.'));
    }
  };

  const num = (s: string) => (s.trim() ? parseFloat(s.replace(',', '.')) : undefined);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = num(form.weightKg);
    const wa = num(form.waistCm);
    const bf = num(form.bodyFatPct);
    if ([w, wa, bf].some((v) => v !== undefined && (isNaN(v) || v <= 0)) || (bf !== undefined && bf >= 100)) {
      setFormError(L('Meritve morajo biti pozitivna števila.', 'Measurements must be positive numbers.'));
      return;
    }
    if (!form.date) {
      setFormError(L('Izberi datum.', 'Pick a date.'));
      return;
    }
    setSaving(true);
    try {
      await savePhysiqueEntry({
        id: form.id,
        title: form.title.trim() || undefined,
        date: form.date,
        category: form.category,
        weightKg: w,
        waistCm: wa,
        bodyFatPct: bf,
        frontPhotoUri: form.frontPhotoUri,
        sidePhotoUri: form.sidePhotoUri,
        backPhotoUri: form.backPhotoUri,
        customPhotoUri: form.customPhotoUri,
        milestoneThen: form.milestoneThen.trim() || undefined,
        milestoneNow: form.milestoneNow.trim() || undefined,
        milestoneLearned: form.milestoneLearned.trim() || undefined,
        notes: form.notes.trim(),
      });
      setEditorOpen(false);
      toast.success(form.id ? L('Vnos je posodobljen.', 'Entry updated.') : L('Vnos je shranjen.', 'Entry saved.'));
    } catch {
      toast.error(L('Shranjevanje ni uspelo.', 'Could not save.'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (entry: PhysiqueEntry) => {
    const ok = await confirm({
      title: L('Izbrišem vnos?', 'Delete entry?'),
      description: L('Vnos in njegove fotografije bodo trajno izbrisani s te naprave.', 'The entry and its photos will be permanently deleted from this device.'),
      confirmLabel: L('Izbriši', 'Delete'),
      tone: 'danger',
    });
    if (!ok) return;
    for (const k of ['frontPhotoUri', 'sidePhotoUri', 'backPhotoUri', 'customPhotoUri'] as Angle[]) {
      const u = entry[k];
      if (u?.startsWith('idb://')) await deleteVaultMedia(u);
    }
    await deletePhysiqueEntry(entry.id);
    toast.success(L('Vnos je izbrisan.', 'Entry deleted.'));
  };

  /* ---------------------------------- Data ---------------------------------- */
  const sorted = useMemo(() => [...state.physiqueEntries].sort((a, b) => b.date.localeCompare(a.date)), [state.physiqueEntries]);
  const byYear = useMemo(() => {
    const map: Record<string, PhysiqueEntry[]> = {};
    for (const e of sorted) (map[e.date.slice(0, 4) || '—'] ||= []).push(e);
    return Object.entries(map).sort((a, b) => b[0].localeCompare(a[0]));
  }, [sorted]);

  const [compareMode, setCompareMode] = useState<'side' | 'slider'>('side');
  const [angle, setAngle] = useState<Angle>('frontPhotoUri');
  const [beforeId, setBeforeId] = useState<string | null>(null);
  const [afterId, setAfterId] = useState<string | null>(null);
  const [slider, setSlider] = useState(50);
  const before = sorted.find((e) => e.id === beforeId) || sorted[sorted.length - 1] || null;
  const after = sorted.find((e) => e.id === afterId) || sorted[0] || null;
  const [zoom, setZoom] = useState<string | null>(null);

  const trend = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const date = addDays(todayDateStr, i - 13);
        const s = state.dailySummaries[date];
        return { date, pct: s && s.scheduledCount > 0 ? s.completionPct : null };
      }),
    [state.dailySummaries, todayDateStr]
  );
  const last7 = trend.slice(-7).filter((d) => d.pct !== null);
  const avg7 = last7.length ? Math.round(last7.reduce((a, b) => a + (b.pct || 0), 0) / last7.length) : null;
  const streak = calculateCompletedDaysStreak(state.dailySummaries, todayDateStr);

  const weights = useMemo(
    () =>
      [...state.physiqueEntries]
        .filter((e) => typeof e.weightKg === 'number' && !isNaN(e.weightKg))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [state.physiqueEntries]
  );
  const startW = state.settings.startingWeightKg;
  const goalW = state.settings.goalWeightKg;
  const currentW = weights.length ? weights[weights.length - 1].weightKg! : startW;
  const towardGoal = startW !== goalW ? Math.max(0, Math.min(100, ((currentW - startW) / (goalW - startW)) * 100)) : 100;
  const unlocked = ACHIEVEMENT_BADGES.filter((b) => state.unlockedAchievements[b.id]).length;

  const angleOptions: { value: Angle; label: string }[] = [
    { value: 'frontPhotoUri', label: L('Spredaj', 'Front') },
    { value: 'sidePhotoUri', label: L('Stran', 'Side') },
    { value: 'backPhotoUri', label: L('Zadaj', 'Back') },
    { value: 'customPhotoUri', label: L('Dodatna', 'Extra') },
  ];

  return (
    <AppShell
      title={L('Napredek', 'Progress')}
      description={L('Poglej, kako daleč si prišel.', 'See how far you have come.')}
      actions={
        <Button variant="primary" icon="image-plus" onClick={() => openNew()}>
          {L('Nov vnos', 'New entry')}
        </Button>
      }
    >
      {Platform.OS === 'web' ? (
        <input ref={multiInputRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { handleFiles(e.target.files); e.target.value = ''; }} />
      ) : null}

      <Segmented
        label={L('Razdelki napredka', 'Progress sections')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'overview', label: L('Pregled', 'Overview') },
          { value: 'photos', label: L('Fotografije', 'Photos'), count: sorted.length || undefined },
          { value: 'weight', label: L('Teža', 'Weight') },
          { value: 'milestones', label: L('Mejniki', 'Milestones'), count: unlocked || undefined },
        ]}
      />

      {tab === 'overview' && (
        <div className="space-y-6">
          <dl className="card grid grid-cols-2 gap-px overflow-hidden bg-line sm:grid-cols-4">
            {[
              { k: L('Doslednost (7 dni)', 'Consistency (7d)'), v: avg7 === null ? '—' : `${avg7} %` },
              { k: L('Niz popolnih dni', 'Perfect-day streak'), v: String(streak) },
              { k: L('Doseženi cilji', 'Goals achieved'), v: `${state.goals.filter((g) => g.completed).length}/${state.goals.length}` },
              { k: L('Zapisi hvaležnosti', 'Gratitude entries'), v: String((state.gratitudeEntries || []).length) },
            ].map((s) => (
              <div key={s.k} className="bg-surface px-4 py-3.5">
                <dt className="text-xs font-medium text-fg-3">{s.k}</dt>
                <dd className="tabular mt-1 text-xl font-semibold">{s.v}</dd>
              </div>
            ))}
          </dl>

          <Card>
            <CardHeader title={L('Doslednost navad — zadnjih 14 dni', 'Habit consistency — last 14 days')} description={L('Delež opravljenih navad na dan.', 'Share of habits completed per day.')} />
            <div className="mt-5 flex h-32 items-end gap-1.5" role="list">
              {trend.map((d) => (
                <div key={d.date} role="listitem" className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5" title={`${fmtDate(d.date, lang, { day: 'numeric', month: 'short' })}: ${d.pct === null ? L('ni podatkov', 'no data') : `${d.pct} %`}`}>
                  <div className="flex w-full flex-1 items-end">
                    {d.pct !== null ? (
                      <div
                        className={cx('w-full rounded-t-[3px] transition-[height] duration-slow', d.pct >= 100 ? 'bg-accent' : 'bg-accent/45 group-hover:bg-accent/70')}
                        style={{ height: `${Math.max(4, d.pct)}%` }}
                      />
                    ) : (
                      <div className="h-[3px] w-full rounded-full bg-surface-3" />
                    )}
                  </div>
                  <span className={cx('tabular text-[10px]', d.date === todayDateStr ? 'font-semibold text-fg' : 'text-fg-3')}>{Number(d.date.slice(8))}</span>
                </div>
              ))}
            </div>
            <span className="sr-only">
              {trend.map((d) => `${d.date}: ${d.pct === null ? '—' : d.pct + '%'}`).join(', ')}
            </span>
          </Card>

          <div className="grid gap-3 sm:grid-cols-3">
            <button type="button" onClick={() => go('/modals/fitness')} className="card card-interactive p-4 text-left">
              <Icon name="dumbbell" size={17} className="text-fg-2" />
              <p className="tabular mt-3 text-xl font-semibold">{(state.workoutLogs || []).length}</p>
              <p className="text-sm text-fg-2">{L('zabeleženih treningov', 'workouts logged')}</p>
            </button>
            <button type="button" onClick={() => go('/modals/past-self')} className="card card-interactive p-4 text-left">
              <Icon name="video" size={17} className="text-fg-2" />
              <p className="tabular mt-3 text-xl font-semibold">{(state.pastSelfEntries || []).length}</p>
              <p className="text-sm text-fg-2">{L('spominov v arhivu', 'memories archived')}</p>
            </button>
            <button type="button" onClick={() => go('/modals/through-years')} className="card card-interactive p-4 text-left">
              <Icon name="history" size={17} className="text-accent-text" />
              <p className="mt-3 text-base font-semibold">{L('Skozi leta', 'Through the years')}</p>
              <p className="text-sm text-fg-2">{L('slike in primerjava prej/potem', 'photos & before/after compare')}</p>
            </button>
          </div>
        </div>
      )}

      {tab === 'photos' && (
        <div className="space-y-6">
          {Platform.OS === 'web' ? (
            <button
              type="button"
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                handleFiles(e.dataTransfer.files);
              }}
              onClick={() => multiInputRef.current?.click()}
              disabled={uploading === 'multi'}
              className={cx(
                'flex w-full flex-col items-center rounded-xl border border-dashed px-4 py-7 text-center transition-colors duration-fast',
                dragging ? 'border-accent bg-accent-soft' : 'border-line-strong bg-surface hover:bg-surface-2/60'
              )}
            >
              <Icon name={uploading === 'multi' ? 'loader-circle' : 'upload'} size={20} className={cx('text-fg-2', uploading === 'multi' && 'animate-spin')} />
              <span className="mt-2 text-sm font-medium">{L('Povleci fotografije sem ali klikni za izbiro', 'Drop photos here or click to choose')}</span>
              <span className="mt-0.5 text-xs text-fg-3">{L('Do 4 slike, največ 15 MB. Shranjeno samo na tej napravi.', 'Up to 4 images, 15 MB max. Stored only on this device.')}</span>
            </button>
          ) : null}

          {before && after && sorted.length > 1 ? (
            <Card>
              <CardHeader
                title={L('Primerjava pred in po', 'Before & after')}
                description={formatTransformationElapsed(before.date, after.date, lang)}
                action={
                  <Segmented
                    label={L('Način primerjave', 'Compare mode')}
                    value={compareMode}
                    onChange={setCompareMode}
                    options={[
                      { value: 'side', label: L('Ob strani', 'Side by side') },
                      { value: 'slider', label: L('Drsnik', 'Slider') },
                    ]}
                  />
                }
              />
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Select label={L('Prej', 'Before')} value={before.id} onChange={(e) => setBeforeId(e.target.value)} options={sorted.map((e) => ({ value: e.id, label: `${fmtDate(e.date, lang)}${e.title ? ` · ${e.title}` : ''}` }))} />
                <Select label={L('Potem', 'After')} value={after.id} onChange={(e) => setAfterId(e.target.value)} options={sorted.map((e) => ({ value: e.id, label: `${fmtDate(e.date, lang)}${e.title ? ` · ${e.title}` : ''}` }))} />
              </div>
              <Segmented className="mt-3" label={L('Kot', 'Angle')} value={angle} onChange={setAngle} options={angleOptions} />
              {compareMode === 'side' ? (
                <div className="mt-4 grid grid-cols-2 gap-3">
                  {[before, after].map((e, i) => (
                    <figure key={i} className="space-y-1.5">
                      <VaultImage uri={e[angle]} alt={`${i ? L('Potem', 'After') : L('Prej', 'Before')} — ${e.date}`} className="aspect-[3/4] w-full rounded-lg object-cover" onClick={e[angle] ? () => setZoom(e[angle]!) : undefined} />
                      <figcaption className="text-xs text-fg-2">
                        <span className={i ? 'font-medium text-accent-text' : ''}>{fmtDate(e.date, lang)}</span>
                        {e.weightKg ? ` · ${e.weightKg} kg` : ''}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <div className="relative mx-auto aspect-[3/4] max-h-[60vh] w-full overflow-hidden rounded-lg bg-surface-2">
                    <VaultImage uri={after[angle]} alt={L('Potem', 'After')} className="absolute inset-0 h-full w-full object-cover" />
                    <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - slider}% 0 0)` }}>
                      <VaultImage uri={before[angle]} alt={L('Prej', 'Before')} className="h-full w-full object-cover" />
                    </div>
                    <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90 shadow" style={{ left: `${slider}%` }} />
                  </div>
                  <input type="range" min={0} max={100} value={slider} onChange={(e) => setSlider(Number(e.target.value))} aria-label={L('Položaj drsnika', 'Slider position')} className="w-full accent-[rgb(var(--accent))]" />
                </div>
              )}
            </Card>
          ) : null}

          {sorted.length === 0 ? (
            <Card>
              <EmptyState
                icon="camera"
                title={L('Še ni fotografij napredka', 'No progress photos yet')}
                description={L('Prvi vnos je izhodišče. Čez nekaj tednov boš videl razliko.', 'Your first entry is the baseline. In a few weeks you will see the difference.')}
                action={<Button variant="primary" size="sm" icon="image-plus" onClick={() => openNew()}>{L('Dodaj prvi vnos', 'Add first entry')}</Button>}
              />
            </Card>
          ) : (
            byYear.map(([year, list]) => (
              <section key={year} className="space-y-3">
                <h2 className="tabular text-sm font-semibold text-fg-2">{year}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {list.map((entry) => {
                    const cat = PHOTO_CATEGORIES.find((c) => c.id === entry.category);
                    return (
                      <article key={entry.id} className="card overflow-hidden">
                        {entry.frontPhotoUri ? (
                          <VaultImage uri={entry.frontPhotoUri} alt={entry.title || entry.date} className="aspect-[4/3] w-full object-cover" onClick={() => setZoom(entry.frontPhotoUri!)} />
                        ) : null}
                        <div className="p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="truncate text-sm font-medium">{entry.title || fmtDate(entry.date, lang, { day: 'numeric', month: 'long', year: 'numeric' })}</h3>
                              <p className="mt-0.5 text-xs text-fg-3">
                                {fmtDate(entry.date, lang)} · {cat ? (lang === 'sl' ? cat.sl : cat.en) : L('Preobrazba', 'Transformation')}
                              </p>
                            </div>
                            <div className="-mr-2 -mt-1 flex shrink-0">
                              <Button size="sm" variant="ghost" iconOnly icon="pencil" aria-label={L('Uredi', 'Edit')} onClick={() => openEdit(entry)} />
                              <Button size="sm" variant="danger-ghost" iconOnly icon="trash-2" aria-label={L('Izbriši', 'Delete')} onClick={() => remove(entry)} />
                            </div>
                          </div>
                          {entry.weightKg || entry.waistCm || entry.bodyFatPct ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {entry.weightKg ? <Badge>{entry.weightKg} kg</Badge> : null}
                              {entry.waistCm ? <Badge>{L('Pas', 'Waist')} {entry.waistCm} cm</Badge> : null}
                              {entry.bodyFatPct ? <Badge>{entry.bodyFatPct} % {L('maščobe', 'fat')}</Badge> : null}
                            </div>
                          ) : null}
                          {entry.milestoneThen || entry.milestoneNow || entry.milestoneLearned ? (
                            <dl className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
                              {entry.milestoneThen ? <div><dt className="text-xs text-fg-3">{L('Takrat sem bil', 'Back then I was')}</dt><dd className="text-fg-2">{entry.milestoneThen}</dd></div> : null}
                              {entry.milestoneNow ? <div><dt className="text-xs text-fg-3">{L('Danes sem', 'Today I am')}</dt><dd>{entry.milestoneNow}</dd></div> : null}
                              {entry.milestoneLearned ? <div><dt className="text-xs text-fg-3">{L('Naučil sem se', 'I learned')}</dt><dd className="text-fg-2">{entry.milestoneLearned}</dd></div> : null}
                            </dl>
                          ) : null}
                          {entry.notes ? <p className="mt-2 text-sm text-fg-2">{entry.notes}</p> : null}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      )}

      {tab === 'weight' && (
        <div className="space-y-6">
          <dl className="card grid grid-cols-2 gap-px overflow-hidden bg-line sm:grid-cols-4">
            {[
              { k: L('Začetna', 'Starting'), v: `${startW} kg` },
              { k: L('Trenutna', 'Current'), v: `${currentW} kg` },
              { k: L('Ciljna', 'Goal'), v: `${goalW} kg` },
              { k: L('Do cilja', 'To goal'), v: `${Math.abs(goalW - currentW).toFixed(1)} kg` },
            ].map((s) => (
              <div key={s.k} className="bg-surface px-4 py-3.5">
                <dt className="text-xs font-medium text-fg-3">{s.k}</dt>
                <dd className="tabular mt-1 text-xl font-semibold">{s.v}</dd>
              </div>
            ))}
          </dl>
          <Card>
            <CardHeader
              title={L('Potek teže', 'Weight trend')}
              description={L('Črtkana črta je tvoj cilj. Novo meritev dodaš z vnosom napredka.', 'The dashed line is your goal. Add a measurement via a progress entry.')}
              action={<Button size="sm" variant="outline" icon="plus" onClick={() => openNew()}>{L('Meritev', 'Measurement')}</Button>}
            />
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-xs text-fg-2">
                <span>{L('Pot do cilja', 'Progress to goal')}</span>
                <span className="tabular">{Math.round(towardGoal)} %</span>
              </div>
              <ProgressBar value={towardGoal} tone="success" label={L('Pot do cilja', 'Progress to goal')} />
            </div>
            {weights.length >= 2 ? (
              <div className="mt-5">
                <WeightChart points={weights.map((w) => ({ date: w.date, v: w.weightKg! }))} goal={goalW} />
              </div>
            ) : (
              <EmptyState compact icon="scale" title={L('Za graf potrebuješ vsaj dve meritvi', 'Two measurements are needed for a chart')} className="mt-2" />
            )}
          </Card>
          {weights.length > 0 ? (
            <section className="space-y-2.5">
              <h2 className="text-sm font-semibold">{L('Zgodovina meritev', 'Measurement history')}</h2>
              <div className="card overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-fg-3">
                      <th scope="col" className="px-4 py-2.5 font-medium">{L('Datum', 'Date')}</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">{L('Teža', 'Weight')}</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">{L('Pas', 'Waist')}</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">{L('Maščoba', 'Body fat')}</th>
                    </tr>
                  </thead>
                  <tbody className="tabular divide-y divide-line">
                    {[...weights].reverse().slice(0, 12).map((w) => (
                      <tr key={w.id}>
                        <td className="px-4 py-2.5 text-fg-2">{fmtDate(w.date, lang)}</td>
                        <td className="px-4 py-2.5 text-right font-medium">{w.weightKg} kg</td>
                        <td className="px-4 py-2.5 text-right text-fg-2">{w.waistCm ? `${w.waistCm} cm` : '—'}</td>
                        <td className="px-4 py-2.5 text-right text-fg-2">{w.bodyFatPct ? `${w.bodyFatPct} %` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>
      )}

      {tab === 'milestones' && (
        <section className="space-y-3">
          <p className="text-sm text-fg-2">{L(`Odklenjenih ${unlocked} od ${ACHIEVEMENT_BADGES.length} mejnikov.`, `${unlocked} of ${ACHIEVEMENT_BADGES.length} milestones unlocked.`)}</p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {ACHIEVEMENT_BADGES.map((b) => {
              const at = state.unlockedAchievements[b.id];
              return (
                <li key={b.id} className={cx('card flex items-start gap-3 p-4', !at && 'bg-surface-2/40')}>
                  <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border', at ? 'border-accent/30 bg-accent-soft text-accent-text' : 'border-line bg-surface-2 text-fg-3')}>
                    <Icon name={at ? 'award' : 'lock'} size={17} />
                  </span>
                  <div className="min-w-0">
                    <p className={cx('text-sm font-medium', !at && 'text-fg-2')}>{lang === 'sl' ? b.titleSl : b.titleEn}</p>
                    <p className="mt-0.5 text-xs text-fg-2">{lang === 'sl' ? b.descriptionSl : b.descriptionEn}</p>
                    {at ? <p className="mt-1.5 text-xs text-success">{L('Odklenjeno', 'Unlocked')} {fmtDate(at.slice(0, 10), lang)}</p> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Dialog
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        dismissible={!saving}
        size="lg"
        title={form.id ? L('Uredi vnos', 'Edit entry') : L('Nov vnos napredka', 'New progress entry')}
        description={L('Fotografije ostanejo zasebne na tej napravi.', 'Photos stay private on this device.')}
        footer={
          <>
            <Button variant="outline" onClick={() => setEditorOpen(false)} disabled={saving}>{L('Prekliči', 'Cancel')}</Button>
            <Button variant="primary" type="submit" form="physique-form" loading={saving}>{L('Shrani', 'Save')}</Button>
          </>
        }
      >
        <form id="physique-form" onSubmit={submit} className="space-y-5" noValidate>
          {formError ? <p className="field-error mt-0" role="alert"><Icon name="circle-alert" size={13} />{formError}</p> : null}
          <Input label={L('Naslov', 'Title')} optionalLabel={L('neobvezno', 'optional')} value={form.title} onChange={(e) => set('title', e.target.value)} placeholder={L('npr. Začetek 2024', 'e.g. Start of 2024')} />
          <div className="grid grid-cols-2 gap-3">
            <Input type="date" label={L('Datum', 'Date')} required value={form.date} max={todayDateStr} onChange={(e) => set('date', e.target.value)} />
            <Select label={L('Kategorija', 'Category')} value={form.category} onChange={(e) => set('category', e.target.value as TransformationPhotoCategory)} options={PHOTO_CATEGORIES.map((c) => ({ value: c.id, label: lang === 'sl' ? c.sl : c.en }))} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input type="number" inputMode="decimal" step="0.1" min={0} label={L('Teža (kg)', 'Weight (kg)')} value={form.weightKg} onChange={(e) => set('weightKg', e.target.value)} />
            <Input type="number" inputMode="decimal" step="0.5" min={0} label={L('Pas (cm)', 'Waist (cm)')} value={form.waistCm} onChange={(e) => set('waistCm', e.target.value)} />
            <Input type="number" inputMode="decimal" step="0.1" min={0} max={99} label={L('Maščoba (%)', 'Body fat (%)')} value={form.bodyFatPct} onChange={(e) => set('bodyFatPct', e.target.value)} />
          </div>
          <div>
            <span className="field-label">{L('Fotografije', 'Photos')}</span>
            <div className="grid grid-cols-4 gap-2">
              {(['front', 'side', 'back', 'custom'] as Slot[]).map((slot, i) => {
                const uri = form[SLOT_KEY[slot]];
                return (
                  <div key={slot} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => pickImage(slot)}
                      className="relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-lg border border-dashed border-line-strong bg-surface-2/60 text-fg-3 transition-colors hover:border-fg-3 hover:text-fg-2"
                      aria-label={`${angleOptions[i].label}: ${uri ? L('zamenjaj sliko', 'replace image') : L('dodaj sliko', 'add image')}`}
                    >
                      {uploading === slot ? (
                        <Icon name="loader-circle" className="animate-spin" />
                      ) : uri ? (
                        <VaultImage uri={uri} alt="" className="absolute inset-0 h-full w-full object-cover" />
                      ) : (
                        <Icon name="image-plus" size={18} />
                      )}
                    </button>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-fg-2">{angleOptions[i].label}</span>
                      {uri ? (
                        <button type="button" onClick={() => set(SLOT_KEY[slot], undefined)} className="text-xs text-fg-3 hover:text-danger" aria-label={L(`Odstrani sliko ${angleOptions[i].label}`, `Remove ${angleOptions[i].label} photo`)}>
                          <Icon name="x" size={13} />
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <details className="group rounded-lg border border-line">
            <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-sm font-medium">
              {L('Refleksija mejnika', 'Milestone reflection')}
              <Icon name="chevron-down" size={16} className="text-fg-3 transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-4 border-t border-line p-3.5">
              <Input label={L('Takrat sem bil …', 'Back then I was…')} value={form.milestoneThen} onChange={(e) => set('milestoneThen', e.target.value)} />
              <Input label={L('Danes sem …', 'Today I am…')} value={form.milestoneNow} onChange={(e) => set('milestoneNow', e.target.value)} />
              <Input label={L('Naučil sem se …', 'I learned…')} value={form.milestoneLearned} onChange={(e) => set('milestoneLearned', e.target.value)} />
            </div>
          </details>
          <Textarea label={L('Opombe', 'Notes')} optionalLabel={L('neobvezno', 'optional')} rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
        </form>
      </Dialog>

      <Dialog open={Boolean(zoom)} onClose={() => setZoom(null)} title={L('Fotografija', 'Photo')} size="lg">
        {zoom ? <VaultImage uri={zoom} alt={L('Fotografija napredka', 'Progress photo')} className="mx-auto max-h-[75vh] w-auto rounded-lg object-contain" /> : null}
      </Dialog>
    </AppShell>
  );
}
