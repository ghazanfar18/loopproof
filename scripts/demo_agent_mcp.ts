// A real MCP client that plays "OpsPilot" against a LoopProof server (T27, used in the video).
// Usage: MCP_URL=https://<live>/mcp LP_TOKEN=lp_... node scripts/demo_agent_mcp.ts [--count 6]
// Get the token from /connect. Open /review in the same browser to decide.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { loadScenario } from '../src/demo/scenarioRunner.ts';

const url = process.env.MCP_URL ?? 'http://localhost:8080/mcp';
const token = process.env.LP_TOKEN;
if (!token) {
  console.error('Set LP_TOKEN (create one at /connect).');
  process.exit(1);
}
const countArg = process.argv.indexOf('--count');
const count = countArg > 0 ? Number(process.argv[countArg + 1]) : 6;

const client = new Client({ name: 'opspilot-demo', version: '0.1.0' });
await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
const tools = (await client.listTools()).tools.map((t) => t.name);
console.log(`[opspilot] connected to ${url} · tools: ${tools.join(', ')}`);

const parse = (r: unknown) => JSON.parse((r as { content: { text: string }[] }).content[0].text);
const items = loadScenario().items.filter((i) => i.kind === 'real').slice(0, count);

for (const it of items) {
  const created = parse(
    await client.callTool({
      name: 'request_approval',
      arguments: {
        action_type: it.action_type, title: it.title, summary: it.summary, payload: it.payload,
        risk: it.risk, reversible: !!it.reversible, requester: it.requester,
      },
    }),
  );
  console.log(`[opspilot] → request_approval "${it.title}" (${created.request_id.slice(0, 8)}…) waiting for a human`);
  let d = { status: 'pending' } as { status: string; exec_result?: { provider: string; stdout: string; note?: string }; note?: string };
  while (d.status === 'pending') d = parse(await client.callTool({ name: 'wait_for_decision', arguments: { request_id: created.request_id, timeout_s: 45 } }));
  const exec = d.exec_result ? ` · exec (${d.exec_result.provider}): ${d.exec_result.note ?? d.exec_result.stdout.split('\n')[0]}` : '';
  console.log(`[opspilot] ← ${d.status.toUpperCase()}${d.note ? ` (note: ${d.note})` : ''}${exec}`);
  if (d.status !== 'approved') console.log('[opspilot]   not performing this action.');
  const st = parse(await client.callTool({ name: 'get_oversight_status', arguments: {} }));
  console.log(`[opspilot]   oversight: ${st.health} (score ${st.score}, friction L${st.friction_level}) · ${st.guidance}`);
}
await client.close();
console.log('[opspilot] done.');
