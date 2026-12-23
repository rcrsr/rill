/**
 * Evaluation Public API
 *
 * eval/ is a set of plain module-level functions operating over a shared
 * EvalState struct. There are no classes or `this`-based state anywhere
 * in this directory. This file exposes the external wrapper surface
 * (checkAborted, checkAutoExceptions, executeStatement, invokeCallable)
 * that resolves EvalState via getEvalState(ctx) and threads that state
 * into the individual handler functions.
 *
 * Handler files import each other directly. Circular ESM imports between
 * handler files are safe because every cross-handler call happens during
 * evaluation, never at module-init time.
 *
 * See internal/review-evaluator-mixin-architecture-2026-07-15.md for
 * migration history.
 *
 * @internal
 */

import type {
  AnnotatedStatementNode,
  ASTNode,
  SourceLocation,
  StatementNode,
} from '../../../types.js';
import type { RillCallable } from '../callable.js';
import type { RuntimeContext } from '../types/runtime.js';
import type { RillValue } from '../types/structures.js';
import { getEvalState } from './state.js';
import {
  checkAborted as checkAbortedState,
  checkAutoExceptions as checkAutoExceptionsState,
} from './shared.js';
import { executeStatement as executeStatementState } from './handlers/annotations.js';
import {
  createHostRegisteredCheck,
  invokeCallable as invokeCallableState,
} from './handlers/closures.js';
import { brandCallbackArgs } from '../policy/identity.js';

/**
 * Check if execution has been aborted via AbortSignal.
 * Throws RuntimeHaltSignal (code=#DISPOSED, catchable=false) if signal is aborted.
 */
export function checkAborted(ctx: RuntimeContext, node?: ASTNode): void {
  const state = getEvalState(ctx);
  checkAbortedState(state, node);
}

/**
 * Check if the current pipe value matches any autoException pattern.
 * Only checks string values. Throws RuntimeHaltSignal (code=#R999, catchable=false) on match.
 */
export function checkAutoExceptions(
  value: RillValue,
  ctx: RuntimeContext,
  node?: ASTNode
): void {
  const state = getEvalState(ctx);
  checkAutoExceptionsState(state, value, node);
}

/**
 * Execute a statement and return the result.
 * Handles annotations and observability events.
 */
export async function executeStatement(
  stmt: StatementNode | AnnotatedStatementNode,
  ctx: RuntimeContext
): Promise<RillValue> {
  const state = getEvalState(ctx);
  return await executeStatementState(state, stmt);
}

/**
 * Invoke any callable (script or application) with positional arguments.
 *
 * Dispatches to invokeCallable which handles all callable kinds:
 * - ScriptCallable: executes the Rill closure body in a new scope
 * - ApplicationCallable: calls the native fn with optional validation
 *
 * Called by a policed extension method on a script function, the callables
 * in `args` inherit that extension's identity, so the script cannot run one
 * its policy denies.
 *
 * @param callable - The callable to invoke
 * @param args - Positional arguments
 * @param ctx - The runtime context
 * @param location - Optional call site location for error reporting
 */
export async function invokeCallable(
  callable: RillCallable,
  args: RillValue[],
  ctx: RuntimeContext,
  location?: SourceLocation
): Promise<RillValue> {
  if (callable.kind === 'script') {
    brandCallbackArgs(ctx, args, createHostRegisteredCheck(ctx));
  }
  const state = getEvalState(ctx);
  return await invokeCallableState(state, callable, args, location);
}
