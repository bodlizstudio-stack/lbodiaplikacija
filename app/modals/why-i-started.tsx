import React, { useRef, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { VaultImage } from '../../src/components/VaultImage';
import { AUTHENTIC_BIBLE_VERSES } from '../../src/data/seedData';
import { deleteVaultMedia, saveMediaFileToVault } from '../../src/services/videoVaultService';
import { Button, Card, CardHeader, EmptyState, Icon, IconName, Input, ListGroup, ListRow, NavLink, Textarea, useConfirm, useLang, useToast } from '../../src/ui';

type WhyKey = 'mission' | 'disciplineReasons' | 'personBecoming' | 'longTermGoals' | 'financialGoals' | 'idealPhysique' | 'personalValues';
const MAX_BYTES = 15 * 1024 * 1024;

export default function WhyIStartedScreen() {
  const { state, updateWhyIStarted } = useApp();
  const { L } = useLang();
  const toast = useToast();
  const confirm = useConfirm();
  const why = state.whyIStarted;
  const fileRef = useRef<HTMLInputElement>(null);

  const FIELDS: { key: WhyKey; icon: IconName; label: string }[] = [
    { key: 'mission', icon: 'compass', label: L('Moje življenjsko poslanstvo', 'My life mission') },
    { key: 'disciplineReasons', icon: 'zap', label: L('Največji razlogi za disciplino', 'My biggest reasons for discipline') },
    { key: 'personBecoming', icon: 'user', label: L('Kakšen moški postajam', 'The man I am becoming') },
    { key: 'longTermGoals', icon: 'mountain', label: L('Dolgoročni cilji', 'Long-term goals') },
    { key: 'financialGoals', icon: 'briefcase', label: L('Finančni cilji', 'Financial goals') },
    { key: 'idealPhysique', icon: 'dumbbell', label: L('Idealna telesna pripravljenost', 'Ideal physique') },
    { key: 'personalValues', icon: 'shield', label: L('Osebne vrednote', 'Personal values') },
  ];

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<WhyKey, string>>(() => pick(why));
  const [saving, setSaving] = useState(false);
  const [newQuote, setNewQuote] = useState('');
  const [uploading, setUploading] = useState(false);

  function pick(w: typeof why): Record<WhyKey, string> {
    return {
      mission: w.mission,
      disciplineReasons: w.disciplineReasons,
      personBecoming: w.personBecoming,
      longTermGoals: w.longTermGoals,
      financialGoals: w.financialGoals,
      idealPhysique: w.idealPhysique,
      personalValues: w.personalValues,
    };
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await updateWhyIStarted(Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim()])) as Record<WhyKey, string>);
    setSaving(false);
    setEditing(false);
    toast.success(L('Tvoj zakaj je shranjen.', 'Your why has been saved.'));
  };

  const addPhotos = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    const ok = list.filter((f) => f.size <= MAX_BYTES);
    if (ok.length < list.length) toast.error(L('Nekatere slike so večje od 15 MB in niso dodane.', 'Some images exceed 15 MB and were skipped.'));
    if (!ok.length) return;
    setUploading(true);
    try {
      const uris: string[] = [];
      for (const f of ok) uris.push(await saveMediaFileToVault(f, 'why'));
      await updateWhyIStarted({ motivationPhotoUris: [...(why.motivationPhotoUris || []), ...uris] });
      toast.success(L('Fotografije so dodane.', 'Photos added.'));
    } catch {
      toast.error(L('Fotografij ni bilo mogoče shraniti.', 'Could not save the photos.'));
    }
    setUploading(false);
  };

  const removePhoto = async (uri: string) => {
    const ok = await confirm({ title: L('Odstranim fotografijo?', 'Remove photo?'), confirmLabel: L('Odstrani', 'Remove'), tone: 'danger' });
    if (!ok) return;
    await updateWhyIStarted({ motivationPhotoUris: (why.motivationPhotoUris || []).filter((u) => u !== uri) });
    if (uri.startsWith('idb://')) deleteVaultMedia(uri).catch(() => undefined);
  };

  const removeQuote = async (idx: number) => {
    const ok = await confirm({ title: L('Odstranim citat?', 'Remove quote?'), confirmLabel: L('Odstrani', 'Remove'), tone: 'danger' });
    if (ok) await updateWhyIStarted({ personalQuotes: why.personalQuotes.filter((_, i) => i !== idx) });
  };

  const favoriteVerses = AUTHENTIC_BIBLE_VERSES.filter((v) => state.favoriteVerseIds.includes(v.id));

  return (
    <AppShell
      title={L('Zakaj sem začel', 'Why I started')}
      description={L('Ne pozabi, zakaj si tukaj in zakaj si začel.', 'Don’t forget what you are here for and why you started.')}
      back
      section={L('Več', 'More')}
      actions={
        editing ? null : (
          <Button
            variant="outline"
            icon="pencil"
            onClick={() => {
              setDraft(pick(why));
              setEditing(true);
            }}
          >
            {L('Uredi', 'Edit')}
          </Button>
        )
      }
    >
      <ListGroup>
        <ListRow
          href="/modals/past-self"
          icon="video"
          tone="accent"
          title={L('Poglej, kakšen si bil včasih', 'See who you used to be')}
          subtitle={L('Posnetki in fotografije iz preteklosti', 'Videos and photos from your past')}
        />
      </ListGroup>

      {editing ? (
        <Card>
          <form onSubmit={save} className="space-y-4" noValidate>
            <CardHeader title={L('Uredi svoj zakaj', 'Edit your why')} />
            <div className="grid gap-4 md:grid-cols-2">
              {FIELDS.map((f) => (
                <Textarea key={f.key} label={f.label} rows={4} value={draft[f.key]} onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))} />
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEditing(false)}>
                {L('Prekliči', 'Cancel')}
              </Button>
              <Button type="submit" variant="primary" loading={saving}>
                {L('Shrani', 'Save')}
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {FIELDS.map((f, i) => (
            <Card key={f.key} className={i === 0 ? 'md:col-span-2' : undefined}>
              <div className="flex items-center gap-2 text-fg-2">
                <Icon name={f.icon} size={15} />
                <h2 className="text-xs font-medium uppercase tracking-wide">{f.label}</h2>
              </div>
              {why[f.key] ? (
                <p className={i === 0 ? 'scripture mt-2 text-lg text-fg' : 'mt-2 whitespace-pre-line text-sm leading-relaxed text-fg'}>{why[f.key]}</p>
              ) : (
                <p className="mt-2 text-sm text-fg-3">{L('Še ni zapisano.', 'Not written yet.')}</p>
              )}
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader title={L('Osebni citati', 'Personal quotes')} icon="quote" />
        {why.personalQuotes.length ? (
          <ul className="mt-4 space-y-2">
            {why.personalQuotes.map((q, idx) => (
              <li key={idx} className="group flex items-start gap-3 border-l-2 border-accent/40 pl-3">
                <p className="scripture flex-1 text-base text-fg">{q}</p>
                <Button size="sm" variant="ghost" iconOnly icon="x" aria-label={L('Odstrani citat', 'Remove quote')} onClick={() => removeQuote(idx)} />
              </li>
            ))}
          </ul>
        ) : null}
        <form
          className="mt-4 flex items-start gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newQuote.trim()) return;
            await updateWhyIStarted({ personalQuotes: [...why.personalQuotes, newQuote.trim()] });
            setNewQuote('');
          }}
        >
          <Input className="flex-1" aria-label={L('Nov citat', 'New quote')} placeholder={L('Dodaj citat, ki te drži pokonci', 'Add a quote that keeps you going')} value={newQuote} onChange={(e) => setNewQuote(e.target.value)} />
          <Button type="submit" variant="outline" icon="plus" disabled={!newQuote.trim()}>
            {L('Dodaj', 'Add')}
          </Button>
        </form>
      </Card>

      <Card>
        <CardHeader
          title={L('Galerija motivacije', 'Motivation gallery')}
          icon="image"
          description={L('Slike ciljev in življenja, ki ga gradiš. Ostanejo samo na tej napravi.', 'Images of your goals and the life you are building. They stay on this device.')}
          action={
            <Button size="sm" variant="outline" icon="image-plus" loading={uploading} onClick={() => fileRef.current?.click()}>
              {L('Dodaj', 'Add')}
            </Button>
          }
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            addPhotos(e.target.files);
            e.target.value = '';
          }}
        />
        {why.motivationPhotoUris && why.motivationPhotoUris.length > 0 ? (
          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {why.motivationPhotoUris.map((uri, idx) => (
              <li key={uri + idx} className="group relative overflow-hidden rounded-lg border border-line">
                <VaultImage uri={uri} alt={L(`Motivacijska slika ${idx + 1}`, `Motivation image ${idx + 1}`)} className="aspect-[4/3] w-full object-cover" />
                <button
                  type="button"
                  onClick={() => removePhoto(uri)}
                  aria-label={L('Odstrani fotografijo', 'Remove photo')}
                  className="btn btn-sm btn-icon btn-secondary absolute right-1.5 top-1.5 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                >
                  <Icon name="trash-2" size={14} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState compact icon="image" title={L('Še ni slik', 'No images yet')} />
        )}
      </Card>

      <Card>
        <CardHeader title={L('Sidrne vrstice', 'Anchor verses')} icon="book-marked" description={L('Vrstice, ki si jih shranil.', 'Verses you have saved.')} />
        {favoriteVerses.length ? (
          <ul className="mt-4 space-y-4">
            {favoriteVerses.map((v) => (
              <li key={v.id}>
                <p className="scripture text-base text-fg">{L(v.textSl, v.textEn)}</p>
                <p className="mt-1 text-sm font-medium text-accent-text">{L(v.referenceSl, v.referenceEn)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState compact icon="bookmark" title={L('Ni shranjenih vrstic', 'No saved verses')} action={<NavLink href="/modals/bible" className="btn btn-sm btn-outline">{L('Odpri Sveto pismo', 'Open Scripture')}</NavLink>} />
        )}
      </Card>
    </AppShell>
  );
}
