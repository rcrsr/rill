import type { RillFunction } from '../../../core/callable.js';
import {
  accessHaltGate,
  throwFatalHostHalt,
} from '../../../core/types/halt.js';
import type { RillValue } from '../../../core/types/structures.js';
import { inferType } from '../../../core/types/registrations.js';
import {
  isDuration,
  isIterator,
  isStream,
} from '../../../core/types/guards.js';
import { requireFixedDuration } from '../../../core/types/duration-limit.js';
import { anyTypeValue } from '../../../core/values.js';
import { getIterableElements } from '../../../core/eval/handlers/collections.js';

/** Time-domain built-in functions: debounce, throttle, sample. */
export const TIME_DOMAIN_FUNCTIONS: Record<string, RillFunction> = {
  /**
   * Suppress rapid stream emissions; emit the latest chunk after `duration`
   * of silence since the last observed chunk.
   *
   * Stream-only: rejects any non-stream, non-iterator input with #INVALID_INPUT.
   * `duration` arg must be a duration value.
   * Expansion is capped at the default iteration ceiling; the expansion halt propagates.
   *
   * Semantics: of all observed chunks, emit only those not followed by
   * another chunk within its duration. With all chunks at the same virtual
   * timestamp (deterministic clock), only the last chunk passes.
   *
   * debounce = emit latest after silence.
   */
  debounce: {
    params: [
      {
        name: 'list',
        type: { kind: 'any' },
        defaultValue: undefined,
        annotations: {},
      },
      {
        name: 'dur',
        type: { kind: 'duration' },
        defaultValue: undefined,
        annotations: {},
      },
    ],
    returnType: anyTypeValue,
    fn: async (args, ctx, location) => {
      const input = args['list'] ?? null;
      const durArg = args['dur'] ?? null;

      const site = {
        location,
        sourceId: ctx.sourceId,
        fn: 'debounce',
      };

      // reject anything that is not a stream or iterator
      if (!isStream(input) && !isIterator(input)) {
        accessHaltGate(input, site);
        throwFatalHostHalt(
          site,
          'INVALID_INPUT',
          `debounce: requires a stream or iterator input, got ${inferType(input)}`
        );
      }

      // duration arg must be a duration value
      if (!isDuration(durArg)) {
        throwFatalHostHalt(
          site,
          'TYPE_MISMATCH',
          `debounce: duration argument must be a duration, got ${inferType(durArg)}`
        );
      }

      const durationMs = requireFixedDuration(durArg, 'debounce', site);
      const node = {
        span: { start: location ?? { line: 0, column: 0, offset: 0 } },
      };

      // Expansion is capped at the default iteration ceiling; its halt propagates
      const elements = await getIterableElements(input, ctx, node);

      if (elements.length === 0) {
        return [];
      }

      // For each chunk: emit it only if no subsequent chunk arrives within
      // `durationMs` of it. In batch mode (static ctx.nowMs or synchronous
      // processing) all chunks share the same timestamp, so the gap between
      // consecutive chunks is 0. Only the last chunk has an Infinity gap
      // (no follower), so only it passes when durationMs > 0.
      const result: RillValue[] = [];
      for (const [i, element] of elements.entries()) {
        // Gap to next chunk: 0 for non-terminal (static clock); Infinity for last.
        const tGap = i + 1 < elements.length ? 0 : Infinity;
        // Emit if silence gap (time to next chunk) meets or exceeds durationMs.
        if (tGap >= durationMs) {
          result.push(element);
        }
      }

      return result;
    },
  },

  /**
   * Limit stream emission to at most one chunk per `duration` interval.
   * The first chunk in each interval passes; subsequent chunks in the same
   * interval are suppressed.
   *
   * Stream-only: rejects any non-stream, non-iterator input with #INVALID_INPUT.
   * `duration` arg must be a duration value.
   * Expansion is capped at the default iteration ceiling; the expansion halt propagates.
   *
   * throttle = first-of-interval.
   */
  throttle: {
    params: [
      {
        name: 'list',
        type: { kind: 'any' },
        defaultValue: undefined,
        annotations: {},
      },
      {
        name: 'dur',
        type: { kind: 'duration' },
        defaultValue: undefined,
        annotations: {},
      },
    ],
    returnType: anyTypeValue,
    fn: async (args, ctx, location) => {
      const input = args['list'] ?? null;
      const durArg = args['dur'] ?? null;

      const site = {
        location,
        sourceId: ctx.sourceId,
        fn: 'throttle',
      };

      // reject anything that is not a stream or iterator
      if (!isStream(input) && !isIterator(input)) {
        accessHaltGate(input, site);
        throwFatalHostHalt(
          site,
          'INVALID_INPUT',
          `throttle: requires a stream or iterator input, got ${inferType(input)}`
        );
      }

      // duration arg must be a duration value
      if (!isDuration(durArg)) {
        throwFatalHostHalt(
          site,
          'TYPE_MISMATCH',
          `throttle: duration argument must be a duration, got ${inferType(durArg)}`
        );
      }

      const durationMs = requireFixedDuration(durArg, 'throttle', site);
      const node = {
        span: { start: location ?? { line: 0, column: 0, offset: 0 } },
      };

      // Expansion is capped at the default iteration ceiling; its halt propagates
      const elements = await getIterableElements(input, ctx, node);

      if (elements.length === 0) {
        return [];
      }

      const result: RillValue[] = [];
      // Gate tracks the earliest time the next chunk is allowed through.
      let nextAllowedMs = -Infinity;

      for (const element of elements) {
        // Static clock: all chunks share timestamp 0 (batch processing, no Date.now()).
        const tChunk = 0;
        if (tChunk >= nextAllowedMs) {
          result.push(element);
          nextAllowedMs = tChunk + durationMs;
        }
      }

      return result;
    },
  },

  /**
   * Emit the latest seen chunk at fixed `duration` intervals.
   *
   * Stream-only: rejects any non-stream, non-iterator input with #INVALID_INPUT.
   * `duration` arg must be a duration value.
   * Expansion is capped at the default iteration ceiling; the expansion halt propagates.
   *
   * sample = latest-at-interval. Under batch (synchronous) semantics all
   * chunks arrive at once, so the last chunk is emitted as the single sample.
   */
  sample: {
    params: [
      {
        name: 'list',
        type: { kind: 'any' },
        defaultValue: undefined,
        annotations: {},
      },
      {
        name: 'dur',
        type: { kind: 'duration' },
        defaultValue: undefined,
        annotations: {},
      },
    ],
    returnType: anyTypeValue,
    fn: async (args, ctx, location) => {
      const input = args['list'] ?? null;
      const durArg = args['dur'] ?? null;

      const site = {
        location,
        sourceId: ctx.sourceId,
        fn: 'sample',
      };

      // reject anything that is not a stream or iterator
      if (!isStream(input) && !isIterator(input)) {
        accessHaltGate(input, site);
        throwFatalHostHalt(
          site,
          'INVALID_INPUT',
          `sample: requires a stream or iterator input, got ${inferType(input)}`
        );
      }

      // duration arg must be a duration value
      if (!isDuration(durArg)) {
        throwFatalHostHalt(
          site,
          'TYPE_MISMATCH',
          `sample: duration argument must be a duration, got ${inferType(durArg)}`
        );
      }

      requireFixedDuration(durArg, 'sample', site);
      const node = {
        span: { start: location ?? { line: 0, column: 0, offset: 0 } },
      };

      // Expansion is capped at the default iteration ceiling; its halt propagates
      const elements = await getIterableElements(input, ctx, node);

      const latest = elements.at(-1);
      if (latest === undefined) {
        return [];
      }

      // Static clock: all chunks share timestamp 0 (batch processing, no
      // Date.now()), so every element falls into the same interval window
      // and the latest-seen value at that checkpoint is the last element.
      return [latest];
    },
  },
};
