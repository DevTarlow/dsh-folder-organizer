# AGENTS.md, dsh-folder-organizer

Nested, Host-persisted folder organizer plugin for the DeepSeek Harness sidebar (`dsh-folder-organizer`). Built as a dual-entry TypeScript/React Cordis plugin (`src/index.ts` for the Host, `src/client/index.ts` for the Web client) with prebuilt artifacts committed under `lib/`. Read this before changing behavior; the package is deliberately unusual in a few ways, and each one is load-bearing.

## Hard rules

1. **The Host bundle must be self-contained.** A package linked into a profile cannot resolve `@deepseek-ai/*` at runtime: the profile's `node_modules` holds only installed bundles, and ESM ignores `NODE_PATH`. `lib/index.js` therefore imports only `node:` builtins; `scripts/verify-build.mjs` fails the build if a bare specifier appears. Zod is inlined by the bundler for the same reason.
2. **The browser bundle may require only the shared module table.** Anything else must be inlined. `verify-build.mjs` checks every `require()` against the baseline list and `dsh.client.inject`.
3. **Keep `lib/` in sync and keep local files out of git.** `lib/` is committed so profile installs work offline without building; run `npm run check` after source changes so `lib/` stays current. Never commit `node_modules/`, `*.log`, `.agents/`, or any secrets/tokens/local profile data.
4. **Never break wire compatibility silently.** Error codes are wire values; never rename one without a document version bump (`DOCUMENT_VERSION` in `src/shared/schema.ts`).
5. **Keep sources erasable-only TypeScript.** No enums, namespaces, parameter properties, or decorators so `node --test` can run `.ts` files directly on Node 26.

## Commands

Requires a built DeepSeek Harness checkout at `DSH_CHECKOUT` (defaults to `/home/tarlow/deepseek-harness`) and Node 26 for running `node --test` directly over `.ts` test files:

```bash
export DSH_CHECKOUT=/home/tarlow/deepseek-harness
npm test        # link dev deps + node --test over tests/*.test.ts
npm run build   # link dev deps + tsc declarations + tsdown bundles into lib/
npm run verify  # artifact, self-containment, manifest, patch, locale, and icon checks
npm run check   # test + build + verify
```

Install into a local profile and verify slot registration:

```bash
dsh plugin --profile web add link:"$PWD"
# Then check `cordis_inspect` -> client `Slots.listSubTree` `sidebar.workspaces`
# (should show one occupant at priority -10)
```

`tsdown.config.ts` imports the checkout's client preset by absolute path so the browser artifact gets the exact `window.__ModuleLoader__.load({ id, factory })` shape and externals policy the Web client expects. `scripts/link-dev-deps.mjs` symlinks `zod` and the `@types` packages from the checkout into `node_modules` (git-ignored) so nothing needs network access. If the preset path ever breaks, the fallback is a small custom tsdown config that emits the same wrapper and bundles `zod` + React; `verify-build.mjs` catches a wrong artifact either way.

## Development flow

1. Plan the change and state it when the approach is not obvious.
2. Implement it.
3. Run the checks above.
4. Commit when the task is done and the checks pass. One task, one commit.
5. Do not push. Tarlow says "push" when he wants the branch on GitHub.

Commit subject: `feat(scope):`, `fix(scope):`, `docs:`, `refactor:`, `test:`,
`chore:`, or `ui:`, phrased as a sentence about the change. Body: what changed,
why it is that way, and what was verified.

## Documentation

README.md and AGENTS.md move with the code. When a change makes either one wrong
or incomplete, update it in the same commit. Weave the new fact into the existing
sections and voice; leave untouched prose alone.

- README.md follows commands, behavior, configuration, data files, and limits.
- AGENTS.md follows workflow, rules, layout, and checks.
- Use the `my-voice` skill whenever writing or updating README.md prose (whether fixing doc drift or documenting new features), keeping zero em or en dashes.

## Layout

- `src/index.ts`: package Host entry re-exporting `src/host/index.ts`.
- `src/shared/`: schema (Zod), pure tree engine, pure projection, wire protocol, and pure document operations. No React, no Host, no DOM; unit-tested directly.
- `src/host/`: the `folder_organizer` storage domain, `FolderOrganizerService`, and the Connection RPC channel.
- `src/client/`: browser half (RPC client, stores, locale, forked native derivations in `native/tree.ts`, and React UI under `ui/`).
- `tests/`: `node --test` suites over `src/shared/**` and `src/client/native/**` plus service tests.
- `scripts/`: offline build, dev-dependency symlinking, and build verification.
- `locale/`: `en.json` and `zh.json` plugin metadata dictionaries.
- `docs/`: `DETAIL.md` with full user-facing behavior and slot limits.
- `lib/`: committed build outputs (`index.js`, `client.js`, `client.js.map`, `types/`).
- `cordis.patch.yml`: bundle layer inserting the `folder-organizer` row.

## Decisions that are not obvious

- **RPC is a Connection channel, not Typert.** `@Remote` artifacts are generated by the DSH monorepo and mounted by `@deepseek-ai/dsh-api-remotes`; an out-of-tree package cannot join that list. `ctx.connection.rpc.handle` is the supported generic channel. The handler checks `peer.principal.kind === 'owner'` itself (the transport only guarantees authentication) and validates every payload with the shared Zod schema.
- **`sidebar.workspaces` is shadowed at `priority: -10`, with no `children`.** The shipped entry stays live and owns its child declarations; re-declaring them throws and rendering them without declaring throws `SlotOwnershipError`. The consequences for third-party row decorations are documented in `docs/DETAIL.md`; do not "fix" them by declaring the keys.
- **Session verbs come from the shared context menu.** Rows render `renderFactorySlot('contextMenu.button', ...)` so native and third-party actions keep working. Do not reimplement rename/pin/archive.
- **The browser derivations are a fork with local types.** `native/tree.ts` copies `ui-workspace`'s derivation semantics (ordering, pinning, archive filtering, blank sessions, ungrouped bucket) but uses structural types and inlines three tiny helpers, so the module has no type dependency and is unit-testable. Keep the upstream semantics when editing; the attribution header lists the deltas.
- **The projection is pure and shared.** `src/shared/organize.ts` decides nesting, membership, counts, and roll-up; the component only lays rows out. The Host's auto-filing answer (`state.derived`) wins over local rule evaluation.
- **One mounted `<style>` element, theme tokens only.** No CSS modules, no external fonts; accent colours are the only literal colours and are used only on glyphs, dots, and drop lines.
- **No server push.** The channel is request/response; the region refetches on focus/visibility and adopts the Host's echo after every mutation.

## Conventions

- Comments explain *why*, and every exported symbol has a doc comment.
- After a behavior change, run `npm run check`, then reinstall and verify the slot registration (`cordis_inspect` -> client `Slots.listSubTree` `sidebar.workspaces` should show one occupant at priority `-10`).
