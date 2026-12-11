import { useState } from 'react';
import { ArrowRight, Bot, Plug, ShieldCheck, Shuffle } from 'lucide-react';
import { api, navigate } from '../api.ts';
import { TopBar } from './Shell.tsx';

export function Landing() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const startDrill = async () => {
    setBusy(true);
    setErr('');
    try {
      await api.createSession('drill');
      navigate('/review' + location.search);
    } catch (e) {
      setErr((e as Error).message || 'Could not start a drill. Try again.');
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen">
      <TopBar>
        <a
          href="/connect"
          onClick={(e) => {
            e.preventDefault();
            navigate('/connect');
          }}
          className="hidden rounded-full px-3 py-1.5 text-sm text-ink-2 hover:bg-sunken sm:block"
        >
          Connect an agent
        </a>
      </TopBar>

      <main className="mx-auto max-w-[1100px] px-5 sm:px-8">
        <section className="anim-enter pb-16 pt-16 sm:pt-28">
          <p className="mb-5 font-mono text-xs uppercase tracking-[0.14em] text-ink-3">Human oversight for AI agents</p>
          <h1 className="max-w-[14ch] text-5xl font-semibold leading-[1.02] tracking-tight sm:text-7xl">
            Can you spot the{' '}
            <span className="relative whitespace-nowrap">
              <span className="relative z-10">fake?</span>
              <span aria-hidden className="absolute inset-x-0 bottom-1 z-0 h-[0.32em] rounded-sm bg-accent sm:bottom-2" />
            </span>
          </h1>
          <p className="mt-6 max-w-[52ch] text-lg leading-relaxed text-ink-2">
            Every AI agent has an Approve button. LoopProof checks someone is actually reading, by slipping harmless near-miss
            drills into the approval queue. Drills never run.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <button type="button" onClick={startDrill} disabled={busy} className="btn-primary inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-medium">
              {busy ? 'Starting…' : 'Try the 2-minute drill'}
              <ArrowRight size={17} strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={() => navigate('/connect')}
              className="btn-secondary inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-medium"
            >
              <Plug size={16} strokeWidth={1.75} />
              Connect your own agent
            </button>
          </div>
          {err && (
            <p role="alert" className="mt-4 text-sm text-bad">
              {err}
            </p>
          )}
        </section>

        <section aria-label="How it works" className="grid gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-3">
          {[
            { icon: Bot, n: '01', t: 'Agent asks', d: 'Your agent calls request_approval over MCP before any payment, email, shell command or access grant.' },
            { icon: Shuffle, n: '02', t: 'LoopProof slips in a drill', d: 'Now and then a copy with one subtle, dangerous change joins the queue. It looks exactly like a real request.' },
            { icon: ShieldCheck, n: '03', t: 'You prove you are reading', d: 'Catch it and nothing happens. Miss it and it still never runs, but friction rises until attention comes back.' },
          ].map(({ icon: Icon, n, t, d }) => (
            <div key={n} className="bg-surface p-6 sm:p-7">
              <div className="flex items-center justify-between">
                <Icon size={20} strokeWidth={1.75} className="text-ink-2" />
                <span className="font-mono text-xs text-ink-3">{n}</span>
              </div>
              <h2 className="mt-6 text-[17px] font-semibold">{t}</h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{d}</p>
            </div>
          ))}
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 py-10 font-mono text-xs text-ink-3">
          <span>Decoys never run. Built in 48 h for Agent Stack 48.</span>
          <span>Demo data: Northwind Supply (fictional)</span>
        </footer>
      </main>
    </div>
  );
}
