import React, { useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { clearPinCode, exportCompleteBackup, importBackupFromFile, savePinCode } from '../../src/services/securityService';
import { Button, Card, CardHeader, Input, ListGroup, ListRow, Segmented, useConfirm, useLang, useToast } from '../../src/ui';

function isValidTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export default function SettingsScreen() {
  const { state, updateSettings, replaceFullState, lockApp } = useApp();
  const { lang, L } = useLang();
  const toast = useToast();
  const confirm = useConfirm();
  const s = state.settings;

  const [profileName, setProfileName] = useState(s.profileName || '');
  const [timezone, setTimezone] = useState(s.timezone || 'Europe/Ljubljana');
  const [startWeight, setStartWeight] = useState(String(s.startingWeightKg));
  const [goalWeight, setGoalWeight] = useState(String(s.goalWeightKg));
  const [errors, setErrors] = useState<{ tz?: string; weight?: string; pin?: string }>({});
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [busy, setBusy] = useState<'pin' | 'export' | 'import' | null>(null);

  const generalDirty =
    profileName !== (s.profileName || '') ||
    timezone !== (s.timezone || 'Europe/Ljubljana') ||
    startWeight !== String(s.startingWeightKg) ||
    goalWeight !== String(s.goalWeightKg);

  const saveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!isValidTimeZone(timezone.trim())) next.tz = L('Neznan časovni pas. Primer: Europe/Ljubljana', 'Unknown time zone. Example: Europe/Ljubljana');
    const sw = parseFloat(startWeight.replace(',', '.'));
    const gw = parseFloat(goalWeight.replace(',', '.'));
    if (!(sw > 0) || !(gw > 0)) next.weight = L('Teža mora biti pozitivno število.', 'Weight must be a positive number.');
    setErrors(next);
    if (Object.keys(next).length) return;
    setSavingGeneral(true);
    await updateSettings({
      profileName: profileName.trim() || s.profileName,
      timezone: timezone.trim(),
      startingWeightKg: sw,
      goalWeightKg: gw,
    });
    setSavingGeneral(false);
    toast.success(L('Nastavitve so shranjene.', 'Settings saved.'));
  };

  const enablePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,8}$/.test(newPin)) {
      setErrors((x) => ({ ...x, pin: L('PIN mora imeti 4 do 8 števk.', 'PIN must be 4 to 8 digits.') }));
      return;
    }
    setBusy('pin');
    await savePinCode(newPin);
    await updateSettings({ pinLockEnabled: true });
    setBusy(null);
    setNewPin('');
    toast.success(s.pinLockEnabled ? L('PIN je spremenjen.', 'PIN changed.') : L('Zaklepanje s PIN-om je vklopljeno.', 'PIN lock enabled.'));
  };

  const disablePin = async () => {
    const ok = await confirm({
      title: L('Izklopim zaklepanje?', 'Turn off app lock?'),
      description: L('Aplikacija se bo odprla brez PIN-a.', 'The app will open without a PIN.'),
      confirmLabel: L('Izklopi', 'Turn off'),
      tone: 'danger',
    });
    if (!ok) return;
    await clearPinCode();
    await updateSettings({ pinLockEnabled: false });
    toast.info(L('Zaklepanje s PIN-om je izklopljeno.', 'PIN lock turned off.'));
  };

  const doExport = async () => {
    setBusy('export');
    const res = await exportCompleteBackup(state);
    setBusy(null);
    if (res.success) toast.success(L('Varnostna kopija je prenesena.', 'Backup downloaded.'));
    else toast.error(L('Izvoz ni uspel.', 'Export failed.'));
  };

  const doImport = async () => {
    const ok = await confirm({
      title: L('Obnovim iz varnostne kopije?', 'Restore from backup?'),
      description: L(
        'Vsi trenutni podatki v aplikaciji bodo zamenjani s podatki iz datoteke. Priporočamo, da najprej izvoziš trenutno stanje.',
        'All current data will be replaced with the file contents. We recommend exporting your current data first.'
      ),
      confirmLabel: L('Izberi datoteko', 'Choose file'),
      tone: 'danger',
    });
    if (!ok) return;
    setBusy('import');
    const imported = await importBackupFromFile();
    setBusy(null);
    if (!imported) {
      toast.error(L('Datoteka ni veljavna varnostna kopija LBODI ali je bil uvoz preklican.', 'Not a valid LBODI backup, or the import was cancelled.'));
      return;
    }
    await replaceFullState(imported);
    toast.success(L('Podatki so obnovljeni.', 'Data restored.'));
  };

  return (
    <AppShell title={L('Nastavitve', 'Settings')} back section={L('Več', 'More')}>
      <Card>
        <CardHeader title={L('Jezik', 'Language')} />
        <div className="mt-4 space-y-5">
          <div>
            <span className="field-label">{L('Jezik', 'Language')}</span>
            <Segmented
              label={L('Jezik', 'Language')}
              value={lang}
              onChange={(v) => updateSettings({ language: v })}
              options={[
                { value: 'sl', label: 'Slovenščina' },
                { value: 'en', label: 'English' },
              ]}
            />
          </div>
        </div>
      </Card>

      <Card>
        <form onSubmit={saveGeneral} noValidate>
          <CardHeader title={L('Profil', 'Profile')} />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Input label={L('Ime', 'Name')} value={profileName} onChange={(e) => setProfileName(e.target.value)} autoComplete="name" />
            <Input
              label={L('Časovni pas', 'Time zone')}
              value={timezone}
              error={errors.tz}
              hint={L('Določa, kdaj se začne nov dan.', 'Determines when a new day starts.')}
              onChange={(e) => setTimezone(e.target.value)}
            />
            <Input type="number" inputMode="decimal" step="0.1" label={L('Začetna teža (kg)', 'Starting weight (kg)')} value={startWeight} error={errors.weight} onChange={(e) => setStartWeight(e.target.value)} />
            <Input type="number" inputMode="decimal" step="0.1" label={L('Ciljna teža (kg)', 'Goal weight (kg)')} value={goalWeight} onChange={(e) => setGoalWeight(e.target.value)} />
          </div>
          <div className="mt-4 flex justify-end">
            <Button type="submit" variant="primary" disabled={!generalDirty} loading={savingGeneral}>
              {L('Shrani', 'Save')}
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <CardHeader
          title={L('Zaklepanje aplikacije', 'App lock')}
          icon="lock"
          description={L(
            'PIN skrije tvoje zasebne zapise pred drugimi, ki uporabljajo to napravo. Shranjen je kot zgoščena vrednost.',
            'A PIN hides your private entries from others using this device. It is stored as a salted hash.'
          )}
        />
        <form onSubmit={enablePin} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start" noValidate>
          <Input
            className="flex-1"
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            maxLength={8}
            label={s.pinLockEnabled ? L('Nov PIN', 'New PIN') : L('PIN (4–8 števk)', 'PIN (4–8 digits)')}
            value={newPin}
            error={errors.pin}
            onChange={(e) => {
              setNewPin(e.target.value.replace(/\D/g, ''));
              setErrors((x) => ({ ...x, pin: undefined }));
            }}
          />
          <Button type="submit" variant="primary" className="sm:mt-[26px]" loading={busy === 'pin'}>
            {s.pinLockEnabled ? L('Spremeni PIN', 'Change PIN') : L('Vklopi zaklepanje', 'Enable lock')}
          </Button>
        </form>
        {s.pinLockEnabled ? (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
            <Button variant="outline" icon="lock" onClick={lockApp}>
              {L('Zakleni zdaj', 'Lock now')}
            </Button>
            <Button variant="danger-ghost" onClick={disablePin}>
              {L('Izklopi zaklepanje', 'Turn off lock')}
            </Button>
          </div>
        ) : null}
      </Card>

      <Card>
        <CardHeader
          title={L('Podatki in varnostna kopija', 'Data & backup')}
          icon="database"
          description={L('Vsi podatki so shranjeni samo na tej napravi. Redno izvozi varnostno kopijo.', 'All data lives only on this device. Export a backup regularly.')}
        />
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="outline" icon="download" onClick={doExport} loading={busy === 'export'}>
            {L('Izvozi (JSON)', 'Export (JSON)')}
          </Button>
          <Button variant="outline" icon="upload" onClick={doImport} loading={busy === 'import'}>
            {L('Obnovi iz kopije', 'Restore from backup')}
          </Button>
        </div>
      </Card>

      <ListGroup>
        <ListRow href="/modals/notifications" icon="bell" title={L('Obvestila in opomniki', 'Notifications & reminders')} />
        <ListRow href="/modals/ai-assistant" icon="sparkles" title={L('LBODI AI in zasebnost', 'LBODI AI & privacy')} />
      </ListGroup>
    </AppShell>
  );
}
