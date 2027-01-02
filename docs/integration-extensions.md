# Developing Extensions

*Writing reusable host function packages distributed as npm modules*

## Quick Start

Create a simple extension with a factory function:

```typescript
import { toCallable, createRuntimeContext } from '@rcrsr/rill';
import type { ExtensionFactoryResult } from '@rcrsr/rill';

function createGreetExtension(config: { prefix: string }): ExtensionFactoryResult {
  return {
    value: {
      greet: toCallable({
        signature: 'fn(name: string):string',
        fn: async (args) => `${config.prefix} ${args.name}!`,
        description: 'Generate greeting',
      }),
    },
  };
}

const ext = createGreetExtension({ prefix: 'Hello' });
const ctx = createRuntimeContext({
  variables: { app: ext.value },
});

// Script: use<ext:app> => $app, then $app.greet("World")
```

## Extension Contract

Every extension exports a factory function returning `ExtensionFactoryResult`:

```typescript
import { toCallable } from '@rcrsr/rill';
import type { ExtensionFactoryResult } from '@rcrsr/rill';

function createMyExtension(config: MyConfig): ExtensionFactoryResult {
  // Validate config eagerly (throw on invalid)
  // Return value dict with callables and optional lifecycle hooks
  return {
    value: {
      greet: toCallable({
        signature: 'fn(name: string):string',
        fn: async (args) => `Hello, ${args.name}!`,
        description: 'Generate greeting',
      }),
      version: '1.0.0',  // scalar string leaf
    },
    dispose: () => {
      // Cleanup resources (connections, processes, etc.)
    },
  };
}
```

### ExtensionFactoryResult Type

```typescript
interface ExtensionFactoryResult {
  readonly value: RillValue;          // the extension's data and functions
  dispose?: () => void | Promise<void>;
  suspend?: () => unknown;
  restore?: (state: unknown) => void;
}
```

`value` is the `RillValue` mounted into the script namespace. Callable leaves use `toCallable()`. Non-callable leaves (strings, numbers, dicts) mount as plain data.

Lifecycle hooks (`dispose`, `suspend`, `restore`) live on the factory result object, not inside `value`.

### ExtensionFactory Type

The factory signature accepts an optional second argument (`ExtensionFactoryCtx`) for async factories that need to observe the dispose signal:

```typescript
type ExtensionFactory<TConfig> = (
  config: TConfig,
  ctx: ExtensionFactoryCtx
) => ExtensionFactoryResult | Promise<ExtensionFactoryResult>;
```

Factory functions accept typed configuration and return an isolated extension instance.

## Reporting Domain Failures

Extensions cannot add error codes. `ctx.invalidate` accepts only codes in the core error set. Report a domain failure with the nearest core code and carry the specifics in `raw`:

```typescript
async function createPaymentExtension(
  config: PaymentConfig,
  ctx: ExtensionFactoryCtx
): Promise<ExtensionFactoryResult> {
  return { value: { charge: toCallable({ /* ... */ }) } };
}
```

`ExtensionFactoryCtx` is `{ readonly signal: AbortSignal }`. A call to `ctx.invalidate` with `ok` or a code outside the core error set throws `RILL-R084` at the call.

Scripts read the detail from the sidecar:

```text
use<ext:payment> => $pay
guard { $pay.charge(dict[amount: 100]) } => $result
($result.!reason == "CARD_DECLINED") ? "Try another card" ! "Payment failed"
```

See [Built-in Atoms and the Core Error Set](topic-error-handling.md#built-in-atoms-and-the-core-error-set) for the codes a host may use.

---

## Returning Invalid Values

Use `ctx.invalidate` to return an invalid value instead of throwing. A script handles an invalid value with capture, `??` on the value itself, or `.!` (with `.!code` and `.!message` for the reason); using it in a field or index read, a pipe, an operator, a condition, an interpolation, or a collection literal halts.

```typescript
fn: async (args, ctx) => {
  try {
    return await sdkClient.charge(args.amount as number);
  } catch (e) {
    if (e instanceof CardDeclinedError) {
      return ctx.invalidate(e, {
        code: 'INVALID_INPUT',
        provider: 'payment',
        raw: { message: 'Card declined', reason: 'CARD_DECLINED' },
      });
    }
    throw new Error('payment: charge failed', { cause: e });
  }
},
```

Use `ctx.catch` for a declarative alternative:

```typescript
fn: async (args, ctx) => {
  return ctx.catch(
    () => sdkClient.charge(args.amount as number),
    (e) => {
      if (e instanceof CardDeclinedError) {
        return { code: 'INVALID_INPUT', provider: 'payment', raw: { message: 'Card declined', reason: 'CARD_DECLINED' } };
      }
      if (e instanceof TimeoutError) return { code: 'TIMEOUT', provider: 'payment', raw: { message: 'Payment timed out' } };
      return { code: 'R999', provider: 'payment', raw: { message: 'Charge failed' } };
    }
  );
},
```

Both approaches produce an invalid value the script can recover from without halting. Without a `raw.message`, both copy the first line of the error's message into `.!message`. A `ctx.catch` detector that returns `null` does the same, with code `#R999`. A code outside the core error set, or `ok`, makes `ctx.invalidate` throw at the call. `ctx.catch` rejects the same way when the detector returns one.

---

## Extension Manifest

An extension manifest is the top-level export that `rill-run` and config-driven hosts consume. It packages the factory, optional config schema, and version into a single object.

```typescript
import type { ExtensionManifest } from '@rcrsr/rill';
import { createGreetExtension } from './factory.js';

export const extensionManifest: ExtensionManifest = {
  factory: createGreetExtension,
  configSchema: {
    prefix: { type: 'string', required: true },
    loud: { type: 'boolean', required: false },
  },
  version: '1.0.0',
};
```

### ExtensionManifest Interface

```typescript
interface ExtensionManifest {
  factory: ExtensionFactory<any>;             // creates the extension instance
  configSchema?: ExtensionConfigSchema;       // optional field declarations
  version?: string;                           // optional semver version string
}
```

### Fields

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `factory` | `ExtensionFactory<any>` | Yes | Called with config object; must return `ExtensionFactoryResult` |
| `configSchema` | `ExtensionConfigSchema` | No | Maps field names to `ConfigFieldDescriptor` entries |
| `version` | `string` | No | Semver string (e.g., `"1.2.0"`); informational only |

`ExtensionConfigSchema` is `Record<string, ConfigFieldDescriptor>`. Each `ConfigFieldDescriptor` has:

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `type` | `'string' \| 'number' \| 'boolean'` | Yes | Expected type for the config value |
| `required` | `boolean` | No | Whether the field must appear in config |
| `secret` | `boolean` | No | Advisory flag; tooling may mask or omit the value |

### Manifest Contract

To publish a conforming manifest:

1. Export a named `extensionManifest` from the package's main entry point.
2. If the factory accepts config, declare all fields in `configSchema` with their types and `required` flags.
3. The factory receives only the config object; it must not call rill runtime APIs during construction.
4. Validation errors must throw synchronously from the factory, not during function execution.

### Relationship to ExtensionFactoryResult and ExtensionFactory

`ExtensionManifest` wraps the existing `ExtensionFactory` type. The `factory` field is the same function you write for manual integration. The manifest adds `configSchema` and `version` so that `rill-run` can mount the extension without host-side wiring code. The mount path in `rill-config.json` determines the namespace scripts use to access extension functions.

See [rill-run Config](ref-config.md) for how `extensions.mounts` entries reference manifest packages.

## Extension Events

Extensions emit structured diagnostic events through `emitExtensionEvent()`:

```typescript
import { emitExtensionEvent, type RillValue, type RuntimeContext } from '@rcrsr/rill';

function myFunction(args: Record<string, RillValue>, ctx: RuntimeContext) {
  const start = Date.now();
  const result = doWork(args.input);

  emitExtensionEvent(ctx, {
    event: 'my-ext:operation',
    subsystem: 'extension:my-ext',
    duration: Date.now() - start,
  });

  return result;
}
```

### ExtensionEvent Interface

```typescript
interface ExtensionEvent {
  event: string;         // Semantic event name (e.g., "claude-code:prompt")
  subsystem: string;     // Extension identifier (pattern: "extension:{namespace}")
  timestamp?: string;    // ISO 8601 (auto-added by emitExtensionEvent if omitted)
  [key: string]: unknown; // Extensible context fields
}
```

### Receiving Events

Subscribe via the `onLogEvent` callback:

```typescript
const ctx = createRuntimeContext({
  callbacks: {
    onLogEvent: (event) => {
      console.log(`[${event.subsystem}] ${event.event}`, event);
    },
  },
  variables: { myExt: ext.value },
});
```

## Lifecycle Management

Extensions that manage external resources (processes, connections, timers) must implement `dispose()`.

`dispose`, `suspend`, and `restore` live on the `ExtensionFactoryResult` object, not inside the `value` dict:

```typescript
import { toCallable } from '@rcrsr/rill';
import type { ExtensionFactoryResult } from '@rcrsr/rill';

function createPooledExtension(config: PoolConfig): ExtensionFactoryResult {
  const pool = createConnectionPool(config);

  return {
    value: {
      query: toCallable({
        signature: 'fn(sql: string):any',
        fn: async (args) => pool.query(args.sql),
        description: 'Execute SQL query',
      }),
    },
    dispose: () => {
      pool.close();
    },
  };
}

// Usage
const ext = createPooledExtension({ maxConnections: 10 });
const ctx = createRuntimeContext({ variables: { db: ext.value } });

try {
  const result = await execute(ast, ctx);
} finally {
  await ext.dispose?.();
}
```

### Dispose Guidelines

- `dispose()` may be sync or async.
- Must be idempotent (safe to call multiple times).
- Should not throw; log warnings for cleanup failures.
- Always call `dispose()` in a `finally` block.
- `ctx.signal` in the factory fires when the runtime disposes before factory completion. Pass it to long-running setup operations.

The `ctx.dispose()` method on `RuntimeContext` shuts down the runtime and fires abort signals to all in-flight calls. See [Host API Reference](ref-host-api.md#ctxdispose-lifecycle) for contract details.

## State Persistence

Extensions that hold in-memory state implement `suspend()` and `restore()` on `ExtensionFactoryResult` to participate in host-managed state snapshots.

`suspend()` returns a JSON-serializable snapshot. `restore(state)` receives the exact value returned by the prior `suspend()` call and restores internal state from it.

```typescript
import { toCallable } from '@rcrsr/rill';
import type { ExtensionFactoryResult } from '@rcrsr/rill';

function createCounterExtension(): ExtensionFactoryResult {
  // Mutable shared reference — all callables close over this object
  const state = { count: 0 };

  return {
    value: {
      increment: toCallable({
        signature: 'fn():number',
        fn: () => ++state.count,
        description: 'Increment counter',
      }),
    },
    suspend: () => ({ count: state.count }),
    restore: (snapshot) => {
      const s = snapshot as { count: number };
      state.count = s.count;
    },
    dispose: () => {
      state.count = 0;
    },
  };
}
```

Extensions without `suspend` are excluded from state snapshots. Extensions without `restore` are skipped during restore.

## Package Structure

Extensions follow this layout:

```
my-extension/
├── src/
│   ├── index.ts        # Public exports
│   ├── types.ts         # Type definitions
│   └── factory.ts       # Factory function
├── tests/
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

### package.json

```json
{
  "name": "@rcrsr/rill-ext-my-extension",
  "version": "0.1.0",
  "type": "module",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "peerDependencies": {
    "@rcrsr/rill": "workspace:^"
  },
  "devDependencies": {
    "@rcrsr/rill": "workspace:^"
  },
  "publishConfig": {
    "access": "public"
  }
}
```

Key conventions:
- Declare `@rcrsr/rill` as a `peerDependency` (not `dependency`)
- Package name follows `@rcrsr/rill-ext-{name}` pattern
- ESM-only (`"type": "module"`)

### tsconfig.json

```json
{
  "extends": "../tsconfig.ext.json",
  "compilerOptions": {
    "rootDir": "./src",
    "outDir": "./dist"
  },
  "references": [{ "path": "../../core" }],
  "include": ["src/**/*"],
  "exclude": ["src/**/*.test.ts"]
}
```

## Writing an Extension

### 1. Validate Configuration Eagerly

Throw errors synchronously in the factory, not during function execution:

```typescript
import type { ExtensionFactoryResult } from '@rcrsr/rill';

function createMyExtension(config: MyConfig): ExtensionFactoryResult {
  // Validate at creation time
  if (!config.apiKey) {
    throw new Error('apiKey is required');
  }

  // Binary/tool existence check
  try {
    which.sync(config.binaryPath ?? 'mytool');
  } catch {
    throw new Error(`Binary not found: ${config.binaryPath}`);
  }

  return { value: { /* callables */ } };
}
```

### 2. Validate Function Arguments

Use rill's parameter type system for automatic validation:

```typescript
import { toCallable, structureToTypeValue } from '@rcrsr/rill';

return {
  value: {
    send: toCallable({
      params: [
        { name: 'message', type: { kind: 'string' }, defaultValue: undefined, annotations: {} },
        { name: 'options', type: { kind: 'dict' }, defaultValue: {}, annotations: {} },
      ],
      fn: async (args, ctx) => {
        const message = args.message as string;
        // Runtime guarantees message is a string
        // Additional domain validation here
        if (message.trim().length === 0) {
          return ctx.invalidate(new Error('message cannot be empty'), {
            code: 'INVALID_INPUT',
            provider: 'my-ext',
            raw: { message: 'message cannot be empty' },
          });
        }
        return await doSend(message);
      },
      annotations: { description: 'Send a message' },
      returnType: structureToTypeValue({ kind: 'dict' }),
    }),
  },
};
```

### 3. Emit Events for Observability

Emit events on success and failure for each operation:

```typescript
fn: async (args, ctx) => {
  const start = Date.now();
  try {
    const result = await operation(args.input);
    emitExtensionEvent(ctx, {
      event: 'my-ext:send',
      subsystem: 'extension:my-ext',
      duration: Date.now() - start,
    });
    return result;
  } catch (error) {
    emitExtensionEvent(ctx, {
      event: 'my-ext:error',
      subsystem: 'extension:my-ext',
      error: 'my-ext: operation failed',
      duration: Date.now() - start,
    });
    throw new Error('my-ext: operation failed', { cause: error });
  }
},
```

### 4. Track Resources for Cleanup

When spawning processes or opening connections, track them for `dispose()`:

```typescript
import { toCallable } from '@rcrsr/rill';
import type { ExtensionFactoryResult } from '@rcrsr/rill';

function createMyExtension(): ExtensionFactoryResult {
  const activeProcesses = new Set<() => void>();

  return {
    value: {
      run: toCallable({
        signature: 'fn(cmd: string):string',
        fn: async (args) => {
          const proc = spawn(args.cmd);
          const cleanup = () => proc.kill();
          activeProcesses.add(cleanup);

          try {
            const result = await proc.exitCode;
            return result;
          } finally {
            activeProcesses.delete(cleanup);
            cleanup();
          }
        },
        description: 'Run command',
      }),
    },
    dispose: () => {
      for (const cleanup of activeProcesses) {
        try { cleanup(); } catch { /* log warning */ }
      }
      activeProcesses.clear();
    },
  };
}
```

### 5. Map SDK Errors to Core Error Codes

Extensions that wrap third-party SDKs map expected failures to core error codes:

```typescript
import { emitExtensionEvent, type InvalidateMeta } from '@rcrsr/rill';

function mapSDKError(error: unknown, provider: string): InvalidateMeta | null {
  if (!(error instanceof Error)) return null;

  const message = error.message.toLowerCase();

  // Numeric HTTP status, as set on the SDK's error object
  const status = 'status' in error ? error.status : undefined;

  // HTTP 401 authentication failure
  if (status === 401) {
    return { code: 'AUTH', provider, raw: { message: `${provider}: authentication failed (401)` } };
  }

  // Rate limit (429)
  if (status === 429) {
    return { code: 'RATE_LIMIT', provider, raw: { message: `${provider}: rate limit exceeded` } };
  }

  // Timeout/AbortError
  if (error.name === 'AbortError' || message.includes('timeout')) {
    return { code: 'TIMEOUT', provider, raw: { message: `${provider}: request timeout` } };
  }

  return null;
}

// Use in host function implementation
fn: async (args, ctx) => {
  try {
    const result = await sdkClient.operation(args.input);
    return result;
  } catch (error) {
    const meta = mapSDKError(error, 'myext');
    emitExtensionEvent(ctx, {
      event: 'myext:error',
      subsystem: 'extension:myext',
      error: meta?.raw?.['message'] ?? 'myext: operation failed',
    });
    if (meta !== null) {
      return ctx.invalidate(error, meta);
    }
    throw new Error('myext: operation failed', { cause: error });
  }
},
```

A mapped failure reaches the script as an invalid value with `.!code`, `.!provider`, and `.!message`. A `raw.message` you supply reaches `.!message` whole and unredacted, so write fixed messages. Every other `raw` field is script-visible through `.!<key>`. A thrown `Error` passes the first line of its message to the script, so rethrow with a fixed message. A non-`Error` throw is converted with `String()` and reaches `.!original` untruncated. The runtime discards `cause`, so record vendor detail in a redacted, host-only log if you need it.

**Examples:** The qdrant, pinecone, and chroma extensions in [rill-ext](https://github.com/rcrsr/rill-ext) show this code mapping for vector database operations. Each maps SDK errors to core codes: collection not found to `#NOT_FOUND`, dimension mismatch to `#TYPE_MISMATCH`, and authentication failure to `#AUTH`.

## Testing Extensions

Use `createTestContext` to wire extensions for testing without config infrastructure. Extension functions follow the same return-value contract as any host function—see [Return Values](integration-host.md#return-values) for the types that halt (`RILL-R085` for shape violations, catchable `#INVALID_INPUT` for non-finite numbers).

```typescript
import { createTestContext, toCallable, execute, parse } from '@rcrsr/rill';

const context = createTestContext({
  myExt: {
    value: {
      greet: toCallable({
        signature: 'fn(name: string):string',
        fn: (args) => `Hello, ${args.name}!`,
      })
    }
  }
});

const result = await execute(parse('use<ext:myExt> => $ext\n$ext.greet("World")'), context);
// result.result === "Hello, World!"
```

`createTestContext` throws `ExtensionBindingError` at construction—before any script runs—when a binding's generated source fails to parse: an fn signature parameter with a `dict` type whose field name is not a bare identifier, or a reserved-word parameter name, each surface this way.

---

## Migration: ExtensionResult to ExtensionFactoryResult

v0.17.0 introduces a breaking change to the extension factory return type. `ExtensionResult` is replaced by `ExtensionFactoryResult`. The `hoistExtension` and `prefixFunctions` utilities are removed. Sub-dict organization replaces the `namespace::fn` flat function pattern. The `namespace::fn()` call form was removed entirely in 0.24.0 and halts with RILL-P012.

### Before and After

**Before (v0.16.x):**

```typescript
import type { ExtensionResult } from '@rcrsr/rill';
import { hoistExtension, prefixFunctions } from '@rcrsr/rill';

function createMyExtension(config: MyConfig): ExtensionResult {
  return {
    greet: {
      params: [{ name: 'name', type: { kind: 'string' } }],
      fn: async (args) => `Hello, ${args.name}!`,
      annotations: { description: 'Generate greeting' },
      returnType: { kind: 'string' },
    },
    dispose: () => cleanup(),
  };
}

const ext = createMyExtension(config);
const { functions, dispose } = hoistExtension('app', ext);
const ctx = createRuntimeContext({ functions });
// Script: app::greet("World")
```

**After (v0.17.0):**

```typescript
import { toCallable, structureToTypeValue } from '@rcrsr/rill';
import type { ExtensionFactoryResult } from '@rcrsr/rill';

function createMyExtension(config: MyConfig): ExtensionFactoryResult {
  return {
    value: {
      greet: toCallable({
        params: [{ name: 'name', type: { kind: 'string' }, defaultValue: undefined, annotations: {} }],
        fn: async (args) => `Hello, ${args.name}!`,
        annotations: { description: 'Generate greeting' },
        returnType: structureToTypeValue({ kind: 'string' }),
      }),
    },
    dispose: () => cleanup(),
  };
}

const ext = createMyExtension(config);
const ctx = createRuntimeContext({ variables: { app: ext.value } });
// Script: app.greet("World")
```

---

### Migration Steps

**Step 1: Replace `ExtensionResult` return type with `ExtensionFactoryResult`**

```typescript
// Before
function createMyExt(config): ExtensionResult { ... }

// After
function createMyExt(config): ExtensionFactoryResult { ... }
```

**Step 2: Wrap each `RillFunction` definition with `toCallable()`**

```typescript
// Before
return {
  greet: { params, fn, annotations, returnType },
  dispose: () => cleanup(),
};

// After
return {
  value: {
    greet: toCallable({ params, fn, annotations, returnType }),
  },
  dispose: () => cleanup(),
};
```

Move `dispose`, `suspend`, and `restore` to the outer result object. Remove them from inside the `value` dict.

**Step 3: Replace `hoistExtension` / `prefixFunctions` with `variables`**

```typescript
// Before
const { functions, dispose } = hoistExtension('app', ext);
const ctx = createRuntimeContext({ functions });

// After
const ctx = createRuntimeContext({ variables: { app: ext.value } });
await ext.dispose?.();
```

**Step 4: Update script call syntax from `namespace::fn()` to `$namespace.fn()`**

```text
// Before
app::greet("World")

// After
$app.greet("World")
```

**Step 5: Update import statements**

```typescript
// Remove these imports
import type { ExtensionResult } from '@rcrsr/rill';
import { hoistExtension, prefixFunctions } from '@rcrsr/rill';

// Add these imports
import { toCallable } from '@rcrsr/rill';
import type { ExtensionFactoryResult } from '@rcrsr/rill';
```

---

## API Reference

### Core Exports

```typescript
// Extension types
export type { ExtensionFactoryResult, ExtensionFactory, ExtensionEvent, ExtensionManifest, ExtensionConfigSchema };

// Extension utilities
export { toCallable, createTestContext, emitExtensionEvent };
```

## See Also

| Document | Description |
|----------|-------------|
| [Bundled Extensions](bundled-extensions.md) | Pre-built extensions shipped with rill |
| [Host Integration](integration-host.md) | Embedding API |
| [Modules](integration-modules.md) | Module convention |
| [Reference](ref-language.md) | Language specification |
