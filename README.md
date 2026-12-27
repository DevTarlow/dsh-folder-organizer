<p align="center">
  <img src="icon.svg" alt="dsh-folder-organizer" width="72" height="72">
</p>

<h1 align="center">dsh-folder-organizer</h1>

I built this because my DeepSeek Harness sidebar started piling up with workspaces and sessions, and a flat list gets noisy fast. This plugin lets you group workspaces into nested folders, organize each workspace's sessions into their own folders, pick icons and accent colors, and still see live activity rolled up onto collapsed folders.

Everything is display-only, so nothing on disk gets renamed or moved. If you delete a folder, its subfolders move up a level and its members go back to **Unfiled**.

<p align="center">
  <img src="screenshot1.png" alt="Workspaces sidebar with folders and nested workspaces" valign="top">
  <img src="screenshot2.png" alt="Icon and accent color picker opened on a workspace row" valign="top">
</p>

## What it does

- Group workspaces into nested folders, reorder them by dragging onto the top or bottom edge of another workspace, or drop them into **Unfiled**. If you haven't made any folders yet, the sidebar looks like the normal flat list.
- File sessions inside any workspace into their own session folders without moving logs. Long session lists stay trimmed to the cap you pick in **View options** (3, 5, 8, or 10 quiet sessions, five by default) with a **Show N more** row, while pinned, running, waiting, unread, failed, and currently open sessions stay visible. Searching lifts the cap so every match shows up.
- Keep your bearings at a glance. Collapsed folders show how many workspaces they hold and pulse a dot when any session inside is running, waiting on you, or unread, and the session you are viewing keeps a full-width tint so you can always see where you are.
- Click the leading icon on any folder or workspace row to choose from 16 inline SVG icons, 8 emoji, and 8 muted accent colors, or reset it to default.
- Add a workspace straight into a folder from its `…` menu using the same Host directory picker as the header **+**, or give a folder a path prefix or glob rule (like `~/work/*` or `/srv/**`) so unfiled workspaces sort themselves automatically. Folder settings previews the workspaces that will actually be auto-filed and their count before you save, respecting manual assignments and more specific folder rules. When another folder's rule wins a path, its name is listed there and opens that folder's settings to edit the rule, asking first before discarding an unsaved draft. When several unfiled workspaces share a parent directory, the **Unfiled** bucket offers a suggested rule that opens that same preview prefilled.
- Bulk archive idle sessions (with a preview showing what gets archived and what gets skipped), open a workspace folder in the Host's file manager from its `…` menu, or back up and restore your whole layout as JSON under the header gear (**Folder layout**).
- Move around the sidebar with your keyboard: arrow keys move the cursor, `→`/`←` expand and collapse, `Enter` activates, `M` opens the move picker, and `Shift+F10` opens the row menu.

For the full breakdown of menus, drag targets, and edge cases, see [docs/DETAIL.md](docs/DETAIL.md).

## Install

You need DeepSeek Harness (`^0.4.0-rc.1`) running in a browser or the desktop app, on Node.js `^24.22.3 || >=26.13.1`. Because `lib/` ships prebuilt JS with no runtime dependencies or install scripts, installing it never runs a build step.

1. Open **Plugins** in the left sidebar.
2. Click **Add plugin** and choose **Install a third-party plugin**.
3. Paste this repository URL:

   ```
   https://github.com/DevTarlow/dsh-folder-organizer
   ```

4. Click **Install**, then refresh the page (or restart the Harness if prompted).

If you'd rather use a local clone, paste that folder's full path instead, or link it from the CLI:

```bash
# from this directory, into the `web` profile
dsh plugin --profile web add link:"$PWD"
```

If `dsh` isn't on your `PATH`, the CLI lives at `node <dsh-checkout>/apps/cli/lib/bin.js`. Both routes write to the profile and ask for the usual approval, and the plugin stays active across sessions until you uninstall it from **Plugins**.

## Where your data lives

- Your layout (folders, workspace assignments, session folders, and auto-file rules) is saved on the Host in the `folder_organizer` storage domain, as one global slot under `<DSH_HOME>/storages/`. Deleting it resets folders and rules without touching any workspace files or session logs on disk.
- Your view state (mode, sort order, archive filter, collapsed and opened IDs, session-list length, and current search text) lives in browser `localStorage` under `dsh.folder-organizer.view.v1`, which is safe to clear anytime.

## Known limits

A few tradeoffs come from how the plugin hooks into the sidebar:

- Because it shadows `sidebar.workspaces` (`single` slot at priority `-10`), other plugins targeting `sidebar.workspaces.session.row.action`, `sidebar.session.row.leading`, `sidebar.session.row.trailing`, or `sidebar.session.row.hover` still register fine, they just won't render while this plugin is on.
- The quiet-session cap applies per list (loose sessions, each session folder, and the ungrouped bucket), so a workspace with several session folders can still show more than that many rows total.
- There is no server push, so edits from another tab or client show up when the window regains focus/visibility or on your next action.
- The built-in **Search sessions** and **Add workspace** keyboard shortcuts still go to the hidden native controls. Use the sidebar's own search box, **+** / **New folder**, or a folder's `…` menu instead.

## Local development and checks

No runtime configuration is needed. `cordis.patch.yml` adds one Loader row:

```yaml
- insert:
    - id: folder-organizer
      name: 'dsh-folder-organizer'
```

To run tests or rebuild `lib/`, you need a built DeepSeek Harness checkout (`DSH_CHECKOUT`, defaulting to `$HOME/deepseek-harness`) and Node 26 (or a Node build with native TypeScript execution for `node --test tests/*.test.ts`; system Node 22 without TypeScript support will fail on `.ts` test files).

| Variable | Default | Purpose |
|---|---|---|
| `DSH_CHECKOUT` | `$HOME/deepseek-harness` | Built DeepSeek Harness checkout used for types, `tsc`, `tsdown`, and `zod` symlinks |

```bash
export DSH_CHECKOUT=$HOME/deepseek-harness   # default
npm test        # node --test over the shared engine, schema, protocol, operations, and native tree
npm run build   # tsc declarations + tsdown bundles into lib/
npm run verify  # artifact, self-containment, manifest, patch, locale, and icon checks
npm run check   # runs link-dev-deps, test, build, and verify together
```

## License

MIT. Derived browser derivations and inlined helpers are attributed in [NOTICE](NOTICE).
