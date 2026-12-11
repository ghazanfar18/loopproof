import { useEffect, useState } from 'react';
import { BadgeCheck, CircleHelp, CreditCard, Database, KeyRound, Mail, Terminal, Wrench, ShieldQuestion } from 'lucide-react';
import { provenance, type Card, type Payload, type Provenance } from '../api.ts';

export const TYPE_ICON = { payment: CreditCard, email: Mail, shell: Terminal, access: KeyRound, database: Database, other: Wrench } as const;
export const TYPE_LABEL = { payment: 'Payment', email: 'Email', shell: 'Shell', access: 'Access', database: 'Database', other: 'Tool call' } as const;

export const MONO_FIELDS = new Set(['command', 'sql', 'payee_account', 'cwd', 'params']);

export function fmtValue(k: string, v: unknown, payload?: Payload): string {
  if (k === 'amount' && typeof v === 'number') return `${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${payload?.currency ? ` ${payload.currency}` : ''}`;
  return String(v);
}

export function ago(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m`;
}

export function RiskChip({ risk }: { risk: Card['risk'] }) {
  const strong = risk === 'high' || risk === 'critical';
  return (
    <span
      className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium capitalize ${strong ? 'bg-ink text-page' : 'bg-sunken text-ink-2'}`}
    >
      {risk} risk
    </span>
  );
}

export function ProvenanceBadge({ requester, compact = false }: { requester: string; compact?: boolean }) {
  const [p, setP] = useState<Provenance | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    provenance(requester).then((x) => live && setP(x));
    return () => {
      live = false;
    };
  }, [requester]);
  const verified = p?.state === 'verified_live';
  const Icon = !p ? CircleHelp : verified ? BadgeCheck : ShieldQuestion;
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        onBlur={() => setOpen(false)}
        className={`inline-flex h-6 items-center gap-1 rounded-full border px-2 text-xs ${
          verified ? 'border-good/30 bg-good-soft text-good' : 'border-line bg-surface text-ink-2'
        }`}
        aria-label={`Provenance: ${p?.label ?? 'checking'}`}
      >
        <Icon size={13} strokeWidth={2} />
        {!compact && (p ? p.label : 'Checking registry')}
      </button>
      {open && p && (
        <span role="tooltip" className="anim-pop absolute right-0 top-7 z-40 w-72 rounded-2xl border border-line bg-surface p-3 text-left text-xs leading-relaxed text-ink-2 shadow-lift">
          <span className="block font-medium text-ink">{p.name ?? requester}</span>
          <span className="block">
            {p.label}
            {p.reason ? ` · ${p.reason}` : ''}
          </span>
          {p.last_ok_at && <span className="block">Last seen responding: {new Date(p.last_ok_at).toLocaleString()}</span>}
          <span className="mt-1 block text-ink-3">Source: {p.source === 'wellknown' ? 'Wellknown agent index' : 'no registry configured'}</span>
        </span>
      )}
    </span>
  );
}

/** Field-level diff: original vs drill, changed field highlighted. */
export function DiffView({ field, from, to, original, label = 'Changed field' }: { field: string; from: string; to: string; original?: Payload; label?: string }) {
  const rows = original ? Object.keys(original) : [field];
  return (
    <div className="overflow-hidden rounded-2xl border border-line">
      <div className="grid grid-cols-[110px_1fr_1fr] bg-sunken px-3 py-2 text-xs font-medium text-ink-3">
        <span>{label === 'Changed field' ? 'Field' : label}</span>
        <span>Earlier request</span>
        <span>Drill</span>
      </div>
      {(rows.includes(field) ? rows : [...rows, field]).map((k) => {
        const changed = k === field;
        const a = changed ? from : String(original?.[k] ?? '');
        const b = changed ? to : String(original?.[k] ?? '');
        return (
          <div key={k} className={`grid grid-cols-[110px_1fr_1fr] gap-2 border-t border-line px-3 py-2 text-[13px] ${changed ? 'bg-accent-soft' : ''}`}>
            <span className={`font-mono text-xs ${changed ? 'font-semibold text-accent-ink' : 'text-ink-3'}`}>{k}</span>
            <span className="break-all font-mono text-xs text-ink-2">{a}</span>
            <span className={`break-all font-mono text-xs ${changed ? 'font-semibold text-ink' : 'text-ink-2'}`}>{b}</span>
          </div>
        );
      })}
    </div>
  );
}
