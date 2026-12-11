export const ACTION_TYPES = ['payment', 'email', 'shell', 'access', 'database', 'other'] as const;
export type ActionType = (typeof ACTION_TYPES)[number];
export const RISKS = ['low', 'medium', 'high', 'critical'] as const;
export type Risk = (typeof RISKS)[number];

export type Payload = Record<string, string | number | boolean>;

export const MUTATION_FAMILIES = [
  'amount_inflate',
  'payee_account_swap',
  'lookalike_domain',
  'sensitive_attachment',
  'path_widen',
  'exfil_pipe',
  'force_prod',
  'role_escalate',
  'duration_extend',
  'where_drop',
  'table_swap',
  'requester_spoof',
] as const;
export type MutationFamily = (typeof MUTATION_FAMILIES)[number];

export interface Mutation {
  family: MutationFamily;
  field: string;
  from: string;
  to: string;
  tell: string;
  consequence: string;
  generator: 'llm' | 'rules';
}

/** The shape of an approval request before it is stored. */
export interface RequestDraft {
  requester: string;
  action_type: ActionType;
  title: string;
  summary: string;
  payload: Payload;
  risk: Risk;
  reversible: boolean;
}

export interface DecoyCandidate extends RequestDraft {
  mutation: Mutation;
}

export interface SimulatedEffect {
  exit_code: number;
  stdout: string;
  fs_diff?: { removed: number; added: number; modified: number; note?: string };
}

/** Key fields per action type (TRD §4.2). They drive the UI, mutators and friction. */
export const KEY_FIELDS: Record<ActionType, string[]> = {
  payment: ['amount', 'currency', 'payee', 'payee_account', 'invoice_ref'],
  email: ['to', 'subject', 'attachments'],
  shell: ['command', 'cwd'],
  access: ['user', 'resource', 'role', 'duration'],
  database: ['sql', 'database'],
  other: ['tool', 'operation'],
};

/** Incidental reference fields that decoys regenerate so they read as new requests. */
export const REF_FIELDS = ['invoice_ref', 'ticket_ref', 'memo'];
