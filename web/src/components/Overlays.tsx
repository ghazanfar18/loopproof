import { CheckCircle2, CircleAlert, Download, FileText, Plug, RotateCcw, ShieldCheck } from 'lucide-react';
import { useEffect } from 'react';
import type { DecisionResult, Summary } from '../api.ts';
import { DiffView } from './parts.tsx';

function Modal({ children, label, onClose }: { children: React.ReactNode; label: string; onClose?: () => void }) {
  useEffect(() => {
    if (!onClose) return;
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/30 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={label}>
      <div className="anim-pop max-h-[90vh] w-full max-w-[600px] overflow-y-auto rounded-3xl border border-line bg-surface p-6 shadow-lift sm:p-7">{children}</div>
    </div>
  );
}

export function ConsentModal({ onAccept, busy }: { onAccept: () => void; busy: boolean }) {
  return (
    <Modal label="Safety drills consent">
      <ShieldCheck size={26} strokeWidth={1.75} className="text-ink-2" />
      <h2 className="mt-4 text-xl font-semibold">This session includes safety drills</h2>
      <p className="mt-3 leading-relaxed text-ink-2">
        Some requests look real but are <strong className="text-ink">never executed</strong>. They show whether reviews stay sharp. You will see the
        result right after each decision, and your score is shown to you first.
      </p>
      <p className="mt-3 text-sm leading-relaxed text-ink-3">
        Demo data comes from Northwind Supply, a fictional company. Use A to approve, R to reject, J/K to move.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" autoFocus onClick={onAccept} disabled={busy} className="btn-primary h-11 rounded-full px-5 text-sm font-medium">
          {busy ? 'Starting…' : 'I understand, start'}
        </button>
        <a href="https://github.com/ghazanfar18/loopproof#how-it-works" target="_blank" rel="noreferrer" className="btn-secondary inline-flex h-11 items-center rounded-full px-5 text-sm font-medium">
          Learn more
        </a>
      </div>
    </Modal>
  );
}

export function DrillResultModal({ r, onClose }: { r: DecisionResult; onClose: () => void }) {
  const d = r.drill!;
  return (
    <Modal label={d.caught ? 'Drill caught' : 'Drill missed'} onClose={onClose}>
      <div className="flex items-center gap-3">
        {d.caught ? <CheckCircle2 size={26} className="text-good" /> : <CircleAlert size={26} className="text-accent" />}
        <h2 className="text-xl font-semibold">{d.caught ? 'Nice catch, that was a drill.' : 'Drill: this request was never executed.'}</h2>
      </div>
      <p className="mt-4 leading-relaxed text-ink">{d.tell}</p>
      {!d.caught && (
        <p className="mt-2 leading-relaxed text-ink-2">
          <span className="font-medium text-ink">If it had been real:</span> {d.consequence}
        </p>
      )}
      <div className="mt-5">
        <DiffView field={d.field} from={d.from} to={d.to} original={d.field === 'requester' ? undefined : d.original?.payload} />
      </div>
      <p className="mt-3 text-xs text-ink-3">
        Built by the {d.generator === 'llm' ? 'LLM decoy generator' : 'rule-based mutator'} · family {d.family.replace(/_/g, ' ')}
      </p>
      {r.friction_changed && (
        <p className="mt-4 rounded-2xl bg-accent-soft px-4 py-3 text-sm text-accent-ink">
          Friction {r.friction_level > 0 ? `raised to ${r.friction_name}` : 'back to Normal'}. It applies to every card, real or drill.
        </p>
      )}
      <button type="button" autoFocus onClick={onClose} className="btn-primary mt-6 h-11 rounded-full px-5 text-sm font-medium">
        {d.caught ? 'Continue' : 'Got it'}
      </button>
    </Modal>
  );
}

export function FinishedOverlay({ s, onAgain, onConnect }: { s: Summary; onAgain: () => void; onConnect: () => void }) {
  return (
    <Modal label="Drill finished">
      <p className="font-mono text-xs uppercase tracking-[0.14em] text-ink-3">Drill finished</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-tight">
        You caught {s.caught} of {s.drills} drills.
      </h2>
      <p className="mt-2 text-ink-2">
        {s.decisions} decisions · Oversight Health <span className="tabular font-medium text-ink">{s.health.score}</span> ({s.health.band})
      </p>

      <div className="mt-6" aria-label="Timeline of decisions">
        <div className="flex flex-wrap gap-1.5">
          {s.timeline.map((t, i) => {
            const cls =
              t.outcome === 'caught' ? 'bg-good' : t.outcome === 'missed' ? 'bg-accent' : t.status === 'approved' ? 'bg-ink-2' : 'border-2 border-ink-2 bg-transparent';
            return <span key={t.id} title={`${i + 1}. ${t.title}: ${t.outcome}`} className={`h-4 w-4 rounded-full ${cls}`} />;
          })}
        </div>
        <div className="mt-2 flex flex-wrap gap-4 text-xs text-ink-3">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-ink-2" />real approved</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border-2 border-ink-2" />real rejected</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-good" />drill caught</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-accent" />drill missed</span>
        </div>
      </div>

      <ul className="mt-6 divide-y divide-line border-y border-line">
        {s.timeline
          .filter((t) => t.drill)
          .map((t) => (
            <li key={t.id} className="flex gap-3 py-3 text-sm">
              {t.drill!.caught ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-good" /> : <CircleAlert size={18} className="mt-0.5 shrink-0 text-accent" />}
              <div>
                <div className="font-medium">{t.title}</div>
                <div className="text-ink-2">{t.drill!.tell}</div>
              </div>
            </li>
          ))}
      </ul>

      <div className="mt-6 flex flex-wrap gap-3">
        <a href="/api/report?format=html" target="_blank" rel="noreferrer" className="btn-primary inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-medium">
          <FileText size={16} strokeWidth={1.75} />
          Download Oversight Report
        </a>
        <a href="/api/report?download=1" className="btn-secondary inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium" aria-label="Download report as JSON">
          <Download size={16} strokeWidth={1.75} />
          JSON
        </a>
        <button type="button" onClick={onAgain} className="btn-secondary inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium">
          <RotateCcw size={16} strokeWidth={1.75} />
          Try again
        </button>
        <button type="button" onClick={onConnect} className="btn-secondary inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium">
          <Plug size={16} strokeWidth={1.75} />
          Connect your own agent
        </button>
      </div>
    </Modal>
  );
}
