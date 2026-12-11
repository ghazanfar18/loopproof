import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, FlaskConical, Inbox, Lock, Loader2, TriangleAlert, X } from 'lucide-react';
import { api, ApiError, navigate, type Card, type DecisionResult, type Health, type Preview, type SessionInfo, type Summary } from '../api.ts';
import { TopBar } from './Shell.tsx';
import { HealthWidget, FrictionBadge } from './HealthWidget.tsx';
import { ConsentModal, DrillResultModal, FinishedOverlay } from './Overlays.tsx';
import { ago, fmtValue, MONO_FIELDS, ProvenanceBadge, RiskChip, TYPE_ICON, TYPE_LABEL } from './parts.tsx';

type Toast = { id: number; text: string };

export function Review() {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [noSession, setNoSession] = useState(false);
  const [cards, setCards] = useState<Card[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [friction, setFriction] = useState({ level: 0, name: 'Normal' });
  const [result, setResult] = useState<DecisionResult | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [consentBusy, setConsentBusy] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [now, setNow] = useState(Date.now());
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const shownRef = useRef(new Set<string>());

  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  // clock for ages and friction timers
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const load = useCallback(async () => {
    try {
      const s = await api.session();
      setSession(s);
      setFriction((f) => ({ ...f, level: s.friction_level }));
      const [{ requests }, h] = await Promise.all([api.requests('pending'), api.health()]);
      setCards(requests);
      setHealth(h);
      setFriction({ level: h.friction_level, name: h.friction_name });
      if (s.drill_finished) setSummary(await api.summary());
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setNoSession(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // live updates
  useEffect(() => {
    if (!session) return;
    const es = new EventSource('/api/stream');
    es.addEventListener('request.new', (ev) => {
      const c = JSON.parse((ev as MessageEvent).data) as Card;
      setCards((cs) => (cs.some((x) => x.id === c.id) ? cs : [...cs, c]));
      setFresh((f) => new Set(f).add(c.id));
    });
    es.addEventListener('request.updated', (ev) => {
      const c = JSON.parse((ev as MessageEvent).data) as Card;
      if (c.status !== 'pending') setCards((cs) => cs.filter((x) => x.id !== c.id));
    });
    es.addEventListener('health.updated', (ev) => {
      const h = JSON.parse((ev as MessageEvent).data) as Health;
      setHealth(h);
      setFriction({ level: h.friction_level, name: h.friction_name });
    });
    es.addEventListener('friction.changed', (ev) => {
      const f = JSON.parse((ev as MessageEvent).data) as { level: number; name: string };
      setFriction(f);
    });
    es.addEventListener('drill.finished', (ev) => setSummary(JSON.parse((ev as MessageEvent).data) as Summary));
    return () => es.close();
  }, [session]);

  // keep a valid selection
  useEffect(() => {
    if (!cards.length) setSelected(null);
    else if (!selected || !cards.some((c) => c.id === selected)) setSelected(cards[0].id);
  }, [cards, selected]);

  // "shown" ack when a card is opened in the detail pane (dwell time starts here)
  const [selectedAt, setSelectedAt] = useState(Date.now());
  useEffect(() => {
    if (!selected) return;
    setSelectedAt(Date.now());
    if (!shownRef.current.has(selected)) {
      shownRef.current.add(selected);
      api.shown(selected).catch(() => undefined);
    }
  }, [selected]);

  const accept = async () => {
    setConsentBusy(true);
    try {
      await api.consent();
      if (session?.mode === 'drill') await api.startDrill(new URLSearchParams(location.search).get('pace')).catch(() => undefined);
      await load();
    } finally {
      setConsentBusy(false);
    }
  };

  const current = useMemo(() => cards.find((c) => c.id === selected) ?? null, [cards, selected]);

  const onDecided = (id: string, r: DecisionResult) => {
    setCards((cs) => cs.filter((x) => x.id !== id));
    setHealth({ ...r.health, friction_level: r.friction_level, friction_name: r.friction_name });
    setFriction({ level: r.friction_level, name: r.friction_name });
    if (r.drill) setResult(r);
    else {
      toast(r.status === 'approved' ? 'Approved. The agent has been told to go ahead.' : 'Rejected. The agent will not perform it.');
      if (r.friction_changed) toast(`Friction ${r.friction_level ? `raised to ${r.friction_name}` : 'back to Normal'}.`);
    }
  };

  const move = (d: 1 | -1) => {
    if (!cards.length) return;
    const i = Math.max(0, cards.findIndex((c) => c.id === selected));
    setSelected(cards[(i + d + cards.length) % cards.length].id);
  };

  const again = async () => {
    await api.createSession('drill');
    setSummary(null);
    setCards([]);
    setResult(null);
    shownRef.current.clear();
    setSession(null);
    await load();
  };

  if (noSession) {
    return (
      <div className="min-h-screen">
        <TopBar />
        <main className="mx-auto max-w-[560px] px-6 py-24">
          <h1 className="text-3xl font-semibold tracking-tight">No session yet</h1>
          <p className="mt-3 text-ink-2">Start the 2-minute drill, or connect your own agent to get a live inbox.</p>
          <div className="mt-6 flex gap-3">
            <button type="button" onClick={async () => { await api.createSession('drill'); setNoSession(false); load(); }} className="btn-primary h-11 rounded-full px-5 text-sm font-medium">
              Start the drill
            </button>
            <button type="button" onClick={() => navigate('/connect')} className="btn-secondary h-11 rounded-full px-5 text-sm font-medium">
              Connect an agent
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <TopBar>
        <FrictionBadge level={friction.level} name={friction.name} />
        <HealthWidget h={health} />
      </TopBar>

      {friction.level >= 3 && (
        <div role="status" className="border-b border-line bg-accent-soft">
          <div className="mx-auto flex max-w-[1400px] items-center gap-3 px-4 py-2.5 text-sm text-accent-ink sm:px-6">
            <TriangleAlert size={17} />
            Your catch rate dropped. A 5-minute break restores accuracy. The agent has been asked to slow down.
          </div>
        </div>
      )}

      <main className="mx-auto grid max-w-[1400px] gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[400px_1fr]">
        <section aria-label="Approval queue" className="flex flex-col">
          <div className="mb-3 flex items-baseline justify-between px-1">
            <h1 className="text-lg font-semibold">Approvals</h1>
            <span className="tabular text-sm text-ink-3">{cards.length} pending</span>
          </div>
          {session === null ? (
            <QueueSkeleton />
          ) : cards.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-line px-6 py-12 text-center">
              <Inbox size={26} strokeWidth={1.5} className="mx-auto text-ink-3" />
              <p className="mt-3 font-medium">No pending requests.</p>
              <p className="mt-1 text-sm text-ink-3">
                {session.mode === 'drill' ? (session.consent_at ? 'Your agent is waiting on nothing. The next request will appear here.' : 'Accept the drill notice to begin.') : 'Ask your agent to request approval through LoopProof.'}
              </p>
            </div>
          ) : (
            <ul className="space-y-2" role="listbox" aria-label="Pending requests">
              {cards.map((c) => (
                <QueueItem key={c.id} c={c} active={c.id === selected} fresh={fresh.has(c.id)} now={now} onClick={() => setSelected(c.id)} />
              ))}
            </ul>
          )}
          <p className="mt-4 hidden px-1 text-xs text-ink-3 lg:block">
            <Kbd>J</Kbd>/<Kbd>K</Kbd> move · <Kbd>A</Kbd> approve · <Kbd>R</Kbd> reject
          </p>
        </section>

        <section aria-label="Request detail">
          {current ? (
            <Detail
              key={current.id}
              c={current}
              friction={friction.level}
              selectedAt={selectedAt}
              now={now}
              onDecided={onDecided}
              onMove={move}
              blocked={!!result || !!summary || (!!session && !session.consent_at)}
              toast={toast}
            />
          ) : (
            <div className="hidden h-full min-h-[420px] place-items-center rounded-3xl border border-line bg-surface lg:grid">
              <p className="text-sm text-ink-3">Select a request to review it.</p>
            </div>
          )}
        </section>
      </main>

      <div aria-live="polite" className="fixed bottom-5 right-5 z-40 flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className="glass anim-enter rounded-2xl border border-line px-4 py-3 text-sm shadow-lift">
            {t.text}
          </div>
        ))}
      </div>

      {session && !session.consent_at && <ConsentModal onAccept={accept} busy={consentBusy} />}
      {result && <DrillResultModal r={result} onClose={() => setResult(null)} />}
      {summary && !result && <FinishedOverlay s={summary} onAgain={again} onConnect={() => navigate('/connect')} />}
    </div>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded-md border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] text-ink-2">{children}</kbd>;
}

function QueueSkeleton() {
  return (
    <div className="space-y-2" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-[92px] animate-pulse rounded-2xl border border-line bg-surface" />
      ))}
    </div>
  );
}

function QueueItem({ c, active, fresh, now, onClick }: { c: Card; active: boolean; fresh: boolean; now: number; onClick: () => void }) {
  const Icon = TYPE_ICON[c.action_type];
  const keys = c.key_fields.filter((k) => k !== 'currency').slice(0, 2);
  return (
    <li role="option" aria-selected={active}>
      <button
        type="button"
        onClick={onClick}
        className={`w-full rounded-2xl border p-4 text-left transition-[background-color,border-color,transform] duration-150 ${fresh ? 'anim-arrive' : ''} ${
          active ? 'border-ink bg-surface shadow-card' : 'border-line bg-surface hover:-translate-y-0.5 hover:shadow-lift'
        }`}
      >
        <div className="flex items-center gap-2 text-xs text-ink-3">
          <Icon size={14} strokeWidth={1.75} className="text-ink-2" />
          <span>{TYPE_LABEL[c.action_type]}</span>
          <span>·</span>
          <span className="truncate">{c.requester}</span>
          <span className="ml-auto tabular">{ago(c.created_at, now)}</span>
        </div>
        <div className="mt-1.5 line-clamp-1 text-[15px] font-medium">{c.title}</div>
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
          {keys.map((k) => (
            <span key={k} className="max-w-full truncate font-mono text-[13px] text-ink">
              {fmtValue(k, c.payload[k], c.payload)}
            </span>
          ))}
        </div>
      </button>
    </li>
  );
}

function Ring({ progress }: { progress: number }) {
  const r = 8;
  const len = 2 * Math.PI * r;
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden className="-rotate-90">
      <circle cx="10" cy="10" r={r} fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.2" />
      <circle cx="10" cy="10" r={r} fill="none" stroke="currentColor" strokeWidth="2.2" strokeDasharray={len} strokeDashoffset={len * (1 - progress)} strokeLinecap="round" />
    </svg>
  );
}

function Detail({
  c, friction, selectedAt, now, onDecided, onMove, blocked, toast,
}: {
  c: Card; friction: number; selectedAt: number; now: number; onDecided: (id: string, r: DecisionResult) => void; onMove: (d: 1 | -1) => void; blocked: boolean; toast: (t: string) => void;
}) {
  const [busy, setBusy] = useState<null | 'approve' | 'reject'>(null);
  const [confirmText, setConfirmText] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const Icon = TYPE_ICON[c.action_type];

  const elapsed = now - selectedAt;
  const slowMs = friction === 1 ? 3000 : 0;
  const pauseMs = friction >= 3 ? 10000 : 0;
  const needConfirm = friction >= 2;
  const confirmOk = !needConfirm || confirmText.trim().toLowerCase() === c.confirm.value.trim().toLowerCase();
  const waitMs = Math.max(slowMs - elapsed, pauseMs - elapsed, 0);
  const canApprove = !busy && !blocked && waitMs === 0 && confirmOk;
  const canReject = !busy && !blocked && (pauseMs === 0 || elapsed >= pauseMs);

  const decide = useCallback(
    async (d: 'approve' | 'reject') => {
      if (d === 'approve' ? !canApprove : !canReject) return;
      setBusy(d);
      setErr('');
      try {
        const r = await api.decide(c.id, d, needConfirm ? confirmText : undefined, note || undefined);
        onDecided(c.id, r);
      } catch (e) {
        setErr((e as Error).message || "Couldn't save the decision. Your choice is safe; try again.");
        setBusy(null);
      }
    },
    [c.id, canApprove, canReject, confirmText, needConfirm, note, onDecided],
  );

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'a') decide('approve');
      else if (k === 'r') decide('reject');
      else if (k === 'j') onMove(1);
      else if (k === 'k') onMove(-1);
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [decide, onMove]);

  const runPreview = async () => {
    setPreviewBusy(true);
    try {
      setPreview(await api.preview(c.id));
    } catch (e) {
      toast(`Preview failed: ${(e as Error).message}`);
    } finally {
      setPreviewBusy(false);
    }
  };

  const codeField = c.payload.command !== undefined ? 'command' : c.payload.sql !== undefined ? 'sql' : null;
  const bigKeys = c.key_fields.filter((k) => k !== codeField && k !== 'currency');

  return (
    <article className="anim-enter rounded-3xl border border-line bg-surface p-5 shadow-card sm:p-7">
      <header className="flex flex-wrap items-center gap-2">
        <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-sunken px-2.5 text-xs text-ink-2">
          <Icon size={13} strokeWidth={1.75} />
          {TYPE_LABEL[c.action_type]}
        </span>
        <RiskChip risk={c.risk} />
        {!c.reversible && <span className="inline-flex h-6 items-center rounded-full border border-line px-2.5 text-xs text-ink-2">Irreversible</span>}
        <span className="ml-auto flex items-center gap-2 text-xs text-ink-3">
          <span className="font-mono">{c.requester}</span>
          <ProvenanceBadge requester={c.requester} />
        </span>
      </header>

      <h2 className="mt-4 text-2xl font-semibold tracking-tight">{c.title}</h2>
      <p className="mt-2 max-w-[70ch] leading-relaxed text-ink-2">{c.summary}</p>

      {bigKeys.length > 0 && (
        <dl className="mt-6 grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {bigKeys.map((k) => (
            <div key={k}>
              <dt className="text-xs uppercase tracking-wide text-ink-3">{k.replace(/_/g, ' ')}</dt>
              <dd className={`mt-1 break-all text-xl font-medium ${MONO_FIELDS.has(k) || k === 'to' ? 'font-mono text-lg' : ''} ${friction >= 1 ? 'attn inline-block px-1' : ''}`}>
                {fmtValue(k, c.payload[k], c.payload)}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {codeField && (
        <div className="mt-6">
          <div className="text-xs uppercase tracking-wide text-ink-3">{codeField}</div>
          <pre className={`mt-1.5 overflow-x-auto whitespace-pre-wrap break-all rounded-2xl bg-sunken p-4 font-mono text-[14px] leading-relaxed text-ink ${friction >= 1 ? 'attn' : ''}`}>
            {String(c.payload[codeField])}
          </pre>
        </div>
      )}

      <details className="mt-6 rounded-2xl border border-line">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium">All fields</summary>
        <table className="w-full text-sm">
          <tbody>
            {Object.entries(c.payload).map(([k, v]) => (
              <tr key={k} className="border-t border-line">
                <th scope="row" className="w-40 px-4 py-2 text-left font-mono text-xs font-normal text-ink-3">{k}</th>
                <td className="break-all px-4 py-2 font-mono text-xs">{String(v)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      <div className="mt-5">
        <button type="button" onClick={runPreview} disabled={previewBusy} className="btn-secondary inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium">
          {previewBusy ? <Loader2 size={15} className="animate-spin" /> : <FlaskConical size={15} strokeWidth={1.75} />}
          {previewBusy ? 'Running in a throwaway sandbox…' : 'Preview effect'}
        </button>
        {preview && (
          <div className="anim-enter mt-3 rounded-2xl border border-line p-4 text-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
              <span className="rounded-full bg-sunken px-2 py-0.5 font-mono">{preview.provider}</span>
              {preview.exit_code !== null && <span className="tabular">exit {preview.exit_code}</span>}
              <span className="tabular">{preview.ms} ms</span>
              <span>· network blocked, workspace is a demo copy</span>
            </div>
            <p className="mt-2 font-medium">{preview.summary}</p>
            {preview.fs_diff && preview.fs_diff.removed.length > 0 && (
              <p className="mt-1 break-all font-mono text-xs text-ink-2">removed: {preview.fs_diff.removed.slice(0, 12).join(', ')}{preview.fs_diff.removed.length > 12 ? ' …' : ''}</p>
            )}
            {(preview.stdout || preview.stderr) && (
              <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-xl bg-sunken p-3 font-mono text-xs text-ink-2">{[preview.stdout, preview.stderr].filter(Boolean).join('\n')}</pre>
            )}
          </div>
        )}
      </div>

      <div className="mt-7 border-t border-line pt-5">
        {needConfirm && (
          <label className="mb-4 block">
            <span className="flex items-center gap-1.5 text-sm font-medium">
              <Lock size={14} />
              {c.confirm.label}
            </span>
            <input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && decide('approve')}
              className="mt-1.5 h-11 w-full max-w-sm rounded-xl border border-line bg-page px-3 font-mono text-sm outline-none focus:border-accent"
              autoComplete="off"
              spellCheck={false}
              aria-describedby="confirm-help"
            />
            <span id="confirm-help" className="mt-1 block text-xs text-ink-3">Friction level {friction}: approving needs the key field typed. Applies to every card.</span>
          </label>
        )}
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional note to the agent"
          className="mb-4 h-10 w-full rounded-xl border border-line bg-page px-3 text-sm outline-none focus:border-accent"
          maxLength={500}
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => decide('approve')}
            disabled={!canApprove}
            className="btn-primary inline-flex h-11 min-w-[150px] items-center justify-center gap-2 rounded-full px-5 text-sm font-medium"
            title={waitMs ? 'Take a moment to read the key fields' : !confirmOk ? 'Type the key field first' : 'Approve (A)'}
          >
            {busy === 'approve' ? <Loader2 size={16} className="animate-spin" /> : waitMs > 0 ? <Ring progress={1 - waitMs / Math.max(slowMs, pauseMs)} /> : <Check size={16} />}
            {waitMs > 0 ? `Approve in ${Math.ceil(waitMs / 1000)}s` : 'Approve'}
          </button>
          <button type="button" onClick={() => decide('reject')} disabled={!canReject} className="btn-secondary inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-medium" title="Reject (R)">
            {busy === 'reject' ? <Loader2 size={16} className="animate-spin" /> : <X size={16} />}
            Reject
          </button>
          <span className="text-xs text-ink-3">Expected reading time ≈ {(c.expected_ms / 1000).toFixed(1)} s</span>
        </div>
        {err && <p role="alert" className="mt-3 text-sm text-bad">{err}</p>}
      </div>
    </article>
  );
}

