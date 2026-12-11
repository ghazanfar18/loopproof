// Discovery documents: an A2A-style Agent Card and an MCP server card, plus the Wellknown submit manifest.
const DESCRIPTION =
  'LoopProof is an MCP approval gateway for AI agents. Agents request human approval for consequential actions; ' +
  'LoopProof occasionally injects harmless near-miss decoys (never executed) to measure whether human oversight is still real, ' +
  'adds friction when attention drops, and exports a hash-chained oversight report.';

const SKILLS = [
  { id: 'request_approval', name: 'request_approval', description: 'Ask a human to approve one consequential action (payment, email, shell, access, database).', tags: ['approval', 'human-in-the-loop'] },
  { id: 'wait_for_decision', name: 'wait_for_decision', description: 'Long-poll for the reviewer decision on a request.', tags: ['approval'] },
  { id: 'get_oversight_status', name: 'get_oversight_status', description: 'Reviewer attention (good/degraded/poor), friction level and pacing guidance.', tags: ['oversight', 'safety'] },
  { id: 'list_my_requests', name: 'list_my_requests', description: 'List approval requests created with this token.', tags: ['approval'] },
];

export const REPO_URL = process.env.REPO_URL || 'https://github.com/ghazanfar18/loopproof';

export function agentCard(base: string) {
  return {
    protocolVersion: '0.3.0',
    name: 'LoopProof',
    description: DESCRIPTION,
    url: `${base}/mcp`,
    preferredTransport: 'JSONRPC',
    version: '0.1.0',
    provider: { organization: 'LoopProof (Agent Stack 48 hackathon project)', url: base },
    documentationUrl: REPO_URL,
    capabilities: { streaming: false, pushNotifications: false },
    defaultInputModes: ['application/json'],
    defaultOutputModes: ['application/json'],
    securitySchemes: { bearer: { type: 'http', scheme: 'bearer', description: 'Per-session lp_… token from /connect' } },
    security: [{ bearer: [] }],
    skills: SKILLS.map((s) => ({ ...s, examples: [] })),
  };
}

export function mcpServerCard(base: string) {
  return {
    name: 'loopproof',
    title: 'LoopProof approval gateway',
    version: '0.1.0',
    description: DESCRIPTION,
    remotes: [{ type: 'streamable-http', url: `${base}/mcp`, headers: [{ name: 'Authorization', value: 'Bearer lp_…', isRequired: true, isSecret: true }] }],
    tools: SKILLS.map((s) => s.name),
    prompts: ['approval_etiquette'],
    repository: { url: REPO_URL, source: 'github' },
  };
}

/** Body for Wellknown POST /submit (manifest form, https://wellknown.network/docs/submit). */
export function wellknownManifest(base: string) {
  return {
    manifest: {
      name: 'LoopProof',
      kind: 'mcp_server',
      summary: 'MCP approval gateway that slips harmless near-miss decoys into an agent’s approval queue to prove human oversight is real.',
      description: DESCRIPTION,
      homepage: base,
      repository: REPO_URL,
      publisher: { name: 'LoopProof', url: base },
      protocols: ['mcp'],
      tags: ['human-in-the-loop', 'approval', 'oversight', 'safety', 'mcp'],
      endpoints: [{ url: `${base}/mcp`, type: 'mcp_streamable_http', auth: 'bearer' }],
      pricing: { model: 'free' },
      skills: SKILLS.map(({ name, description, tags }) => ({ name, description, tags })),
    },
  };
}
