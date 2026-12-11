// Verify the hash chain of an exported Oversight Report (JSON) or of a session in the local DB.
// Usage: node scripts/verify_audit.ts report.json
//        node scripts/verify_audit.ts --session <id> [--db ./data/loopproof.db]
//        node scripts/verify_audit.ts            (verifies every session in the local DB)
import fs from 'node:fs';
import { verifyEvents, verifySession, type AuditEvent } from '../src/core/audit.ts';
import { openDb } from '../src/db/db.ts';

const args = process.argv.slice(2);
const flag = (n: string) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : undefined;
};

let failed = false;
const file = args.find((a) => !a.startsWith('--') && a !== flag('--session') && a !== flag('--db'));
if (file) {
  const report = JSON.parse(fs.readFileSync(file, 'utf8')) as { audit?: { events?: AuditEvent[] } };
  const events = report.audit?.events ?? [];
  const r = verifyEvents(events);
  console.log(`${file}: ${r.ok ? 'VERIFIED' : 'FAILED'} (${r.count} events, head ${r.head.slice(0, 16)}…)${r.ok ? '' : ` at seq ${r.failedAt}: ${r.reason}`}`);
  failed = !r.ok;
} else {
  const db = openDb(flag('--db'));
  const ids = flag('--session')
    ? [flag('--session')!]
    : (db.prepare('SELECT DISTINCT session_id AS id FROM events').all() as { id: string }[]).map((r) => r.id);
  for (const id of ids) {
    const r = verifySession(db, id);
    console.log(`${id}: ${r.ok ? 'VERIFIED' : 'FAILED'} (${r.count} events)${r.ok ? '' : ` at seq ${r.failedAt}: ${r.reason}`}`);
    if (!r.ok) failed = true;
  }
  if (!ids.length) console.log('No sessions with events found.');
}
process.exit(failed ? 1 : 0);
