/**
 * Runtime Halt Signal and Type-Halt Builder
 *
 * Low-level primitives shared by the access-halt gate, the evaluator
 * handlers, and the standalone type-layer helpers. Living in `types/`
 * keeps the signal class reachable from `types/operations.ts` and
 * `types/registrations.ts` without creating a layer inversion.
 *
 * `RuntimeHaltSignal` carries an invalid `RillValue` as its payload and
 * is thrown by:
 *   - the access-halt gate when an access site reads an invalid value,
 *   - the evaluator handlers when a type assertion / conversion / check
 *     fails and must surface as a typed-atom invalid.
 *
 * `throwTypeHalt` and `throwCatchableTypeHalt` are the canonical
 * constructors for type-layer halts produced by evaluator handlers and
 * type-layer helpers. Both build the invalid value via `invalidate` and
 * append a `type` trace frame. `throwTypeHalt` is non-catchable, for
 * failures a probe, a comparison, or the source text could have ruled
 * out. `throwCatchableTypeHalt` is for failures nothing could have ruled
 * out, so `guard` / `retry` may recover the invalid.
 */

import type { SourceLocation } from '../../../types.js';
import {
  appendTraceFrame,
  getStatus,
  invalidate,
  isInvalid,
  mergeRaw,
  withOriginSite,
} from './status.js';
import { atomName, okAtom } from './atom-registry.js';
import { createTraceFrame, TRACE_KINDS, type TraceKind } from './trace.js';
import type { RillValue } from './structures.js';
import { ERROR_IDS, ERROR_ATOMS } from '../../../error-registry.js';
import { BreakSignal } from '../signals.js';

// ============================================================
// MESSAGE / ERROR-ID DERIVATION
// ============================================================

/**
 * Lookup table resolving an atom's underscore name (e.g. `RILL_R006`) to
 * its registered hyphen-form host error ID (e.g. `RILL-R006`). `ERROR_IDS`
 * keys are exactly the registered atom names, so a plain index probe is
 * the resolution: generic taxonomy atoms (`TYPE_MISMATCH`, `INVALID_INPUT`)
 * and registry fallbacks (`R001`, `R999`) are not `RILL_*`-prefixed keys
 * and correctly miss, yielding `undefined`.
 */
const ERROR_ID_BY_ATOM_NAME = ERROR_IDS as Readonly<Record<string, string>>;

/**
 * Derives the constructor message for a `RuntimeHaltSignal` from the
 * carried value's status sidecar: `#<ATOM>: <message>` when a message is
 * present, `#<ATOM>` alone otherwise. Falls back to the literal
 * `'runtime halt'` only when the value carries no invalid status at all
 * (the `#ok` sentinel) — a case that should never occur in practice
 * since every halt builder invalidates its payload before throwing.
 */
function deriveHaltMessage(value: RillValue): string {
  const status = getStatus(value);
  if (atomName(status.code) === atomName(okAtom())) return 'runtime halt';
  const name = atomName(status.code);
  return status.message.length > 0 ? `#${name}: ${status.message}` : `#${name}`;
}

/**
 * Resolves the carried value's atom against the full `ERROR_IDS`
 * registry (not `execute.ts`'s `HALT_ATOM_TO_ERROR_ID` allowlist — that
 * table additionally gates which atoms `execute.ts` itself is willing to
 * rematerialise as a `RuntimeError`). Returns `undefined` when the atom
 * has no registered host-facing error ID (generic taxonomy atoms,
 * `#R999`, `#DISPOSED`, and the `#ok` sentinel).
 */
function resolveHaltErrorId(value: RillValue): string | undefined {
  const name = atomName(getStatus(value).code);
  return ERROR_ID_BY_ATOM_NAME[name];
}

/**
 * A trace frame's `site` is formatted by `formatSite` below as
 * `<sourceId>:line:col`, `<sourceId>` alone, or a synthetic placeholder
 * (`"<unknown>"` / `"<script>"`) when no real location exists. Parses the
 * numeric suffix back out for host consumption; returns `undefined` when
 * the site carries no line/column (synthesized nodes, type-layer helpers
 * that pass no location).
 */
function parseLocationFromSite(site: string):
  | {
      readonly sourceId: string | undefined;
      readonly line: number;
      readonly column: number;
    }
  | undefined {
  const m = site.match(/^(.*?):(\d+):(\d+)$/);
  if (m === null) return undefined;
  const sourceId =
    m[1] === '<unknown>' || m[1] === '<script>' ? undefined : m[1];
  return { sourceId, line: Number(m[2]), column: Number(m[3]) };
}

/**
 * Resolves the carried value's first trace frame (the origin site, per
 * origin-first frame ordering) into a host-readable location, or
 * `undefined` when the value carries no trace frames or the origin frame
 * has no parseable line/column.
 */
function resolveHaltLocation(value: RillValue):
  | {
      readonly sourceId: string | undefined;
      readonly line: number;
      readonly column: number;
    }
  | undefined {
  const origin = getStatus(value).trace[0];
  return origin !== undefined ? parseLocationFromSite(origin.site) : undefined;
}

/**
 * Rewraps `signal` with the origin trace frame's `site` replaced by a
 * freshly formatted location, when doing so would improve on a
 * placeholder. Never fabricates a new atom or trace frame count; it only
 * rewrites `trace[0].site` via `withOriginSite`.
 *
 * Returns `signal` unchanged when:
 * - the carried value's trace is empty (nothing to enrich), or
 * - the origin frame's site already parses to a real location
 *   (`parseLocationFromSite` succeeds), or
 * - the newly formatted site would itself be a non-locating placeholder
 *   (`location` is `undefined`, so `formatSite` falls back to
 *   `sourceId ?? '<unknown>'`).
 *
 * Otherwise returns a new `RuntimeHaltSignal` wrapping the rewritten
 * value, preserving `catchable`.
 */
export function enrichHaltOriginLocation(
  signal: RuntimeHaltSignal,
  location: SourceLocation | undefined,
  sourceId: string | undefined
): RuntimeHaltSignal {
  const origin = getStatus(signal.value).trace[0];
  if (origin === undefined) return signal;
  if (parseLocationFromSite(origin.site) !== undefined) return signal;
  const newSite = formatSite(location, sourceId);
  if (parseLocationFromSite(newSite) === undefined) return signal;
  return new RuntimeHaltSignal(
    withOriginSite(signal.value, newSite),
    signal.catchable
  );
}

// ============================================================
// RUNTIME HALT SIGNAL
// ============================================================

/**
 * Thrown by the access gate and by evaluator / type-layer helpers to
 * halt evaluation. Carries the invalid RillValue as its payload.
 *
 * `catchable` distinguishes recoverable halts (failures no probe could
 * have ruled out, such as access-gate halts and unparsable content) from
 * script mistakes (`error`, `assert`, type errors) and fatal limits.
 * Guard and retry only catch
 * signals with `catchable === true`; non-catchable halts propagate
 * through recovery blocks unconditionally.
 *
 * `message`, `errorId`, and `location` are derived from the carried
 * value's status sidecar so a signal that escapes `execute()` uncaught
 * (an atom with no `HALT_ATOM_TO_ERROR_ID` entry in `execute.ts`) still
 * surfaces an informative message, an origin site, and — where the atom
 * is registered — a real error ID, instead of the literal string
 * `'runtime halt'` with no way to identify the failure.
 */
export class RuntimeHaltSignal extends Error {
  readonly value: RillValue;
  readonly catchable: boolean;

  constructor(value: RillValue, catchable: boolean) {
    super(deriveHaltMessage(value));
    this.name = 'RuntimeHaltSignal';
    this.value = value;
    this.catchable = catchable;
  }

  /**
   * The registered host-facing error ID (hyphen form, e.g. `RILL-R006`)
   * for the carried value's atom, or `undefined` when the atom has no
   * registered mapping. Read-only derived property; not stored, so it
   * always reflects the current `value` (which never changes after
   * construction).
   */
  get errorId(): string | undefined {
    return resolveHaltErrorId(this.value);
  }

  /**
   * The origin site of the carried value's first trace frame, or
   * `undefined` when no frame carries a parseable line/column. Read-only
   * derived property; not stored, so it always reflects the current
   * `value` (which never changes after construction).
   */
  get location():
    | {
        readonly sourceId: string | undefined;
        readonly line: number;
        readonly column: number;
      }
    | undefined {
    return resolveHaltLocation(this.value);
  }
}

// ============================================================
// SITE FORMATTING
// ============================================================

/**
 * Formats a source location into `file:line:col` form, matching the
 * `TraceFrame.site` contract. Falls back to `"<unknown>"` when no
 * location is available (synthesized nodes, type-layer helpers).
 * `sourceId` defaults to `"<script>"` when the runtime context did not
 * supply one.
 */
function formatSite(
  location: SourceLocation | undefined,
  sourceId: string | undefined
): string {
  if (location === undefined) {
    return sourceId ?? '<unknown>';
  }
  const file = sourceId ?? '<script>';
  return `${file}:${location.line}:${location.column}`;
}

// ============================================================
// TYPE-HALT BUILDERS
// ============================================================

/**
 * Site descriptor used by the halt builders.
 *
 * `fn` is free-form: operator symbol (`"->"`, `":"`, `":?"`), host fn
 * name, type-op name (`"assertType"`, `"convert"`, `"deserialize"`),
 * or empty string when not applicable.
 */
export interface TypeHaltSite {
  readonly location?: SourceLocation | undefined;
  readonly sourceId?: string | undefined;
  readonly fn: string;
  /**
   * Record a `HostErrorShape` seeded from `location` on the halt's status.
   * Set only by sites migrated off direct `RuntimeError` construction;
   * absent means the halt converts at the host boundary as it always has.
   */
  readonly preserveHostShape?: true | undefined;
  /**
   * Extra host-error fields seeded into the carrier when `preserveHostShape`
   * is set: the module key the error belongs to, hidden context extras, and
   * the original thrown value to surface as `err.cause`.
   */
  readonly hostShape?:
    | Partial<Pick<HostErrorShape, 'sourceId' | 'contextExtras' | 'cause'>>
    | undefined;
}

// ============================================================
// HOST-ERROR SHAPE CARRIER
// ============================================================

/**
 * Describes the `RuntimeError` a migrated site produced before migration,
 * so the host boundary can rebuild it exactly. Fields fill once, first
 * writer wins; a fill installs a new record and never mutates a published
 * one.
 */
export interface HostErrorShape {
  readonly location: SourceLocation | undefined;
  readonly sourceId: string | undefined;
  readonly contextExtras: Readonly<Record<string, unknown>> | undefined;
  /** Original thrown value, copied onto the rebuilt error's `cause`. */
  readonly cause?: unknown;
}

/**
 * Module-private, non-string key holding the carrier on a status `raw`.
 * Never exported, so scripts and host raw cannot forge it. Symbol keys are
 * absent from `Object.keys`, so the carrier never reaches
 * `RuntimeError.context`, `.!<field>` probes, or `formatHalt`; being
 * enumerable, it survives the spread in `mergeRaw`.
 */
const HOST_SHAPE_KEY: unique symbol = Symbol('rill.hostErrorShape');

/** Returns the carrier on an invalid value, or `undefined`. */
export function getHostShape(value: RillValue): HostErrorShape | undefined {
  const carrier: unknown = Reflect.get(getStatus(value).raw, HOST_SHAPE_KEY);
  return isHostErrorShape(carrier) ? carrier : undefined;
}

/** Structural check for the carrier stored under `HOST_SHAPE_KEY`. */
function isHostErrorShape(value: unknown): value is HostErrorShape {
  return (
    typeof value === 'object' &&
    value !== null &&
    'location' in value &&
    'sourceId' in value &&
    'contextExtras' in value &&
    isObjectOrUndefined(Reflect.get(value, 'location')) &&
    (Reflect.get(value, 'sourceId') === undefined ||
      typeof Reflect.get(value, 'sourceId') === 'string') &&
    isObjectOrUndefined(Reflect.get(value, 'contextExtras'))
  );
}

function isObjectOrUndefined(value: unknown): boolean {
  return value === undefined || (typeof value === 'object' && value !== null);
}

/**
 * Returns `value` with `patch` fields applied to its carrier where the
 * carrier's field is still `undefined`. Returns `value` unchanged when it
 * has no carrier or the patch sets nothing new.
 */
export function fillHostShape(
  value: RillValue,
  patch: Partial<HostErrorShape>
): RillValue {
  const prior = getHostShape(value);
  if (prior === undefined) return value;
  const next: HostErrorShape = {
    location: prior.location ?? patch.location,
    sourceId: prior.sourceId ?? patch.sourceId,
    // contextExtras (sourceText) travels with sourceId: when the carrier
    // already has a sourceId, patch extras from another module are dropped.
    contextExtras:
      prior.contextExtras ??
      (prior.sourceId === undefined ? patch.contextExtras : undefined),
    cause: prior.cause,
  };
  if (
    next.location === prior.location &&
    next.sourceId === prior.sourceId &&
    next.contextExtras === prior.contextExtras
  ) {
    return value;
  }
  return mergeRaw(value, {
    [HOST_SHAPE_KEY]: Object.freeze(next),
  });
}

/**
 * Builds the `raw` bag for a host halt: `message`, caller fields, and the
 * seeded carrier when the site opts in.
 */
function buildHostRaw(
  site: TypeHaltSite,
  message: string,
  raw: Record<string, unknown> | undefined
): Record<string, unknown> {
  const built: Record<string, unknown> = { message, ...raw };
  if (site.preserveHostShape === true) {
    const shape: HostErrorShape = Object.freeze({
      location: site.location,
      sourceId: site.hostShape?.sourceId,
      contextExtras: site.hostShape?.contextExtras,
      cause: site.hostShape?.cause,
    });
    Reflect.set(built, HOST_SHAPE_KEY, shape);
  }
  return built;
}

/**
 * Build an invalid RillValue carrying a typed atom and a trace frame,
 * then throw a non-catchable `RuntimeHaltSignal` wrapping it.
 *
 * Use this builder for type-layer failures that a probe, a comparison, or
 * the source text could have ruled out, such as a type mismatch or a
 * malformed type form. Use `throwCatchableTypeHalt` otherwise.
 *
 * `code` names the atom (e.g. `"TYPE_MISMATCH"`, `"INVALID_INPUT"`).
 * `kind` selects the trace-frame kind; defaults to `"type"` because the
 * overwhelming majority of sites are type-assertion / conversion
 * failures. Sites that describe parse-time invariants (unsupported
 * expression types, missing operands) pass `"host"`.
 *
 * `raw` accepts arbitrary provider metadata; `message` is stored under
 * `raw.message` so `.!message` surfaces it. Additional fields (such as
 * `expectedType`, `actualType`) flow through untouched.
 *
 * @throws RuntimeHaltSignal with catchable=false.
 */
export function throwTypeHalt(
  site: TypeHaltSite,
  code: string,
  message: string,
  provider: string,
  raw?: Record<string, unknown>,
  kind: TraceKind = 'type'
): never {
  throw new RuntimeHaltSignal(
    buildTypeInvalid(site, code, message, provider, raw, kind),
    false
  );
}

/**
 * Same invalid value as `throwTypeHalt`, thrown as a catchable
 * `RuntimeHaltSignal`.
 *
 * Use this builder only when no probe, comparison, or source text could
 * have ruled the failure out, such as unparsable content or a value past
 * its range.
 *
 * @throws RuntimeHaltSignal with catchable=true.
 */
export function throwCatchableTypeHalt(
  site: TypeHaltSite,
  code: string,
  message: string,
  provider: string,
  raw?: Record<string, unknown>,
  kind: TraceKind = 'type'
): never {
  throw new RuntimeHaltSignal(
    buildTypeInvalid(site, code, message, provider, raw, kind),
    true
  );
}

/** Builds the invalid value both type-halt builders carry. */
function buildTypeInvalid(
  site: TypeHaltSite,
  code: string,
  message: string,
  provider: string,
  raw: Record<string, unknown> | undefined,
  kind: TraceKind
): RillValue {
  const frame = createTraceFrame({
    site: formatSite(site.location, site.sourceId),
    kind,
    fn: site.fn,
  });
  return invalidate(
    {},
    {
      code,
      provider,
      raw: { message, ...raw },
    },
    frame
  );
}

// ============================================================
// ABORT HALT BUILDER
// ============================================================

/**
 * Build an invalid RillValue representing an aborted execution, then
 * throw a non-catchable `RuntimeHaltSignal` wrapping it.
 *
 * Emits the `#DISPOSED` atom with `provider="runtime"` and a single
 * `host`-kind trace frame. Callers (typically `checkAborted` on the
 * evaluator base) set `site.fn = "checkAborted"`.
 *
 * Abort halts are non-catchable: guard and retry must not
 * recover them. The builder allocates only when thrown; it is not on
 * the hot path and runs only when abort is detected.
 *
 * `kind` selects the trace-frame kind; defaults to `"host"` because
 * `checkAborted` fires from runtime-authored plumbing rather than a
 * script- or extension-level operation. Pass an explicit kind when a
 * caller's abort check sits at a different boundary.
 *
 * @throws RuntimeHaltSignal with code=`#DISPOSED`, catchable=false.
 */
export function throwAbortHalt(
  site: TypeHaltSite,
  kind: TraceKind = TRACE_KINDS.HOST
): never {
  const frame = createTraceFrame({
    site: formatSite(site.location, site.sourceId),
    kind,
    fn: site.fn,
  });
  const invalid = invalidate(
    {},
    {
      code: 'DISPOSED',
      provider: 'runtime',
      raw: { message: 'aborted' },
    },
    frame
  );
  throw new RuntimeHaltSignal(invalid, false);
}

// ============================================================
// AUTO-EXCEPTION HALT BUILDER
// ============================================================

/**
 * Build an invalid RillValue representing an auto-exception pattern
 * match, then throw a non-catchable `RuntimeHaltSignal` wrapping it.
 *
 * Emits the `#R999` atom with `provider="extension"` and a single
 * `host`-kind trace frame. Callers (typically `checkAutoExceptions` on
 * the evaluator base) set `site.fn = "checkAutoExceptions"`.
 *
 * The human-readable message is derived from `pattern` and
 * `matchedValue`; callers do not format it.
 *
 * Caller responsibility: the builder does not validate inputs.
 * `pattern` MUST be a non-empty string (the regex source) and
 * `matchedValue` MUST be a string, because auto-exceptions fire only on
 * string pipe values. Violating these preconditions yields a
 * degenerate but still well-formed invalid.
 *
 * `kind` selects the trace-frame kind; defaults to `"host"` because
 * auto-exceptions fire from runtime-authored pattern matching rather than
 * a script- or extension-level operation.
 *
 * @param site            Site descriptor (location, sourceId, fn).
 * @param pattern         Regex source that matched (non-empty string).
 * @param matchedValue    String value that triggered the match.
 * @param kind            Trace-frame kind; defaults to `"host"`.
 * @throws RuntimeHaltSignal with code=`#R999`, catchable=false.
 */
export function throwAutoExceptionHalt(
  site: TypeHaltSite,
  pattern: string,
  matchedValue: string,
  kind: TraceKind = TRACE_KINDS.HOST
): never {
  const message = `auto-exception: pattern ${pattern} matched ${JSON.stringify(matchedValue)}`;
  const frame = createTraceFrame({
    site: formatSite(site.location, site.sourceId),
    kind,
    fn: site.fn,
  });
  const invalid = invalidate(
    {},
    {
      code: 'R999',
      provider: 'extension',
      raw: { message, pattern, matchedValue },
    },
    frame
  );
  throw new RuntimeHaltSignal(invalid, false);
}

// ============================================================
// CATCHABLE HOST HALT BUILDER
// ============================================================

/**
 * Build an invalid RillValue for a user-recoverable evaluator failure, then
 * throw a catchable `RuntimeHaltSignal` wrapping it.
 *
 * Use this builder for runtime errors that no probe, comparison, or source
 * text could have ruled out, so a script can recover them via `guard` or
 * `retry` — for example: a resolver that is missing or fails, a policy
 * denial, a time bound, or a value past its range. Script mistakes
 * (unknown names, type mismatches, binding errors) use
 * `throwFatalHostHalt`.
 *
 * Emits a `host`-kind trace frame with `provider="runtime"`. The atom is
 * resolved from `code`, which must belong to the core error set; a code
 * outside it throws `RILL-R084`. Per-code atoms extend
 * `HALT_ATOM_TO_ERROR_ID` in `execute.ts` so escaped halts surface as
 * properly-coded `RuntimeError` instances.
 *
 * `raw` accepts arbitrary provider metadata; `message` is stored under
 * `raw.message` so `.!message` surfaces it. Additional fields flow through
 * untouched.
 *
 * `kind` selects the trace-frame kind; defaults to `"host"` because the
 * overwhelming majority of sites are runtime-authored operator-level
 * failures.
 * Pass an explicit kind when the failure genuinely originates elsewhere
 * (e.g. `"access"` when propagating a halt encountered while evaluating
 * script-defined code at a call boundary).
 *
 * @param site      Site descriptor (location, sourceId, fn).
 * @param code      Atom name in underscore form (e.g. `"RILL_R006"`).
 * @param message   Human-readable error description.
 * @param raw       Optional provider-specific payload (merged with message).
 * @param kind      Trace-frame kind; defaults to `"host"`.
 * @throws RuntimeHaltSignal with catchable=true.
 */
export function throwCatchableHostHalt(
  site: TypeHaltSite,
  code: string,
  message: string,
  raw?: Record<string, unknown>,
  kind: TraceKind = TRACE_KINDS.HOST
): never {
  const frame = createTraceFrame({
    site: formatSite(site.location, site.sourceId),
    kind,
    fn: site.fn,
  });
  const invalid = invalidate(
    {},
    {
      code,
      provider: 'runtime',
      raw: buildHostRaw(site, message, raw),
    },
    frame
  );
  throw new RuntimeHaltSignal(invalid, true);
}

// ============================================================
// FATAL HOST HALT BUILDER
// ============================================================

/**
 * Build an invalid RillValue for a non-recoverable evaluator failure, then
 * throw a non-catchable `RuntimeHaltSignal` wrapping it.
 *
 * Use this builder for fatal runtime errors that must not be caught by
 * `guard` or `retry` — for example: unknown function/variable/method,
 * iteration limit exceeded, script
 * produced no value, removed frontmatter keys, internal invariant
 * violations, and similar conditions where allowing recovery would mask
 * programmer errors or leave execution in an undefined state.
 *
 * Emits a `host`-kind trace frame with `provider="runtime"`. The atom is
 * resolved from `code`, which must belong to the core error set; a code
 * outside it throws `RILL-R084`. Per-code atoms extend
 * `HALT_ATOM_TO_ERROR_ID` in `execute.ts`.
 *
 * `raw` accepts arbitrary provider metadata; `message` is stored under
 * `raw.message` so `.!message` surfaces it.
 *
 * `kind` selects the trace-frame kind; defaults to `"host"` for the same
 * reason as `throwCatchableHostHalt` — the overwhelming majority of sites
 * are runtime-authored failures, not script- or extension-level ones.
 *
 * @param site      Site descriptor (location, sourceId, fn).
 * @param code      Atom name in underscore form (e.g. `"RILL_R010"`).
 * @param message   Human-readable error description.
 * @param raw       Optional provider-specific payload (merged with message).
 * @param kind      Trace-frame kind; defaults to `"host"`.
 * @throws RuntimeHaltSignal with catchable=false.
 */
export function throwFatalHostHalt(
  site: TypeHaltSite,
  code: string,
  message: string,
  raw?: Record<string, unknown>,
  kind: TraceKind = TRACE_KINDS.HOST
): never {
  const frame = createTraceFrame({
    site: formatSite(site.location, site.sourceId),
    kind,
    fn: site.fn,
  });
  const invalid = invalidate(
    {},
    {
      code,
      provider: 'runtime',
      raw: buildHostRaw(site, message, raw),
    },
    frame
  );
  throw new RuntimeHaltSignal(invalid, false);
}

// ============================================================
// ERROR WRAP HALT BUILDER
// ============================================================

/**
 * Build an invalid RillValue for an `error "..."` statement, then throw
 * a non-catchable `RuntimeHaltSignal` wrapping it.
 *
 * Emits the `#RILL_R016` atom with `provider="runtime"` and always
 * appends one `host`-kind trace frame via `invalidate`. Callers
 * (typically `evaluateError`) set `site.fn = "evaluateError"`.
 *
 * Atom name uses underscore form (`RILL_R016`) per ATOM_NAME_REGEX
 * (atom-registry.ts:21). The host-facing error ID `RILL-R016` in
 * `error-registry.ts` is a separate string namespace.
 *
 * When `interpolated === true`, additionally appends a `wrap`-kind
 * frame whose `wrapped` field carries the prior status dict of the
 * invalid (code, message, provider, raw). This preserves the pre-wrap
 * status so `.!trace` consumers can introspect what was wrapped when
 * the error message was built from an interpolated string.
 *
 * When `interpolated === false`, no wrap frame is appended; the trace
 * carries only the standard host frame.
 *
 * `kind` selects the origin frame's trace-frame kind; defaults to
 * `"host"` because `error "..."` is a script-authored statement evaluated
 * by runtime-authored plumbing (`evaluateError`), not an extension call.
 *
 * @param site           Site descriptor (location, sourceId, fn).
 * @param message        Already-evaluated error message string.
 * @param interpolated   True when the source message used interpolation.
 * @param kind           Trace-frame kind; defaults to `"host"`.
 * @throws RuntimeHaltSignal with code=`#RILL_R016`, catchable=false.
 */
export function throwErrorHalt(
  site: TypeHaltSite,
  message: string,
  interpolated: boolean,
  kind: TraceKind = TRACE_KINDS.HOST
): never {
  const frame = createTraceFrame({
    site: formatSite(site.location, site.sourceId),
    kind,
    fn: site.fn,
  });
  let invalid = invalidate(
    {},
    {
      code: ERROR_ATOMS[ERROR_IDS.RILL_R016],
      provider: 'runtime',
      raw: { message },
    },
    frame
  );
  if (interpolated) {
    const priorStatus = getStatus(invalid);
    const wrappedDict: Readonly<Record<string, RillValue>> = Object.freeze({
      code: atomName(priorStatus.code),
      message: priorStatus.message,
      provider: priorStatus.provider,
      raw: priorStatus.raw,
    });
    const wrapFrame = createTraceFrame({
      site: formatSite(site.location, site.sourceId),
      kind: TRACE_KINDS.WRAP,
      fn: site.fn,
      wrapped: wrappedDict,
    });
    invalid = appendTraceFrame(invalid, wrapFrame);
  }
  throw new RuntimeHaltSignal(invalid, false);
}

// ============================================================
// UNHANDLED HOST THROW BUILDER
// ============================================================

/**
 * Sanitize a caught Error's message before embedding it in `raw.message`:
 * strip trailing location suffixes and multi-line stack traces, keeping
 * only the first line. Exported so `context.ts` shares this implementation
 * instead of keeping its own copy, keeping reshape output consistent across
 * every boundary that reshapes an unhandled host throw.
 */
export function sanitizeThrowMessage(message: string): string {
  const firstLine = message.split('\n', 1)[0] ?? '';
  return firstLine.trim();
}

/**
 * Build an invalid RillValue for an unhandled throw crossing the extension
 * dispatch boundary — a non-`RillError` `Error` instance, or a non-object
 * throw (`throw null`, `throw "str"`) that cannot be tagged by
 * `markExtensionThrow`'s `WeakSet`.
 *
 * Returns the invalid value rather than throwing: like `ctx.invalidate`,
 * the invalid RillValue flows onward as an ordinary call result. Nothing
 * halts until a later access site reads it (the access-halt gate) or a
 * status probe / `guard` inspects it, so a `guard`-wrapped call that
 * hits this path resolves normally with the invalid value rather than
 * unwinding via a thrown signal.
 *
 * Emits the `R999` atom with `provider="extension"` and a single
 * `host`-kind trace frame. `Error` instances carry a sanitized
 * `raw.message`; every other thrown value carries `raw.original =
 * String(thrown)`.
 *
 * The single call-site builder shared by every extension-boundary
 * reshape site so the `#R999` invalid-value shape (atom, provider, trace
 * frame) is defined once.
 *
 * `kind` selects the trace-frame kind; defaults to `"host"` because every
 * current call site sits at a genuine extension-dispatch boundary (a
 * native host function or built-in type/fallback method throwing
 * synchronously or rejecting).
 *
 * @param site    Site descriptor (location, sourceId, fn).
 * @param thrown  The value caught at the dispatch boundary.
 * @param kind    Trace-frame kind; defaults to `"host"`.
 */
export function makeUnhandledHostThrowInvalid(
  site: TypeHaltSite,
  thrown: unknown,
  kind: TraceKind = TRACE_KINDS.HOST
): RillValue {
  const raw =
    thrown instanceof Error
      ? { message: sanitizeThrowMessage(thrown.message) }
      : { original: String(thrown) };
  const frame = createTraceFrame({
    site: formatSite(site.location, site.sourceId),
    kind,
    fn: site.fn,
  });
  return invalidate(
    {},
    {
      code: 'R999',
      provider: 'extension',
      raw,
    },
    frame
  );
}

// ============================================================
// BREAK-REJECTION HELPER
// ============================================================

/**
 * Converts an escaped `BreakSignal` into a coded, non-catchable fatal
 * halt; otherwise returns normally so the caller re-throws `e` unchanged.
 *
 * `break` is control-flow syntax meaningful only inside constructs that
 * consume it (`seq`, `acc`, `while`, `for`). When a `BreakSignal` reaches
 * a reject site that does not consume break — a parallel body (`fan`,
 * `filter`, `sort`), a predicate closure, or the top-level statement
 * stepper — it is the script's own control-flow misuse, a programmer
 * error rather than an operational failure `guard` / `retry` should be
 * able to swallow. The halt is therefore built via
 * `throwFatalHostHalt`, which is non-catchable: control-flow signals
 * remain a separate hierarchy from catchable halts, so recovery blocks
 * never absorb a misplaced `break`.
 *
 * Callers wrap a body-closure invocation in try/catch and call this
 * helper first in the catch clause; any error that is not a
 * `BreakSignal` falls through for the caller to re-throw as-is.
 *
 * @param e     The value caught at a reject site.
 * @param site  Site descriptor; `site.fn` names the construct in the
 *              halt message (e.g. `"fan"`, `"filter"`).
 * @throws RuntimeHaltSignal (fatal, non-catchable) when `e instanceof BreakSignal`.
 */
export function rejectBreakAsHalt(e: unknown, site: TypeHaltSite): void {
  if (e instanceof BreakSignal) {
    throwFatalHostHalt(
      site,
      ERROR_ATOMS[ERROR_IDS.RILL_R002],
      `break not supported in ${site.fn}`
    );
  }
}

/**
 * Halts on an invalid value reached at an access site.
 *
 * Appends an `access`-kind trace frame (`site`, `fn`) to the value's status
 * sidecar and throws a catchable `RuntimeHaltSignal` carrying the extended
 * invalid value, so `guard` / `retry` may recover it.
 *
 * @param value - Invalid value being accessed.
 * @param site  - Pre-formatted access site (`file:line:col` or `<unknown>`).
 * @param fn    - Operator symbol, host fn name, or method name.
 * @throws RuntimeHaltSignal (catchable).
 */
export function throwAccessHalt(
  value: RillValue,
  site: string,
  fn: string
): never {
  const frame = createTraceFrame({ site, kind: TRACE_KINDS.ACCESS, fn });
  throw new RuntimeHaltSignal(appendTraceFrame(value, frame), true);
}

/**
 * Access-halt gate. Routes every access on a potentially-invalid
 * RillValue through a single chokepoint.
 *
 * Contract:
 * - Valid input (`isInvalid(value) === false`): returns `value`
 *   unchanged, zero allocations.
 * - Invalid input: appends an `access`-kind TraceFrame and throws a
 *   catchable `RuntimeHaltSignal` carrying the extended invalid value.
 *
 * Callers supply the access site (location, sourceId, fn) so the frame
 * reports the precise operator / host fn that triggered the halt.
 */
export function accessHaltGate(
  value: RillValue,
  site: TypeHaltSite
): RillValue {
  if (!isInvalid(value)) {
    return value;
  }
  return throwAccessHalt(
    value,
    formatSite(site.location, site.sourceId),
    site.fn
  );
}

// ============================================================
// HELD-ENTRY HALT BUILDER
// ============================================================

/**
 * Halt because an operation reached a held block among the entries of a
 * collection. Raises a non-catchable `#TYPE_MISMATCH` naming the operation and
 * the entry (a dict key, ordered key, or list/tuple index).
 *
 * @param op    - Operation that rejected the collection.
 * @param entry - Key or index of the held entry.
 * @param site  - Halt site; `fn` names the producer.
 * @throws RuntimeHaltSignal (non-catchable).
 */
export function throwHeldEntryHalt(
  op: string,
  entry: string | number,
  site: TypeHaltSite
): never {
  const label = typeof entry === 'number' ? `index ${entry}` : `'${entry}'`;
  return throwTypeHalt(
    site,
    'TYPE_MISMATCH',
    `${op}: entry ${label} holds a code block, which is not a value`,
    'runtime',
    { operation: op, entry }
  );
}
