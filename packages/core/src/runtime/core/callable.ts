/**
 * Callable Types
 *
 * Unified representation for all callable values in Rill:
 * - ScriptCallable: Closures parsed from Rill source code
 * - ApplicationCallable: Host application-provided functions
 *
 * Public API for host applications.
 *
 * ## Implementation Notes
 *
 * [DEVIATION] Excess-argument error context fields
 * - Spec defines error context as { functionName, paramName, expectedType, actualType }
 * - Excess arguments instead uses { functionName, expectedCount, actualCount }
 * - Excess arguments also carries expectedNoun, the singular or plural noun
 *   that agrees with expectedCount, so message renderers need no pluralizing
 * - Rationale: Excess arguments is an arity check, not a type check
 *
 * [ASSUMPTION] validateDefaultValueType _functionName Parameter
 * - Parameter accepted but unused (prefixed with _ to satisfy eslint)
 * - Kept for API consistency with marshalArgs signature
 */

import type { BodyNode, SourceLocation } from '../../types.js';
import { RuntimeError } from '../../types.js';
import type { RuntimeContext } from './types/runtime.js';
import { astEquals } from './equals.js';
import {
  isAtom,
  isCallable as _isCallableGuard,
  isDatetime,
  isDict,
  isPlainDict,
  isDuration,
  isFieldDescriptor,
  isIterator,
  isMap,
  mapKeyId,
  isOrdered,
  isStream,
  isStructureKind,
  isTuple,
  isTypeValue,
  isVector,
} from './types/guards.js';
import type {
  TypeStructure,
  RillMapKey,
  RillTypeValue,
  RillValue,
} from './types/structures.js';
import { paramDisplayName } from './types/fn-params.js';
import { formatValue, inferType } from './types/registrations.js';
import {
  formatStructure,
  structureEquals,
  structureMatches,
  defaultMismatch,
} from './types/operations.js';
import {
  createMap,
  createMapKeyChecker,
  createOrdered,
  createTuple,
  freezeMap,
  mapEntryFault,
  copyValue,
  emptyForType,
} from './types/constructors.js';
import { hasCollectionFields } from './values.js';
import { selectUnionMember } from './types/unions.js';
import { setDictField } from './types/dict-keys.js';
import { ERROR_IDS, ERROR_ATOMS } from '../../error-registry.js';
import {
  accessHaltGate,
  throwCatchableHostHalt,
  throwFatalHostHalt,
} from './types/halt.js';
import { isValidAtomName } from './types/atom-registry.js';
import { isRuntimeStep, walkStep } from './step-origin.js';
import type { StepFieldWalker } from './step-origin.js';
import {
  normalizeFunctionDefinition,
  type RillFunctionDefinition,
} from './function-shorthand.js';

/**
 * Callable function signature.
 * Used for both host-provided functions and runtime callables.
 * The first argument is always a record keyed by declared parameter name.
 */
export type CallableFn = (
  args: Record<string, RillValue>,
  ctx: RuntimeContext,
  location?: SourceLocation
) => RillValue | Promise<RillValue>;

/**
 * Unified parameter definition for all callable types (script closures and host functions).
 *
 * - type: undefined means the parameter accepts any type (any-typed).
 * - defaultValue: undefined means the parameter is required.
 * - annotations: evaluated key-value pairs; empty object ({}) when no annotations present.
 * - Description lives at annotations.description — no separate description field.
 */
export interface RillParam {
  readonly name: string;
  readonly type: TypeStructure | undefined;
  readonly defaultValue: RillValue | undefined;
  readonly annotations: Record<string, RillValue>;
}

/**
 * Unified host function definition using RillParam for parameter declarations.
 *
 * Replaces HostFunctionDefinition. Runtime does NOT validate return values
 * against returnType at call time.
 */
export interface RillFunction {
  readonly params: readonly RillParam[];
  readonly fn: CallableFn;
  readonly annotations?: Record<string, RillValue>;
  readonly returnType: RillTypeValue;
  /** When true, RILL-R003 generic receiver validation is skipped for this method. */
  readonly skipReceiverValidation?: boolean;
}

/** Common fields for all callable types */
interface CallableBase {
  readonly __type: 'callable';
  /**
   * Host property callable: runs when selected from a dict or ordered, with
   * the collection as `args.self`. Always false for script callables.
   */
  readonly isProperty: boolean;
  readonly params: readonly RillParam[];
  readonly annotations: Record<string, RillValue>;
  readonly returnType: RillTypeValue;
}

/**
 * Script callable - parsed from Rill source code.
 *
 * Carries closure-level annotations captured at creation time.
 * Per-parameter annotations are accessible via params[i].annotations.
 */
export interface ScriptCallable extends CallableBase {
  readonly kind: 'script';
  readonly body: BodyNode;
  /** Reference to the scope where this closure was defined (late binding) */
  readonly definingScope: RuntimeContext;
  /**
   * Brand of a held block: a collection entry that holds a code block.
   * It has no params and runs with the defining scope. Absent on functions.
   */
  readonly held?: true | undefined;
}

/** Application callable - host application-provided functions */
export interface ApplicationCallable extends CallableBase {
  readonly kind: 'application';
  readonly fn: CallableFn;
}

/** Union of all callable types */
export type RillCallable = ScriptCallable | ApplicationCallable;

/** Type guard for any callable (delegates to types/guards.ts). CallableMarker implies RillCallable by construction. */
export function isCallable(value: RillValue): value is RillCallable {
  return _isCallableGuard(value);
}

/** Type guard for script callable */
export function isScriptCallable(value: RillValue): value is ScriptCallable {
  return isCallable(value) && value.kind === 'script';
}

/** Type guard for application callable */
export function isApplicationCallable(
  value: RillValue
): value is ApplicationCallable {
  return isCallable(value) && value.kind === 'application';
}

/**
 * True for a host callable registered as a property: a computed field that
 * runs when selected, with the collection it is selected from as `self`.
 * Script callables are never property callables.
 */
export function isPropertyCallable(
  value: RillValue
): value is ApplicationCallable {
  return isApplicationCallable(value) && value.isProperty;
}

export { callable, internalCallable } from './callable-factory.js';

/**
 * Convert a RillFunction to an ApplicationCallable.
 *
 * Validates the input and produces a callable value accepted by the loader.
 * Pure function with no side effects.
 *
 * @param input - Host function definition to convert, explicit or signature shorthand
 * @returns ApplicationCallable with __type, kind, isProperty, and preserved annotations
 */
export function toCallable(
  input: RillFunctionDefinition,
  isProperty = false
): ApplicationCallable {
  if (input === null || input === undefined) {
    throw new TypeError('RillFunction cannot be null or undefined');
  }
  if (typeof input.fn !== 'function') {
    throw new TypeError('RillFunction.fn must be a function');
  }
  const def = normalizeFunctionDefinition('<anonymous>', input);
  if (!Array.isArray(def.params)) {
    throw new TypeError('RillFunction.params must be an array');
  }
  return {
    __type: 'callable',
    kind: 'application',
    isProperty,
    fn: def.fn,
    params: def.params,
    returnType: def.returnType,
    annotations: def.annotations ?? {},
  };
}

// isDict imported from ./types/guards.js and re-exported
export { isDict };

/**
 * Compare two annotation records for equality.
 * Returns true if both records have the same keys and values.
 */
function annotationsEqual(
  a: Record<string, RillValue>,
  b: Record<string, RillValue>,
  valueEquals: (a: RillValue, b: RillValue) => boolean
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);

  if (keysA.length !== keysB.length) return false;

  for (const key of keysA) {
    if (!Object.hasOwn(b, key)) return false;
    const valueA = a[key];
    const valueB = b[key];
    if (valueA === undefined || valueB === undefined) return false;
    if (!valueEquals(valueA, valueB)) return false;
  }

  return true;
}

/**
 * Deep equality for script callables.
 * Compares params, declared return type, body AST structure, defining scope,
 * and annotations.
 *
 * Two closures are equal if:
 * 1. Same parameter names, types, default values, and annotations
 * 2. Structurally identical declared return type (`:T` suffix)
 * 3. Structurally identical body AST (ignoring source locations)
 * 4. Same defining scope (reference equality)
 * 5. Same closure-level annotations
 * 6. Same parameter-level annotations
 */
export function callableEquals(
  a: ScriptCallable,
  b: ScriptCallable,
  valueEquals: (a: RillValue, b: RillValue) => boolean = (x, y) =>
    formatValue(x) === formatValue(y)
): boolean {
  // Compare params (name, type, default, annotations)
  if (a.params.length !== b.params.length) return false;
  for (let i = 0; i < a.params.length; i++) {
    const ap = a.params[i];
    const bp = b.params[i];
    if (ap === undefined || bp === undefined) return false;
    if (ap.name !== bp.name) return false;
    // Compare type via structureEquals; absent type (any-typed) matches absent type
    if (ap.type === undefined && bp.type !== undefined) return false;
    if (ap.type !== undefined && bp.type === undefined) return false;
    if (
      ap.type !== undefined &&
      bp.type !== undefined &&
      !structureEquals(ap.type, bp.type)
    )
      return false;
    if (!valueEquals(ap.defaultValue ?? null, bp.defaultValue ?? null)) {
      return false;
    }
    if (!annotationsEqual(ap.annotations, bp.annotations, valueEquals)) {
      return false;
    }
  }

  // Compare declared return type structurally. Two closures that differ only
  // in their `:T` return-type suffix are distinct values.
  if (!structureEquals(a.returnType.structure, b.returnType.structure)) {
    return false;
  }

  // Compare body by AST structure (ignoring source locations)
  if (!astEquals(a.body, b.body)) {
    return false;
  }

  // Compare defining scope by reference (same scope = same closure context)
  if (a.definingScope !== b.definingScope) return false;

  // Compare closure-level annotations
  if (!annotationsEqual(a.annotations, b.annotations, valueEquals)) {
    return false;
  }

  return true;
}

/**
 * Build a TypeStructure closure variant from a closure's parameter list.
 *
 * Called at closure creation time to build the structural type reported by `$fn.^type`.
 * - Typed params use param.type directly when present
 * - Untyped params (type: undefined) map to { kind: 'any' }
 * - Return type is always { kind: 'any' }
 *
 * Validate defaultValue type matches declared parameter type.
 *
 * Called at registration time to catch configuration errors early.
 * Throws Error (not RuntimeError) to indicate registration failure.
 *
 * @param param - Parameter with defaultValue to validate
 * @param _functionName - Function name (unused, kept for API consistency)
 * @throws Error if defaultValue type doesn't match param.type
 */
export function validateDefaultValueType(
  param: RillParam,
  _functionName: string
): void {
  if (param.defaultValue === undefined) return;

  // Skip validation when type is undefined (any-typed, all defaults valid)
  if (param.type === undefined) return;

  const mismatch = defaultMismatch(param.defaultValue, param.type);
  if (mismatch !== null) {
    throw new RuntimeError(
      ERROR_IDS.RILL_R077,
      `Invalid defaultValue for parameter '${param.name}': expected ${mismatch.expectedType}, got ${mismatch.actualType}`
    );
  }
}

/** Noun agreeing with an argument count: "argument" for 1, else "arguments". */
function argumentNoun(count: number): string {
  return count === 1 ? 'argument' : 'arguments';
}

/**
 * Options for marshalArgs error reporting.
 */
export interface MarshalOptions {
  /** Function name included in error messages */
  readonly functionName: string;
  /** Source location for error reporting */
  readonly location: SourceLocation | undefined;
  /**
   * Number of leading args and params that are an implicit receiver rather
   * than user-written arguments (1 for type methods). Arity messages and
   * context subtract it so counts match what the script wrote.
   */
  readonly receiverOffset?: number | undefined;
}

/**
 * Info passed to `HydrationPolicy.onMissingField` when a declared dict/ordered
 * field or tuple element has no value, no default, and is not itself a
 * collection type that can be synthesized empty.
 */
export interface HydrationMissingFieldInfo {
  /** Which structural kind the missing field belongs to. */
  readonly kind: 'dict' | 'ordered' | 'tuple';
  /** Runtime shape of the value being hydrated (e.g. 'dict', 'ordered', 'tuple'). */
  readonly source: string;
  /** Structural kind being hydrated into; mirrors `kind` as a string. */
  readonly target: string;
  /** Field name (dict/ordered) or stringified index (tuple). */
  readonly fieldName: string;
  /** Element index, set only when `kind === 'tuple'`. */
  readonly position: number | undefined;
}

/**
 * Behavior knobs that let a single structural walker serve two independent
 * callers whose missing-field and extras handling were never meant to
 * diverge, but drifted because each caller carried its own copy of the walk.
 *
 * - `onMissingField` never lets the walker throw directly: marshaling
 *   (host-application argument binding) leaves the field absent and lets
 *   Stage 3 type-check report RILL-R001; `-> type` conversion throws
 *   RILL-R044 immediately, since a structural conversion has no later
 *   type-check stage to fall back on.
 * - `keepExtras` controls whether keys/elements not declared on the target
 *   type survive in the result (marshaling: yes, extras are kept so Stage 3
 *   structureMatches rejects a wider dict with RILL-R001 instead of the
 *   walker silently narrowing it) or are
 *   dropped (conversion: yes, `-> type` narrows to exactly the declared
 *   shape).
 * - `coerceOrderedFromDict` controls whether a plain dict value is accepted
 *   as a source for an `ordered`-typed field (conversion allows dict ->
 *   ordered per the compatibility matrix; marshaling never coerces shape,
 *   only fills defaults on an already-ordered value).
 */
export interface HydrationPolicy {
  readonly onMissingField: (info: HydrationMissingFieldInfo) => void;
  readonly keepExtras: boolean;
  readonly coerceOrderedFromDict: boolean;
}

/**
 * Recursively walk a value against a dict/ordered/tuple TypeStructure,
 * filling in field-level defaults and empty collections, per a
 * HydrationPolicy. Returns the value unchanged when the type has no
 * fields/elements or the value's runtime shape does not match.
 *
 * Shared by `hydrateFieldDefaults` (argument marshaling) and conversion's
 * nested-field hydration (`-> type` structural conversion). See
 * HydrationPolicy for why these two callers need distinct behavior.
 *
 * Pure function: no class context, no evaluator, no side effects beyond
 * invoking `policy.onMissingField`.
 */
export function hydrateStructure(
  value: RillValue,
  type: TypeStructure,
  policy: HydrationPolicy
): RillValue {
  if (isStructureKind(type, 'dict') && type.fields && isPlainDict(value)) {
    const dictValue = value;
    const result: Record<string, RillValue> = policy.keepExtras
      ? { ...dictValue }
      : {};
    for (const [fieldName, fieldDef] of Object.entries(type.fields)) {
      const ownValue = Object.hasOwn(dictValue, fieldName)
        ? dictValue[fieldName]
        : undefined;
      if (ownValue !== undefined) {
        setDictField(
          result,
          fieldName,
          hydrateStructure(ownValue, fieldDef.type, policy)
        );
      } else if (fieldDef.defaultValue !== undefined) {
        setDictField(
          result,
          fieldName,
          hydrateStructure(
            copyValue(fieldDef.defaultValue),
            fieldDef.type,
            policy
          )
        );
      } else if (hasCollectionFields(fieldDef.type)) {
        setDictField(
          result,
          fieldName,
          hydrateStructure(emptyForType(fieldDef.type), fieldDef.type, policy)
        );
      } else {
        policy.onMissingField({
          kind: 'dict',
          source: 'dict',
          target: 'dict',
          fieldName,
          position: undefined,
        });
      }
    }
    return result;
  }

  if (
    isStructureKind(type, 'ordered') &&
    type.fields &&
    (isOrdered(value) || (policy.coerceOrderedFromDict && isPlainDict(value)))
  ) {
    const source = isOrdered(value) ? 'ordered' : 'dict';
    const lookup = new Map<string, RillValue>(
      isOrdered(value)
        ? value.entries.map(([k, v]): [string, RillValue] => [k, v])
        : Object.entries(value)
    );
    const fieldNames = new Set<string>(type.fields.map((f) => f.name ?? ''));
    const resultEntries: [string, RillValue][] = [];
    for (const field of type.fields) {
      const name = field.name ?? '';
      const found = lookup.get(name);
      if (found !== undefined) {
        resultEntries.push([name, hydrateStructure(found, field.type, policy)]);
      } else if (field.defaultValue !== undefined) {
        resultEntries.push([
          name,
          hydrateStructure(copyValue(field.defaultValue), field.type, policy),
        ]);
      } else if (hasCollectionFields(field.type)) {
        resultEntries.push([
          name,
          hydrateStructure(emptyForType(field.type), field.type, policy),
        ]);
      } else {
        policy.onMissingField({
          kind: 'ordered',
          source,
          target: 'ordered',
          fieldName: name,
          position: undefined,
        });
      }
    }
    if (policy.keepExtras) {
      const sourceEntries = isOrdered(value)
        ? value.entries
        : Object.entries(value);
      for (const [k, v] of sourceEntries) {
        if (!fieldNames.has(k)) {
          resultEntries.push([k, v]);
        }
      }
    }
    return createOrdered(resultEntries);
  }

  if (isStructureKind(type, 'tuple') && type.elements && isTuple(value)) {
    const elements = type.elements;
    const entries = value.entries;
    const resultEntries: RillValue[] = [];
    for (const [i, el] of elements.entries()) {
      const entry = entries[i];
      if (entry !== undefined) {
        resultEntries.push(hydrateStructure(entry, el.type, policy));
      } else if (el.defaultValue !== undefined) {
        resultEntries.push(
          hydrateStructure(copyValue(el.defaultValue), el.type, policy)
        );
      } else if (hasCollectionFields(el.type)) {
        resultEntries.push(
          hydrateStructure(emptyForType(el.type), el.type, policy)
        );
      } else {
        policy.onMissingField({
          kind: 'tuple',
          source: 'tuple',
          target: 'tuple',
          fieldName: String(i),
          position: i,
        });
      }
    }
    if (policy.keepExtras) {
      for (let i = elements.length; i < entries.length; i++) {
        const extra = entries[i];
        if (extra !== undefined) resultEntries.push(extra);
      }
    }
    // resultEntries is a freshly-built array exclusively owned by this call;
    // freeze directly instead of going through createTuple's defensive copy.
    return Object.freeze({
      __rill_tuple: true as const,
      entries: resultEntries,
    });
  }

  if (isStructureKind(type, 'union')) {
    // Hydrates with the narrowest member the value matches, independent of
    // written order; incomparable matches resolve to the first in canonical
    // print order.
    const match = selectUnionMember(value, type.members);
    if (match) {
      return hydrateStructure(value, match, policy);
    }
  }

  return value;
}

/**
 * Marshaling hydration policy: leave missing required fields absent (Stage 3
 * type-check reports RILL-R001), keep extras (Stage 3 structureMatches rejects
 * a wider dict with RILL-R001), never coerce a dict source into an ordered target.
 */
const MARSHAL_HYDRATION_POLICY: HydrationPolicy = {
  onMissingField: () => {
    // Leave the field absent; Stage 3 (structureMatches) reports RILL-R001.
  },
  keepExtras: true,
  coerceOrderedFromDict: false,
};

/**
 * Hydrate missing dict/ordered field-level defaults into a value.
 *
 * When a param has type `dict(a: string = "x", b: number)` and the caller
 * passes `[b: 2]`, this fills in `a` with its default `"x"`. Fields without
 * defaults are left absent so Stage 3 catches them with RILL-R001.
 *
 * Pure function: no class context, no evaluator, no side effects.
 */
export function hydrateFieldDefaults(
  value: RillValue,
  type: TypeStructure
): RillValue {
  return hydrateStructure(value, type, MARSHAL_HYDRATION_POLICY);
}

/** Builds the RILL-R085 message: "Host function '<name>' <detail>". */
export function hostContractMessage(
  functionName: string,
  detail: string
): string {
  return `Host function '${functionName}' ${detail}`;
}

/**
 * Describe why a parameter declaration is unusable, or return undefined when
 * it is a well-formed array of parameter objects. Only a hand-built callable
 * cast through RillValue can fail this; callable() and toCallable always
 * produce a valid declaration.
 */
export function paramsDeclarationFault(params: unknown): string | undefined {
  const rebuild = 'build callables with toCallable or callable()';
  if (!Array.isArray(params)) {
    return `has no parameter declaration; ${rebuild}`;
  }
  const bad = params.findIndex(
    (p: unknown) => typeof p !== 'object' || p === null
  );
  if (bad !== -1) {
    return `declares a malformed parameter at index ${bad}; ${rebuild}`;
  }
  return undefined;
}

/**
 * Halt when a callable has no usable parameter declaration: missing, not an
 * array, or holding a non-object element.
 */
function assertParamsDeclared(
  params: unknown,
  functionName: string,
  location?: SourceLocation
): asserts params is readonly RillParam[] {
  const fault = paramsDeclarationFault(params);
  if (fault !== undefined) {
    throwFatalHostHalt(
      { location, fn: functionName },
      ERROR_ATOMS[ERROR_IDS.RILL_R085],
      hostContractMessage(functionName, fault)
    );
  }
}

/**
 * Read a callable's parameter declaration, halting when it has none.
 * Use this instead of reading `.params` directly on application callables
 * in invoke, dispatch, spread, and reflection paths. Without an explicit
 * `functionName`, the label is the host function's JS name or '<anonymous>'.
 */
export function declaredParams(
  callable: RillCallable,
  functionName?: string,
  location?: SourceLocation
): readonly RillParam[] {
  const params: unknown = callable.params;
  if (paramsDeclarationFault(params) !== undefined) {
    const jsName =
      isApplicationCallable(callable) && typeof callable.fn === 'function'
        ? callable.fn.name
        : '';
    assertParamsDeclared(
      params,
      functionName ?? (jsName !== '' ? jsName : '<anonymous>'),
      location
    );
  }
  return callable.params;
}

/**
 * Unified marshaling entry point for all 3 invocation paths.
 *
 * Builds a named argument map from positional args, hydrates defaults,
 * type-checks each field, and returns a Record<string, RillValue>.
 *
 * Stages:
 * 1. Excess args check (RILL-R045)
 * 2. Default hydration + missing required check (RILL-R044)
 * 2.5. Dict/ordered field-level default hydration
 * 3. Type check per field (RILL-R001)
 *
 * Preconditions (enforced by caller):
 * - args contains already-evaluated RillValue[]
 * - pipe value already inserted as first element by caller
 * - for a property callable, the receiver is already the first element
 *   (supplied by the access site)
 * - params is the callable's declared parameter list (empty for zero-param)
 *
 * @param args - Positional arguments (already evaluated)
 * @param params - Parameter definitions
 * @param options - Error context: functionName and location
 * @returns Named argument map keyed by param name
 */
export function marshalArgs(
  args: readonly (RillValue | undefined)[],
  params: readonly RillParam[],
  options?: MarshalOptions
): Record<string, RillValue> {
  const functionName = options?.functionName ?? '<anonymous>';
  const location = options?.location;

  assertParamsDeclared(params, functionName, location);

  // Stage 1: Excess args check
  if (args.length > params.length) {
    const offset = options?.receiverOffset ?? 0;
    const expectedCount = params.length - offset;
    const actualCount = args.length - offset;
    const expectedNoun = argumentNoun(expectedCount);
    throw new RuntimeError(
      ERROR_IDS.RILL_R045,
      `Function expects ${expectedCount} ${expectedNoun}, got ${actualCount}`,
      location,
      {
        functionName,
        expectedCount,
        expectedNoun,
        actualCount,
      }
    );
  }

  const result: Record<string, RillValue> = {};

  // Stage 2 + 3: Hydrate defaults, check required, type-check
  for (let i = 0; i < params.length; i++) {
    const param = params[i];
    if (param === undefined) continue;

    let value = args[i];

    // Hydrate default when no positional arg was supplied
    if (value === undefined) {
      if (param.defaultValue !== undefined) {
        value = param.defaultValue;
      } else if (param.type !== undefined && hasCollectionFields(param.type)) {
        // Seeding happens whenever hasCollectionFields is true; later
        // hydration (hydrateFieldDefaults) enforces the field-level defaults.
        value = emptyForType(param.type);
      } else {
        // Stage 2: Missing required parameter
        throw new RuntimeError(
          ERROR_IDS.RILL_R044,
          `Missing argument for parameter '${paramDisplayName(param.name)}'`,
          location,
          {
            functionName,
            paramName: param.name,
          }
        );
      }
    }

    // Stage 2.5: Hydrate dict/ordered field-level defaults
    if (param.type !== undefined) {
      value = hydrateFieldDefaults(value, param.type);
    }

    // Stage 3: Type check when param.type is defined
    if (param.type !== undefined) {
      if (!structureMatches(value, param.type)) {
        accessHaltGate(value, { location, fn: functionName });
        const expectedType = formatStructure(param.type);
        const actualType = inferType(value);
        throw new RuntimeError(
          ERROR_IDS.RILL_R001,
          `Parameter type mismatch: ${paramDisplayName(param.name)} expects ${expectedType}, got ${actualType}`,
          location,
          {
            functionName,
            paramName: param.name,
            expectedType,
            actualType,
          }
        );
      }
    }

    setDictField(result, param.name, value);
  }

  return result;
}

/**
 * Validates a raw JavaScript value returned by a host function, ensuring it
 * is representable in the rill value model before it flows further through
 * the runtime.
 *
 * Deep-walks arrays and plain objects, tracking the current recursion
 * ancestor path (added before descending into children, removed after)
 * to reject cycles without flagging a diamond-shaped but acyclic
 * structure (the same nested object reachable from two sibling fields).
 * A recognized rill value brand (atom, tuple, vector, ordered value, type
 * value, datetime, duration, callable, stream, iterator, field descriptor)
 * is checked for its shape. The values a tuple, ordered value, stream step, or
 * iterator step holds are walked too, unless the runtime built the step.
 * Anything that cannot be represented -- undefined, null, symbol, bigint, a
 * raw function, Date, Set, a cyclic reference, or any other non-plain class
 * instance -- halts fatally with RILL-R085: a host-contract violation, not a
 * catchable script error. A non-finite number halts with a catchable
 * `#INVALID_INPUT`.
 *
 * Validation only: a host JS Map is rejected here, because this function
 * cannot hand back a converted value. {@link normalizeHostResult} converts.
 *
 * @param result - The raw value returned by the host function
 * @param functionName - Name of the host function, for the error message
 * @param location - Call-site location, for error reporting
 */
export function validateHostResult(
  result: unknown,
  functionName: string,
  location?: SourceLocation
): asserts result is RillValue {
  walkHostResult(
    result,
    hostContractMessage(functionName, 'returned'),
    null,
    undefined,
    location,
    new WeakSet(),
    false
  );
}

/**
 * Validate a raw host result like {@link validateHostResult} and return the
 * value the runtime should use: the result itself, or a copy in which every
 * host JS Map is converted to a rill map. A host Map's keys must be scalars
 * of one rill key kind (string, number, bool, atom, datetime, or duration);
 * mixed kinds or non-scalar keys halt RILL-R085 with the path.
 */
export function normalizeHostResult(
  result: unknown,
  functionName: string,
  location?: SourceLocation
): RillValue {
  return asValidated(
    walkHostResult(
      result,
      hostContractMessage(functionName, 'returned'),
      null,
      undefined,
      location,
      new WeakSet(),
      true
    )
  );
}

/** True when `value`'s prototype is `Object.prototype` or `null`, i.e. it is
 * a plain object literal rather than a class instance. */
function isPlainObject(value: object): value is Record<string, unknown> {
  const proto = Reflect.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Human-readable label for the JS shape of an unrepresentable value. */
function jsTypeLabel(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  const t = typeof value;
  if (t === 'symbol') return 'symbol';
  if (t === 'bigint') return 'bigint';
  if (t === 'function') return 'function';
  if (value instanceof Date) return 'Date';
  if (value instanceof Map) return 'Map';
  if (value instanceof Set) return 'Set';
  if (typeof value === 'object') {
    const ctorName = value.constructor?.name;
    return ctorName !== undefined && ctorName !== '' && ctorName !== 'Object'
      ? ctorName
      : 'object';
  }
  return t;
}

function throwHostResultError(
  subject: string,
  path: string,
  value: unknown,
  location: SourceLocation | undefined,
  reason?: string
): never {
  const detail =
    reason !== undefined && reason !== ''
      ? `${reason}: ${jsTypeLabel(value)}`
      : jsTypeLabel(value);
  const message = `${subject} an invalid value at ${path}: ${detail}`;
  throwFatalHostHalt(
    { location, fn: 'host-result', preserveHostShape: true },
    ERROR_ATOMS[ERROR_IDS.RILL_R085],
    message
  );
}

/**
 * Validation-local strict shape checks for branded host results.
 *
 * The isXxx guards in `types/guards.ts` (~33-147) intentionally check ONLY
 * brand-key presence — they have callers beyond validation (method dispatch,
 * formatValue, inferType), so tightening them there would ripple into paths
 * that never see host-forged input. Here, at the host-result boundary, a
 * matched brand additionally has its required fields verified before it is
 * accepted, mirroring how `isIterator` (guards.ts ~159-167) already checks
 * `done`/`next`/`value`. The `stream` row is the exception: it accepts a
 * non-done step without `value` only when it carries the hidden
 * `__rill_stream_head` identity marker (the runtime's own pending head from
 * `constructors.ts`, attached purely to distinguish it from produced/done
 * steps — it is never consulted to gate resolution or advance a step),
 * which `isIterator` has no equivalent for.
 *
 * Cross-file invariant: this table must stay exhaustive over the brand
 * guards checked below. Adding a new branded guard to that list requires
 * adding a matching row here, or a forged host object with the right
 * discriminator key and garbage fields slips past validation.
 */
interface BrandShapeCheck {
  readonly label: string;
  readonly test: (v: RillValue) => boolean;
  readonly valid: (v: RillValue) => boolean;
}

/** Pair a brand guard with a field check that receives the narrowed value. */
function brandRow<T extends RillValue>(
  label: string,
  test: (v: RillValue) => v is T,
  valid: (v: T) => boolean
): BrandShapeCheck {
  return { label, test, valid: (v) => test(v) && valid(v) };
}

const ATOM_ROW = brandRow('atom', isAtom, (v) => {
  const atom: unknown = v.atom;
  return (
    typeof atom === 'object' &&
    atom !== null &&
    '__rill_atom' in atom &&
    atom.__rill_atom === true &&
    'name' in atom &&
    typeof atom.name === 'string' &&
    isValidAtomName(atom.name) &&
    Object.keys(v).length === 2 &&
    Object.keys(atom).length === 2
  );
});

const DATETIME_ROW = brandRow('datetime', isDatetime, (v) =>
  Number.isFinite(v.unix)
);

const DURATION_ROW = brandRow(
  'duration',
  isDuration,
  (v) =>
    Number.isFinite(v.months) &&
    v.months >= 0 &&
    Number.isFinite(v.ms) &&
    v.ms >= 0
);

/** True unless `key` carries a scalar brand whose fields are malformed. Run
 * on every host-supplied map key before `mapEntryFault` reads its fields. */
function mapKeyBrandValid(key: RillValue): boolean {
  for (const row of [ATOM_ROW, DATETIME_ROW, DURATION_ROW]) {
    if (row.test(key) && !row.valid(key)) return false;
  }
  return true;
}

const BRAND_SHAPE_CHECKS: ReadonlyArray<BrandShapeCheck> = [
  ATOM_ROW,
  brandRow(
    'vector',
    isVector,
    (v) => v.data instanceof Float32Array && typeof v.model === 'string'
  ),
  DATETIME_ROW,
  DURATION_ROW,
  brandRow(
    'ordered',
    isOrdered,
    (v) =>
      Array.isArray(v.entries) &&
      v.entries.every((e) => Array.isArray(e) && typeof e[0] === 'string')
  ),
  brandRow(
    'map',
    isMap,
    (v) =>
      Array.isArray(v.entries) &&
      v.entries.every(
        (e) =>
          Array.isArray(e) &&
          e.length === 2 &&
          mapKeyBrandValid(asValidated(e[0]))
      ) &&
      mapEntryFault(v.entries) === undefined
  ),
  brandRow(
    'typevalue',
    isTypeValue,
    (v) =>
      typeof v.typeName === 'string' &&
      typeof v.structure === 'object' &&
      v.structure !== null &&
      typeof v.structure.kind === 'string'
  ),
  brandRow('stream', isStream, (stream) => {
    if (typeof stream.done !== 'boolean' || !isCallable(stream.next))
      return false;
    if (stream.done) return true;
    if ('__rill_stream_head' in stream) {
      return typeof stream['__rill_stream_resolve'] === 'function';
    }
    return 'value' in stream;
  }),
];

/** One container on the path from the result root to the value being walked. */
interface HostPathFrame {
  readonly parent: HostPathFrame | null;
  readonly key: string | number;
}

/** Render the path of the value at `key` under `parent`. Runs only when an
 * error message is built, so the walk allocates no path strings on success. */
function renderHostPath(
  parent: HostPathFrame | null,
  key: string | number | undefined
): string {
  const segments: Array<string | number> = [];
  if (key !== undefined) segments.push(key);
  for (let f = parent; f !== null; f = f.parent) segments.push(f.key);
  let path = '<root>';
  for (let i = segments.length - 1; i >= 0; i--) {
    const seg = segments[i];
    if (seg === undefined) continue;
    if (typeof seg === 'number') path += `[${seg}]`;
    else path = path === '<root>' ? `.${seg}` : `${path}.${seg}`;
  }
  return path;
}

/** Narrow a value the walk has just validated. The walk is the check. */
function asValidated(value: unknown): RillValue {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- callers pass a value the host-result walk accepted
  return value as RillValue;
}

/** Path segment for a map entry: string and number keys render as written,
 * any other scalar by its canonical identity. */
function mapKeyLabel(key: RillMapKey): string | number {
  return typeof key === 'string' || typeof key === 'number'
    ? key
    : mapKeyId(key);
}

/** Child walker bound to one container's path frame. */
type ChildWalker = (child: unknown, childKey: string | number) => unknown;

/** Walk each item; return the converted items when any changed, else
 * undefined so an untouched container keeps its identity. */
function walkItems(
  items: readonly unknown[],
  walk: ChildWalker
): unknown[] | undefined {
  let out: unknown[] | undefined;
  for (let i = 0; i < items.length; i++) {
    const next = walk(items[i], i);
    if (out === undefined && next !== items[i]) out = items.slice();
    if (out !== undefined) out[i] = next;
  }
  return out;
}

/** Walk a branded map, ordered, or tuple's entries. Returns the rebuilt
 * value when a nested host Map was converted, else the value itself. */
function walkBrandChildren(value: RillValue, walk: ChildWalker): unknown {
  if (isTuple(value)) {
    const out = walkItems(value.entries, walk);
    return out === undefined ? value : createTuple(out.map(asValidated));
  }
  if (isOrdered(value)) {
    let out: [string, RillValue, RillValue?][] | undefined;
    for (let i = 0; i < value.entries.length; i++) {
      const entry = value.entries[i];
      if (entry === undefined) continue;
      const [name, entryValue, entryDefault] = entry;
      const nextValue = walk(entryValue, name);
      const nextDefault =
        entryDefault === undefined ? undefined : walk(entryDefault, name);
      if (
        out === undefined &&
        (nextValue !== entryValue || nextDefault !== entryDefault)
      ) {
        out = value.entries.map(([n, v, d]) =>
          d === undefined ? [n, v] : [n, v, d]
        );
      }
      if (out !== undefined) {
        out[i] =
          nextDefault === undefined
            ? [name, asValidated(nextValue)]
            : [name, asValidated(nextValue), asValidated(nextDefault)];
      }
    }
    return out === undefined ? value : createOrdered(out);
  }
  if (isMap(value)) {
    let out: [RillMapKey, RillValue][] | undefined;
    for (let i = 0; i < value.entries.length; i++) {
      const entry = value.entries[i];
      if (entry === undefined) continue;
      const [entryKey, entryValue] = entry;
      const next = walk(entryValue, mapKeyLabel(entryKey));
      if (out === undefined && next !== entryValue) {
        out = value.entries.map(([k, v]) => [k, v]);
      }
      if (out !== undefined) out[i] = [entryKey, asValidated(next)];
    }
    if (out !== undefined) return freezeMap(out);
    // A host may hand back a raw, unfrozen map it still holds; copy the
    // entry list so a later host push or splice cannot reach the script's
    // map or its key index. The [key, value] pairs stay shared.
    return Object.isFrozen(value) && Object.isFrozen(value.entries)
      ? value
      : freezeMap(value.entries);
  }
  return value;
}

/** Convert a host JS Map to a rill map. Keys must be scalars of one kind;
 * values are validated like any other host result. */
function convertHostMap(
  source: Map<unknown, unknown>,
  subject: string,
  parent: HostPathFrame | null,
  key: string | number | undefined,
  location: SourceLocation | undefined,
  seen: WeakSet<object>
): RillValue {
  seen.add(source);
  const frame = key === undefined ? null : { parent, key };
  const checkKey = createMapKeyChecker();
  const entries: [RillValue, RillValue][] = [];
  for (const [k, v] of source) {
    const label = typeof k === 'string' || typeof k === 'number' ? k : '<key>';
    const entryKey = asValidated(
      walkHostResult(k, subject, frame, label, location, seen, true)
    );
    const fault = checkKey(entryKey);
    if (fault !== undefined) {
      throwHostResultError(
        subject,
        renderHostPath(parent, key),
        k,
        location,
        fault.message
      );
    }
    entries.push([
      entryKey,
      asValidated(
        walkHostResult(v, subject, frame, label, location, seen, true)
      ),
    ]);
  }
  seen.delete(source);
  return createMap(entries);
}

/**
 * Walk a host result, returning the value to use in its place. The value is
 * returned unchanged unless it holds a host JS Map, which becomes a rill
 * map; a container holding one is rebuilt with the converted child. `parent`
 * and `key` locate `value` lazily; `key` is undefined only for the root.
 */
function walkHostResult(
  value: unknown,
  subject: string,
  parent: HostPathFrame | null,
  key: string | number | undefined,
  location: SourceLocation | undefined,
  seen: WeakSet<object>,
  convertMaps: boolean
): unknown {
  if (value === undefined || value === null) {
    throwHostResultError(subject, renderHostPath(parent, key), value, location);
  }

  const t = typeof value;
  if (t === 'number' && !Number.isFinite(value)) {
    const label = Number.isNaN(value)
      ? 'NaN'
      : value === Infinity
        ? 'Infinity'
        : '-Infinity';
    throwCatchableHostHalt(
      { location, fn: 'walkHostResult' },
      'INVALID_INPUT',
      `${subject} a non-finite number at ${renderHostPath(parent, key)}: ${label}`
    );
  }
  if (t === 'string' || t === 'number' || t === 'boolean') {
    return value;
  }
  if (t === 'symbol' || t === 'bigint' || t === 'function') {
    throwHostResultError(subject, renderHostPath(parent, key), value, location);
  }

  // Remaining case: t === 'object'
  const obj = value;
  // The object is the validator's input and the public brand guards take
  // RillValue; the walk below is the check that it really is one.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- host result is unvalidated input; the walk itself performs the check
  const rillValue = value as RillValue;

  if (seen.has(obj)) {
    throwHostResultError(subject, renderHostPath(parent, key), value, location);
  }

  const walkChild: ChildWalker = (child, childKey) =>
    walkHostResult(
      child,
      subject,
      key === undefined ? null : { parent, key },
      childKey,
      location,
      seen,
      convertMaps
    );

  // The value a step holds is named for the step when the step is the result.
  const stepWalker: StepFieldWalker = (child, field, stepSubject) =>
    walkHostResult(
      child,
      key === undefined && stepSubject !== undefined ? stepSubject : subject,
      key === undefined ? null : { parent, key },
      field,
      location,
      seen,
      convertMaps
    );

  if (isTuple(rillValue)) {
    if (!Array.isArray(rillValue.entries)) {
      throwHostResultError(
        subject,
        renderHostPath(parent, key),
        value,
        location,
        'malformed tuple brand'
      );
    }
    seen.add(obj);
    const result = walkBrandChildren(rillValue, walkChild);
    seen.delete(obj);
    return result;
  }

  if (isCallable(rillValue) || isFieldDescriptor(obj)) return value;

  // A stream chunk and an iterator step value are host values too, unless the
  // runtime built the step over rill values.
  if (isIterator(rillValue)) {
    if (isRuntimeStep(rillValue)) return value;
    seen.add(obj);
    const result = walkStep(rillValue, stepWalker);
    seen.delete(obj);
    return result;
  }

  for (const check of BRAND_SHAPE_CHECKS) {
    if (check.test(rillValue)) {
      if (!check.valid(rillValue)) {
        throwHostResultError(
          subject,
          renderHostPath(parent, key),
          value,
          location,
          `malformed ${check.label} brand`
        );
      }
      seen.add(obj);
      const result =
        isStream(rillValue) && !isRuntimeStep(rillValue)
          ? walkStep(rillValue, stepWalker)
          : walkBrandChildren(rillValue, walkChild);
      seen.delete(obj);
      return result;
    }
  }

  if (convertMaps && value instanceof Map) {
    return convertHostMap(value, subject, parent, key, location, seen);
  }

  if (value instanceof Date || value instanceof Map || value instanceof Set) {
    throwHostResultError(subject, renderHostPath(parent, key), value, location);
  }

  if (Array.isArray(value)) {
    seen.add(obj);
    const out = walkItems(value, walkChild);
    seen.delete(obj);
    return out ?? value;
  }

  if (isPlainObject(obj)) {
    seen.add(obj);
    const record: Record<string, unknown> = obj;
    const keys = Object.keys(record);
    let next: unknown[] | undefined;
    for (let i = 0; i < keys.length; i++) {
      const childKey = keys[i];
      if (childKey === undefined) continue;
      const before = record[childKey];
      const after = walkChild(before, childKey);
      if (next === undefined && after !== before) {
        next = keys.map((k) => record[k]);
      }
      if (next !== undefined) next[i] = after;
    }
    seen.delete(obj);
    if (next === undefined) return value;
    const rebuilt: Record<string, unknown> = {};
    for (let i = 0; i < keys.length; i++) {
      const childKey = keys[i];
      if (childKey !== undefined) setDictField(rebuilt, childKey, next[i]);
    }
    return rebuilt;
  }

  // Non-plain class instance: reject
  return throwHostResultError(
    subject,
    renderHostPath(parent, key),
    value,
    location
  );
}
