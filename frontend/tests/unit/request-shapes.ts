import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

interface Schema {
  $ref?: string;
  allOf?: Schema[];
  oneOf?: Schema[];
  type?: string | string[];
  required?: string[];
  properties?: Record<string, Schema>;
  items?: Schema;
  enum?: unknown[];
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  pattern?: string;
  format?: string;
}

const contract = parse(readFileSync('../contracts/openapi.yaml', 'utf8'));

function plain(schema: Schema): Schema {
  if (schema.$ref) {
    const name = schema.$ref.split('/').at(-1)!;
    return plain(contract.components.schemas[name]);
  }
  // `oneOf: [something, null]` is how the contract says that something may be missing.
  if (schema.oneOf?.length === 2 && schema.oneOf[1]!.type === 'null') {
    const some = plain(schema.oneOf[0]!);
    return { ...some, type: [some.type ?? []].flat().concat('null') };
  }
  if (!schema.allOf) return schema;
  const parts = schema.allOf.map(plain);
  return {
    type: 'object',
    required: parts.flatMap((part) => part.required ?? []),
    properties: Object.assign({}, ...parts.map((part) => part.properties)),
  };
}

export interface Variant {
  name: string;
  body: unknown;
  /** The field the answer has to name, such as `days.0.periods.0.name`. */
  at: string;
}

type Path = readonly (string | number)[];

function withValue(body: unknown, path: Path, value: unknown): unknown {
  const [key, ...rest] = path;
  if (key === undefined) return value;
  const copy = structuredClone(body ?? {}) as Record<string | number, unknown>;
  const next = withValue(copy[key], rest, value);
  if (next === undefined) delete copy[key];
  else copy[key] = next;
  return copy;
}

const valueAt = (body: unknown, path: Path) =>
  path.reduce<unknown>((value, key) => (value as Record<string | number, unknown>)?.[key], body);

/**
 * Reads the contract of a request and breaks each of its rules once, starting from a body that
 * is right. `atLimit` are bodies that use exactly as much as is allowed.
 */
export function variantsOf(path: string, method: string, good: object) {
  const root: Schema = contract.paths[path][method].requestBody.content['application/json'].schema;
  const broken: Variant[] = [];
  const atLimit: Variant[] = [];

  const visit = (sent: Schema, at: Path, needed: boolean) => {
    const schema = plain(sent);
    const types = [schema.type ?? []].flat();
    const label = at.join('.');
    const put = (into: Variant[], what: string, value: unknown) =>
      into.push({
        name: `${label || 'body'}: ${what}`,
        body: withValue(good, at, value),
        at: label,
      });
    const wrong = (what: string, value: unknown) => put(broken, what, value);

    if (at.length > 0 && needed && typeof at.at(-1) === 'string') wrong('left out', undefined);
    if (!types.includes('null')) wrong('null', null);
    // The kind it is not: a number for words, words for everything else.
    wrong('wrong kind', types.includes('string') || schema.enum ? 7.5 : 'abc');
    if (schema.enum) wrong('not on the list', 'something-else');
    if (schema.pattern) wrong('wrong pattern', '25:99');
    if (schema.format === 'date') wrong('no such day', '2026-11-31');
    if (schema.maxLength !== undefined) {
      put(atLimit, 'as long as allowed', 'ক'.repeat(schema.maxLength));
      wrong('one letter too long', 'ক'.repeat(schema.maxLength + 1));
    }
    if (schema.minLength) wrong('empty', '');
    if (types.includes('integer')) {
      if (schema.minimum !== undefined) {
        put(atLimit, 'smallest', schema.minimum);
        wrong('too small', schema.minimum - 1);
      }
      if (schema.maximum !== undefined) {
        put(atLimit, 'largest', schema.maximum);
        wrong('too large', schema.maximum + 1);
      }
      wrong('a fraction', 1.5);
    }
    if (types.includes('array')) {
      wrong('an object', { length: 1 });
      const first = (valueAt(good, at) as unknown[] | undefined)?.[0];
      const items = plain(schema.items!);
      if (schema.maxItems !== undefined) {
        const many = (count: number) =>
          Array.from({ length: count }, (_, index) =>
            schema.uniqueItems ? (items.type === 'integer' ? index : `item-${index}`) : first,
          );
        put(atLimit, 'as many as allowed', many(schema.maxItems));
        wrong('one too many', many(schema.maxItems + 1));
      }
      if (schema.uniqueItems) wrong('twice the same', [first, first]);
      visit(schema.items!, [...at, 0], true);
    }
    for (const [key, child] of Object.entries(schema.properties ?? {})) {
      visit(child, [...at, key], schema.required?.includes(key) ?? false);
    }
  };
  visit(root, [], true);
  return { broken, atLimit };
}

/** A body of the right kinds throughout. What its words say may still mean nothing. */
export function sampleOf(path: string, method: string): unknown {
  const build = (sent: Schema): unknown => {
    const schema = plain(sent);
    const types = [schema.type ?? []].flat();
    if (schema.enum) return schema.enum[0];
    if (schema.oneOf) return build(schema.oneOf[0]!);
    if (schema.properties || types.includes('object')) {
      return Object.fromEntries(
        Object.entries(schema.properties ?? {}).map(([key, child]) => [key, build(child)]),
      );
    }
    if (types.includes('array')) return [build(schema.items!)];
    if (types.includes('integer') || types.includes('number')) return schema.minimum ?? 1;
    if (types.includes('boolean')) return true;
    if (schema.format === 'date') return '2026-11-17';
    return 'x'.repeat(Math.max(1, schema.minLength ?? 1));
  };
  return build(contract.paths[path][method].requestBody.content['application/json'].schema);
}
