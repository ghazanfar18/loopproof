import { useState } from 'react';
import { ChevronDown, Gauge } from 'lucide-react';
import type { Health } from '../api.ts';

const BAND = {
  good: { label: 'Good', dot: 'bg-good' },
  degraded: { label: 'Degraded', dot: 'bg-accent' },
  poor: { label: 'Poor', dot: 'bg-bad' },
} as const;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const secs = (ms: number | null) => (ms === null ? '–' : `${(ms / 1000).toFixed(1)} s`);

export function FrictionBadge({ level, name }: { level: number; name: string }) {
  if (!level) return <span className="hidden h-7 items-center rounded-full border border-line px-3 text-xs text-ink-3 sm:inline-flex">Friction: Normal</span>;
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-accent px-3 text-xs font-semibold text-ink" style={{ color: '#14161C' }}>
      Friction L{level}: {name}
    </span>
  );
}

export function HealthWidget({ h }: { h: Health | null }) {
  const [open, setOpen] = useState(false);
  if (!h) return null;
  const b = BAND[h.band];
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-9 items-center gap-2 rounded-full border border-line bg-surface pl-3 pr-2.5 text-sm"
        aria-expanded={open}
        aria-label={`Oversight health ${h.score}, ${b.label}`}
      >
        <Gauge size={16} strokeWidth={1.75} className="text-ink-2" />
        <span className="tabular font-semibold">{h.score}</span>
        <span className={`h-2 w-2 rounded-full ${b.dot}`} aria-hidden />
        <span className="hidden text-ink-2 sm:inline">{b.label}</span>
        <ChevronDown size={15} className={`text-ink-3 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="anim-pop absolute right-0 top-11 z-40 w-[340px] rounded-3xl border border-line bg-surface p-5 shadow-lift">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-ink-2">Oversight Health</span>
            <span className="text-xs text-ink-3">{h.catch.lowConfidence ? 'low confidence (<3 drills)' : `${h.decisions} decisions`}</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="tabular text-4xl font-semibold">{h.score}</span>
            <span className="text-sm text-ink-2">/ 100 · {b.label}</span>
          </div>
          <dl className="mt-4 divide-y divide-line text-sm">
            {[
              ['Catch rate', `${h.catch.caught}/${h.catch.caught + h.catch.missed} drills · ${pct(h.catch.mean)} (80% range ${pct(h.catch.low)}–${pct(h.catch.high)})`],
              ['Median decision time', `${secs(h.medianDwellMs)} vs ${secs(h.medianExpectedMs)} expected reading`],
              ['Rushed (last 10)', pct(h.rushRatio10)],
              ['Approve streak', String(h.approveStreak)],
              ['Friction', `L${h.friction_level} · ${h.friction_name}`],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2">
                <dt className="text-ink-3">{k}</dt>
                <dd className="tabular text-right text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          <details className="mt-3 text-xs leading-relaxed text-ink-2">
            <summary className="cursor-pointer font-medium text-ink">How is this calculated?</summary>
            <p className="mt-2">{h.formula}</p>
          </details>
        </div>
      )}
    </div>
  );
}
