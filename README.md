<p align="center">
  <img src="icon.svg" alt="dsh-folder-organizer" width="72" height="72">
</p>

<h1 align="center">dsh-folder-organizer</h1>

Nested, Host-persisted, display-only folders for the DeepSeek Harness sidebar.

I built this so you can organize flat Workspaces into folders, file each Workspace's Sessions into their own folders, give either an icon and accent colour, and see live activity rolled up onto collapsed folders. The Session you are viewing stays banded in place, so the sidebar always shows where you are. Long session lists stay short: a Workspace or session folder shows the number of quiet Sessions you choose (3, 5, 8, or 10, five by default) and a **Show N more** row for the rest, while pins, running, waiting, unread, and the Session you are viewing always stay visible. Nothing on disk is renamed or moved, and deleting a folder promotes its subfolders and unfiles its members. A folder's `…` menu can add a workspace straight into that folder, using the same Host directory picker as the header **+**. Folder settings previews the current Workspaces an auto-file rule matches, with a count, before the rule is saved.

<p align="center">
  <img src="screenshot1.png" alt="Workspaces sidebar with folders and nested workspaces" valign="top">
  <img src="screenshot2.png" alt="Icon and accent color picker opened on a workspace row" valign="top">
</p>

## Requirements

- DeepSeek Harness (`dsh`) `>=0.2.1-rc.1 <0.3.0`
- Node.js `>=22` at runtime (`lib/` ships prebuilt JS)
- For local testing and builds: a built DeepSeek Harness checkout and Node 26 (or a Node build with native TypeScript execution for `node --test tests/*.test.ts`)

## Install and run

You need the DeepSeek Harness (`>=0.2.1-rc.1 <0.3.0`), running either in a browser or in the desktop app.

1. In the Harness, open **Plugins** in the left sidebar.
2. Press **Add plugin** and choose **Install a third-party plugin**.
3. Paste this repository's address:

   ```
   https://github.com/DevTarlow/dsh-folder-organizer
   ```

4. Press **Install**, then refresh the page (or restart the Harness if prompted).

If you would rather work from a local copy, clone the repository and paste the folder's full path instead, or link it from the CLI:

```bash
# from this directory, into the `web` profile
dsh plugin --profile web add link:"$PWD"
```

If `dsh` is not on `PATH`, the CLI lives at `node <dsh-checkout>/apps/cli/lib/bin.js`. Both routes write to the profile and need the usual approval.

The plugin stays available across sessions until you uninstall it from **Plugins**. `lib/` is committed, so installation never builds anything, declares no runtime dependencies, and runs no install scripts.

## Configure

No runtime configuration is required. `cordis.patch.yml` adds one Loader row:

```yaml
- insert:
    - id: folder-organizer
      name: 'dsh-folder-organizer'
```

For local development and builds:

| Variable | Default | Meaning |
|---|---|---|
| `DSH_CHECKOUT` | `/home/tarlow/deepseek-harness` | Built DeepSeek Harness checkout used for types, `tsc`, `tsdown`, and `zod` symlinks |

## Data and state

- **Host layout document:** Stored in the `folder_organizer` storage domain (one global slot under `<DSH_HOME>/storages/`). Deleting it resets folders, workspace assignments, session folders, and auto-file rules without touching workspace files or session logs on disk.
- **Browser view state:** Mode, sort order, archive filter, collapsed and opened IDs, session-list length, and the current search query stay in browser `localStorage` under `dsh.folder-organizer.view.v1`. Safe to clear anytime.

## Checks

Requires a built DSH checkout (`DSH_CHECKOUT`, defaulting to `/home/tarlow/deepseek-harness`).

```bash
export DSH_CHECKOUT=/home/tarlow/deepseek-harness   # default
npm test        # node --test over the shared engine, schema, protocol, operations, and native tree
npm run build   # tsc declarations + tsdown bundles into lib/
npm run verify  # artifact, self-containment, manifest, patch, locale, and icon checks
npm run check   # runs link-dev-deps, test, build, and verify together
```

Note: `npm test` runs `node --test tests/*.test.ts` directly. System Node 22 without TypeScript support will fail on `.ts` test files; run tests under Node 26 (for example via `nvm`).

## Known limits

- Shadows `sidebar.workspaces` (`single` slot at priority `-10`), so plugins targeting `sidebar.workspaces.session.row.action`, `sidebar.session.row.leading`, `sidebar.session.row.trailing`, or `sidebar.session.row.hover` register without error but are not rendered while this plugin is active.
- Each Workspace and session folder shows the number of quiet Sessions you choose (3, 5, 8, or 10, five by default) before its **Show N more** row; choose it in the header **View options** menu. The cap is per list, so a Workspace with several session folders can still show more than that many rows.
- No server push: edits from another tab or client show up when the window regains focus/visibility or on the next mutation.
- Built-in **Search sessions** and **Add workspace** keyboard shortcuts still target the shadowed native controls; use the sidebar's own search field, the **+** / **New folder** buttons, or a folder's `…` menu instead.

Full user-facing behavior and limits: [docs/DETAIL.md](docs/DETAIL.md).

## License

MIT. Derived browser derivations and inlined helpers are attributed in [NOTICE](NOTICE).
