# Folder organizer

Nested, Host-persisted folders for the DeepSeek Harness sidebar. Organize flat
Workspaces into display-only folders, file each Workspace's Sessions into their
own folders, give either an icon and an accent colour, and see live activity
rolled up onto collapsed folders.

Nothing is renamed or moved on disk, no Workspace ownership changes, and deleting
a folder never deletes what it grouped: child folders move up one level and member
Workspaces become **Unfiled**. With no folders at all the sidebar renders the
familiar flat Workspace list with no organizer chrome.

## What it does

- **Workspace folders.** Create, rename, nest, reorder, collapse/expand, delete.
  Drag a workspace onto a folder, or drop it on **Unfiled** to take it out again.
  Drag a workspace onto the top or bottom edge of another workspace to put it in
  that spot, in the same folder or another one.
- **Open in file manager.** A workspace row's `…` menu opens that workspace's
  directory in the file manager of the machine running the Harness.
- **Session folders (per workspace).** Group one workspace's Sessions without
  moving logs; drop a Session onto a folder, or onto its workspace row to unfile
  it.
- **Short session lists.** A workspace or session folder shows the chosen
  number of quiet Sessions (3, 5, 8, or 10, five by default) and a
  **Show N more** row for the rest. Sessions that are pinned, running, waiting
  for you, unread or failed, or currently open never fold, so the row only
  hides past Sessions. A search lifts the cap and shows every match. Choose the
  count in the header **View options** menu.
- **Icons and accent colours.** A clickable leading glyph on folder and workspace
  rows opens a picker with 16 inline glyphs, 8 emoji, and 8 muted accents, plus
  **Reset to default**. All glyphs are inline SVG; nothing is fetched.
- **Live roll-up.** A collapsed folder shows how many Workspaces it holds and a
  pulse dot while any Session inside is running, waiting for you, or has an
  unread completion.
- **Current session band.** The Session you are viewing keeps a quiet, full-width
  tint, the same fill the shipped browser gives its selected row, so the list
  shows where you are. It is separate from the status dots, which report
  activity rather than position.
- **Bulk archive.** *Archive all idle sessions…* on a folder or workspace lists
  exactly which Sessions it will archive and which it skips — running (including
  a running subagent), waiting for you, currently open, or already archived —
  with the reason for each skip.
- **Add workspace.** The header's **+** runs the Host directory picker and adopts
  the chosen directory, so the region never needs the sidebar directory-flow hole.
  A folder's `…` menu offers **Add workspace** too, filing the result into that
  folder. Picking a directory that is already a workspace files that row when it
  is still unfiled; one that already has an explicit folder elsewhere asks
  whether to move it here. Picking a row already in this folder keeps it there
  and says so.
- **Auto-file rules.** A folder may carry a path prefix or glob (`~/work/*`,
  `/srv/**`). Workspaces with **no manual assignment** are claimed on read, so
  changing a rule re-files retroactively and never overrides a manual choice. A
  small bolt on the folder row marks a folder that has a rule. Folder settings
  previews the current workspaces the typed rule would actually claim, with a
  count, updating as you type; explicit assignments are omitted and a more
  specific existing folder rule keeps precedence. Matches claimed by another
  folder rule are called out by folder name and rule, so an empty preview still
  explains where those paths went; clicking a named folder opens that folder's
  settings to edit its rule, asking first before discarding an unsaved rule
  draft. When two or more unassigned
  unfiled workspaces share a parent directory, **Unfiled** offers a suggested
  rule such as `~/work/*` that opens folder settings with the rule prefilled and
  a destination picker; nothing is written until **Save rule** or **Clear rule**.
- **Backup.** Export the whole layout as JSON and import it back. Imports refuse
  an unknown document version, and rows naming a Workspace this Host no longer
  knows are pruned.

## Using it

Everything is in the sidebar region that normally lists Workspaces and Sessions:

| Goal | Action |
|---|---|
| New folder | Header **New folder**, or a row's `…` menu → *New subfolder* |
| Nest a folder | Drag it onto the middle of another folder row (top/bottom quarter reorders siblings) |
| Order workspaces | Drag a workspace onto the top or bottom edge of another workspace row |
| Open a workspace folder | A workspace row's `…` menu → *Open in file manager* |
| Move without a mouse | Focus a row, press `M` (or `…` → *Move to folder…*), pick a folder, **Unfiled**, or **Create new folder…** |
| Icon / colour | Click the leading glyph on a folder or workspace row |
| Collapse everything | Header **View options** → **Collapse all** folds folders and opened session lists; **Expand all** reopens folders only |
| See every session | **Show N more** under a workspace or session folder, then **Show fewer** to fold it back |
| Auto-file rule | A folder's `…` menu → *Auto-file rule…* |
| Add a workspace | Header **+**, or a folder's `…` menu → *Add workspace* (a new or unfiled workspace is filed into that folder; one already filed elsewhere asks before moving) |
| Back up / restore | Header gear → *Folder layout*; importing asks before replacing the current layout |

Keyboard: the list is one tab stop. Arrow keys move a cursor (`aria-activedescendant`),
→/← expand and collapse, Home/End jump, Enter activates, `Shift+F10` opens the
active row's menu, `M` opens the Move picker. Menus and dialogs close on Escape
and return focus; collapses, opened session lists, and view choices persist
across reloads. The show-more row is a normal cursor stop: Enter toggles it, →
opens the list (and moves on once it is open), and ← folds it.

## Limits worth knowing

Replacing `sidebar.workspaces` replaces one `single` slot, so a few things that
the shipped browser hosted are gone while this plugin is enabled:

- Plugins that fill `sidebar.workspaces.session.row.action`,
  `sidebar.session.row.leading`, `sidebar.session.row.trailing`, or
  `sidebar.session.row.hover` register successfully but nothing renders them,
  because the shipped entry still owns those declarations and a shadowing entry
  cannot re-declare or borrow them.
- The sidebar's own directory-flow hole is not rendered. Adding a workspace uses
  `uiWorkspace.pickDirectory()` and adopts the result, so the other picker
  surfaces in the app are unaffected.
- The built-in **Search sessions** and **Add workspace** keyboard commands still
  target the shadowed browser's private controls. Use the header search field and
  the New folder / Add workspace surfaces; the organizer registers no colliding
  command ids.
- The channel has no server push: another page's edits appear when this page
  regains focus or on the next mutation.
- Workspace order is the order of a folder's hand-placed rows. Workspaces
  claimed by an auto-file rule always follow the hand-placed ones, so they cannot
  anchor a drop. **Unfiled** and the zero-folder list keep Host order, and the
  drag is unavailable while the search filter is active.
- **Open in file manager** needs a Host desktop: the folder opens on the machine
  running the Harness, including when you are browsing from another machine. A
  Host without a desktop reports the failure in the sidebar.
- The session list cap is selectable (3, 5, 8, or 10, five by default) and
  applies per list: a workspace's loose Sessions, each session folder's own
  Sessions, and the ungrouped bucket. A workspace with several session folders
  can therefore show more than the cap. Pinned, currently open, running,
  waiting, unread, and failed rows never hide.

Session verbs themselves are **not** reimplemented: each row's `…` is the shared
`contextMenu.button` factory, so the native menu — rename, pin, mark read, fork,
copy id, archive — and any third-party rows contributed to it keep working. That
menu is the native one, so it has no folder action: to file a Session, drag it
onto a Session folder (or its workspace row to unfile it) or press `M` for the
same picker.

Rows follow the shipped scale (32px tall, 13.5px labels), use only `--dsw-alias-*`
and `--dsh-sidebar-*` tokens, and take their scrim, elevation and stacking from
the native design platform with safe fallbacks.

## Storage

One `folder_organizer` storage domain holds one versioned document (folders,
workspace assignments, per-workspace session folders, and rules) in a single
global slot under `<DSH_HOME>/storages/`. Every mutation is validated against the
schema and the tree invariants before it is written, and the Host echoes the
authoritative document back. Only viewing preferences (mode, order, archive
filter, collapse set, opened session lists, session-list length, search text)
live in `localStorage`.
