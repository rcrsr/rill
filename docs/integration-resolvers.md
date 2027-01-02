# rill Host Resolver Registration

*Registering scheme resolvers, inspecting runtime values, and accessing host introspection APIs*

## Host Resolver Registration

Register resolvers in `createRuntimeContext()` to handle `use<scheme:resource>` import statements. Scripts use the `scheme` portion to select a resolver, and the `resource` portion is passed to that resolver along with its configuration.

```typescript
import { moduleResolver, extResolver, createRuntimeContext } from '@rcrsr/rill';
import { myQdrantExtension } from './qdrant';

const ctx = createRuntimeContext({
  resolvers: {
    host: moduleResolver,
    ext: extResolver,
  },
  configurations: {
    resolvers: {
      host: {
        utils: './utils.rill',
      },
      ext: {
        qdrant: myQdrantExtension,
      },
    },
  },
});
```

Scripts import resources using the `use<scheme:resource>` syntax:

```text
use<host:utils>
use<ext:qdrant>
use<ext:qdrant.search>
```

Two built-in resolvers are available:

| Resolver | Import | Purpose |
|----------|--------|---------|
| `moduleResolver` | `import { moduleResolver } from '@rcrsr/rill'` | Maps module IDs to rill source files |
| `extResolver` | `import { extResolver } from '@rcrsr/rill'` | Maps extension IDs to pre-built rill value dicts |

### RuntimeOptions Fields

These two fields in `createRuntimeContext()` control resolver registration:

| Field | Type | Description |
|-------|------|-------------|
| `resolvers` | `Record<string, SchemeResolver> \| undefined` | Scheme-to-resolver map for `use<scheme:...>` imports |
| `configurations` | `{ resolvers?: Record<string, unknown> } \| undefined` | Per-scheme config data passed to each resolver |

### Custom Resolvers

Implement `SchemeResolver` to handle any custom scheme:

```typescript
import type { SchemeResolver } from '@rcrsr/rill';

const myResolver: SchemeResolver = async (resource, config) => {
  const source = await loadSource(resource);
  return { kind: 'source', text: source };
};

const ctx = createRuntimeContext({
  resolvers: { custom: myResolver },
  configurations: {
    resolvers: {
      custom: { /* your config */ },
    },
  },
});
```

A script can compute the resource, as in `use<$id>`, and the runtime passes that text to the resolver unchecked. Treat `resource` as untrusted input: before you build a path or URL from it, reject values such as `../secrets`, or look the value up in a fixed list of allowed names.

See [SchemeResolver](ref-host-api.md#schemeresolver) and [ResolverResult](ref-host-api.md#resolverresult) in the API reference for full type details.

### Piping into `use<>`

Piping into `use<>` treats a host-resolved value as a variable holding it would be treated. A callable with parameters receives the piped value as its argument; a zero-parameter callable halts `RILL-R045` on the excess argument. A dict or list selects by the piped key or index, and a type value converts the piped value. Any other value halts `RILL-R002`, as in `cannot pipe into use<host:value>: it holds a string`. A source module's result is the pipe's result, even when it is a function.

```text
"hello" -> use<host:shout>
# Result: "HELLO"  (host:shout resolves to a callable)
```

### Asserting the result type

```rill
# Error: Type assertion failed: expected string
use<ext:app>:string
```

`use<id>:T` asserts the resolved value, or a source module's result, as `-> :T` does. A mismatch halts `#TYPE_MISMATCH`, which `guard` does not catch. The result carries `T`, so `.^type` reports it and a capture locks to it.

```rill
use<ext:app>:dict => $r
$r.^type
# Result: dict
```

In the pipe-target form `v -> use<id>:T`, the resolved value is asserted before the pipe acts on it, so a wrong type halts before the pipe selects or calls.

```rill
# Error: Type assertion failed: expected string
"k" -> use<ext:app>:string
```

### moduleResolver

`moduleResolver` maps module identifiers to rill source files on disk.

```typescript
import { moduleResolver, createRuntimeContext } from '@rcrsr/rill';

const ctx = createRuntimeContext({
  resolvers: { host: moduleResolver },
  configurations: {
    resolvers: {
      host: {
        utils: './utils.rill',
        helpers: './lib/helpers.rill',
      },
    },
  },
});

// Scripts can now use: use<host:utils>
```

**Config shape:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `[moduleId]` | `string` | Yes (at least one) | Maps a module identifier to a file path (relative to the config file's directory) |

**Error codes:**

| Code | Trigger |
|------|---------|
| `RILL-R050` | Module identifier not found in config |
| `RILL-R051` | File read failure (I/O error or missing file) |
| `RILL-R059` | Config is missing or malformed |

`moduleResolver` returns `{ kind: 'source', text: string }` after reading the target file. Paths resolve relative to the config file's directory.

### extResolver

`extResolver` maps extension identifiers to pre-built rill value dicts.

```typescript
import { extResolver, createRuntimeContext } from '@rcrsr/rill';
import { qdrantExtension } from './my-qdrant-ext';

const ctx = createRuntimeContext({
  resolvers: { ext: extResolver },
  configurations: {
    resolvers: {
      ext: {
        qdrant: qdrantExtension,
      },
    },
  },
});

// Scripts can now use: use<ext:qdrant> or use<ext:qdrant.search>
```

**Config shape:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `[extensionId]` | `RillValue` | Yes (at least one) | Maps an extension identifier to its full rill value dict |

**Member access:** A resource of `"qdrant.search"` returns only the `search` member from the `qdrant` extension dict. A resource of `"qdrant"` returns the full dict.

**Traversal limits:** Path segments traverse dicts only. A callable may be the final segment, as in `use<ext:qdrant.search>`, but a path never descends into it; the resolver throws `RILL-R053`, which `use<>` surfaces to the script as a catchable `RILL-R056` halt. A resolver must return rill values: `use<>` halts with `RILL-R056` when a resolver returns a JavaScript function, symbol, or bigint, at the top level or nested inside a dict or list.

**Error codes:**

| Code | Trigger |
|------|---------|
| `RILL-R052` | Extension identifier not found in config |
| `RILL-R053` | Member path not found within the extension dict, or a path descends into a non-dict value (callable, tuple, ordered, vector, stream) |

`extResolver` returns `{ kind: 'value', value: RillValue }`.

For `kind: 'source'` results that fail to parse, see [Modules](integration-modules.md#halts-inside-a-module).

---

## Value Types

rill uses several internal container types that host code may encounter in observability callbacks or return values.

### RillOrdered

`RillOrdered` is the container produced by dict spread (`*dict`). It preserves insertion order and carries named keys.

```typescript
interface RillOrdered {
  __rill_ordered: true;
  entries: [string, RillValue][];
}
// Created by: ordered[a: 1, b: 2]
```

`toNative()` converts `RillOrdered` to a plain object — the `NativeResult.value` field holds `{ key: value, ... }` with insertion-order keys.

### RillMap

`RillMap` holds key/value entries in insertion order. Keys are scalars of one kind: string, number, bool, atom, datetime, or duration (`RillMapKey`). The `entries` field is a plain array of pairs, not a JS `Map`:

```typescript
interface RillMap {
  readonly __rill_map: true;
  readonly entries: readonly (readonly [RillMapKey, RillValue])[];
}
// Created by: map["a": 1, "b": 2]
```

`isMap(value)` narrows a `RillValue` to `RillMap`. `createMap(entries)` builds one from `[key, value]` pairs and halts `#TYPE_MISMATCH` for a non-scalar key or keys of two kinds, and `#INVALID_INPUT` for a duplicate key.

`toNative()` converts `RillMap` to a JS `Map` (`NativeMap`). An atom key becomes its name string; other keys convert as scalars.

### RillTuple

`RillTuple` holds positional values produced by tuple expressions. The `entries` field is a plain array, not a `Map`:

```typescript
interface RillTuple {
  __rill_tuple: true;
  entries: RillValue[];    // positional values, 0-indexed
}
```

`toNative()` converts `RillTuple` to a native array — the `NativeResult.value` field holds the entries as a plain array.

### RillTypeValue

`^type` expressions return a `RillTypeValue`. The `structure` field carries the full structural type:

```typescript
interface RillTypeValue {
  __rill_type: true;
  name: string;                    // coarse name: "list", "dict", "number", etc.
  structure: TypeStructure;        // full structural type
}
```

`TypeStructure` uses a `kind` discriminator field. The `name` and `primitive` fields no longer exist:

```typescript
type TypeStructure =
  | { kind: 'number' }
  | { kind: 'string' }
  | { kind: 'bool' }
  | { kind: 'vector' }
  | { kind: 'type' }
  | { kind: 'any' }
  | { kind: 'dict';    fields?: Record<string, TypeStructure> }
  | { kind: 'list';    element?: TypeStructure }
  | { kind: 'fn';      params?: [string, TypeStructure][]; ret?: TypeStructure }
  | { kind: 'tuple';   elements?: TypeStructure[] }
  | { kind: 'ordered'; fields?: [string, TypeStructure][] }
  | { kind: 'map';     key?: TypeStructure; value?: TypeStructure }
```

**Breaking change from previous versions:** `{ kind: 'primitive', name: 'string' }` is now `{ kind: 'string' }`. `{ type: 'any' }` (pre-rename) is now `{ kind: 'any' }`. `{ type: 'dict', fields: F }` (pre-rename) is now `{ kind: 'dict', fields?: F }`. Switch on `structure.kind`, not `structure.type`.

The structural type formats as a human-readable string via `formatStructure`:

| Expression | `-> string` output |
|------------|---------------|
| `[1, 2, 3] -> ^type` | `"list(number)"` |
| `[a: 1, b: "x"] -> ^type` | `"dict(a: number, b: string)"` |
| `tuple[1, "x"] -> ^type` | `"tuple(number, string)"` |
| `ordered[a: 1, b: 2] -> ^type` | `"ordered(a: number, b: number)"` |

Dict fields are sorted alphabetically in the formatted output.

### Callable Introspection: .^type.inner and .^type.outer

All callable kinds expose their parameter and return type shapes through `.^type`. `$fn.^type.inner` reads the parameters and `$fn.^type.outer` reads the declared return type. Both work on script functions and application callables.

**`.^type.inner`** returns a `RillOrdered` value directly. Each entry is a `[paramName, RillTypeValue]` pair, preserving parameter declaration order. A callable with no parameters returns an empty ordered dict. A function with unnamed parameters (`fn { $ + 1 }`) returns a tuple of their types instead of an ordered value.

```typescript
// Script fn returned from execute():
// fn(x: number, y: string) { "{$x}{$y}" }

const fnValue = result.result; // RillCallable (ScriptCallable)
// $fn.^type.inner -> ordered[x: number, y: string]
// Host side: RillOrdered with entries [["x", RillTypeValue], ["y", RillTypeValue]]
// entries[0][1].structure -> { kind: 'number' }
// entries[1][1].structure -> { kind: 'string' }
```

```typescript
// Parameterized fn: fn(x: list(string), y: number) { $x }
// entries[0][1].structure -> { kind: 'list', element: { kind: 'string' } }
// entries[1][1].structure -> { kind: 'number' }
//
// Use structure.element to inspect the list's element type:
// if (entries[0][1].structure.kind === 'list') {
//   const elementType = entries[0][1].structure.element; // { kind: 'string' }
// }
```

**`.^type.outer`** returns a `RillTypeValue` with the function's declared return type. When no return type is declared, the fallback structure is `{ kind: 'any' }`:

```typescript
// fn with declared return: fn(x: number):string { "{$x}" }
// $fn.^type.outer -> string
// Host side: RillTypeValue with structure { kind: 'string' }

// fn with no declared return type:
// $fn.^type.outer -> any
// Host side: RillTypeValue with structure { kind: 'any' }
```

Both accessors use `structure.kind` (not `structure.type`) to discriminate the structural type.

---

## Value Conversion

`toNative()` converts a `RillValue` to a structured result suitable for host consumption.

```typescript
import { toNative } from '@rcrsr/rill';

const nativeResult = toNative(executionResult.result);
console.log(nativeResult.rillTypeName);      // e.g. "string", "list", "ordered"
console.log(nativeResult.rillTypeSignature); // e.g. "string", "list(number)"
console.log(nativeResult.value);             // JS-native value, always populated
```

### NativeResult

```typescript
interface NativeResult {
  /** Base rill type name — "string", "number", "bool", "list", "dict",
   *  "tuple", "ordered", "map", "fn", "vector", "type", or "iterator" */
  rillTypeName: string;
  /** Full structural type signature from formatStructure,
   *  e.g. "list(number)", "dict(a: number, b: string)", "fn(x: number):string" */
  rillTypeSignature: string;
  /** JS-native representation. Always populated — never undefined.
   *  Non-native types produce descriptor objects (see Descriptor shapes below). */
  value: NativeValue;
}

type NativeValue =
  | string | number | boolean | null
  | NativeValue[]
  | { [key: string]: NativeValue }
  | NativeMap;

type NativeMap = Map<NativeValue, NativeValue>;
```

### Conversion table

| Rill value | `rillTypeName` | `value` |
|------------|----------------|---------|
| `null` (rill null / empty string) | `"string"` | `null` |
| string | `"string"` | string |
| number | `"number"` | number |
| bool | `"bool"` | boolean |
| list | `"list"` | array |
| dict | `"dict"` | plain object (see note below) |
| tuple | `"tuple"` | array of entry values |
| ordered | `"ordered"` | plain object with insertion-order keys |
| map | `"map"` | JS `Map` (atom keys by name) |
| fn | `"fn"` | descriptor: `{ signature: string }` |
| vector | `"vector"` | descriptor: `{ model: string, dimensions: number }` |
| type value | `"type"` | descriptor: `{ name: string, signature: string }` |
| iterator | `"iterator"` | descriptor: `{ done: boolean }` |

`value` is always a `NativeValue` — it is never `undefined`. JavaScript `null` is a valid `NativeValue` (rill null maps to JS null).

A dict converts to a plain object. Every dict key is a string, so each entry becomes a plain property.

### Descriptor shapes

Non-native rill types produce descriptor objects in `value` instead of primitive values:

**fn** — `value` is `{ signature: string }`:

```typescript
const result = toNative(fnValue);
// result.rillTypeName      -> "fn"
// result.rillTypeSignature -> "fn(x: number):string"
// result.value             -> { signature: "fn(x: number):string" }
```

`signature` is identical to `rillTypeSignature` — both come from `formatStructure`.

**vector** — `value` is `{ model: string, dimensions: number }`:

```typescript
const result = toNative(vectorValue);
// result.rillTypeName      -> "vector"
// result.rillTypeSignature -> "vector"
// result.value             -> { model: "text-embedding-3-small", dimensions: 1536 }
```

**type value** — `value` is `{ name: string, signature: string }`:

```typescript
const result = toNative(typeValue);
// result.rillTypeName      -> "type"
// result.rillTypeSignature -> "list(number)"
// result.value             -> { name: "list", signature: "list(number)" }
```

`name` is the coarse type name; `signature` is the full structural signature from `formatStructure`.

**iterator** — `value` is `{ done: boolean }`:

```typescript
const result = toNative(iteratorValue);
// result.rillTypeName      -> "iterator"
// result.rillTypeSignature -> "iterator"
// result.value             -> { done: false }
```

### Migration from previous NativeResult

The `NativeResult` interface was redesigned. Hosts consuming `toNative()` must update field access.

| Before | After | Action |
|--------|-------|--------|
| `result.kind` | `result.rillTypeName` | Rename field access |
| `result.typeSig` | `result.rillTypeSignature` | Rename field access |
| `result.native` | `result.value` | Rename field access |
| `result.native === null` guard | Not needed — `value` is always populated | Remove null checks |
| Non-native types return `native: null` | Non-native types return descriptor objects | Read descriptor fields instead |

### serializeValue

The built-in `json` function (used inside scripts as `value -> json`) halts with `#INVALID_INPUT` on types JSON does not carry. Those are ordered, tuple, map, fn, type value, iterator, stream, and vector. The halt applies to the value itself and at any depth inside a list or dict. Host code calling `serializeValue` directly gets a thrown `RILL-R067`. Use `toNative()` at the host boundary for safe, non-throwing conversion with type metadata.

---

## Introspection

Discover available functions, access language documentation, and check runtime version at runtime.

### getFunctions()

Enumerate all callable functions registered in the runtime context:

```typescript
import { createRuntimeContext, getFunctions } from '@rcrsr/rill';

const ctx = createRuntimeContext({
  functions: {
    greet: {
      signature: 'fn(^(description: "Person to greet") name: string):any',
      description: 'Generate a greeting message',
      fn: (args) => `Hello, ${args.name}!`,
    },
  },
});

const functions = getFunctions(ctx);
// [
//   {
//     name: 'greet',
//     description: 'Generate a greeting message',
//     params: [{ name: 'name', type: 'string', description: 'Person to greet', defaultValue: undefined }]
//   },
//   ... built-in functions
// ]
```

Returns `FunctionMetadata[]` combining:
1. Host functions, including any host function that overrides a built-in name
2. Built-in functions, listed after all host functions
3. Script functions (reads `^(doc: "...")` annotation for description)

### getLanguageReference()

Access the bundled rill language reference for LLM prompt context:

```typescript
import { getLanguageReference } from '@rcrsr/rill';

const reference = getLanguageReference();
// Returns complete language reference text (syntax, operators, types, etc.)

// Use in LLM system prompts:
const systemPrompt = `You are a rill script assistant.

${reference}

Help the user write rill scripts.`;
```

### VERSION and VERSION_INFO

Access runtime version information for logging, diagnostics, or version checks:

```typescript
import { VERSION, VERSION_INFO } from '@rcrsr/rill';

// VERSION: Semver string for display
console.log(`Running rill ${VERSION}`);  // "Running rill 0.5.0"

// VERSION_INFO: Structured components for programmatic comparison
if (VERSION_INFO.major === 0 && VERSION_INFO.minor < 4) {
  console.warn('rill version too old, upgrade required');
}

// Log full version info
console.log('Runtime:', {
  version: VERSION,
  major: VERSION_INFO.major,
  minor: VERSION_INFO.minor,
  patch: VERSION_INFO.patch,
  prerelease: VERSION_INFO.prerelease,
});
```

| Constant | Type | Use |
|----------|------|-----|
| `VERSION` | `string` | Semver string for display in logs and error messages |
| `VERSION_INFO` | `VersionInfo` | Structured `major`/`minor`/`patch`/`prerelease` for programmatic comparison |

**Version Comparison Example:**

```typescript
import { VERSION_INFO } from '@rcrsr/rill';

function checkCompatibility(): boolean {
  const required = { major: 0, minor: 4, patch: 0 };

  if (VERSION_INFO.major !== required.major) {
    return false; // Breaking change
  }

  if (VERSION_INFO.minor < required.minor) {
    return false; // Missing features
  }

  return true;
}

if (!checkCompatibility()) {
  throw new Error(`Requires rill >= 0.4.0, found ${VERSION}`);
}
```

### getDocumentationCoverage()

Analyze documentation coverage of functions in a runtime context:

```typescript
import { createRuntimeContext, getDocumentationCoverage } from '@rcrsr/rill';

const ctx = createRuntimeContext({
  functions: {
    documented: {
      signature: 'fn(^(description: "Input value") x: string):any',
      description: 'A documented function',
      fn: (args) => args.x,
    },
    undocumented: {
      signature: 'fn(x: string):any',
      fn: (args) => args.x,
    },
  },
});

const result = getDocumentationCoverage(ctx);
// { total: 2, documented: 1, percentage: 50 }
```

A function counts as documented when:
- Has non-empty description (after trim)
- All parameters have non-empty descriptions (after trim)

Empty context returns `{ total: 0, documented: 0, percentage: 100 }`.

### Introspection Types

```typescript
interface FunctionMetadata {
  readonly name: string;        // Function name (e.g., "greet")
  readonly description: string; // Human-readable description
  readonly params: readonly ParamMetadata[];
  readonly returnType: string;  // Return type (default: 'any')
}

interface ParamMetadata {
  readonly name: string;                    // Parameter name
  readonly type: string;                    // Type constraint (e.g., "string")
  readonly description: string;             // Parameter description
  readonly defaultValue: RillValue | undefined; // Default if optional
}

interface DocumentationCoverageResult {
  readonly total: number;       // Total function count
  readonly documented: number;  // Functions with complete documentation
  readonly percentage: number;  // Percentage (0-100), rounded to 2 decimals
}

interface VersionInfo {
  readonly major: number;        // Major version (breaking changes)
  readonly minor: number;        // Minor version (new features)
  readonly patch: number;        // Patch version (bug fixes)
  readonly prerelease?: string;  // Prerelease tag if present
}
```

---

## See Also

| Document | Description |
|----------|-------------|
| [Host Integration](integration-host.md) | Full runtime configuration and embedding guide |
| [Host API Reference](ref-host-api.md) | `SchemeResolver`, `ResolverResult`, and all exports |
| [Modules](integration-modules.md) | Module convention for rill source files |
| [Extensions](integration-extensions.md) | Building reusable extension packages |
