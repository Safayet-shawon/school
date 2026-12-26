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

export async function readProblem(response: Response): Promise<Problem> {
  try {
    return (await response.json()) as Problem;
  } catch {
    return { status: response.status, code: 'server_error', title: response.statusText };
  }
}

export function toProblem(error: unknown): ApiProblem {
  if (error instanceof ApiProblem) return error;
  return new ApiProblem({ status: 0, code: 'network_error', title: 'Request failed' });
}
