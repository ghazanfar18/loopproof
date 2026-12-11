import { useState } from 'react';
import { Check, Copy, Inbox, KeyRound } from 'lucide-react';
import { api, navigate } from '../api.ts';
import { TopBar } from './Shell.tsx';

function CopyBlock({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <div className="mb-1.5 text-xs font-medium text-ink-3">{label}</div>
      <div className="relative rounded-2xl border border-line bg-sunken">
        <pre className="overflow-x-auto whitespace-pre-wrap break-all p-4 pr-14 font-mono text-[12.5px] leading-relaxed text-ink">{text}</pre>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          }}
          className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-lg text-ink-2 hover:bg-surface"
          aria-label={`Copy ${label}`}
        >
          {copied ? <Check size={16} className="text-good" /> : <Copy size={15} strokeWidth={1.75} />}
        </button>
      </div>
    </div>
  );
}

export function Connect() {
  const [conn, setConn] = useState<{ token: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const create = async () => {
    setBusy(true);
    setErr('');
    try {
      const s = await api.createSession('live');
      await api.consent();
      setConn({ token: s.agent_token!, url: s.mcp_url });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const claude = conn ? `claude mcp add --transport http loopproof ${conn.url} --header "Authorization: Bearer ${conn.token}"` : '';
  const json = conn
    ? JSON.stringify({ mcpServers: { loopproof: { type: 'http', url: conn.url, headers: { Authorization: `Bearer ${conn.token}` } } } }, null, 2)
    : '';

  return (
    <div className="min-h-screen">
      <TopBar />
      <main className="anim-enter mx-auto max-w-[760px] px-5 py-14 sm:px-8">
        <p className="mb-3 font-mono text-xs uppercase tracking-[0.14em] text-ink-3">Live mode</p>
        <h1 className="text-4xl font-semibold tracking-tight">Connect your own agent</h1>
        <p className="mt-4 max-w-[60ch] leading-relaxed text-ink-2">
          LoopProof is a remote MCP server. Your agent calls <code className="font-mono text-[13px]">request_approval</code> before
          consequential actions and waits for your decision. This live session has drills switched on: by continuing you agree that
          some requests will be harmless drills that are never executed.
        </p>

        {!conn ? (
          <div className="mt-8">
            <button type="button" onClick={create} disabled={busy} className="btn-primary inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-medium">
              <KeyRound size={16} strokeWidth={1.75} />
              {busy ? 'Creating…' : 'Create a session and token'}
            </button>
            {err && <p role="alert" className="mt-3 text-sm text-bad">{err}</p>}
          </div>
        ) : (
          <div className="mt-8 space-y-6">
            <div className="rounded-2xl border border-line bg-accent-soft px-4 py-3 text-sm text-accent-ink">
              This token is shown once. Copy it now; it maps your agent to this browser's inbox.
            </div>
            <CopyBlock label="Claude Code" text={claude} />
            <CopyBlock label="Other MCP clients (JSON config)" text={json} />
            <CopyBlock label="Bearer token" text={conn.token} />
            <div className="rounded-2xl border border-line bg-surface p-5">
              <h2 className="font-semibold">Then</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
                Ask your agent to do something consequential, for example: “Use loopproof to request approval to delete ./tmp, then wait for my decision.”
                Requests appear in your inbox. Keep it open in another tab.
              </p>
              <button type="button" onClick={() => window.open('/review', '_blank')} className="btn-secondary mt-4 inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium">
                <Inbox size={16} strokeWidth={1.75} />
                Open my inbox
              </button>
            </div>
          </div>
        )}
        <button type="button" onClick={() => navigate('/')} className="mt-10 text-sm text-ink-3 underline-offset-4 hover:underline">
          Back to the drill
        </button>
      </main>
    </div>
  );
}
