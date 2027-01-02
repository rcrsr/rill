/**
 * Every place in `src/` that can raise a catchable halt, counted per file.
 *
 * A halt is catchable only when no probe, comparison, or source text could
 * have ruled it out. A new site, or one that disappears, changes a count here
 * and needs its reason recorded. Conditional sites, which pick the catchable
 * builder at run time, count once. `throwAccessHalt` sites are not listed:
 * reading a host-invalidated value is always catchable.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

interface Sites {
  readonly count: number;
  readonly reason: string;
}

const CATCHABLE_SITES: Readonly<Record<string, Sites>> = {
  'runtime/core/callable.ts': { count: 1, reason: 'host failure' },
  'runtime/core/values.ts': { count: 1, reason: 'content with no probe' },
  'runtime/core/eval/shared.ts': { count: 1, reason: 'host timeout' },
  'runtime/core/eval/handlers/closures.ts': {
    count: 1,
    reason: 'policy denial',
  },
  'runtime/core/eval/handlers/collections.ts': {
    count: 3,
    reason: 'non-finite or callable chunk, or chunk type mismatch',
  },
  'runtime/core/eval/handlers/conversion.ts': {
    count: 2,
    reason: 'content with no probe, bare or in a nested part',
  },
  'runtime/core/eval/handlers/core.ts': {
    count: 1,
    reason: 'parse recovery',
  },
  'runtime/core/eval/handlers/expressions.ts': {
    count: 1,
    reason: 'arithmetic overflow',
  },
  'runtime/core/eval/handlers/recovery.ts': {
    count: 1,
    reason: 'time bound',
  },
  'runtime/core/eval/handlers/use.ts': {
    count: 9,
    reason: 'resolver missing or failing',
  },
  'runtime/core/policy/identity.ts': {
    count: 1,
    reason: 'extension past the member cap',
  },
  'runtime/core/policy/transforms.ts': {
    count: 1,
    reason: 'policy transform cycle',
  },
  'runtime/core/types/string-limit.ts': {
    count: 1,
    reason: 'string past the maximum length',
  },
  'runtime/core/types/duration-limit.ts': {
    count: 2,
    reason: 'unparsable duration text, or duration past its range',
  },
  'runtime/core/types/registrations.ts': {
    count: 2,
    reason: 'content with no probe',
  },
  'runtime/core/types/protocols/atom.ts': {
    count: 2,
    reason: 'unparsable atom name',
  },
  'runtime/core/types/protocols/datetime.ts': {
    count: 3,
    reason: 'unparsable or out-of-range datetime',
  },
  'runtime/core/types/protocols/duration.ts': {
    count: 2,
    reason: 'unparsable or out-of-range duration',
  },
  'runtime/core/types/protocols/string.ts': {
    count: 2,
    reason: 'content with no probe',
  },
  'runtime/ext/builtins/shared.ts': {
    count: 1,
    reason: 'chunk type mismatch in an untyped stream',
  },
  'runtime/ext/builtins/functions/core.ts': {
    count: 1,
    reason: 'value JSON does not carry',
  },
  'runtime/ext/builtins/functions/temporal.ts': {
    count: 1,
    reason: 'non-integer host clock',
  },
  'runtime/ext/builtins/methods/bodies.ts': {
    count: 4,
    reason: 'invalid regex pattern',
  },
  'runtime/ext/builtins/temporal/construct.ts': {
    count: 5,
    reason: 'unparsable, out-of-range, or host-timezone datetime',
  },
  'runtime/ext/builtins/temporal/methods.ts': {
    count: 3,
    reason: 'temporal value past its range, or non-finite host timezone',
  },
};

const SRC = join(__dirname, '../../src');
const HALT_MODULE = 'runtime/core/types/halt.ts';

/** Source of every module under `src/`, without imports and comment lines. */
const SOURCES: ReadonlyArray<readonly [string, string]> = readdirSync(SRC, {
  recursive: true,
  encoding: 'utf8',
})
  .filter((path) => path.endsWith('.ts'))
  .map((path) => {
    const code = readFileSync(join(SRC, path), 'utf8')
      .replace(/^import\b[^;]*;/gm, '')
      .replace(/^\s*(\/\/|\/\*|\*).*$/gm, '');
    return [relative(SRC, join(SRC, path)).split(sep).join('/'), code] as const;
  });

const OUTSIDE_HALT_MODULE = SOURCES.filter(([path]) => path !== HALT_MODULE);

const CATCHABLE_BUILDER = /\bthrowCatchable(?:Host|Type)Halt\b/g;

describe('catchable halt sites', () => {
  it('matches the recorded count in every file', () => {
    const actual = OUTSIDE_HALT_MODULE.map(
      ([path, code]) =>
        [path, code.match(CATCHABLE_BUILDER)?.length ?? 0] as const
    ).filter(([, count]) => count > 0);

    expect(Object.fromEntries(actual)).toEqual(
      Object.fromEntries(
        Object.entries(CATCHABLE_SITES).map(([path, s]) => [path, s.count])
      )
    );
  });

  it('constructs a catchable signal only in the halt module', () => {
    const offenders = OUTSIDE_HALT_MODULE.filter(([, code]) =>
      [...code.matchAll(/new RuntimeHaltSignal\(([\s\S]*?)\);/g)].some(
        ([, args]) => {
          const flag = (args ?? '')
            .replace(/,\s*$/, '')
            .split(',')
            .pop()
            ?.trim();
          return flag !== 'false' && !/^[\w.]+\.catchable$/.test(flag ?? '');
        }
      )
    ).map(([path]) => path);

    expect(offenders).toEqual([]);
  });

  it('raises no step, depth, or in-flight limit as catchable', () => {
    const offenders = OUTSIDE_HALT_MODULE.filter(([, code]) =>
      [...code.matchAll(CATCHABLE_BUILDER)].some((match) => {
        const end = code.indexOf(');', match.index);
        return code.slice(match.index, end).includes('RILL_R010');
      })
    ).map(([path]) => path);

    expect(offenders).toEqual([]);
  });
});
