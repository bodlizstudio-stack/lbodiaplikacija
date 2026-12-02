import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { VaultImage } from '../../src/components/VaultImage';
import { deleteVaultMedia, saveMediaFileToVault } from '../../src/services/videoVaultService';
import { getLjubljanaDateString } from '../../src/utils/dateUtils';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Dialog,
  EmptyState,
  Icon,
  Input,
  Segmented,
  cx,
  useConfirm,
  useGo,
  useLang,
  useToast,
} from '../../src/ui';

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_FILES = 20;

/** One photo on the timeline, from the archive (uploaded here) or from progress check-ins. */
interface Photo {
  key: string;
  uri: string;
  /** YYYY-MM-DD, YYYY-MM, YYYY or '' when unknown. */
  date: string;
  year: number | null;
  title: string;
  weightKg?: number;
  source: 'archive' | 'progress';
  entryId: string;
  angle?: 'frontPhotoUri' | 'sidePhotoUri' | 'backPhotoUri' | 'customPhotoUri';
}

interface PendingPhoto {
  uri: string;
  name: string;
  date: string;
  weight: string;
}

/** Normalises an archive date label to a sortable value and year. */
function parseWhen(raw: string): { date: string; year: number | null } {
  const v = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return { date: v, year: Number(v.slice(0, 4)) };
  if (/^\d{4}-\d{2}$/.test(v)) return { date: v, year: Number(v.slice(0, 4)) };
  const m = v.match(/(19|20)\d{2}/);
  if (m) return { date: m[0], year: Number(m[0]) };
  return { date: '', year: null };
}

function toParts(d: string) {
  const [y, m = 1, day = 1] = d.split('-').map(Number);
  return { y, m, day };
}

/** Whole months between two partial dates (a <= b). */
function monthsBetween(a: string, b: string) {
  const pa = toParts(a);
  const pb = toParts(b);
  let months = (pb.y - pa.y) * 12 + (pb.m - pa.m);
  if (pb.day < pa.day) months -= 1;
  return Math.max(0, months);
}

function slPlural(n: number, one: string, two: string, few: string, many: string) {
  const r = n % 100;
  if (r === 1) return one;
  if (r === 2) return two;
  if (r === 3 || r === 4) return few;
  return many;
}

function formatGap(a: string, b: string, lang: 'sl' | 'en') {
  const total = monthsBetween(a, b);
  const y = Math.floor(total / 12);
  const m = total % 12;
  if (lang === 'en') {
    const parts = [y ? `${y} year${y === 1 ? '' : 's'}` : '', m ? `${m} month${m === 1 ? '' : 's'}` : ''].filter(Boolean);
    return parts.length ? parts.join(' and ') : 'less than a month';
  }
  const parts = [
    y ? `${y} ${slPlural(y, 'leto', 'leti', 'leta', 'let')}` : '',
    m ? `${m} ${slPlural(m, 'mesec', 'meseca', 'mesece', 'mesecev')}` : '',
  ].filter(Boolean);
  return parts.length ? parts.join(' in ') : 'manj kot mesec';
}

function fmtWhen(d: string, lang: 'sl' | 'en') {
  if (!d) return lang === 'en' ? 'No date' : 'Brez datuma';
  const loc = lang === 'sl' ? 'sl-SI' : 'en-GB';
  const { y, m, day } = toParts(d);
  if (/^\d{4}$/.test(d)) return String(y);
  const dt = new Date(Date.UTC(y, m - 1, day, 12));
  if (/^\d{4}-\d{2}$/.test(d)) return new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(dt);
  return new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(dt);
}

function fileDate(file: File) {
  const t = file.lastModified;
  if (!t) return '';
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/* --------------------------- Before/after slider --------------------------- */

function CompareSlider({ before, after, beforeLabel, afterLabel, ariaLabel }: { before: Photo; after: Photo; beforeLabel: string; afterLabel: string; ariaLabel: string }) {
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const setFromX = (clientX: number) => {
    const el = box.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)));
  };

  return (
    <div
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pos)}
      data-no-swipe=""
      className="relative mx-auto aspect-[3/4] max-h-[70vh] w-full touch-none select-none overflow-hidden rounded-xl bg-surface-2 outline-none focus-visible:ring-2 focus-visible:ring-accent"
      onPointerDown={(e) => {
        dragging.current = true;
        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
        setFromX(e.clientX);
      }}
      onPointerMove={(e) => dragging.current && setFromX(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - 5));
        else if (e.key === 'ArrowRight') setPos((p) => Math.min(100, p + 5));
        else if (e.key === 'Home') setPos(0);
        else if (e.key === 'End') setPos(100);
        else return;
        e.preventDefault();
      }}
    >
      <VaultImage uri={after.uri} alt={afterLabel} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
      <div className="pointer-events-none absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <VaultImage uri={before.uri} alt={beforeLabel} className="h-full w-full object-cover" />
      </div>
      <span className="pointer-events-none absolute left-3 top-3 rounded-md bg-black/60 px-2 py-1 text-xs font-medium text-white backdrop-blur">{beforeLabel}</span>
      <span className="pointer-events-none absolute right-3 top-3 rounded-md bg-accent px-2 py-1 text-xs font-medium text-accent-fg">{afterLabel}</span>
      <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_12px_rgb(0_0_0/0.6)]" style={{ left: `${pos}%` }}>
        <span className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-black/50 text-white backdrop-blur">
          <Icon name="chevron-left" size={14} />
          <Icon name="chevron-right" size={14} />
        </span>
      </div>
    </div>
  );
}

function Thumb({ p, onClick, selected, lang, progressLabel, selecting }: { p: Photo; onClick: () => void; selected?: boolean; lang: 'sl' | 'en'; progressLabel: string; selecting?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'group relative block aspect-[3/4] w-full overflow-hidden rounded-lg border bg-surface-2 text-left transition-transform duration-base hover:-translate-y-0.5',
        selected ? 'border-accent ring-2 ring-accent/60' : 'border-line'
      )}
      aria-label={`${fmtWhen(p.date, lang)}${p.weightKg ? `, ${p.weightKg} kg` : ''}`}
      aria-pressed={selecting ? !!selected : undefined}
    >
      <VaultImage uri={p.uri} alt="" className="h-full w-full object-cover transition-transform duration-slow group-hover:scale-105" />
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pb-1.5 pt-6 text-[11px] font-medium text-white">
        {fmtWhen(p.date, lang)}
        {p.weightKg ? <span className="text-white/70"> · {p.weightKg} kg</span> : null}
      </span>
      {selecting ? (
        <span
          aria-hidden="true"
          className={cx(
            'absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2',
            selected ? 'border-accent bg-accent text-accent-fg' : 'border-white/80 bg-black/40'
          )}
        >
          {selected ? <Icon name="check" size={14} strokeWidth={3} /> : null}
        </span>
      ) : null}
      {p.source === 'progress' ? (
        <span className="absolute right-1.5 top-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[10px] text-white">{progressLabel}</span>
      ) : null}
    </button>
  );
}

/* --------------------------------- Screen --------------------------------- */

export default function ThroughYearsScreen() {
  const { state, savePastSelfEntry, deletePastSelfEntry, savePhysiqueEntry } = useApp();
  const { lang, L } = useLang();
  const go = useGo();
  const toast = useToast();
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const today = getLjubljanaDateString();

  /* ------------------------------ All photos ------------------------------ */
  const photos = useMemo<Photo[]>(() => {
    const list: Photo[] = [];
    (state.pastSelfEntries || []).forEach((e) => {
      if (e.mediaType !== 'image' || !e.mediaUri) return;
      const w = parseWhen(e.recordedDate);
      list.push({ key: `a:${e.id}`, uri: e.mediaUri, date: w.date, year: w.year, title: e.title, weightKg: e.weightThenKg, source: 'archive', entryId: e.id });
    });
    (state.physiqueEntries || []).forEach((e) => {
      (['frontPhotoUri', 'sidePhotoUri', 'backPhotoUri', 'customPhotoUri'] as const).forEach((k) => {
        const uri = e[k];
        if (!uri) return;
        list.push({ key: `p:${e.id}:${k}`, uri, date: e.date, year: Number(e.date.slice(0, 4)) || null, title: e.title || '', weightKg: e.weightKg, source: 'progress', entryId: e.id, angle: k });
      });
    });
    // Oldest first; undated photos last.
    return list.sort((a, b) => (a.date && b.date ? a.date.localeCompare(b.date) : a.date ? -1 : b.date ? 1 : 0));
  }, [state.pastSelfEntries, state.physiqueEntries]);

  const dated = photos.filter((p) => p.date);
  const byYear = useMemo(() => {
    const map = new Map<string, Photo[]>();
    photos.forEach((p) => {
      const k = p.year ? String(p.year) : '—';
      map.set(k, [...(map.get(k) || []), p]);
    });
    // Newest year on top for browsing.
    return Array.from(map.entries()).sort(([a], [b]) => (a === '—' ? 1 : b === '—' ? -1 : Number(b) - Number(a)));
  }, [photos]);

  const yearsSpan = dated.length > 1 ? (dated[dated.length - 1].year || 0) - (dated[0].year || 0) : 0;

  /* -------------------------------- Compare -------------------------------- */
  const [beforeKey, setBeforeKey] = useState<string | null>(null);
  const [afterKey, setAfterKey] = useState<string | null>(null);
  const [mode, setMode] = useState<'slider' | 'side'>('slider');
  const [picking, setPicking] = useState<'before' | 'after' | null>(null);

  const find = (k: string | null) => (k ? photos.find((p) => p.key === k) : undefined);
  const before = find(beforeKey) || dated[0] || photos[0];
  const after = find(afterKey) || dated[dated.length - 1] || photos[photos.length - 1];
  const canCompare = photos.length > 1 && before && after && before.key !== after.key;

  const [first, second] = canCompare && before.date && after.date && before.date > after.date ? [after, before] : [before, after];
  const gap = canCompare && first.date && second.date ? formatGap(first.date, second.date, lang) : null;
  const weightDiff = canCompare && first.weightKg && second.weightKg ? +(second.weightKg - first.weightKg).toFixed(1) : null;

  const swap = () => {
    if (!before || !after) return;
    setBeforeKey(after.key);
    setAfterKey(before.key);
  };

  /* --------------------------------- Upload -------------------------------- */
  const [pending, setPending] = useState<PendingPhoto[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<number, string>>({});

  const discardPending = useCallback(() => {
    pending.forEach((p) => deleteVaultMedia(p.uri).catch(() => undefined));
    setPending([]);
    setErrors({});
  }, [pending]);

  const onFiles = async (fileList: FileList | null) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const images = files.filter((f) => f.type.startsWith('image'));
    const tooBig = images.filter((f) => f.size > MAX_IMAGE_BYTES);
    const ok = images.filter((f) => f.size <= MAX_IMAGE_BYTES).slice(0, MAX_FILES - pending.length);
    if (images.length < files.length) toast.error(L('Nekatere datoteke niso slike in so bile izpuščene.', 'Some files were not images and were skipped.'));
    if (tooBig.length) toast.error(L(`${tooBig.length} slik je večjih od 25 MB.`, `${tooBig.length} image(s) are larger than 25 MB.`));
    if (!ok.length) return;
    setUploading(true);
    const added: PendingPhoto[] = [];
    try {
      for (const f of ok) {
        const uri = await saveMediaFileToVault(f, 'years');
        added.push({ uri, name: f.name, date: fileDate(f), weight: '' });
      }
    } catch {
      toast.error(L('Slik ni bilo mogoče shraniti. Morda je zmanjkalo prostora v brskalniku.', 'Could not save the images. The browser may be out of storage.'));
    }
    setUploading(false);
    if (added.length) setPending((p) => [...p, ...added]);
  };

  const updatePending = (i: number, patch: Partial<PendingPhoto>) => {
    setPending((list) => list.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));
    setErrors((e) => ({ ...e, [i]: '' }));
  };

  const removePending = (i: number) => {
    const p = pending[i];
    if (p) deleteVaultMedia(p.uri).catch(() => undefined);
    setPending((list) => list.filter((_, idx) => idx !== i));
    setErrors({});
  };

  const savePending = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<number, string> = {};
    pending.forEach((p, i) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) next[i] = L('Izberi datum, ko je slika nastala.', 'Pick the date the photo was taken.');
      else if (p.date > today) next[i] = L('Datum ne more biti v prihodnosti.', 'The date cannot be in the future.');
      else if (p.weight && !(parseFloat(p.weight.replace(',', '.')) > 0)) next[i] = L('Teža mora biti pozitivno število.', 'Weight must be a positive number.');
    });
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      for (const p of pending) {
        await savePastSelfEntry({
          id: `past_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          title: L('Skozi leta', 'Through the years'),
          recordedDate: p.date,
          mediaType: 'image',
          mediaUri: p.uri,
          weightThenKg: p.weight ? parseFloat(p.weight.replace(',', '.')) : undefined,
          reflectionNote: '',
        });
      }
      toast.success(L(`Dodanih slik: ${pending.length}`, `Photos added: ${pending.length}`));
      setPending([]);
    } catch {
      toast.error(L('Shranjevanje ni uspelo. Poskusi znova.', 'Saving failed. Please try again.'));
    }
    setSaving(false);
  };

  /* -------------------------------- Viewer -------------------------------- */
  const [viewKey, setViewKey] = useState<string | null>(null);
  const viewing = find(viewKey);

  /** Deletes photos: archive entries are removed, progress check-ins only lose the photo (weight etc. stay). */
  const deletePhotos = async (list: Photo[]) => {
    if (!list.length) return false;
    const many = list.length > 1;
    const ok = await confirm({
      title: many ? L(`Izbrišem ${list.length} slik?`, `Delete ${list.length} photos?`) : L('Izbrišem to sliko?', 'Delete this photo?'),
      description: L(
        'Slike bodo trajno odstranjene s te naprave. Pri vnosih iz Napredka ostanejo teža in zapiski.',
        'The photos will be permanently removed from this device. Progress entries keep their weight and notes.'
      ),
      confirmLabel: L('Izbriši', 'Delete'),
      tone: 'danger',
    });
    if (!ok) return false;
    const physiquePatches = new Map<string, Record<string, undefined>>();
    for (const p of list) {
      if (p.uri.startsWith('idb://')) await deleteVaultMedia(p.uri).catch(() => undefined);
      if (p.source === 'archive') await deletePastSelfEntry(p.entryId);
      else if (p.angle) physiquePatches.set(p.entryId, { ...(physiquePatches.get(p.entryId) || {}), [p.angle]: undefined });
    }
    for (const [id, patch] of physiquePatches) {
      const entry = state.physiqueEntries.find((e) => e.id === id);
      if (entry) await savePhysiqueEntry({ ...entry, ...patch });
    }
    const keys = new Set(list.map((p) => p.key));
    if (beforeKey && keys.has(beforeKey)) setBeforeKey(null);
    if (afterKey && keys.has(afterKey)) setAfterKey(null);
    setViewKey(null);
    toast.info(many ? L(`Izbrisanih slik: ${list.length}`, `Photos deleted: ${list.length}`) : L('Slika je izbrisana.', 'Photo deleted.'));
    return true;
  };

  /* ------------------------------ Bulk select ------------------------------ */
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const toggleSelect = (k: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
  };
  const deleteSelected = async () => {
    const done = await deletePhotos(photos.filter((p) => selected.has(p.key)));
    if (done) stopSelecting();
  };

  const addButton = (
    <Button variant="primary" icon="image-plus" loading={uploading} onClick={() => fileRef.current?.click()}>
      {L('Dodaj slike', 'Add photos')}
    </Button>
  );

  return (
    <AppShell
      title={L('Skozi leta', 'Through the years')}
      description={L(
        'Naloži slike, kako si izgledal skozi leta, in jih primerjaj med seboj. Vse ostane samo na tej napravi.',
        'Upload photos of how you looked over the years and compare them. Everything stays on this device.'
      )}
      section={L('Napredek', 'Progress')}
      back
      actions={photos.length ? addButton : null}
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          onFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {photos.length === 0 ? (
        <Card>
          <EmptyState
            icon="image-plus"
            title={L('Še ni slik', 'No photos yet')}
            description={L(
              'Dodaj stare in nove fotografije. Izbereš lahko več slik naenkrat, nato vsaki določiš datum.',
              'Add old and new photos. You can pick several at once and set a date for each.'
            )}
            action={addButton}
          />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-line bg-line">
            {[
              { k: L('Slik', 'Photos'), v: String(photos.length) },
              { k: L('Let zajetih', 'Years covered'), v: dated.length > 1 ? String(yearsSpan + 1) : dated.length ? '1' : '—' },
              { k: L('Prva slika', 'First photo'), v: dated[0] ? String(dated[0].year) : '—' },
            ].map((s) => (
              <div key={s.k} className="bg-surface/80 p-4 backdrop-blur">
                <p className="text-xs text-fg-3">{s.k}</p>
                <p className="tabular mt-1 text-xl font-semibold text-fg">{s.v}</p>
              </div>
            ))}
          </div>

          {canCompare ? (
            <Card>
              <CardHeader
                title={L('Primerjava', 'Compare')}
                icon="history"
                description={gap ? L(`Razlika: ${gap}`, `Gap: ${gap}`) : undefined}
                action={
                  <Segmented
                    label={L('Način primerjave', 'Compare mode')}
                    value={mode}
                    onChange={setMode}
                    options={[
                      { value: 'slider', label: L('Drsnik', 'Slider') },
                      { value: 'side', label: L('Ob strani', 'Side by side') },
                    ]}
                  />
                }
              />

              <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                {([
                  ['before', before, L('Prej', 'Before')],
                  ['after', after, L('Potem', 'After')],
                ] as const).map(([slot, p, label], i) => (
                  <React.Fragment key={slot}>
                    {i === 1 ? (
                      <Button variant="ghost" iconOnly icon="shuffle" aria-label={L('Zamenjaj prej in potem', 'Swap before and after')} onClick={swap} className="mb-0.5" />
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setPicking(slot)}
                      className="flex min-w-0 items-center gap-2 rounded-lg border border-line bg-surface-2/70 p-1.5 text-left transition-colors hover:border-accent/50"
                    >
                      <VaultImage uri={p.uri} alt="" className="h-11 w-9 shrink-0 rounded object-cover" />
                      <span className="min-w-0">
                        <span className="block text-[11px] font-medium uppercase tracking-wide text-fg-3">{label}</span>
                        <span className="block truncate text-sm font-medium text-fg">{fmtWhen(p.date, lang)}</span>
                      </span>
                      <Icon name="chevron-down" size={14} className="ml-auto shrink-0 text-fg-3" />
                    </button>
                  </React.Fragment>
                ))}
              </div>

              <div className="mt-4">
                {mode === 'slider' ? (
                  <CompareSlider
                    before={before}
                    after={after}
                    beforeLabel={fmtWhen(before.date, lang)}
                    afterLabel={fmtWhen(after.date, lang)}
                    ariaLabel={L('Povleci za primerjavo slik', 'Drag to compare photos')}
                  />
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {[before, after].map((p, i) => (
                      <figure key={p.key} className="space-y-1.5">
                        <VaultImage uri={p.uri} alt={fmtWhen(p.date, lang)} className="aspect-[3/4] w-full rounded-xl object-cover" />
                        <figcaption className="text-xs text-fg-2">
                          <span className={i ? 'font-medium text-accent-text' : ''}>{fmtWhen(p.date, lang)}</span>
                          {p.weightKg ? ` · ${p.weightKg} kg` : ''}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                )}
              </div>

              {gap || weightDiff !== null ? (
                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4">
                  <div>
                    <dt className="text-xs text-fg-3">{L('Časovna razlika', 'Time between')}</dt>
                    <dd className="mt-0.5 text-base font-semibold text-fg">{gap || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-fg-3">{L('Razlika v teži', 'Weight change')}</dt>
                    <dd className="tabular mt-0.5 text-base font-semibold text-accent-text">
                      {weightDiff !== null ? `${weightDiff > 0 ? '+' : ''}${weightDiff} kg` : '—'}
                    </dd>
                  </div>
                </dl>
              ) : null}
            </Card>
          ) : (
            <Card>
              <p className="text-sm text-fg-2">{L('Dodaj vsaj še eno sliko, da ju lahko primerjaš.', 'Add at least one more photo to compare.')}</p>
            </Card>
          )}

          <div className={cx('flex flex-wrap items-center justify-between gap-2', selecting && 'sticky top-16 z-10 rounded-xl border border-line bg-surface/90 p-2 backdrop-blur')} data-no-reveal="">
            {selecting ? (
              <>
                <span className="px-1 text-sm font-medium text-fg">{L(`Izbrano: ${selected.size}`, `Selected: ${selected.size}`)}</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setSelected(selected.size === photos.length ? new Set() : new Set(photos.map((p) => p.key)))}>
                    {selected.size === photos.length ? L('Počisti', 'Clear') : L('Izberi vse', 'Select all')}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={stopSelecting}>
                    {L('Prekliči', 'Cancel')}
                  </Button>
                  <Button size="sm" variant="danger" icon="trash-2" disabled={selected.size === 0} onClick={deleteSelected}>
                    {L('Izbriši', 'Delete')}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-section">{L('Vse slike', 'All photos')}</h2>
                <Button size="sm" variant="outline" icon="check" onClick={() => setSelecting(true)}>
                  {L('Izberi za brisanje', 'Select to delete')}
                </Button>
              </>
            )}
          </div>

          {byYear.map(([year, list]) => (
            <section key={year} className="space-y-3">
              <div className="flex items-baseline gap-3">
                <h2 className="tabular text-2xl font-semibold tracking-tight text-fg">{year === '—' ? L('Brez datuma', 'Undated') : year}</h2>
                <span className="text-xs text-fg-3">{lang === 'en' ? `${list.length} photo${list.length === 1 ? '' : 's'}` : `${list.length} ${slPlural(list.length, 'slika', 'sliki', 'slike', 'slik')}`}</span>
                <span className="h-px flex-1 bg-gradient-to-r from-accent/40 to-transparent" />
              </div>
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                {list.map((p) => (
                  <li key={p.key}>
                    <Thumb
                      p={p}
                      lang={lang}
                      progressLabel={L('Napredek', 'Progress')}
                      selecting={selecting}
                      selected={selecting && selected.has(p.key)}
                      onClick={() => (selecting ? toggleSelect(p.key) : setViewKey(p.key))}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <Card>
            <div className="flex items-start gap-3">
              <Icon name="info" size={16} className="mt-0.5 shrink-0 text-fg-3" />
              <p className="text-sm text-fg-2">
                {L(
                  'Tu so tudi fotografije iz zavihka Napredek. Če jih izbrišeš tukaj, teža in zapiski v Napredku ostanejo.',
                  'Photos from the Progress tab also appear here. Deleting them here keeps the weight and notes in Progress.'
                )}{' '}
                <button type="button" className="font-medium text-accent-text underline-offset-2 hover:underline" onClick={() => go('/progress')}>
                  {L('Odpri Napredek', 'Open Progress')}
                </button>
              </p>
            </div>
          </Card>
        </>
      )}

      {/* Upload review: set a date for each photo */}
      <Dialog
        open={pending.length > 0}
        onClose={discardPending}
        dismissible={!saving}
        size="lg"
        title={L('Kdaj so nastale te slike?', 'When were these photos taken?')}
        description={L('Datum je predlagan iz datoteke. Popravi ga, če ni pravi.', 'The date is suggested from the file. Correct it if needed.')}
        footer={
          <>
            <Button variant="ghost" onClick={discardPending} disabled={saving}>
              {L('Prekliči', 'Cancel')}
            </Button>
            <Button variant="outline" icon="plus" onClick={() => fileRef.current?.click()} loading={uploading} disabled={saving || pending.length >= MAX_FILES}>
              {L('Še slik', 'More')}
            </Button>
            <Button variant="primary" type="submit" form="years-form" loading={saving}>
              {L(`Shrani (${pending.length})`, `Save (${pending.length})`)}
            </Button>
          </>
        }
      >
        <form id="years-form" onSubmit={savePending} noValidate className="space-y-3">
          {pending.map((p, i) => (
            <div key={p.uri} className="flex gap-3 rounded-lg border border-line bg-surface-2/50 p-2.5">
              <VaultImage uri={p.uri} alt={p.name} className="h-28 w-20 shrink-0 rounded-md object-cover" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs text-fg-3">{p.name}</span>
                  <Button size="sm" variant="ghost" iconOnly icon="x" aria-label={L('Odstrani sliko', 'Remove photo')} onClick={() => removePending(i)} />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input type="date" label={L('Datum', 'Date')} max={today} value={p.date} onChange={(e) => updatePending(i, { date: e.target.value })} />
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    label={L('Teža (kg)', 'Weight (kg)')}
                    optionalLabel={L('neobvezno', 'optional')}
                    value={p.weight}
                    onChange={(e) => updatePending(i, { weight: e.target.value })}
                  />
                </div>
                {errors[i] ? (
                  <p className="field-error" role="alert">
                    {errors[i]}
                  </p>
                ) : null}
              </div>
            </div>
          ))}
        </form>
      </Dialog>

      {/* Pick a photo for the comparison */}
      <Dialog
        open={picking !== null}
        onClose={() => setPicking(null)}
        size="lg"
        title={picking === 'before' ? L('Izberi sliko »prej«', 'Choose the “before” photo') : L('Izberi sliko »potem«', 'Choose the “after” photo')}
      >
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((p) => (
            <li key={p.key}>
              <Thumb
                lang={lang}
                progressLabel={L('Napredek', 'Progress')}
                p={p}
                selected={(picking === 'before' ? before : after)?.key === p.key}
                onClick={() => {
                  if (picking === 'before') setBeforeKey(p.key);
                  else setAfterKey(p.key);
                  setPicking(null);
                }}
              />
            </li>
          ))}
        </ul>
      </Dialog>

      {/* Photo viewer */}
      <Dialog open={!!viewing} onClose={() => setViewKey(null)} size="lg" title={viewing ? fmtWhen(viewing.date, lang) : ''}>
        {viewing ? (
          <div className="space-y-4">
            <VaultImage uri={viewing.uri} alt={fmtWhen(viewing.date, lang)} className="max-h-[65vh] w-full rounded-lg object-contain" />
            <div className="flex flex-wrap items-center gap-2">
              {viewing.weightKg ? <Badge icon="scale">{viewing.weightKg} kg</Badge> : null}
              <Badge tone={viewing.source === 'progress' ? 'info' : 'neutral'}>
                {viewing.source === 'progress' ? L('Iz napredka', 'From progress') : L('Arhiv', 'Archive')}
              </Badge>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setBeforeKey(viewing.key);
                  setViewKey(null);
                  if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                {L('Primerjaj kot »prej«', 'Compare as “before”')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setAfterKey(viewing.key);
                  setViewKey(null);
                  if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                {L('Primerjaj kot »potem«', 'Compare as “after”')}
              </Button>
              <Button size="sm" variant="ghost" icon="trash-2" className="ml-auto text-danger" onClick={() => deletePhotos([viewing])}>
                {L('Izbriši', 'Delete')}
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </AppShell>
  );
}
