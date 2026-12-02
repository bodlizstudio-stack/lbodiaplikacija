import React, { useEffect, useState } from 'react';
import { useApp } from '../store/AppContext';
import { authenticateWithBiometrics, verifyPinCode } from '../services/securityService';
import { Button, Checkbox, Icon, Input, Switch, Textarea, cx, useLang } from '../ui';

/**
 * Gate in front of the app:
 *  1. Lock screen when PIN / biometrics are enabled.
 *  2. First-run onboarding until `onboardingCompleted`.
 */
export const PinLockAndOnboardingGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { state, isLocked } = useApp();
  if (isLocked) return <LockScreen />;
  if (!state.settings.onboardingCompleted) return <Onboarding />;
  return <>{children}</>;
};

function GateFrame({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="relative z-[1] flex min-h-screen w-full items-center justify-center bg-canvas px-4 py-10 text-fg">
      <div className={cx('w-full animate-rise-in', wide ? 'max-w-lg' : 'max-w-sm')}>{children}</div>
    </div>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <img src="/logo.jpg" alt="" width={36} height={36} className="h-9 w-9 rounded-xl object-cover ring-1 ring-line" />
      <span className="text-lg font-semibold tracking-tight">LBODI</span>
      <Icon name="cross" size={14} strokeWidth={2} className="text-accent-text" />
    </div>
  );
}

/* --------------------------------- Lock ---------------------------------- */

function LockScreen() {
  const { state, unlockApp } = useApp();
  const { L } = useLang();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const bio = state.settings.biometricEnabled;

  useEffect(() => {
    if (!bio) return;
    authenticateWithBiometrics().then((ok) => ok && unlockApp());
  }, [bio, unlockApp]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) {
      setError(L('Vnesi PIN kodo.', 'Enter your PIN.'));
      return;
    }
    setBusy(true);
    const ok = await verifyPinCode(pin.trim());
    setBusy(false);
    if (ok) {
      setPin('');
      unlockApp();
    } else {
      setError(L('Napačna PIN koda. Poskusi znova.', 'Incorrect PIN. Try again.'));
      setPin('');
    }
  };

  return (
    <GateFrame>
      <form onSubmit={submit} className="card p-6 sm:p-7" noValidate>
        <Brand />
        <div className="mt-6">
          <h1 className="text-xl font-semibold">{L('Aplikacija je zaklenjena', 'App is locked')}</h1>
          <p className="mt-1 text-sm text-fg-2">{L('Vnesi svojo PIN kodo za nadaljevanje.', 'Enter your PIN to continue.')}</p>
        </div>
        <Input
          className="mt-5"
          label="PIN"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          maxLength={8}
          autoFocus
          value={pin}
          error={error}
          onChange={(e) => {
            setPin(e.target.value.replace(/\D/g, ''));
            setError('');
          }}
        />
        <Button type="submit" variant="primary" block className="mt-4" icon="lock-open" loading={busy}>
          {L('Odkleni', 'Unlock')}
        </Button>
        {bio ? (
          <Button
            variant="ghost"
            block
            className="mt-2"
            icon="fingerprint"
            onClick={async () => {
              const ok = await authenticateWithBiometrics();
              if (ok) unlockApp();
              else setError(L('Biometrija ni na voljo. Uporabi PIN.', 'Biometrics unavailable. Use your PIN.'));
            }}
          >
            {L('Odkleni z biometrijo', 'Unlock with biometrics')}
          </Button>
        ) : null}
      </form>
    </GateFrame>
  );
}

/* ------------------------------- Onboarding ------------------------------- */

const TOTAL_STEPS = 6;

function Onboarding() {
  const { state, updateSettings, completeOnboarding, togglePauseHabit } = useApp();
  const { lang, L } = useLang();
  const [step, setStep] = useState(1);
  const [finishing, setFinishing] = useState(false);

  const [whyText, setWhyText] = useState(state.whyIStarted.disciplineReasons);
  const [morningTime, setMorningTime] = useState(state.settings.manifestationMorningTime);
  const [afternoonTime, setAfternoonTime] = useState(state.settings.manifestationAfternoonTime);
  const [eveningTime, setEveningTime] = useState(state.settings.manifestationEveningTime);
  const [activeStart, setActiveStart] = useState(state.settings.activeHoursStart);
  const [activeEnd, setActiveEnd] = useState(state.settings.activeHoursEnd);
  const [hardcore, setHardcore] = useState(state.settings.hardcoreMode);
  const [nofapDaysAgo, setNofapDaysAgo] = useState('0');
  const [nofapCustom, setNofapCustom] = useState(state.nofapState.startTimestamp.slice(0, 16));
  const [startWeight, setStartWeight] = useState(String(state.settings.startingWeightKg || 82));
  const [goalWeight, setGoalWeight] = useState(String(state.settings.goalWeightKg || 86));

  const finish = async () => {
    setFinishing(true);
    await updateSettings({
      manifestationMorningTime: morningTime,
      manifestationAfternoonTime: afternoonTime,
      manifestationEveningTime: eveningTime,
      activeHoursStart: activeStart,
      activeHoursEnd: activeEnd,
      hardcoreMode: hardcore,
    });

    let nofapIso = state.nofapState.startTimestamp;
    const days = parseFloat(nofapDaysAgo);
    if (!isNaN(days) && days > 0) {
      nofapIso = new Date(Date.now() - days * 86400000).toISOString();
    } else if (nofapCustom.trim()) {
      const parsed = new Date(nofapCustom.trim());
      if (!isNaN(parsed.getTime())) nofapIso = parsed.toISOString();
    }

    await completeOnboarding({
      reasons: whyText,
      startingWeightKg: parseFloat(startWeight) || 82,
      goalWeightKg: parseFloat(goalWeight) || 86,
      nofapStartIso: nofapIso,
    });
  };

  const steps: Record<number, { title: string; description: string; body: React.ReactNode }> = {
    1: {
      title: L('Dobrodošel v LBODI', 'Welcome to LBODI'),
      description: L(
        'Tvoj osebni prostor za vero, disciplino, hvaležnost, navade in telesno preobrazbo. Vse ostane zasebno na tvoji napravi.',
        'Your personal space for faith, discipline, gratitude, habits and physical transformation. Everything stays private on your device.'
      ),
      body: (
        <div>
          <span className="field-label">{L('Jezik', 'Language')}</span>
          <div role="radiogroup" className="grid grid-cols-2 gap-2">
            {(['sl', 'en'] as const).map((code) => (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={lang === code}
                onClick={() => updateSettings({ language: code })}
                className="chip h-11 text-sm"
              >
                {code === 'sl' ? 'Slovenščina' : 'English'}
              </button>
            ))}
          </div>
        </div>
      ),
    },
    2: {
      title: L('Zakaj si tukaj?', 'Why are you here?'),
      description: L(
        'Zapiši svoje osebne razloge. Prikazali se bodo, ko bo motivacija popustila.',
        'Write your personal reasons. They will remind you when motivation fades.'
      ),
      body: (
        <Textarea
          label={L('Moji razlogi', 'My reasons')}
          rows={6}
          value={whyText}
          onChange={(e) => setWhyText(e.target.value)}
          placeholder={L('Zakaj si začel in kdo postajaš …', 'Why you started and who you are becoming…')}
        />
      ),
    },
    3: {
      title: L('Tvoje navade', 'Your habits'),
      description: L(
        'Pripravili smo osnovne dnevne navade. Odkljukaj tiste, ki jih želiš spremljati — vse lahko kasneje urediš.',
        'Core daily habits are ready. Keep the ones you want to track — you can edit everything later.'
      ),
      body: (
        <div className="divide-y divide-line rounded-lg border border-line">
          {state.habits.slice(0, 8).map((h) => (
            <Checkbox
              key={h.id}
              className="px-3.5 py-3"
              checked={!h.isPaused}
              onChange={() => togglePauseHabit(h.id)}
              label={h.title.includes(' / ') ? h.title.split(' / ')[lang === 'en' ? 1 : 0] : h.title}
            />
          ))}
        </div>
      ),
    },
    4: {
      title: L('Dnevni ritem', 'Daily rhythm'),
      description: L(
        'Kdaj želiš opomnike za jutranjo, popoldansko in večerno refleksijo ter kdaj si aktiven.',
        'When you want reflection reminders and your active hours.'
      ),
      body: (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Input type="time" label={L('Jutro', 'Morning')} value={morningTime} onChange={(e) => setMorningTime(e.target.value)} />
            <Input type="time" label={L('Popoldne', 'Afternoon')} value={afternoonTime} onChange={(e) => setAfternoonTime(e.target.value)} />
            <Input type="time" label={L('Večer', 'Evening')} value={eveningTime} onChange={(e) => setEveningTime(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input type="time" label={L('Aktiven od', 'Active from')} value={activeStart} onChange={(e) => setActiveStart(e.target.value)} />
            <Input type="time" label={L('Aktiven do', 'Active until')} value={activeEnd} onChange={(e) => setActiveEnd(e.target.value)} />
          </div>
          <Switch
            checked={hardcore}
            onChange={setHardcore}
            label={L('Strogi opomniki', 'Strict reminders')}
            description={L(
              'Če prejšnji dan ne opraviš vseh navad, te zjutraj neposredno opomni.',
              'If you miss habits, you get a direct reminder the next morning.'
            )}
          />
        </div>
      ),
    },
    5: {
      title: L('Števec discipline', 'Discipline counter'),
      description: L(
        'Kdaj se je začel tvoj trenutni niz čistosti? Vnesi število dni ali točen datum.',
        'When did your current purity streak start? Enter days or an exact date.'
      ),
      body: (
        <div className="space-y-4">
          <Input
            type="number"
            min={0}
            inputMode="numeric"
            label={L('Število dni', 'Number of days')}
            hint={L('0 pomeni, da števec ostane, kot je, ali uporabi datum spodaj.', '0 keeps the counter or uses the date below.')}
            value={nofapDaysAgo}
            onChange={(e) => setNofapDaysAgo(e.target.value)}
          />
          <Input
            type="datetime-local"
            label={L('Ali točen začetek', 'Or exact start')}
            value={nofapCustom}
            onChange={(e) => setNofapCustom(e.target.value)}
          />
        </div>
      ),
    },
    6: {
      title: L('Telesni cilji', 'Body targets'),
      description: L('Začetna in ciljna teža za spremljanje napredka.', 'Starting and goal weight for tracking progress.'),
      body: (
        <div className="grid grid-cols-2 gap-3">
          <Input
            type="number"
            inputMode="decimal"
            step="0.1"
            label={L('Začetna teža (kg)', 'Starting weight (kg)')}
            value={startWeight}
            onChange={(e) => setStartWeight(e.target.value)}
          />
          <Input
            type="number"
            inputMode="decimal"
            step="0.1"
            label={L('Ciljna teža (kg)', 'Goal weight (kg)')}
            value={goalWeight}
            onChange={(e) => setGoalWeight(e.target.value)}
          />
        </div>
      ),
    },
  };

  const current = steps[step];
  const isLast = step === TOTAL_STEPS;

  return (
    <GateFrame wide>
      <div className="mb-5 flex items-center justify-between">
        <Brand />
        <Button variant="ghost" size="sm" onClick={finish} disabled={finishing}>
          {L('Preskoči', 'Skip')}
        </Button>
      </div>

      <div className="card overflow-hidden">
        <div className="flex gap-1 px-6 pt-5" aria-hidden="true">
          {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
            <span
              key={i}
              className={cx('h-1 flex-1 rounded-full transition-colors duration-base', i < step ? 'bg-accent' : 'bg-surface-3')}
            />
          ))}
        </div>
        <div key={step} className="animate-fade-in px-6 pb-6 pt-5">
          <p className="text-xs font-medium text-fg-3">
            {L(`Korak ${step} od ${TOTAL_STEPS}`, `Step ${step} of ${TOTAL_STEPS}`)}
          </p>
          <h1 className="mt-1 text-xl font-semibold">{current.title}</h1>
          <p className="mt-1.5 text-sm text-fg-2">{current.description}</p>
          <div className="mt-5">{current.body}</div>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-line bg-surface-2/50 px-6 py-3.5">
          <Button variant="ghost" icon="arrow-left" onClick={() => setStep((s) => s - 1)} disabled={step === 1}>
            {L('Nazaj', 'Back')}
          </Button>
          <Button
            variant="primary"
            iconRight={isLast ? undefined : 'arrow-right'}
            loading={finishing}
            onClick={() => (isLast ? finish() : setStep((s) => s + 1))}
          >
            {isLast ? L('Začni', 'Get started') : L('Naprej', 'Continue')}
          </Button>
        </div>
      </div>
    </GateFrame>
  );
}
