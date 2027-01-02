/**
 * Conditionals, Loops, and Blocks
 *
 * Handles control flow constructs:
 * - Conditionals (if-else)
 * - While loops
 * - Do-while loops
 * - Block expressions
 * - Body evaluation
 *
 * Interface requirements (from spec):
 * - evaluateConditional(node) -> Promise<RillValue>
 * - evaluateWhileLoop(node) -> Promise<RillValue>
 * - evaluateDoWhileLoop(node) -> Promise<RillValue>
 * - evaluateBody(node) -> Promise<RillValue>
 * - evaluateBodyExpression(node) -> Promise<RillValue>
 *
 * Error Handling:
 * - Non-boolean conditions halt with a non-catchable RuntimeHaltSignal (RILL-R002)
 * - BreakSignal/ReturnSignal are caught and handled appropriately
 * - Body evaluation errors propagate correctly
 *
 * @internal
 */

import type {
  ConditionalNode,
  WhileLoopNode,
  DoWhileLoopNode,
  BlockNode,
  BodyNode,
  AssertNode,
  ErrorNode,
} from '../../../../types.js';
import type { RillValue } from '../../types/structures.js';
import { inferType } from '../../types/registrations.js';
import { createChildContext } from '../../context.js';
import { setPipe } from '../../types/declared.js';
import { BreakSignal, ReturnSignal } from '../../signals.js';
import {
  throwErrorHalt,
  accessHaltGate,
  throwFatalHostHalt,
  type TypeHaltSite,
} from '../../types/halt.js';
import type { EvalState } from '../state.js';
import { ERROR_IDS, ERROR_ATOMS } from '../../../../error-registry.js';
import {
  DEFAULT_MAX_ITERATIONS,
  getNodeLocation,
  checkAborted,
  maybeYield,
  withChildScope,
} from '../shared.js';
import { executeStatement } from './annotations.js';
import {
  evaluateConstructOptions,
  type ConstructOptions,
} from './construct-options.js';
import {
  evaluateExpression,
  evaluatePostfixExpr,
  evaluatePipeChain,
} from './core.js';
import { evaluateString } from './literals.js';
import { evaluateTypeAssertionCarried, evaluateTypeCheck } from './types.js';
import { evaluateGroupedExpr } from './expressions.js';
import { runInStreamScope } from '../invocation/stream-closures.js';

/**
 * Evaluate conditional expression (ternary if-else).
 *
 * Syntax:
 *   cond ? then ! else     - explicit condition
 *   $ -> ? then ! else     - piped conditional ($ is condition)
 *
 * Condition must evaluate to boolean. Branches create child scopes.
 * ReturnSignal propagates up (not caught here).
 */
export async function evaluateConditional(
  s: EvalState,
  node: ConditionalNode
): Promise<RillValue> {
  // Preserve pipe value before evaluating condition (condition may modify it)
  const savedPipeValue = s.ctx.pipeValue;

  let conditionResult: boolean;
  if (node.condition) {
    const conditionValue = await evaluateBody(s, node.condition);
    // Condition must be boolean
    if (typeof conditionValue !== 'boolean') {
      accessHaltGate(conditionValue, {
        location: getNodeLocation(s, node),
        sourceId: s.ctx.sourceId,
        fn: '?',
      });
      throwFatalHostHalt(
        {
          location: getNodeLocation(s, node),
          sourceId: s.ctx.sourceId,
          fn: 'evaluateConditional',
        },
        ERROR_ATOMS[ERROR_IDS.RILL_R002],
        `Conditional expression must be boolean, got ${inferType(conditionValue)}`
      );
    }
    conditionResult = conditionValue;
  } else {
    // Piped conditional: $ -> ? then ! else
    // The pipe value must be boolean
    if (typeof s.ctx.pipeValue !== 'boolean') {
      accessHaltGate(s.ctx.pipeValue, {
        location: getNodeLocation(s, node),
        sourceId: s.ctx.sourceId,
        fn: '?',
      });
      throwFatalHostHalt(
        {
          location: getNodeLocation(s, node),
          sourceId: s.ctx.sourceId,
          fn: 'evaluateConditional',
        },
        ERROR_ATOMS[ERROR_IDS.RILL_R002],
        `Piped conditional requires boolean, got ${inferType(s.ctx.pipeValue)}`
      );
    }
    conditionResult = s.ctx.pipeValue;
  }

  // Restore pipe value for then/else branch evaluation
  s.ctx.pipeValue = savedPipeValue;

  if (conditionResult) {
    // Create child scope for then branch (reads parent, writes local only)
    const thenCtx = createChildContext(s.ctx);
    thenCtx.pipeValue = savedPipeValue;
    // Use evaluateBody (not evaluateBodyExpression) so ReturnSignal
    // propagates up to the containing block rather than being caught here
    return withChildScope(s, thenCtx, () => evaluateBody(s, node.thenBranch));
  } else if (node.elseBranch) {
    // Create child scope for else branch (reads parent, writes local only)
    const elseCtx = createChildContext(s.ctx);
    elseCtx.pipeValue = savedPipeValue;
    const elseBranch = node.elseBranch;
    return withChildScope(s, elseCtx, () =>
      elseBranch.type === 'Conditional'
        ? evaluateConditional(s, elseBranch)
        : evaluateBody(s, elseBranch)
    );
  }

  // No else branch and condition was false: fall through to the (possibly
  // restored) pipe value. Mirrors evaluatePass's unbound-$ halt so a
  // false, else-less conditional doesn't silently produce a raw null.
  if (s.ctx.pipeValue === null) {
    throwFatalHostHalt(
      {
        location: getNodeLocation(s, node),
        sourceId: s.ctx.sourceId,
        fn: 'evaluateConditional',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R005],
      "Variable '$' not defined",
      { variable: '$' }
    );
  }
  return s.ctx.pipeValue;
}

/**
 * Evaluate while loop: (cond) @ body
 *
 * Condition must evaluate to boolean. Re-evaluated each iteration.
 * Each iteration creates a child scope (reads parent, writes local only).
 * Loop body result becomes the accumulator ($) for next iteration.
 *
 * BreakSignal exits loop and returns break value.
 * ReturnSignal propagates up to containing block.
 */
export async function evaluateWhileLoop(
  s: EvalState,
  node: WhileLoopNode
): Promise<RillValue> {
  // Options run once, before the condition and the body.
  const maxIter = loopIterationLimit(
    await evaluateConstructOptions(s, 'do', node.options, node)
  );

  // Save original pipe value before evaluating condition
  const originalPipeValue = s.ctx.pipeValue;

  // Evaluate condition
  const conditionValue = await evaluateExpression(s, node.condition);

  // Restore original pipe value for loop body
  s.ctx.pipeValue = originalPipeValue;

  // Condition must be boolean
  if (typeof conditionValue !== 'boolean') {
    accessHaltGate(conditionValue, {
      location: getNodeLocation(s, node),
      sourceId: s.ctx.sourceId,
      fn: 'while',
    });
    throwFatalHostHalt(
      {
        location: getNodeLocation(s, node),
        sourceId: s.ctx.sourceId,
        fn: 'evaluateWhileLoop',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R002],
      `While loop condition must be boolean, got ${typeof conditionValue}`
    );
  }

  let value = s.ctx.pipeValue;
  let iterCount = 0;

  try {
    let conditionResult = conditionValue;
    while (conditionResult) {
      iterCount++;
      if (iterCount > maxIter) {
        throwFatalHostHalt(
          {
            location: getNodeLocation(s, node),
            sourceId: s.ctx.sourceId,
            fn: 'evaluateWhileLoop',
          },
          ERROR_ATOMS[ERROR_IDS.RILL_R010],
          `While loop exceeded ${maxIter} iterations`,
          { limit: maxIter, iterations: iterCount }
        );
      }
      checkAborted(s, node);
      const yielded = maybeYield(s, node);
      if (yielded) await yielded;

      // Create child scope for this iteration
      const iterCtx = createChildContext(s.ctx);
      iterCtx.pipeValue = value;
      value = await withChildScope(s, iterCtx, () =>
        evaluateBody(s, node.body)
      );
      setPipe(s.ctx, value, undefined);

      // Re-evaluate condition for next iteration
      const nextCondition = await evaluateExpression(s, node.condition);
      if (typeof nextCondition !== 'boolean') {
        accessHaltGate(nextCondition, {
          location: getNodeLocation(s, node),
          sourceId: s.ctx.sourceId,
          fn: 'while',
        });
        throwFatalHostHalt(
          {
            location: getNodeLocation(s, node),
            sourceId: s.ctx.sourceId,
            fn: 'evaluateWhileLoop',
          },
          ERROR_ATOMS[ERROR_IDS.RILL_R002],
          `While loop condition must be boolean, got ${typeof nextCondition}`
        );
      }
      conditionResult = nextCondition;
      // Restore pipeValue after condition evaluation
      setPipe(s.ctx, value, undefined);
    }
  } catch (e) {
    if (e instanceof BreakSignal) {
      return e.value;
    }
    throw e;
  }

  return value;
}

/** The loop's iteration ceiling: its `limit` option, else the default. */
function loopIterationLimit(options: ConstructOptions): number {
  return options.limit ?? DEFAULT_MAX_ITERATIONS;
}

/**
 * Evaluate do-while loop: `do { body } while (cond)`
 *
 * Body executes at least once, then condition is checked.
 * Condition must evaluate to boolean.
 * Each iteration creates a child scope (reads parent, writes local only).
 * Loop body result becomes the accumulator ($) for next iteration.
 *
 * BreakSignal exits loop and returns break value.
 * ReturnSignal propagates up to containing block.
 */
export async function evaluateDoWhileLoop(
  s: EvalState,
  node: DoWhileLoopNode
): Promise<RillValue> {
  let value = s.ctx.pipeValue;
  const maxIter = loopIterationLimit(
    await evaluateConstructOptions(s, 'do', node.options, node)
  );
  let iterCount = 0;

  try {
    // Do-while: body executes first, then condition is checked
    // Each iteration creates a child scope (reads parent, writes local only)
    let shouldContinue = true;
    while (shouldContinue) {
      iterCount++;
      if (iterCount > maxIter) {
        throwFatalHostHalt(
          {
            location: getNodeLocation(s, node),
            sourceId: s.ctx.sourceId,
            fn: 'evaluateDoWhileLoop',
          },
          ERROR_ATOMS[ERROR_IDS.RILL_R010],
          `Do-while loop exceeded ${maxIter} iterations`,
          { limit: maxIter, iterations: iterCount }
        );
      }
      checkAborted(s, node);
      const yielded = maybeYield(s, node);
      if (yielded) await yielded;

      const iterCtx = createChildContext(s.ctx);
      iterCtx.pipeValue = value;
      value = await withChildScope(s, iterCtx, () =>
        evaluateBody(s, node.body)
      );
      setPipe(s.ctx, value, undefined);

      const conditionValue = await evaluateBody(s, node.condition);
      // Condition must be boolean
      if (typeof conditionValue !== 'boolean') {
        accessHaltGate(conditionValue, {
          location: getNodeLocation(s, node),
          sourceId: s.ctx.sourceId,
          fn: 'do',
        });
        throwFatalHostHalt(
          {
            location: getNodeLocation(s, node),
            sourceId: s.ctx.sourceId,
            fn: 'evaluateDoWhileLoop',
          },
          ERROR_ATOMS[ERROR_IDS.RILL_R002],
          `Do-while condition must be boolean, got ${inferType(conditionValue)}`
        );
      }
      shouldContinue = conditionValue;
    }
  } catch (e) {
    if (e instanceof BreakSignal) {
      return e.value;
    }
    throw e;
  }

  return value;
}

/**
 * Evaluate block: { statements }
 *
 * Creates child scope for the block (reads parent, writes local only).
 * All siblings inherit the SAME $ from parent (captured when block entered).
 * Each statement gets fresh child context so siblings don't share $.
 *
 * Variables captured via :> are promoted to block scope for visibility
 * to later siblings.
 *
 * Returns value of last statement.
 * ReturnSignal NOT caught here - propagates up to evaluateBodyExpression.
 */
function evaluateBlock(s: EvalState, node: BlockNode): Promise<RillValue> {
  return runInStreamScope(s, node, evaluateBlockBody);
}

/**
 * Block body evaluation, wrapped by evaluateBlock in a stream scope so
 * unconsumed streams created inside the block are disposed when the
 * block's scope exits.
 */
async function evaluateBlockBody(
  s: EvalState,
  node: BlockNode
): Promise<RillValue> {
  // Create child scope for the block: reads from parent, writes to local only
  const blockCtx = createChildContext(s.ctx);

  // All siblings inherit the SAME $ from parent (captured when block entered)
  const parentPipeValue = blockCtx.pipeValue;
  let lastValue: RillValue = parentPipeValue;

  for (const stmt of node.statements) {
    // Each statement gets a fresh child context with parent's $ - this
    // ensures siblings don't share $ (each sees the block's $) - but shares
    // the block's own variables/variableTypes maps directly (one hop, not a
    // per-statement copy). A prior sibling's capture already lives in that
    // shared map, so `setVariable`'s own-scope check
    // (`s.ctx.variables.has(name)`) sees a same-block re-capture as an
    // own-scope reassignment rather than a cross-scope write to an outer
    // variable. Names inherited from enclosing scopes still are not in this
    // map, so reassigning a genuinely outer variable from this child scope
    // still halts via setVariable's outer-variable guard walking to
    // blockCtx's parent. Writes land directly in the shared map, which is
    // exactly the "promote unconditionally to block scope" behavior a
    // same-block re-capture needs - no copy-back required either.
    const stmtCtx = createChildContext(blockCtx, {
      variables: blockCtx.variables,
      variableTypes: blockCtx.variableTypes,
      declaredLocks: blockCtx.declaredLocks,
    });
    stmtCtx.pipeValue = parentPipeValue; // Always parent's $, not previous sibling's

    lastValue = await withChildScope(s, stmtCtx, () =>
      executeStatement(s, stmt)
    );
  }

  return lastValue; // Last sibling's result is block result
}

/**
 * Evaluate assert statement.
 *
 * Evaluates condition expression, halts with RuntimeError if false.
 * Returns piped value unchanged on success.
 *
 * @param s - Evaluator state
 * @param node - AssertNode to evaluate
 * @param input - Input value (for pipe targets) or undefined (for statements)
 * @returns Original pipe value on successful assertion
 * @throws RuntimeHaltSignal (fatal, RILL-R015) on false condition
 * @throws RuntimeHaltSignal (fatal, RILL-R002) on non-boolean condition
 */
export async function evaluateAssert(
  s: EvalState,
  node: AssertNode,
  input?: RillValue
): Promise<RillValue> {
  // Use input if provided (pipe target), otherwise use current pipe value (statement)
  const valueToReturn = input !== undefined ? input : s.ctx.pipeValue;

  // Save the current pipe value to restore after condition evaluation
  const savedPipeValue = s.ctx.pipeValue;

  // Evaluate the condition
  const conditionResult = await evaluateExpression(s, node.condition);

  // Restore the pipe value (condition evaluation may have changed it)
  s.ctx.pipeValue = savedPipeValue;

  // Condition must be boolean
  if (typeof conditionResult !== 'boolean') {
    accessHaltGate(conditionResult, {
      location: getNodeLocation(s, node),
      sourceId: s.ctx.sourceId,
      fn: 'assert',
    });
    throwFatalHostHalt(
      {
        location: getNodeLocation(s, node),
        sourceId: s.ctx.sourceId,
        fn: 'evaluateAssert',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R002],
      `assert requires boolean condition, got ${inferType(conditionResult)}`
    );
  }

  // If condition is false, throw assertion error
  if (!conditionResult) {
    // Use custom message if provided, otherwise use default
    let errorMessage: string;
    if (node.message) {
      // Evaluate the message string literal
      const { value } = await evaluateString(s, node.message);
      errorMessage = value;
    } else {
      errorMessage = 'Assertion failed';
    }

    throwFatalHostHalt(
      {
        location: getNodeLocation(s, node),
        sourceId: s.ctx.sourceId,
        fn: 'evaluateAssert',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R015],
      errorMessage
    );
  }

  // Assertion passed. Statement form with no bound $ (e.g. inside a
  // parameterless closure body) must halt rather than silently returning
  // a raw null. Mirrors evaluatePass's and evaluateConditional's
  // unbound-$ guard; the pipe-target form (input !== undefined) is
  // unaffected since valueToReturn came from input, not pipeValue.
  if (input === undefined && s.ctx.pipeValue === null) {
    throwFatalHostHalt(
      {
        location: getNodeLocation(s, node),
        sourceId: s.ctx.sourceId,
        fn: 'evaluateAssert',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R005],
      "Variable '$' not defined",
      { variable: '$' }
    );
  }

  // Assertion passed, return original pipe value unchanged
  return valueToReturn;
}

/**
 * Evaluate error statement.
 *
 * Evaluates message string literal and halts execution with RuntimeError.
 * Never returns normally (always throws).
 *
 * Forms:
 * - Direct: error "message" - Uses literal message
 * - Piped: "message" -> error - Uses piped input as message
 *
 * @param s - Evaluator state
 * @param node - ErrorNode to evaluate
 * @param input - Input value (for pipe targets) or undefined (for statements)
 * @returns Never returns (always throws)
 * @throws RuntimeHaltSignal (fatal) using evaluated message
 * @throws RuntimeHaltSignal (fatal, RILL-R002) if message is not string
 */
export async function evaluateError(
  s: EvalState,
  node: ErrorNode,
  input?: RillValue
): Promise<never> {
  let messageValue: RillValue;
  let interpolated = false;

  if (node.message) {
    // Direct form: error "message"
    // Evaluate the message string literal (handles interpolation)
    const evaluated = await evaluateString(s, node.message);
    messageValue = evaluated.value;
    interpolated = evaluated.interpolated === true;
  } else if (input !== undefined) {
    // Piped form: "message" -> error
    messageValue = input;
  } else {
    // No message and no input - should not happen if parser is correct
    throwFatalHostHalt(
      {
        location: getNodeLocation(s, node),
        sourceId: s.ctx.sourceId,
        fn: 'evaluateError',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R002],
      'error statement requires string message'
    );
  }

  // Message must be string
  if (typeof messageValue !== 'string') {
    throwFatalHostHalt(
      {
        location: getNodeLocation(s, node),
        sourceId: s.ctx.sourceId,
        fn: 'evaluateError',
      },
      ERROR_ATOMS[ERROR_IDS.RILL_R002],
      `error statement requires string message, got ${inferType(messageValue)}`
    );
  }

  // route through throwErrorHalt so the halt surfaces as a
  // typed-atom invalid carrying `#RILL_R016` with a wrap frame when
  // the source message used interpolation.
  const site: TypeHaltSite = {
    location: getNodeLocation(s, node),
    sourceId: s.ctx.sourceId,
    fn: 'evaluateError',
  };
  throwErrorHalt(site, messageValue, interpolated);
}

/**
 * Evaluate a body node (Block, GroupedExpr, PostfixExpr, or PipeChain).
 * Used by conditionals and loops.
 *
 * Does NOT catch ReturnSignal - it propagates up.
 * BreakSignal should be caught by the loop that called this.
 *
 * Hot path: called from 11 external call sites. Signature is stable —
 * do not reorder or rename parameters.
 */
export function evaluateBody(s: EvalState, node: BodyNode): Promise<RillValue> {
  switch (node.type) {
    case 'Block':
      return evaluateBlock(s, node);
    case 'GroupedExpr':
      return evaluateGroupedExpr(s, node);
    case 'PostfixExpr':
      return evaluateTypedBlockBranch(s, node) ?? evaluatePostfixExpr(s, node);
    case 'PipeChain':
      return evaluatePipeChain(s, node);
  }
  return throwFatalHostHalt(
    { sourceId: s.ctx.sourceId, fn: 'evaluateBody' },
    ERROR_ATOMS[ERROR_IDS.RILL_R002],
    'Unsupported body node'
  );
}

/**
 * A branch block carrying `:T` / `:?T` runs under construct semantics, so
 * `return` propagates as in an untyped branch, then asserts or checks the
 * result as `-> :T` / `-> :?T` do. Returns undefined for any other body.
 */
function evaluateTypedBlockBranch(
  s: EvalState,
  node: Extract<BodyNode, { type: 'PostfixExpr' }>
): Promise<RillValue> | undefined {
  const typed = node.primary;
  if (node.methods.length > 0) return undefined;
  if (typed.type !== 'TypeAssertion' && typed.type !== 'TypeCheck') {
    return undefined;
  }
  const operand = typed.operand;
  if (
    !operand ||
    operand.methods.length > 0 ||
    operand.primary.type !== 'Block'
  ) {
    return undefined;
  }
  const block = operand.primary;
  return (async (): Promise<RillValue> => {
    const value = await evaluateBlock(s, block);
    if (typed.type === 'TypeCheck') {
      return evaluateTypeCheck(s, typed, value);
    }
    const asserted = await evaluateTypeAssertionCarried(s, typed, {
      value,
      declared: undefined,
    });
    return asserted.value;
  })();
}

/**
 * Evaluate a body node as an expression (catches ReturnSignal).
 *
 * Used when a body needs to be treated as an expression whose
 * ReturnSignal should resolve to a value rather than propagate
 * (see other call sites of this function for current usages).
 *
 * Catches ReturnSignal and returns its value.
 * Other signals (BreakSignal) and errors propagate up.
 */
export async function evaluateBodyExpression(
  s: EvalState,
  node: BodyNode
): Promise<RillValue> {
  try {
    return await evaluateBody(s, node);
  } catch (e) {
    if (e instanceof ReturnSignal) {
      return e.value;
    }
    throw e;
  }
}
