// DecoyFirewall (TRD §7). Decoys must never reach an agent, an executor or any external API.
import type { RequestRow } from '../db/db.ts';

export class DecoyLeakError extends Error {
  constructor(id: string, where: string) {
    super(`DecoyFirewall: request ${id} is a drill and must never reach ${where}`);
    this.name = 'DecoyLeakError';
  }
}

const MINT = Symbol('real-request-token');

/** Proof that a request passed the firewall. Only `passFirewall` can create one. */
export class RealRequestToken {
  readonly requestId: string;
  constructor(key: symbol, requestId: string) {
    if (key !== MINT) throw new Error('RealRequestToken can only be minted by the firewall');
    this.requestId = requestId;
    Object.freeze(this);
  }
}

/** The single mint point. Throws for anything that is not a real request. */
export function passFirewall(req: Pick<RequestRow, 'id' | 'kind'>, where = 'forwardDecision'): RealRequestToken {
  if (req.kind !== 'real') throw new DecoyLeakError(req.id, where);
  return new RealRequestToken(MINT, req.id);
}

export function assertToken(token: unknown, req: Pick<RequestRow, 'id' | 'kind'>, where: string): void {
  if (!(token instanceof RealRequestToken) || token.requestId !== req.id || req.kind !== 'real') {
    throw new DecoyLeakError(req.id, where);
  }
}

/** Fields that must never be sent to a browser before a decision. */
export const SECRET_FIELDS = ['kind', 'source_request_id', 'mutation_json', 'mutation', 'simulated_effect_json'] as const;
