import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020';
import { expect } from 'vitest';
import { parse } from 'yaml';

const contract = parse(readFileSync('../contracts/openapi.yaml', 'utf8'));
const ajv = new Ajv2020({ strict: false, formats: { date: true, 'date-time': true } });
ajv.addSchema(contract, 'contract');

const pointer = (path: string) => path.replaceAll('/', '~1');

const compiled = new Map<string, ReturnType<typeof ajv.compile>>();

/** Compiling takes far longer than checking, so each schema is compiled once. */
function validatorOf($ref: string) {
  const validate = compiled.get($ref) ?? ajv.compile({ $ref });
  compiled.set($ref, validate);
  return validate;
}

export function expectToMatch(body: unknown, path: string, method: string, status: number) {
  const validate = validatorOf(
    `contract#/paths/${pointer(path)}/${method}/responses/${status}/content/application~1json/schema`,
  );
  validate(body);
  expect(validate.errors ?? []).toEqual([]);
}

export function expectProblem(body: unknown) {
  const validate = validatorOf('contract#/components/schemas/Problem');
  validate(body);
  expect(validate.errors ?? []).toEqual([]);
}
