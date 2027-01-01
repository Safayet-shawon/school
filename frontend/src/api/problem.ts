import type { Problem, ProblemCode } from './types';

/** Every failed request surfaces as this, including ones that never reached a server. */
export class ApiProblem extends Error {
  readonly status: number;
  readonly code: ProblemCode;
  readonly fields: Record<string, string>;

  constructor(problem: Problem) {
    super(problem.title);
    this.name = 'ApiProblem';
    this.status = problem.status;
    this.code = problem.code;
    this.fields = problem.fields ?? {};
  }

  /** Retrying cannot fix a 4xx: the request itself has to change. */
  get retryable() {
    return this.status === 0 || this.status >= 500;
  }
}

const codes: Record<ProblemCode, true> = {
  invalid_credentials: true,
  account_locked: true,
  session_expired: true,
  forbidden: true,
  not_found: true,
  validation_failed: true,
  conflict: true,
  context_changed: true,
  server_error: true,
  network_error: true,
  stale_record: true,
  duplicate: true,
  in_use: true,
  record_locked: true,
  escalation: true,
  schedule_conflict: true,
};

/** What a status means when something between the browser and the API answered instead. */
const codeOfStatus: Record<number, ProblemCode> = {
  401: 'session_expired',
  403: 'forbidden',
  404: 'not_found',
  409: 'conflict',
  413: 'validation_failed',
  422: 'validation_failed',
};

/** The problem the API described. A page of a gateway or anything else becomes a plain one. */
export async function readProblem(response: Response): Promise<Problem> {
  const { status, statusText } = response;
  const sent = (await response.json().catch(() => null)) as Partial<Problem> | null;
  const isOurs = typeof sent?.code === 'string' && Object.hasOwn(codes, sent.code);
  if (!isOurs) return { status, code: codeOfStatus[status] ?? 'server_error', title: statusText };
  const isNamed = typeof sent.fields === 'object' && sent.fields !== null;
  const fields = Object.entries(isNamed ? sent.fields! : {}).filter(
    ([, code]) => typeof code === 'string',
  );
  return {
    status,
    code: sent.code!,
    title: typeof sent.title === 'string' ? sent.title : statusText,
    ...(fields.length > 0 ? { fields: Object.fromEntries(fields) } : {}),
  };
}

export function toProblem(error: unknown): ApiProblem {
  if (error instanceof ApiProblem) return error;
  return new ApiProblem({ status: 0, code: 'network_error', title: 'Request failed' });
}
