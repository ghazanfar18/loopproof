import { randomBytes } from 'node:crypto';
import express from 'express';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AppContext } from './context.ts';
import { apiRouter } from './api.ts';
import { mcpRouter } from './mcp.ts';
import { agentCard, mcpServerCard } from './wellknown.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
export const WEB_DIST = path.resolve(here, '../../web/dist');

export function createApp(ctx: AppContext) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  const limiter = rateLimit({ windowMs: 60_000, limit: Number(ctx.env.RATE_LIMIT_PER_MIN ?? 300), standardHeaders: 'draft-8', legacyHeaders: false });

  app.get('/healthz', (_req, res) => {
    res.json({ ok: true, service: 'loopproof', version: '0.1.0' });
  });

  // MCP: any origin (it is for agents), token required.
  app.use('/mcp', (req, res, next) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID');
    res.set('Access-Control-Allow-Methods', 'POST, GET, DELETE, OPTIONS');
    res.set('Access-Control-Expose-Headers', 'Mcp-Session-Id');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use('/mcp', limiter, express.json({ limit: '256kb' }));
  app.use(mcpRouter(ctx));

  // Reviewer API: same-origin, cookie session.
  app.use('/api', limiter, express.json({ limit: '64kb' }), cookieParser(ctx.env.SESSION_SECRET || randomBytes(32).toString('hex')), apiRouter(ctx));

  // Discovery cards (Wellknown, A2A, MCP registries).
  app.get('/.well-known/agent-card.json', (_req, res) => {
    res.json(agentCard(ctx.publicBaseUrl));
  });
  app.get(['/.well-known/mcp/server-card.json', '/.well-known/mcp.json'], (_req, res) => {
    res.json(mcpServerCard(ctx.publicBaseUrl));
  });

  // Built React app with SPA fallback.
  if (fs.existsSync(WEB_DIST)) {
    app.use(express.static(WEB_DIST, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api|mcp|\.well-known).*/, (_req, res) => {
      res.sendFile(path.join(WEB_DIST, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.type('text').send('Hello LoopProof. Build the web app with `npm run build` (or run `npm run dev`).');
    });
  }
  return app;
}
