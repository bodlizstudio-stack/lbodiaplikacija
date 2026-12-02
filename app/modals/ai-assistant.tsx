import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../src/store/AppContext';
import { AppShell } from '../../src/components/AppShell';
import { DEFAULT_AI_PRIVACY } from '../../src/data/faithData';
import { buildAuthorizedAIContext } from '../../src/services/aiPrivacyService';
import { AIMessage, AIPrivacySettings } from '../../src/types';
import { Badge, Button, Dialog, EmptyState, Icon, Notice, Switch, cx, useConfirm, useLang, useToast } from '../../src/ui';

const PROMPTS: [string, string][] = [
  ['Pomagaj mi načrtovati današnji dan.', 'Help me plan my day.'],
  ['Kako lahko postanem bolj discipliniran?', 'How can I become more disciplined?'],
  ['Pomagaj mi razumeti današnji svetopisemski odlomek.', 'Help me understand today’s Bible passage.'],
  ['Napiši kratko molitev.', 'Write a short prayer.'],
  ['Analiziraj moje navade zadnjega tedna.', 'Analyse my habits from the last week.'],
  ['Spomni me, zakaj sem začel.', 'Remind me why I started.'],
];

export default function LBODIAIAssistantScreen() {
  const { state, createAIConversation, appendAIMessages, deleteAIConversation, clearAllAIConversations, updateAIPrivacy } = useApp();
  const { lang, L } = useLang();
  const toast = useToast();
  const confirm = useConfirm();
  const conversations = state.aiConversations || [];
  const privacy = state.settings.aiPrivacy || DEFAULT_AI_PRIVACY;
  const userName = (state.settings.profileName || '').split(' ')[0] || L('Ti', 'You');

  const [activeId, setActiveId] = useState<string>(conversations[0]?.id || '');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const active = useMemo(() => conversations.find((c) => c.id === activeId) || conversations[0] || null, [conversations, activeId]);
  const messages = active?.messages || [];
  const sharedCount = useMemo(() => buildAuthorizedAIContext(state, privacy).sharedCategories.length, [state, privacy]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  /** Ask the server for a reply to the given history (user message already stored). */
  const requestReply = async (convId: string, history: { role: string; content: string }[]) => {
    setSending(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history, authorizedContext: buildAuthorizedAIContext(state, privacy), language: lang }),
      });
      const data = await res.json().catch(() => ({ ok: false, code: 'INVALID_RESPONSE' }));
      if (!res.ok || !data.ok) {
        setError({
          code: data.code,
          message:
            data.code === 'AI_NOT_CONFIGURED'
              ? L('LBODI AI na strežniku še ni nastavljen.', 'LBODI AI is not configured on the server yet.')
              : data.code === 'RATE_LIMITED'
              ? L('Preveč zahtev. Počakaj trenutek in poskusi znova.', 'Too many requests. Wait a moment and try again.')
              : L('LBODI AI trenutno ni dosegljiv.', 'LBODI AI is unavailable right now.'),
        });
      } else {
        await appendAIMessages(convId, [
          { id: `m_a_${Date.now()}`, role: 'assistant', content: data.reply, createdAt: new Date().toISOString(), model: data.model },
        ]);
      }
    } catch {
      setError({ code: 'NETWORK_ERROR', message: L('Ni povezave s strežnikom. Preveri internetno povezavo.', 'Could not reach the server. Check your connection.') });
    } finally {
      setSending(false);
    }
  };

  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || sending) return;
    let convId = active?.id;
    if (!convId) {
      convId = await createAIConversation(text.slice(0, 42));
      setActiveId(convId);
    }
    const userMsg: AIMessage = { id: `m_u_${Date.now()}`, role: 'user', content: text, createdAt: new Date().toISOString() };
    setInput('');
    await appendAIMessages(convId, [userMsg]);
    await requestReply(convId, [...messages, userMsg].map((m) => ({ role: m.role, content: m.content })));
  };

  // Retry without duplicating the user's last message.
  const retry = () => {
    if (!active || !messages.length) return;
    const lastUserIdx = messages.map((m) => m.role).lastIndexOf('user');
    if (lastUserIdx < 0) return;
    requestReply(active.id, messages.slice(0, lastUserIdx + 1).map((m) => ({ role: m.role, content: m.content })));
  };

  const newChat = async () => {
    const id = await createAIConversation(L('Nov pogovor', 'New conversation'));
    setActiveId(id);
    setListOpen(false);
    setError(null);
    inputRef.current?.focus();
  };

  const copy = (m: AIMessage) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(m.content).then(
        () => toast.success(L('Kopirano.', 'Copied.')),
        () => toast.error(L('Kopiranje ni uspelo.', 'Copy failed.'))
      );
    }
  };

  const toggles: { key: keyof AIPrivacySettings; label: string; sensitive?: boolean }[] = [
    { key: 'allowHabits', label: L('Navade in opravljeni dnevi', 'Habits and completed days') },
    { key: 'allowGoals', label: L('Osebni cilji', 'Personal goals') },
    { key: 'allowVision', label: L('Življenjska vizija', 'Life vision') },
    { key: 'allowWorkouts', label: L('Vadbe', 'Workouts') },
    { key: 'allowSleep', label: L('Spanec in počutje', 'Sleep and wellbeing') },
    { key: 'allowJournal', label: L('Osebni dnevnik', 'Personal journal'), sensitive: true },
    { key: 'allowPrayers', label: L('Molitve', 'Prayers'), sensitive: true },
    { key: 'allowDisciplineTracker', label: L('Števec discipline', 'Discipline counter'), sensitive: true },
  ];

  return (
    <AppShell
      title="LBODI AI"
      description={L('Premišljen spremljevalec za vero, disciplino in rast.', 'A thoughtful companion for faith, discipline and growth.')}
      back
      section={L('Več', 'More')}
      actions={
        <>
          <Button variant="outline" icon="history" onClick={() => setListOpen(true)}>
            <span className="hidden sm:inline">{L('Pogovori', 'Conversations')}</span>
            <span className="tabular text-fg-3">{conversations.length}</span>
          </Button>
          <Button variant="primary" icon="plus" onClick={newChat}>
            {L('Nov', 'New')}
          </Button>
        </>
      }
    >
      <button
        type="button"
        onClick={() => setPrivacyOpen(true)}
        className="card flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-fast hover:bg-surface-2/70"
      >
        <Icon name="shield-check" size={18} className="shrink-0 text-success" />
        <span className="min-w-0 flex-1 text-sm">
          <span className="font-medium text-fg">{L('Zasebnost konteksta', 'Context privacy')}</span>
          <span className="block text-fg-2">
            {L(`AI vidi ${sharedCount} izrecno dovoljenih kategorij podatkov.`, `AI sees ${sharedCount} explicitly allowed data categories.`)}
          </span>
        </span>
        <Icon name="chevron-right" size={16} className="text-fg-3" />
      </button>

      {error ? (
        <Notice
          tone="warning"
          title={error.message}
          action={
            error.code !== 'AI_NOT_CONFIGURED' ? (
              <Button size="sm" variant="outline" icon="refresh-cw" onClick={retry}>
                {L('Poskusi znova', 'Retry')}
              </Button>
            ) : null
          }
        >
          {error.code === 'AI_NOT_CONFIGURED'
            ? L(
                'Skrbnik mora v okolju strežnika (Vercel → Environment Variables) nastaviti ključ GEMINI_API_KEY. Ključ nikoli ni v aplikaciji.',
                'An admin must set GEMINI_API_KEY in the server environment (Vercel → Environment Variables). The key is never in the app.'
              )
            : null}
        </Notice>
      ) : null}

      <section aria-label={L('Pogovor', 'Conversation')} aria-live="polite" className="min-h-[40vh]">
        {messages.length === 0 ? (
          <div className="card px-4 py-8 sm:px-6">
            <p className="scripture text-center text-2xl text-fg">{L('O čem želiš danes razmišljati?', 'What would you like to reflect on today?')}</p>
            <p className="mx-auto mt-2 max-w-md text-center text-sm text-fg-2">
              {L(
                'LBODI AI loči med svetopisemskimi navedki in lastnimi nasveti ter si nikoli ne izmišlja tvojih podatkov.',
                'LBODI AI separates Scripture quotes from its own advice and never invents your data.'
              )}
            </p>
            <div className="mx-auto mt-6 grid max-w-2xl gap-2 sm:grid-cols-2">
              {[...PROMPTS, ['Pripravi moj tedenski pregled iz dovoljenih podatkov.', 'Prepare my weekly review from allowed data.'] as [string, string]].map(([sl, en]) => (
                <button key={sl} type="button" onClick={() => send(L(sl, en))} className="rounded-lg border border-line bg-surface px-3.5 py-2.5 text-left text-sm text-fg transition-colors duration-fast hover:border-line-strong hover:bg-surface-2">
                  {L(sl, en)}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ol className="space-y-4">
            {messages.map((m) => {
              const mine = m.role === 'user';
              return (
                <li key={m.id} className={cx('flex', mine ? 'justify-end' : 'justify-start')}>
                  <div className={cx('group max-w-[88%] sm:max-w-[78%]', mine && 'text-right')}>
                    <div className={cx('mb-1 flex items-center gap-2 text-xs text-fg-3', mine && 'justify-end')}>
                      <span className="font-medium text-fg-2">{mine ? userName : 'LBODI AI'}</span>
                      <button
                        type="button"
                        onClick={() => copy(m)}
                        className="rounded px-1 opacity-100 transition-opacity hover:text-fg focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                        aria-label={L('Kopiraj sporočilo', 'Copy message')}
                      >
                        <Icon name="copy" size={13} />
                      </button>
                    </div>
                    <div
                      className={cx(
                        'whitespace-pre-wrap rounded-xl px-4 py-3 text-left text-[15px] leading-relaxed',
                        mine ? 'bg-accent text-accent-fg' : 'border border-line bg-surface text-fg'
                      )}
                    >
                      {m.content}
                    </div>
                  </div>
                </li>
              );
            })}
            {sending ? (
              <li className="flex justify-start" aria-label={L('LBODI AI piše', 'LBODI AI is typing')}>
                <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-fg-2">
                  <Icon name="loader-circle" size={15} className="animate-spin" />
                  {L('Razmišljam …', 'Thinking …')}
                </div>
              </li>
            ) : null}
          </ol>
        )}
        <div ref={endRef} />
      </section>

      <form
        className="card sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-20 flex items-end gap-2 p-2 shadow-lg md:bottom-4"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <label htmlFor="ai-input" className="sr-only">
          {L('Sporočilo', 'Message')}
        </label>
        <textarea
          id="ai-input"
          ref={inputRef}
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send(input);
            }
          }}
          placeholder={L('Vprašaj LBODI AI …', 'Ask LBODI AI …')}
          className="max-h-40 min-h-[40px] flex-1 resize-none border-0 bg-transparent px-2 py-2 text-[15px] text-fg placeholder:text-fg-3 focus:outline-none"
        />
        <Button type="submit" variant="primary" iconOnly icon="send" aria-label={L('Pošlji', 'Send')} disabled={!input.trim()} loading={sending} />
      </form>

      <Dialog
        open={listOpen}
        onClose={() => setListOpen(false)}
        title={L('Shranjeni pogovori', 'Saved conversations')}
        footer={
          conversations.length ? (
            <Button
              variant="danger-ghost"
              icon="trash-2"
              onClick={async () => {
                const ok = await confirm({
                  title: L('Izbrišem vse pogovore?', 'Delete all conversations?'),
                  description: L('Vsi pogovori z LBODI AI bodo trajno izbrisani s te naprave.', 'All LBODI AI conversations will be permanently deleted from this device.'),
                  confirmLabel: L('Izbriši vse', 'Delete all'),
                  tone: 'danger',
                });
                if (!ok) return;
                await clearAllAIConversations();
                setActiveId('');
                setListOpen(false);
              }}
            >
              {L('Izbriši vse', 'Delete all')}
            </Button>
          ) : null
        }
      >
        {conversations.length === 0 ? (
          <EmptyState compact icon="message-square" title={L('Ni shranjenih pogovorov', 'No saved conversations')} />
        ) : (
          <ul className="-mx-1 space-y-1">
            {conversations.map((c) => (
              <li key={c.id} className={cx('flex items-center gap-1 rounded-lg', c.id === active?.id && 'bg-surface-2')}>
                <button
                  type="button"
                  className="min-w-0 flex-1 px-3 py-2.5 text-left"
                  aria-current={c.id === active?.id ? 'true' : undefined}
                  onClick={() => {
                    setActiveId(c.id);
                    setListOpen(false);
                    setError(null);
                  }}
                >
                  <span className="block truncate text-sm font-medium text-fg">{c.title}</span>
                  <span className="text-xs text-fg-3">{L(`${c.messages.length} sporočil`, `${c.messages.length} messages`)}</span>
                </button>
                <Button
                  size="sm"
                  variant="ghost"
                  iconOnly
                  icon="trash-2"
                  aria-label={L('Izbriši pogovor', 'Delete conversation')}
                  onClick={async () => {
                    if (await confirm({ title: L('Izbrišem pogovor?', 'Delete conversation?'), confirmLabel: L('Izbriši', 'Delete'), tone: 'danger' })) deleteAIConversation(c.id);
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </Dialog>

      <Dialog
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        title={L('Katere podatke sme videti LBODI AI?', 'What may LBODI AI see?')}
        description={L(
          'Podatki se pošljejo samo ob vprašanju in samo iz vklopljenih kategorij. Občutljive kategorije so privzeto izklopljene.',
          'Data is sent only when you ask, and only from enabled categories. Sensitive categories are off by default.'
        )}
      >
        <div className="space-y-4">
          {toggles.map((t) => (
            <Switch
              key={t.key}
              checked={Boolean(privacy[t.key])}
              onChange={(v) => updateAIPrivacy({ [t.key]: v })}
              label={
                <span className="flex items-center gap-2">
                  {t.label}
                  {t.sensitive ? <Badge tone="warning">{L('občutljivo', 'sensitive')}</Badge> : null}
                </span>
              }
            />
          ))}
        </div>
      </Dialog>
    </AppShell>
  );
}
