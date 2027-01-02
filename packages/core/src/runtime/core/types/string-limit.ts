/**
 * String length limit.
 *
 * The longest string the runtime can hold is an implementation limit. Every
 * operation that builds a string from script values runs its work here, so an
 * over-long result halts with a code instead of escaping as a raw RangeError.
 */

import { throwCatchableHostHalt, type TypeHaltSite } from './halt.js';

/**
 * Run `build`, halting catchably with `#INVALID_INPUT` when it would produce a
 * string past the maximum length. `operation` leads the halt message. Every
 * other error propagates unchanged.
 */
export function buildString<T>(
  site: TypeHaltSite,
  operation: string,
  build: () => T
): T {
  try {
    return build();
  } catch (e) {
    // The message of an over-long string differs between engines, so every
    // RangeError counts except a call-stack overflow.
    if (e instanceof RangeError && !/call stack|recursion/i.test(e.message)) {
      throwCatchableHostHalt(
        site,
        'INVALID_INPUT',
        `${operation}: result is a string too large to allocate`
      );
    }
    throw e;
  }
}
