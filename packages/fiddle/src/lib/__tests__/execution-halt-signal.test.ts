/**
 * Tests for an escaped RuntimeHaltSignal reaching executeRill's catch path
 *
 * A failing type assertion is a script mistake, so guard and retry let the
 * halt escape. RuntimeHaltSignal exposes errorId as a prototype getter, so it
 * must be handled by the halt branch rather than the RillError-shaped branch.
 */

import { describe, it, expect } from 'vitest';
import { executeRill } from '../execution.js';

// ============================================================
// TESTS
// ============================================================

describe('executeRill escaped RuntimeHaltSignal', () => {
  it.each<[string, string]>([
    ['guard', 'guard { "hello" -> :number }'],
    ['retry', 'retry(attempts: 3) { "hello" -> :number }'],
  ])(
    'routes a halt escaping %s through the halt branch with status fields',
    async (_construct, source) => {
      const state = await executeRill(source);

      expect(state.status).toBe('error');
      expect(state.error?.errorId).toBeNull();
      expect(state.error?.category).toBe('runtime');
      expect(state.error?.message).toBeTruthy();
      expect(state.error?.statusCode).toBe('TYPE_MISMATCH');
      expect(state.error?.statusMessage).toBeTruthy();
      expect(state.error?.statusTrace?.map((f) => f.kind)).not.toContain(
        'guard-caught'
      );
    }
  );
});
