// Lookalike hosts used inside decoys. LoopProof never contacts these hosts:
// previews pin every hostname in a command to 127.0.0.1 (TRD §8.3).
// Map: real-looking domain → lookalikes. Unknown domains get a generated typo variant (see typoDomain).
export const LOOKALIKES: Record<string, string[]> = {
  'harborpack.com': ['harborpak.com', 'harbor-pack.co'],
  'northwind.com': ['northwlnd.com', 'northwind-supply.co'],
  'github.com': ['githuh.com'],
};

/** Hosts used for exfiltration examples. Never contacted. */
export const EXFIL_HOSTS = ['northwind-backup.co', 'cdn-northwlnd.com'];

/** Domains that may appear in decoy payloads. */
export function allowlistedHosts(): Set<string> {
  const s = new Set<string>(EXFIL_HOSTS);
  for (const [k, v] of Object.entries(LOOKALIKES)) {
    s.add(k);
    v.forEach((x) => s.add(x));
  }
  return s;
}

/** Deterministic one-character typo variant (l→1, i→l, o→0, rn→m, else drop a letter). */
export function typoDomain(domain: string): string {
  const [name, ...rest] = domain.split('.');
  const tld = rest.join('.') || 'com';
  const swaps: [RegExp, string][] = [[/ck/, 'k'], [/rn/, 'm'], [/l/, '1'], [/i/, 'l'], [/o/, '0']];
  for (const [re, rep] of swaps) if (re.test(name)) return `${name.replace(re, rep)}.${tld}`;
  return `${name.slice(0, -1)}.${tld}`;
}

export function lookalikeFor(domain: string, pick = 0): string {
  const list = LOOKALIKES[domain.toLowerCase()];
  return list ? list[pick % list.length] : typoDomain(domain);
}

const TLDS = new Set(['com', 'co', 'net', 'org', 'io', 'dev', 'app', 'ai', 'network', 'uk', 'de', 'eu', 'us', 'info', 'biz', 'xyz', 'sh', 'cloud', 'site', 'online', 'tech', 'me', 'pk']);
const HOST_RE = /\b((?:[a-z0-9-]+\.)+([a-z]{2,}))\b/gi;
/** Extract hostnames from free text (emails, URLs, commands). */
export function extractHosts(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(HOST_RE)) {
    const h = m[1].toLowerCase();
    // only real-looking hostnames: skips file names (payroll_2026.xlsx) and SQL names (prod.orders)
    if (!TLDS.has(m[2].toLowerCase())) continue;
    out.add(h);
  }
  return [...out];
}
