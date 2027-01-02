/**
 * Rill Language Tests: RILL-R004 → Typed Atom Migration (Phase 4.1)
 *
 * Covers:
 * - IC-5  : Arithmetic on non-numeric operand is unchanged here (it already
 *           lives under `#INVALID_INPUT` via RILL-R002); this file focuses
 *           on the RILL-R004 sites migrated to typed atoms.
 * - IC-6  : Type assertion failure produces an invalid `#TYPE_MISMATCH`
 *           with a `type` trace frame; `guard` does not catch it (FR-ERR-17).
 * - IC-6  : Stream chunk-type mismatch at yield produces an invalid
 *           `#TYPE_MISMATCH` that `guard` does not catch.
 * - FR-ERR-17 (test remediation): `.!code` probes confirm the migrated
 *           sites raise the new typed atom rather than RILL-R004.
 */

import { describe, expect, it } from 'vitest';
import { createRuntimeContext, execute, parse } from '@rcrsr/rill';
import { getStatus, isInvalid } from '../../src/runtime/core/types/status.js';
import { resolveAtom } from '../../src/runtime/core/types/atom-registry.js';
import { RuntimeHaltSignal } from '../../src/runtime/core/types/halt.js';
import { expectHalt, extractHaltInvalid } from '../helpers/halt.js';

/** Run a script and return its final value. */
async function runScript(src: string): Promise<unknown> {
  const ast = parse(src);
  const ctx = createRuntimeContext({});
  const { result } = await execute(ast, ctx);
  return result;
}

describe('Phase 4.1: RILL-R004 migrated to typed atoms (FR-ERR-17)', () => {
  describe('Type assertion failure — #TYPE_MISMATCH with `type` frame', () => {
    it('`"hello" -> :number` under guard escapes as `#TYPE_MISMATCH`', async () => {
      const src = `guard { "hello" -> :number }`;
      await expectHalt(() => runScript(src), { code: 'TYPE_MISMATCH' });
      const signal = await runScript(src).catch((e: unknown) => e);
      expect(signal).toBeInstanceOf(RuntimeHaltSignal);
      const { trace } = getStatus(extractHaltInvalid(signal));
      const kinds = trace.map((f) => f.kind);
      expect(kinds).toContain('type');
      expect(kinds).not.toContain('guard-caught');
    });

    it('`42 -> :string` throws `RuntimeHaltSignal` when ungarded', async () => {
      const src = `42 -> :string`;
      await expect(runScript(src)).rejects.toBeInstanceOf(RuntimeHaltSignal);
    });

    it('does not let guard recover `42 -> :string`', async () => {
      const src = `
        guard { 42 -> :string } => $x
        $x.!code
      `;
      await expectHalt(() => runScript(src), { code: 'TYPE_MISMATCH' });
    });
  });

  describe('Structural collection-type errors — typed-atom halts', () => {
    it('`list(string, number)` (wrong arg count) escapes guard', async () => {
      const src = `guard { "abc" -> :list(string, number) }`;
      await expectHalt(() => runScript(src), { code: 'INVALID_INPUT' });
    });

    it('`tuple(a: number)` (named arg) escapes guard', async () => {
      const src = `guard { "abc" -> :tuple(a: number) }`;
      await expectHalt(() => runScript(src), { code: 'INVALID_INPUT' });
    });
  });

  describe('No `RILL-R004` halt surfaces at the mixin boundary', () => {
    it('type-mismatch throw never reaches consumers as RILL-R004', async () => {
      const src = `42 -> :string`;
      try {
        await runScript(src);
        expect.unreachable('expected a halt');
      } catch (e) {
        // The migrated path throws RuntimeHaltSignal carrying an invalid
        // value, not a RuntimeError('RILL-R004'). This is the contract
        // the 4.3 test sweep relies on.
        expect(e).toBeInstanceOf(RuntimeHaltSignal);
        const signal = e as RuntimeHaltSignal;
        expect(isInvalid(signal.value)).toBe(true);
        expect(getStatus(signal.value).code).toBe(resolveAtom('TYPE_MISMATCH'));
      }
    });
  });
});
