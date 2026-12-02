import React, { useRef, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { useVaultUrl } from '../../src/components/VaultImage';
import { PastSelfEntry } from '../../src/types';
import { deleteVaultMedia, saveMediaFileToVault } from '../../src/services/videoVaultService';
import { getLjubljanaDateString, parseDateStringUTCNoon } from '../../src/utils/dateUtils';
import { Badge, Button, Card, Dialog, EmptyState, Icon, Input, Skeleton, Textarea, slDays, useConfirm, useLang, useToast } from '../../src/ui';

const MAX_BYTES = 200 * 1024 * 1024;

function daysBetween(a: string, b: string) {
  return Math.round((parseDateStringUTCNoon(b).getTime() - parseDateStringUTCNoon(a).getTime()) / 86400000);
}

function MediaView({ entry }: { entry: { mediaUri: string; mediaType: 'video' | 'image'; title: string } }) {
  const { url, loading } = useVaultUrl(entry.mediaUri);
  const { L } = useLang();
  if (loading) return <Skeleton className="aspect-video w-full" />;
  if (!url)
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 bg-surface-2 text-sm text-fg-3">
        <Icon name="circle-alert" size={20} />
        {L('Posnetka ni mogoče naložiti iz te naprave.', 'Media cannot be loaded on this device.')}
      </div>
    );
  return entry.mediaType === 'video' ? (
    <video src={url} controls playsInline preload="metadata" className="max-h-[480px] w-full bg-black object-contain" />
  ) : (
    <img src={url} alt={entry.title} loading="lazy" className="max-h-[480px] w-full bg-surface-2 object-contain" />
  );
}

export default function PastSelfScreen() {
  const { state, savePastSelfEntry, deletePastSelfEntry } = useApp();
  const { lang, L } = useLang();
  const toast = useToast();
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const entries = state.pastSelfEntries || [];
  const today = getLjubljanaDateString();

  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<{ uri: string; type: 'video' | 'image'; name: string } | null>(null);
  const [title, setTitle] = useState('');
  const [recordedDate, setRecordedDate] = useState('');
  const [weightThen, setWeightThen] = useState('');
  const [note, setNote] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ media?: string; weight?: string }>({});

  const latestWeight = [...state.physiqueEntries].filter((p) => p.weightKg !== undefined).sort((a, b) => b.date.localeCompare(a.date))[0]?.weightKg;
  const currentWeight = latestWeight || state.settings.startingWeightKg;

  const discardPending = () => {
    if (pending) deleteVaultMedia(pending.uri).catch(() => undefined);
    setPending(null);
  };

  const resetForm = () => {
    setOpen(false);
    setTitle('');
    setRecordedDate('');
    setWeightThen('');
    setNote('');
    setErrors({});
  };

  const close = () => {
    discardPending();
    resetForm();
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    const type: 'video' | 'image' | null = file.type.startsWith('video') ? 'video' : file.type.startsWith('image') ? 'image' : null;
    if (!type) {
      toast.error(L('Podprti so samo video posnetki in slike.', 'Only videos and images are supported.'));
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error(L('Datoteka je večja od 200 MB.', 'The file is larger than 200 MB.'));
      return;
    }
    setUploading(true);
    try {
      const uri = await saveMediaFileToVault(file, 'past_self');
      discardPending();
      setPending({ uri, type, name: file.name });
      setErrors((e) => ({ ...e, media: undefined }));
      setOpen(true);
    } catch {
      toast.error(L('Datoteke ni bilo mogoče shraniti. Morda je zmanjkalo prostora v brskalniku.', 'Could not save the file. The browser may be out of storage.'));
    }
    setUploading(false);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = weightThen ? parseFloat(weightThen.replace(',', '.')) : undefined;
    const next: typeof errors = {};
    if (!pending) next.media = L('Najprej izberi posnetek ali sliko.', 'Choose a video or image first.');
    if (w !== undefined && !(w > 0)) next.weight = L('Teža mora biti pozitivno število.', 'Weight must be a positive number.');
    setErrors(next);
    if (Object.keys(next).length || !pending) return;
    setSaving(true);
    await savePastSelfEntry({
      title: title.trim() || L('Kako sem izgledal včasih', 'How I used to look'),
      recordedDate: recordedDate.trim() || today,
      mediaType: pending.type,
      mediaUri: pending.uri,
      weightThenKg: w,
      reflectionNote: note.trim(),
    });
    setSaving(false);
    setPending(null); // keep the media: it now belongs to the entry
    resetForm();
    toast.success(L('Shranjeno v osebni arhiv.', 'Saved to your private archive.'));
  };

  const remove = async (entry: PastSelfEntry) => {
    const ok = await confirm({
      title: L('Izbrišem ta posnetek?', 'Delete this media?'),
      description: L('Posnetek bo trajno odstranjen s te naprave.', 'The media will be permanently removed from this device.'),
      confirmLabel: L('Izbriši', 'Delete'),
      tone: 'danger',
    });
    if (!ok) return;
    await deleteVaultMedia(entry.mediaUri).catch(() => undefined);
    await deletePastSelfEntry(entry.id);
    toast.info(L('Posnetek je izbrisan.', 'Media deleted.'));
  };

  const addButton = (
    <Button variant="primary" icon="upload" loading={uploading} onClick={() => fileRef.current?.click()}>
      {L('Dodaj posnetek ali sliko', 'Add video or photo')}
    </Button>
  );

  return (
    <AppShell
      title={L('Kakšen sem bil včasih', 'Who I used to be')}
      description={L(
        'Ko ti pade motivacija, si poglej, kako dolgo pot imaš že za sabo. Vse ostane samo na tej napravi.',
        'When motivation drops, look at how far you have come. Everything stays on this device.'
      )}
      back="/modals/why-i-started"
      section={L('Zakaj sem začel', 'Why I started')}
      actions={entries.length ? addButton : null}
    >
      <input ref={fileRef} type="file" accept="video/*,image/*" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />

      <Card>
        <div className="flex items-start gap-3">
          <Icon name="footprints" size={18} className="mt-1 shrink-0 text-accent-text" />
          <p className="scripture text-lg text-fg">
            {L(
              'Vsak dan, ko vztrajaš, se poveča razdalja med tem, kar si bil, in človekom, ki postajaš.',
              'Every day you persevere widens the gap between who you were and who you are becoming.'
            )}
          </p>
        </div>
      </Card>

      {entries.length === 0 ? (
        <Card>
          <EmptyState
            icon="video"
            title={L('Še ni posnetkov iz preteklosti', 'No past media yet')}
            description={L('Naloži video ali fotografijo, kako si izgledal včasih. Shranjeno je zasebno v brskalniku te naprave.', 'Upload a video or photo of how you used to look. It is stored privately in this device’s browser.')}
            action={addButton}
          />
        </Card>
      ) : (
        <ul className="space-y-4">
          {entries.map((entry) => {
            const isDate = /^\d{4}-\d{2}-\d{2}$/.test(entry.recordedDate);
            const ago = isDate ? Math.max(0, daysBetween(entry.recordedDate, today)) : null;
            const diff = entry.weightThenKg && currentWeight ? +(currentWeight - entry.weightThenKg).toFixed(1) : null;
            return (
              <li key={entry.id} className="card overflow-hidden">
                <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge icon={entry.mediaType === 'video' ? 'video' : 'image'}>{entry.mediaType === 'video' ? L('Video', 'Video') : L('Slika', 'Photo')}</Badge>
                      <span className="tabular text-xs text-fg-3">{entry.recordedDate}</span>
                      {ago !== null ? (
                        <Badge tone="accent">{lang === 'en' ? `${ago} days behind you` : `${slDays(ago)} za tabo`}</Badge>
                      ) : null}
                    </div>
                    <h2 className="mt-2 text-base font-semibold text-fg">{entry.title}</h2>
                  </div>
                  <Button size="sm" variant="ghost" iconOnly icon="trash-2" aria-label={L('Izbriši', 'Delete')} onClick={() => remove(entry)} />
                </div>
                <div className="border-y border-line">
                  <MediaView entry={entry} />
                </div>
                {entry.weightThenKg || entry.reflectionNote ? (
                  <div className="space-y-4 p-4 sm:p-5">
                    {entry.weightThenKg ? (
                      <dl className="grid grid-cols-3 gap-4">
                        <div>
                          <dt className="text-xs text-fg-3">{L('Teža takrat', 'Weight then')}</dt>
                          <dd className="tabular mt-0.5 text-base font-semibold text-fg">{entry.weightThenKg} kg</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-fg-3">{L('Teža danes', 'Weight now')}</dt>
                          <dd className="tabular mt-0.5 text-base font-semibold text-fg">{currentWeight ? `${currentWeight} kg` : '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-fg-3">{L('Razlika', 'Difference')}</dt>
                          <dd className="tabular mt-0.5 text-base font-semibold text-accent-text">{diff !== null ? `${diff > 0 ? '+' : ''}${diff} kg` : '—'}</dd>
                        </div>
                      </dl>
                    ) : null}
                    {entry.reflectionNote ? <p className="scripture border-l-2 border-accent/40 pl-3 text-base text-fg-2">{entry.reflectionNote}</p> : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog
        open={open}
        onClose={close}
        dismissible={!saving}
        title={L('Shrani v osebni arhiv', 'Save to private archive')}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={close} disabled={saving}>
              {L('Prekliči', 'Cancel')}
            </Button>
            <Button variant="primary" type="submit" form="past-form" loading={saving}>
              {L('Shrani', 'Save')}
            </Button>
          </>
        }
      >
        <form id="past-form" onSubmit={save} noValidate className="space-y-4">
          {pending ? (
            <div className="overflow-hidden rounded-lg border border-line">
              <MediaView entry={{ mediaUri: pending.uri, mediaType: pending.type, title: pending.name }} />
              <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-2">
                <span className="truncate text-xs text-fg-2">{pending.name}</span>
                <Button size="sm" variant="ghost" icon="refresh-cw" loading={uploading} onClick={() => fileRef.current?.click()}>
                  {L('Zamenjaj', 'Replace')}
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="outline" icon="upload" block onClick={() => fileRef.current?.click()}>
              {L('Izberi video ali sliko', 'Choose a video or image')}
            </Button>
          )}
          {errors.media ? <p className="field-error" role="alert">{errors.media}</p> : null}
          <Input label={L('Naslov', 'Title')} placeholder={L('npr. Pred začetkom preobrazbe', 'e.g. Before my transformation')} value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={L('Kdaj je nastalo', 'When it was taken')} hint={L('Datum (LLLL-MM-DD) ali opis, npr. »poletje 2022«', 'Date (YYYY-MM-DD) or a label, e.g. “summer 2022”')} placeholder={today} value={recordedDate} onChange={(e) => setRecordedDate(e.target.value)} />
            <Input type="number" inputMode="decimal" step="0.1" label={L('Teža takrat (kg)', 'Weight then (kg)')} optionalLabel={L('neobvezno', 'optional')} value={weightThen} error={errors.weight} onChange={(e) => setWeightThen(e.target.value)} />
          </div>
          <Textarea
            label={L('Sporočilo sebi', 'A note to yourself')}
            optionalLabel={L('neobvezno', 'optional')}
            rows={3}
            placeholder={L('Kako si se takrat počutil in zakaj se ne vračaš nazaj …', 'How you felt then and why you are not going back …')}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </form>
      </Dialog>
    </AppShell>
  );
}
