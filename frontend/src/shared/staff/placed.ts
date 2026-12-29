import { ApiProblem } from '@/api/problem';

/**
 * A form can show rows that are not sent. A refusal counts only the sent ones, so it is moved
 * to the row people see. `rows` holds the place of every sent row in the form.
 */
export function placed(error: unknown, list: string, rows: readonly number[]) {
  if (!(error instanceof ApiProblem)) return error;
  const fields = Object.fromEntries(
    Object.entries(error.fields).map(([key, code]) => {
      const [name, index, ...rest] = key.split('.');
      const place = name === list ? rows[Number(index)] : undefined;
      return [place === undefined ? key : [list, place, ...rest].join('.'), code];
    }),
  );
  return new ApiProblem({
    title: error.message,
    status: error.status,
    code: error.code,
    fields,
  });
}
