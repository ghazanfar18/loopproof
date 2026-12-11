// Minimal structured JSON logger (keeps dependencies small).
type Rec = Record<string, unknown>;
const quiet = () => process.env.LOG_LEVEL === 'silent' || process.env.VITEST === 'true';
function out(level: string, rec: Rec | string) {
  if (quiet()) return;
  const r = typeof rec === 'string' ? { msg: rec } : rec;
  console.log(JSON.stringify({ level, time: new Date().toISOString(), ...r }));
}
export const log = {
  info: (r: Rec | string) => out('info', r),
  warn: (r: Rec | string) => out('warn', r),
  error: (r: Rec | string) => out('error', r),
};
