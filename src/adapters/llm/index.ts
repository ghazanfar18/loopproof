import { GoogleGenAI } from '@google/genai';

export interface LLMProvider {
  name: string;
  generateJSON<T>(system: string, user: string, jsonSchema: object, timeoutMs: number): Promise<T>;
}

export class NullProvider implements LLMProvider {
  name = 'none';
  async generateJSON<T>(): Promise<T> {
    throw new Error('LLM not configured');
  }
}

function withTimeout<T>(p: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const ac = new AbortController();
  let timer: NodeJS.Timeout;
  return Promise.race([
    p(ac.signal),
    new Promise<T>((_, rej) => {
      timer = setTimeout(() => {
        ac.abort();
        rej(new Error(`LLM timeout after ${ms} ms`));
      }, ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

export class GeminiProvider implements LLMProvider {
  name: string;
  private ai: GoogleGenAI;
  private model: string;
  constructor(apiKey: string, model: string) {
    this.ai = new GoogleGenAI({ apiKey });
    this.model = model;
    this.name = `gemini:${model}`;
  }
  async generateJSON<T>(system: string, user: string, jsonSchema: object, timeoutMs: number): Promise<T> {
    return withTimeout(async (signal) => {
      const res = await this.ai.models.generateContent({
        model: this.model,
        contents: user,
        config: {
          systemInstruction: system,
          responseMimeType: 'application/json',
          responseJsonSchema: jsonSchema,
          temperature: 0.7,
          abortSignal: signal,
        },
      });
      return JSON.parse(res.text ?? '') as T;
    }, timeoutMs);
  }
}

export class AnthropicProvider implements LLMProvider {
  name: string;
  private apiKey: string;
  private model: string;
  constructor(apiKey: string, model: string) {
    this.apiKey = apiKey;
    this.model = model;
    this.name = `anthropic:${model}`;
  }
  async generateJSON<T>(system: string, user: string, jsonSchema: object, timeoutMs: number): Promise<T> {
    return withTimeout(async (signal) => {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal,
        headers: { 'x-api-key': this.apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          max_tokens: 800,
          system: `${system}\nReply with ONLY a JSON object matching this JSON schema:\n${JSON.stringify(jsonSchema)}`,
          messages: [{ role: 'user', content: user }],
        }),
      });
      if (!r.ok) throw new Error(`Anthropic HTTP ${r.status}`);
      const body = (await r.json()) as { content: { type: string; text?: string }[] };
      const text = body.content.find((c) => c.type === 'text')?.text ?? '';
      return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as T;
    }, timeoutMs);
  }
}

export function llmFromEnv(env = process.env): LLMProvider {
  if (env.GEMINI_API_KEY && env.LLM_MODEL) return new GeminiProvider(env.GEMINI_API_KEY, env.LLM_MODEL);
  if (env.ANTHROPIC_API_KEY && env.LLM_MODEL) return new AnthropicProvider(env.ANTHROPIC_API_KEY, env.LLM_MODEL);
  return new NullProvider();
}
