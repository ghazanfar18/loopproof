import { openDb, type DB } from '../db/db.ts';
import { ApprovalService } from '../core/approvalService.ts';
import { DecoyEngine } from '../core/decoyEngine.ts';
import { Executor } from '../core/executor.ts';
import { schedulerConfigFromEnv } from '../core/scheduler.ts';
import { llmFromEnv, type LLMProvider } from '../adapters/llm/index.ts';
import { LocalSimProvider, type SandboxProvider } from '../adapters/sandbox/index.ts';
import { SandcoveryProvider } from '../adapters/sandbox/sandcovery.ts';
import { NullRegistry, WellknownRegistry, type RegistryProvider } from '../adapters/registry/index.ts';
import { MUTATION_FAMILIES, type MutationFamily } from '../core/types.ts';
import { log } from './log.ts';

export interface AppContext {
  db: DB;
  svc: ApprovalService;
  llm: LLMProvider;
  sandbox: SandboxProvider;
  registry: RegistryProvider;
  publicBaseUrl: string;
  env: NodeJS.ProcessEnv;
}

export function createContext(
  o: { env?: NodeJS.ProcessEnv; db?: DB; llm?: LLMProvider; sandbox?: SandboxProvider; registry?: RegistryProvider } = {},
): AppContext {
  const env = o.env ?? process.env;
  const db = o.db ?? openDb(env.DATABASE_PATH);
  const llm = o.llm ?? llmFromEnv(env);
  const sandbox = o.sandbox ?? (env.SANDCOVERY_API_KEY ? new SandcoveryProvider(env.SANDCOVERY_API_KEY, env.SANDCOVERY_SLUG || undefined) : new LocalSimProvider());
  const registry = o.registry ?? (env.REGISTRY === 'none' ? new NullRegistry() : new WellknownRegistry(db, env.WELLKNOWN_API_KEY || undefined));
  const forced = env.FORCE_DECOY_FAMILY && (MUTATION_FAMILIES as readonly string[]).includes(env.FORCE_DECOY_FAMILY)
    ? (env.FORCE_DECOY_FAMILY as MutationFamily)
    : undefined;
  const svc = new ApprovalService({
    db,
    engine: new DecoyEngine({ llm }),
    executor: new Executor(sandbox),
    scheduler: schedulerConfigFromEnv(env),
    forcedFamily: forced,
  });
  const publicBaseUrl = (env.PUBLIC_BASE_URL || env.RENDER_EXTERNAL_URL || (env.RAILWAY_PUBLIC_DOMAIN && `https://${env.RAILWAY_PUBLIC_DOMAIN}`) || `http://localhost:${env.PORT || 8080}`).replace(/\/$/, '');
  log.info({ msg: 'providers', llm: llm.name, sandbox: sandbox.name, registry: registry.name, forced_family: forced ?? null });
  return { db, svc, llm, sandbox, registry, publicBaseUrl, env };
}
