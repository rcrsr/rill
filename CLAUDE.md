## PR and Commit Policy

The `conduct/` directory and its initiatives, specifications, plans, and requirements are internal workflow artifacts. They are not published and not referenced by consumers. Never cite `conduct/initiatives/...` paths or conduct document names in:

- PR titles or descriptions
- Commit messages on `main` or release branches
- Any user-facing documentation under `docs/` or `packages/web/`, or root-level published files such as `CHANGELOG.md`
- Source comments and strings under `packages/*/src/`

Write PR and commit summaries as concrete descriptions of the code and API changes. Refer to source files, exported APIs, and doc pages that ship in the package instead.

The same rule covers workflow-artifact identifiers (`AC-*`, `EC-*`, `IR-*`, `FR-*`, and the other prefixes listed in `packages/dev/lint-rules/README.md`). The `rill/no-spec-id-reference` lint rule enforces this across `packages/*/src/`. Keep the fact a comment states and drop the reference: `Negative n halts with #INVALID_INPUT (EC-1).` becomes `Negative n halts with #INVALID_INPUT.` rill's own error codes (`RILL-R010`, `#TYPE_MISMATCH`) are part of the published error surface and stay. `packages/core/tests/` is out of scope, because most occurrences sit in the locked language arbiter.

## Repository Standards Conformance
<!-- rule-level: operational -->

This repository is the source of `packages/dev/REPO-STANDARDS.md`, the ecosystem
conformance index, published to other repositories as `@rcrsr/rill-dev`.
Recorded non-applicabilities, per the rule that every N/A names an element ID
and the stated condition it meets:

| Element | Condition met |
|---------|---------------|
| STD-CI-9 (scheduled compatibility workflow) | This repository is the upstream root. It publishes `@rcrsr/rill` and consumes no ecosystem package, so there is no upstream version to drift against. |
| STD-SCRIPT-7 (`typecheck`, `lint`, `check` in `packages/web`) | `packages/web` ships no TypeScript. Its tracked sources are CSS, Hugo templates, bash scripts, and static assets. `knip.json` already lists it under `ignoreWorkspaces` for the same reason. The exception covers only the TypeScript-dependent scripts (`typecheck`, `lint`, `check`); `build` is present. |

The condition is per package, so it lapses the moment `packages/web` gains a
`.ts` or `.tsx` file. Add those scripts then rather than widening the row.

`no path filtering` in `ci.yml` is a deliberate ecosystem-wide decision, not an
omission. See STD-CI-7.

Every `uses:` in `.github/workflows/` pins a commit SHA with the release it
belongs to in a trailing comment, per STD-CI-8. When a SHA changes, update the
comment with it.

**Squash is the only merge path.** Merge commits and rebase merges are disabled
in repository settings so they cannot disagree with the required-linear-history
protection rule, per STD-GATE-5. These are GitHub settings, not files, so
nothing in the tree enforces them. `pnpm check:standards` covers the elements
readable from the tree, and is what CI runs.
`pnpm exec rill-check-standards --remote` adds these, and is a maintainer task
run from an authenticated shell — not a CI step. A pull request cannot change
host settings, so gating merges on them only means an out-of-band settings
change reddens every open PR. CI checks the tree; the host is checked where the
credentials already are.

Conformance is machine-checked, but not entirely. The script reports elements it
cannot decide as `--` and counts them separately. A green run means the checked
subset holds, not that the repository is conformant.

`pnpm bootstrap` is the entry point for a fresh clone: it asserts the node and
pnpm floors from `engines`, installs against the committed lockfile, and builds.
`pnpm check` runs the complete check set, including the root-only checks that
`pnpm -r run check` cannot reach. See STD-SCRIPT-2 and STD-SCRIPT-5.

Shared dev assets live in `packages/dev` and ship as `@rcrsr/rill-dev`: the
standards checker (`rill-check-standards`), the custom oxlint rules, and
`REPO-STANDARDS.md` itself. Sibling repositories consume it as a devDependency
and upgrade by version rather than by copy. See `packages/dev/README.md`.

`scripts/bootstrap.sh` stays a per-repository file rather than shipping in that
package: it performs the install that would fetch the package, so it cannot live
inside its own prerequisite.

Shell scripts in `scripts/` and `packages/dev/` must run on bash 3.2, the macOS
system shell: no `mapfile` or `readarray`, and pick `sha256sum` or
`shasum -a 256` at runtime.

## Monorepo Structure

rill uses pnpm workspaces with the following package organization:

| Package | NPM Name | Purpose |
|---------|----------|---------|
| `packages/core` | `@rcrsr/rill` | Core language runtime and parser |
| `packages/service` | `@rcrsr/rill-language-service` | Published language service |
| `packages/dev` | `@rcrsr/rill-dev` | Standards checker and custom oxlint rules |
| `packages/fiddle` | `@rcrsr/rill-fiddle` (private) | Browser-based rill playground |
| `packages/web` | `@rcrsr/rill-web` (private) | Documentation website |

`packages/dev` ships its source directly, with no `src/` and no build step. `baseline.json` is generated by `pnpm fix:baseline`; do not hand-edit it. A new lint rule needs its `lint-rules/<name>.cjs` file, an entry in `lint-rules/index.js`, an override in `.oxlintrc.json`, and a case file `lint-rules/tests/<name>.cjs` listed in `lint-rules/rule-unit-test.cjs`. A rule missing any of the first three is silently inert; `rule-unit-test.cjs` fails a rule with no case file.

Extensions live in [rcrsr/rill-ext](https://github.com/rcrsr/rill-ext). Agent framework lives in [rcrsr/rill-agent](https://github.com/rcrsr/rill-agent). CLI tools live in [rcrsr/rill-cli](https://github.com/rcrsr/rill-cli). Config library lives in [rcrsr/rill-config](https://github.com/rcrsr/rill-config).

## Commands

### Workspace-Level Commands

Run from repository root for all packages:

```bash
pnpm install             # Install dependencies for all packages
pnpm run -r build        # Build all packages in dependency order
pnpm run -r test         # Run tests across all packages
pnpm run -r typecheck    # Type validation for all packages
pnpm run -r lint         # Check lint errors across all packages
pnpm run -r check        # Per-package build, test, lint (skips root-only checks)
pnpm check               # Complete check set, including root-only checks; run before a PR or release
```

Run build, test, and lint through these `pnpm` scripts, never bare `npx` or `node dist/*.js`; results otherwise differ from CI.

Type-aware lint rules run only where `lint` passes `--type-aware` and need dependent packages built first. A file no `tsconfig.json` includes is still linted, under the backend's defaults, which lack `noUncheckedIndexedAccess`; give each linted tree its own `tsconfig.json`.

### Package-Specific Commands

Run from repository root for a single package:

```bash
pnpm --filter @rcrsr/rill build        # Build core package only
pnpm --filter @rcrsr/rill test         # Test core package only
```

Or navigate to a package directory and run directly:

```bash
cd packages/core
pnpm build          # Compile TypeScript to dist/
pnpm test           # Run all tests
pnpm typecheck      # Type validation only
pnpm lint           # Check lint errors
pnpm check          # Complete validation (build, test, lint)
```

## Test Organization

| Directory | Purpose | Policy |
|-----------|---------|--------|
| `packages/core/tests/language/` | Language behavior specification | **Protected.** Only modify for language spec changes, or to cite a built rule or add a test for an untested one (see `reference/AUDIT.md`). |
| `packages/core/tests/runtime/` | Runtime API and implementation | Normal test maintenance applies. |

Run subsets: `pnpm test tests/language` or `pnpm test tests/runtime`

## Versioning

`@rcrsr/rill` (packages/core), `@rcrsr/rill-language-service` (packages/service), and `@rcrsr/rill-dev` (packages/dev) are published from this monorepo. Private packages (fiddle, web) are not published and hold a fixed placeholder version of 0.1.0.

| Scope | Rule |
|-------|------|
| Root `package.json` | Increments patch on every release |
| `packages/core` | Increments patch when core changes |
| `packages/service` | Held exactly equal to `packages/core` version, character-for-character |
| `packages/dev` | Floats independently. It ships development assets, not language surface, so tying it to the language version would force a release on every unrelated core patch. `check:versions` deliberately does not cover it |

- `pnpm fix:versions` — Syncs major.minor from root to packages/core, then syncs packages/service to packages/core's full version
- `pnpm check:versions` — Verifies packages/core shares root major.minor and packages/service exactly equals packages/core's version

## Release Process
<!-- rule-level: operational -->

`.github/release-sop.md` is the authoritative release procedure. Update it in the same change as any release-process change.

Releases run on separate tracks, each keyed to its own tag namespace. `.github/workflows/release.yml` serves both and derives the publish set from the tag that triggered it. A tag glob anchors at the start, so `v*` does not match `dev-v0.1.0`.

| Tag | Publishes | Track |
|-----|-----------|-------|
| `vx.y.z` | `@rcrsr/rill`, `@rcrsr/rill-language-service` | The language |
| `dev-vx.y.z` | `@rcrsr/rill-dev` | Development tooling |

The split exists so the cadences stay independent. `@rcrsr/rill-dev` ships lint rules and the standards checker, not language surface; without a namespace of its own, shipping a lint-rule fix would mean minting a language version containing no language change, and that version would take the repository's "Latest release" badge. A `dev-v*` release is created with `--latest=false` for the same reason.

Both tracks publish each non-private package whose current version is not yet on npm, skipping anything already published at that version.

Before publishing, CI enforces these gates on both tracks.

`./scripts/check-versions.sh` reconciles the manifests against each other: `packages/core` shares the root major.minor, and `packages/service` exactly equals `packages/core`'s version.

A second gate reconciles the **tag** against the manifest it releases — `v*` against root `package.json`, `dev-v*` against `packages/dev/package.json`. Without it, tagging a version nobody bumped publishes nothing (every version is already on the registry, so the loop skips everything and reports success) and still cuts a GitHub Release for a version that shipped nowhere.

The `v*` gate reads root, not `packages/core`. Root increments its patch on every release while core increments only when core changes, so a release carrying no core change legitimately leaves core behind — as at `v0.18.1`, where root was `0.18.1` and core `0.18.0`. Gating on core would have failed that release.

### Release Checklist — the language

1. On a release branch, bump the patch in root `package.json` and `packages/core/package.json` (run `pnpm fix:versions` to sync `packages/service` to `packages/core`). The tag you push in step 4 must equal the **root** version
2. Run `pnpm check:versions` to verify alignment
3. Commit with `chore: release vx.y.z`, open a PR, merge to `main`
4. From a clean `main` at the merge commit:

   ```bash
   git tag -a vx.y.z -m "Release vx.y.z"
   git push origin vx.y.z
   ```

CI takes over from the tag push, publishes each package with a new version, and creates a GitHub Release for the tag.

### Release Checklist — `@rcrsr/rill-dev`

Independent of the language release. Do not bump the root or `packages/core` version; nothing outside `packages/dev` participates.

1. On a branch, bump the version in `packages/dev/package.json` and add the entry to `packages/dev/CHANGELOG.md`
2. Commit, open a PR, merge to `main`
3. From a clean `main` at the merge commit:

   ```bash
   git tag -a dev-vx.y.z -m "Release @rcrsr/rill-dev x.y.z"
   git push origin dev-vx.y.z
   ```

The tag version must equal `packages/dev/package.json`'s version, or the job fails before publishing.

### Dry Run Testing

Test publish without releasing:

```bash
cd packages/core     # or packages/service, packages/dev
pnpm publish --dry-run --access public
```

## GitHub CLI Workaround
<!-- rule-level: operational -->

`gh pr edit` fails silently due to a Projects Classic deprecation error. Use the REST API instead:

```bash
gh api repos/rcrsr/rill/pulls/<NUMBER> --method PATCH -f body="new body"
```

## Specification Authority

`reference/` is the normative specification of the language. When sources disagree, the order of authority is:

1. `reference/` rules
2. Locked tests in `packages/core/tests/language/`
3. Source code
4. `docs/`, source comments, and issue text

A decided issue that backs a `{pending #N}` rule is the decision of record for that unbuilt behavior; the pending rule states it, and code that predates it is not evidence against it.

Before implementing a language change, read the `reference/` concepts it touches and design from their rules. A rule outranks existing code: when the code disagrees with a built rule, the code is the defect. Fix the code; never edit a rule or a locked test to match it.

Consult the owner before acting when the reference:

- is under-specified for the case at hand,
- contradicts itself, across rules or between a rule and its examples,
- conflicts with an accepted ADR or a decided issue, or
- otherwise looks wrong.

Verify every claim about language behavior against `reference/` before stating it or recommending from it, including claims from subagents, reviews, and issues. Read the owning rules yourself, cite their ids, and quote the text that decides the case. Before saying the reference is silent, search it by concept as well as by syntax: `.?` on an invalid value is decided in part by `invalid-value.access` and `invalid-value.hold`, which never mention `.?`. A locked test is evidence only when the rule it cites says what the test asserts.

Never resolve such an ambiguity alone, and never encode the runtime's current behavior as a rule. Bring the question with the rules involved, the evidence, and a proposed amendment. Every rule change, once agreed, follows `reference/CLAUDE.md` and its gates (`pnpm ref lint`, `pnpm ref check`).

ADRs record why a decision was made; `reference/` records what the language does. An ADR that contradicts a rule is a defect to raise with the owner, not a tiebreaker.

## Architecture

```
Source Text → Lexer → Tokens → Parser → AST → Runtime → Result
```

- Pipeline stages never import another stage's internal files: the parser imports only `lexer/index.ts`, runtime imports no lexer or parser files (it goes through `ext-parse-bridge.ts` and `signature-parser.ts`), and shared root types come through `src/types.ts`. `runtime/core` never imports `runtime/ext`; built-ins register through a registry instead.
- Raise script errors through the halt builders in `runtime/core/types/halt.ts` with `ERROR_ATOMS[ERROR_IDS.*]`, not `throw new RuntimeError`. A `catch` that handles halts rethrows `ControlSignal` unchanged.
- Rebuild dicts with `setDictField`, never bracket assignment, so a `__proto__` key is stored as an own property.
- New AST nodes, built-ins, parser extension files, and `RuntimeContext` fields each need their wiring steps (the node-type union, the folder's `index.ts`, the context facade). An unwired addition is silently inert.

## Design Principles

1. **Pipes over assignment** — No `=` operator. Data flows via `->`.
2. **Type-safe** — No implicit coercion. `"5" + 1` errors, not `"51"` or `6`.
3. **No null/undefined** — Empty values valid, "no value" cannot exist.
4. **Value-based** — Immutable values, value comparison. No mutation after creation. Streams are the one stateful, single-use exception.
5. **Immutable types** — Variables lock type on first assignment.
6. **Singular control flow** — No exceptions. Errors halt execution.
7. **No truthiness** — No boolean coercion. Conditions require explicit bool values.
8. **Vanilla language** — Host provides all domain functions.

### Consistency over scope

When a change alters how one form of an operation behaves, bring every equivalent form into line in the same change, even when that goes past the stated scope. Leaving forms to disagree is a defect, not a smaller change.

- A probe agrees with its read. `.?[expr]` validates its key exactly as `[expr]` does, and `.?$k` as `.$k` does. A key the read rejects halts in the probe too, and `??` recovers neither. Only a genuine miss (absent key, out-of-range index) is `false` or vacant.
- Every place that takes the same construct applies the same rule. Dict literals, ordered literals, and dispatch tables share one key rule.
- Sweep the equivalent forms before calling the change done, and name each extra behavior change in the PR description and `CHANGELOG.md`.

## Documentation

Start at @docs/index.md for full navigation.

For writing rill code, load @docs/ref-llms.txt — a progressive LLM-optimized index that points to topic fragments under `docs/llm/` (cheatsheet, anti-patterns, control-flow, errors, types, callables, stdlib, style). Pull fragments on demand instead of reading the full reference.

Before writing any rill code, also load @docs/llm/anti-patterns.txt — Wrong/Right pairs that catch TypeScript and Python reflexes (assignment, truthiness, loops, try/catch, null, string concatenation, array methods).

### Web Docs (packages/web)

The `docs/` directory is the source of truth. `packages/web/content/docs/` pages are generated.

**Never edit generated files directly.** Edit `docs/*.md`, then run `pnpm sync-docs` from `packages/web/`.

`docs/ref-errors.md` is also generated, by `packages/core/scripts/generate-error-docs.ts` from the error registry. Change the registry entry, never the page.

`docs/ref-llms-full.txt` is also generated. After changing `docs/llm/*`, run `pnpm --filter @rcrsr/rill docs:llms-full`.

`packages/web/scripts/sync-docs.sh` transforms source docs into Hugo content:
- SECTION_MAP defines section `_index.md` frontmatter (title, description, weight)
- FILE_MAP controls source-to-section routing and sidebar weight
- LINK_MAP rewrites `(filename.md)` links to Hugo paths
- The docs hub `_index.md` (with cards shortcode) is a heredoc in the script

To add a new doc page:
1. Create `docs/<prefix>-<name>.md` (prefix `guide-`, `topic-`, `ref-`, or `integration-`) with H1 title on line 1, italic subtitle on line 3, and link it from `docs/index.md`
2. Add entries to FILE_MAP and LINK_MAP in `sync-docs.sh`
3. Run `pnpm sync-docs` from `packages/web/` to verify

To add a new section:
1. Add an entry to SECTION_MAP in `sync-docs.sh`
2. Route source files to the section via FILE_MAP in `sync-docs.sh`
3. Run `pnpm sync-docs` from `packages/web/` to verify

## Documentation Examples

**Fence types:**
- ` ```rill ` — Executable code (tested)
- ` ```text ` — Pseudo-code, syntax demos (skipped)

**Harness behavior:**
- A `rill` block carrying `# Error:` runs and must halt; it fails if it completes.
- A trailing run of `# ...` continuation lines is skipped.
- A `rill pending=N` fence (reference/ only) runs and must fail; once it passes, the run fails until the tag is removed.

After editing docs, run `pnpm test:examples`. It compares the last `# Result:` in each block to the block's final value and fails a stale one as "Result drift". Check earlier `# Result:` annotations and prose claims about behavior by hand.

Host calls use `use<ext:name> => $app`, then `$app.fn()`. The namespaced `ns::fn()` call form was removed in 0.24.0 and halts with `RILL-P012`; never write it in a fence.
