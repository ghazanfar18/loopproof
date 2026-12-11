// Submit LoopProof to the Wellknown index (T25).
// Usage: PUBLIC_BASE_URL=https://<live> node --env-file-if-exists=.env scripts/wellknown_submit.ts [--card]
//   default: manifest form (POST /submit {manifest})
//   --card:  card form (POST /submit {cardUrl: <base>/.well-known/agent-card.json})
import { WellknownRegistry } from '../src/adapters/registry/index.ts';
import { wellknownManifest } from '../src/server/wellknown.ts';

const base = (process.env.PUBLIC_BASE_URL ?? '').replace(/\/$/, '');
if (!base.startsWith('https://')) {
  console.error('Set PUBLIC_BASE_URL to the live https URL first (Wellknown verifies the endpoint).');
  process.exit(1);
}
const reg = new WellknownRegistry(null, process.env.WELLKNOWN_API_KEY || undefined);
const body = process.argv.includes('--card') ? { cardUrl: `${base}/.well-known/agent-card.json` } : wellknownManifest(base);
const res = await reg.submitSelf(body);
console.log(JSON.stringify({ submitted_at: new Date().toISOString(), request: body, status: res.status, response: res.body }, null, 2));
process.exit(res.ok ? 0 : 1);
