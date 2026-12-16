/**
 * Project the native workspace/session derivation plus the organizer document
 * into the sidebar tree the region renders.
 *
 * Pure and DOM-free so it runs under `node --test`: the browser half supplies
 * native group facts (already ordered and archive-filtered by the forked
 * derivations) and the Host document; this module decides nesting, membership,
 * counts, and activity roll-up.
 *
 * @module dsh-folder-organizer/shared/organize
 */

import { buildForest, matchAutoRule } from './tree.ts'
import type { ForestNode } from './tree.ts'
import { MAX_RULE_LENGTH } from './schema.ts'
import type { OrganizerDocument, SessionFolder } from './schema.ts'

/** One session row as the native derivation produced it (presentation input). */
export interface NativeSessionRow {
  readonly id: string
  readonly title: string
  readonly blank: boolean
  /** True when this row is the Session the main view is showing. */
  readonly current: boolean
  readonly running: boolean
  readonly runningSubagentCount: number
  readonly pendingInteraction?: string
  readonly completed: boolean
  readonly failed: boolean
  readonly pinned: boolean
  readonly archived: boolean
  readonly updatedAt: number
  readonly cwd?: string
}

/** One workspace section as the native derivation produced it. */
export interface NativeGroupFacts {
  /** Workspace id, or the empty string for the ungrouped bucket. */
  readonly key: string
  readonly workspaceId?: string
  readonly path?: string
  readonly label: string
  readonly containsCurrent: boolean
  /** Complete, archive-filtered session rows in native order. */
  readonly sessions: readonly NativeSessionRow[]
}

/** Activity summed over one node's subtree. */
export interface ActivityRollup {
  /** Sessions running, or with a running direct subagent. */
  readonly running: number
  /** Sessions awaiting a user interaction. */
  readonly pending: number
  /** Sessions with an unread completion. */
  readonly unread: number
  /** Every visible session in the subtree. */
  readonly total: number
}

/** A folder row plus its subtree. */
export interface FolderNode {
  readonly kind: 'folder'
  readonly id: string
  readonly name: string
  readonly depth: number
  readonly icon?: string
  readonly color?: string
  readonly autoRule?: string
  readonly collapsed: boolean
  /** Member workspaces in the subtree. */
  readonly count: number
  readonly activity: ActivityRollup
  readonly children: SidebarNode[]
}

/** A nested per-workspace session folder. */
export interface SessionFolderNode {
  readonly kind: 'sessionFolder'
  readonly id: string
  readonly name: string
  readonly depth: number
  readonly icon?: string
  readonly color?: string
  readonly collapsed: boolean
  readonly count: number
  readonly activity: ActivityRollup
  readonly sessions: readonly NativeSessionRow[]
  readonly children: SessionFolderNode[]
}

/** One workspace row: its identity, style, session folders and loose sessions. */
export interface WorkspaceNode {
  readonly kind: 'workspace'
  /** Workspace id, or the empty string for the ungrouped bucket. */
  readonly id: string
  readonly name: string
  readonly depth: number
  readonly icon?: string
  readonly color?: string
  readonly group: NativeGroupFacts
  /** Visible sessions in the subtree. */
  readonly count: number
  readonly activity: ActivityRollup
  /** True when a person placed this workspace here; false when an auto-rule did. */
  readonly manual: boolean
  /** Sessions with no session folder, in native order. */
  readonly sessions: readonly NativeSessionRow[]
  readonly sessionFolders: readonly SessionFolderNode[]
  /** True when this workspace has at least one session folder (windows the loose bucket). */
  readonly hasSessionFolders: boolean
}

/** The synthetic bucket for workspaces outside every folder. */
export interface UnfiledNode {
  readonly kind: 'unfiled'
  readonly id: string
  readonly name: string
  readonly depth: number
  readonly count: number
  readonly activity: ActivityRollup
  readonly children: WorkspaceNode[]
}

/** One rendered row family. */
export type SidebarNode = FolderNode | WorkspaceNode | SessionFolderNode | UnfiledNode

/** Projection inputs. */
export interface ProjectOptions {
  readonly groups: readonly NativeGroupFacts[]
  readonly document: OrganizerDocument
  /** Folder and session-folder ids the operator collapsed. */
  readonly collapsed: ReadonlySet<string>
  /** Case-insensitive local filter over workspace labels and session titles. */
  readonly query?: string
  /** Home directory used to expand a leading `~` in auto-file rules. */
  readonly home?: string
  /**
   * The Host's own auto-filing answer keyed by workspace id, when one was read.
   * It wins over local rule evaluation so both faces agree even before a rule's
   * path expansion is known here; an explicit `null` means "not auto-filed".
   */
  readonly autofiled?: Readonly<Record<string, string | null>>
}

/** Projection output. */
export interface ProjectResult {
  /** Root rows in render order. */
  readonly nodes: readonly SidebarNode[]
  /** True when no folder of any kind exists: render the native flat list with no organizer chrome. */
  readonly flatFallback: boolean
}

/** The ungrouped bucket's stable row id. */
export const UNGROUPED_NODE_ID = '\u0000ungrouped'
/** The unfiled bucket's stable row id. */
export const UNFILED_NODE_ID = '\u0000unfiled'

/** One current workspace a folder's auto-file rule preview can list. */
export interface RulePreviewWorkspace {
  readonly id: string
  readonly name: string
  readonly path: string
}

/** One stored folder as the rule preview needs it for precedence. */
export interface RulePreviewFolder {
  readonly id: string
  /** Display name, used when reporting that this folder shadows a previewed rule. */
  readonly name?: string
  readonly order: number
  readonly autoRule?: string
}

/** Precedence inputs for previewing one folder's auto-file rule. */
export interface RulePreviewOptions {
  /** Home directory used to expand a leading `~` in rules. */
  readonly home?: string
  /** Folder whose rule is being edited; defaults to a synthetic preview folder. */
  readonly folderId?: string
  /** Every stored folder and its rule, so existing rules compete for paths. */
  readonly folders?: readonly RulePreviewFolder[]
  /** Workspaces with an explicit assignment; auto-rules never claim them. */
  readonly manualWorkspaceIds?: readonly string[]
}

/** Synthetic folder id used to ask the shared matcher whether one rule claims a path. */
const RULE_PREVIEW_FOLDER_ID = 'rule-preview'

/** One workspace a previewed rule matches but another folder's rule claims instead. */
export interface RulePreviewShadowed {
  readonly workspace: RulePreviewWorkspace
  /** Folder whose rule wins for the workspace path. */
  readonly folderId: string
  /** Display name of the winning folder when its folder was supplied. */
  readonly folderName?: string
  /** Rule text on the winning folder. */
  readonly rule: string
}

/** Folders competing in a rule preview: stored siblings plus the typed rule. */
function rulePreviewFolders(
  rule: string,
  folderId: string,
  stored: readonly RulePreviewFolder[],
): RulePreviewFolder[] {
  const edited = stored.find(folder => folder.id === folderId)
  return [
    ...stored.filter(folder => folder.id !== folderId),
    { id: folderId, order: edited?.order ?? 0, autoRule: rule },
  ]
}

/**
 * Current workspaces a folder's typed auto-file rule would actually claim.
 *
 * Mirrors the Host's precedence rules: explicit assignments win over every
 * auto-rule, and the candidate rule competes with the other folders' existing
 * rules under the same longest-match tie-break.
 * @param workspaces - Current workspaces with their Host paths.
 * @param rule - Rule text being previewed.
 * @param options - Home directory, edited folder, sibling rules and manual ids.
 * @returns Matching workspaces in input order; empty for an empty rule.
 */
export function workspacesMatchingRule(
  workspaces: readonly RulePreviewWorkspace[],
  rule: string,
  options: RulePreviewOptions = {},
): RulePreviewWorkspace[] {
  if (rule.trim() === '') return []
  const folderId = options.folderId ?? RULE_PREVIEW_FOLDER_ID
  const stored = options.folders ?? []
  const folders = rulePreviewFolders(rule, folderId, stored)
  const manual = new Set(options.manualWorkspaceIds ?? [])
  return workspaces.filter(workspace => {
    if (manual.has(workspace.id)) return false
    return matchAutoRule(workspace.path, folders, options.home) === folderId
  })
}

/**
 * Current workspaces a folder's typed rule matches but another folder's rule
 * claims under precedence.
 *
 * Mirrors {@link workspacesMatchingRule} so the dialog can explain an empty
 * preview without changing which workspaces the rule actually claims.
 * @param workspaces - Current workspaces with their Host paths.
 * @param rule - Rule text being previewed.
 * @param options - Home directory, edited folder, sibling rules and manual ids.
 * @returns Shadowed matches in input order; empty for an empty rule.
 */
export function workspacesShadowedByRule(
  workspaces: readonly RulePreviewWorkspace[],
  rule: string,
  options: RulePreviewOptions = {},
): RulePreviewShadowed[] {
  if (rule.trim() === '') return []
  const folderId = options.folderId ?? RULE_PREVIEW_FOLDER_ID
  const stored = options.folders ?? []
  const edited = stored.find(folder => folder.id === folderId)
  const candidate: RulePreviewFolder = { id: folderId, order: edited?.order ?? 0, autoRule: rule }
  const folders: RulePreviewFolder[] = [
    ...stored.filter(folder => folder.id !== folderId),
    candidate,
  ]
  const byId = new Map(stored.map(folder => [folder.id, folder]))
  const manual = new Set(options.manualWorkspaceIds ?? [])
  const shadowed: RulePreviewShadowed[] = []
  for (const workspace of workspaces) {
    if (manual.has(workspace.id)) continue
    const winner = matchAutoRule(workspace.path, folders, options.home)
    if (winner === undefined || winner === folderId) continue
    if (matchAutoRule(workspace.path, [candidate], options.home) !== folderId) continue
    const claiming = byId.get(winner)
    shadowed.push({
      workspace,
      folderId: winner,
      ...(claiming?.name === undefined ? {} : { folderName: claiming.name }),
      rule: claiming?.autoRule ?? '',
    })
  }
  return shadowed
}

/** An auto-file rule inferred from unfiled workspaces sharing a parent directory. */
export interface AutoRuleSuggestion {
  /** Suggested rule text, such as `~/work/*`. */
  readonly rule: string
  /** Last path segment of the shared parent, used to seed a folder name. */
  readonly name: string
  /** Number of supplied workspaces the rule covers. */
  readonly count: number
}

/** Collapse separators and drop a trailing slash while keeping the root. */
function normalizeWorkspacePath(value: string): string {
  const collapsed = value.trim().replace(/\/{2,}/g, '/')
  return collapsed.length > 1 && collapsed.endsWith('/') ? collapsed.slice(0, -1) : collapsed
}

/** Every directory prefix of one absolute path, including the path itself. */
function directoryPrefixes(path: string): string[] {
  if (!path.startsWith('/')) return []
  const prefixes: string[] = []
  for (let index = path.indexOf('/', 1); index !== -1; index = path.indexOf('/', index + 1)) {
    prefixes.push(path.slice(0, index))
  }
  prefixes.push(path)
  return prefixes
}

/**
 * Suggest one auto-file rule for unfiled workspaces that share a parent.
 *
 * Picks the directory with the most covered workspaces, preferring the deeper
 * directory on a tie, and skips the root and the home directory (and its
 * ancestors) so the suggestion is not a blanket rule for the whole home tree.
 * @param workspaces - Eligible unfiled workspaces (no explicit assignment).
 * @param home - Home directory shortened to `~` in the rule.
 * @returns The suggestion, or undefined when nothing useful is shared.
 */
export function suggestAutoRule(
  workspaces: readonly RulePreviewWorkspace[],
  home?: string,
): AutoRuleSuggestion | undefined {
  const paths = workspaces
    .map(workspace => normalizeWorkspacePath(workspace.path))
    .filter(path => path !== '' && path.startsWith('/'))
  if (paths.length < 2) return undefined
  const homePath = home === undefined ? undefined : normalizeWorkspacePath(home)
  const excluded = (prefix: string): boolean => prefix === '/'
    || (homePath !== undefined && homePath !== '' && homePath !== '/'
      && (prefix === homePath || homePath.startsWith(`${prefix}/`)))
  const counts = new Map<string, number>()
  for (const path of paths) {
    for (const prefix of directoryPrefixes(path)) {
      if (excluded(prefix)) continue
      counts.set(prefix, (counts.get(prefix) ?? 0) + 1)
    }
  }
  const candidates = [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((left, right) => right[1] - left[1]
      || right[0].length - left[0].length
      || (left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0))
  for (const [prefix, count] of candidates) {
    const display = homePath !== undefined && homePath !== '' && homePath !== '/'
      && prefix.startsWith(`${homePath}/`)
      ? `~${prefix.slice(homePath.length)}`
      : prefix
    const rule = `${display}/*`
    if (rule.length > MAX_RULE_LENGTH) continue
    const name = prefix.slice(prefix.lastIndexOf('/') + 1)
    return { rule, name, count }
  }
  return undefined
}

/** The quiet-row caps the view menu offers, smallest to largest. */
export const SESSION_LIST_LIMITS = [3, 5, 8, 10] as const

/** One quiet-row cap the view menu can select. */
export type SessionListLimit = (typeof SESSION_LIST_LIMITS)[number]

/**
 * The default number of quiet Session rows one list shows before the region
 * folds the rest behind a "Show N more" row. The cap is per list (a workspace's
 * loose Sessions, one session folder's own Sessions, the ungrouped bucket), not
 * per workspace subtree: sessions a person filed into a folder stay visible in
 * that folder.
 */
export const SESSION_LIST_LIMIT: SessionListLimit = 5

/** A Session list split into the rows to render and how many the cap hides. */
export interface CappedSessionList {
  /** Rows to render now, in native order. */
  readonly visible: readonly NativeSessionRow[]
  /** Rows the cap hides behind the expander. */
  readonly hidden: number
}

/**
 * Whether a row is never hidden by the cap: where you are, a pin, or a row
 * asking for you. Quiet (past) rows are the ones the cap trims.
 * @param row - One derived session row.
 * @returns True when the row must stay visible.
 */
export function isAlwaysVisibleSession(row: NativeSessionRow): boolean {
  return row.current
    || row.pinned
    || row.running
    || row.runningSubagentCount > 0
    || row.pendingInteraction !== undefined
    || row.completed
    || row.failed
}

/**
 * Split an ordered session list into the rows shown by default and the quiet
 * tail the expander hides.
 *
 * Protected rows stay in place and never count against the limit, so the cap
 * trims only ordinary rows. An infinite limit renders everything, which is what
 * a local search wants: no match should sit behind a click.
 * @param sessions - Rows in native order.
 * @param limit - Quiet rows allowed in `visible`; defaults to {@link SESSION_LIST_LIMIT}.
 * @returns The visible rows and the hidden count.
 */
export function capSessionList(
  sessions: readonly NativeSessionRow[],
  limit: number = SESSION_LIST_LIMIT,
): CappedSessionList {
  if (limit === Number.POSITIVE_INFINITY) return { visible: sessions, hidden: 0 }
  const visible: NativeSessionRow[] = []
  let quiet = 0
  let hidden = 0
  for (const session of sessions) {
    if (!isAlwaysVisibleSession(session)) {
      if (quiet < limit) {
        quiet += 1
        visible.push(session)
      } else {
        hidden += 1
      }
      continue
    }
    visible.push(session)
  }
  return { visible, hidden }
}

/**
 * Pick a usable cap from untrusted persisted state.
 *
 * A view store written before the setting existed has no `sessionLimit`, and a
 * hand-edited value may name a cap the menu does not offer; both fall back to
 * the default.
 * @param value - Stored cap, if any.
 * @returns One of {@link SESSION_LIST_LIMITS}.
 */
export function resolveSessionListLimit(value: unknown): SessionListLimit {
  if (typeof value !== 'number') return SESSION_LIST_LIMIT
  return SESSION_LIST_LIMITS.find(limit => limit === value) ?? SESSION_LIST_LIMIT
}

/** A Session list after the fold decision: rows to render and expander state. */
export interface FoldedSessionList extends CappedSessionList {
  /** Whether the list needs the "Show N more" / "Show fewer" row. */
  readonly expander: boolean
}

/**
 * Resolve a session list under the current fold state.
 *
 * Opening a list renders every row but keeps the hidden count, so the expander
 * stays in place to fold it back. A list that hides nothing gets no expander,
 * including one exactly at the limit and an infinite search limit.
 * @param sessions - Rows in native order.
 * @param limit - Quiet rows allowed while folded.
 * @param expanded - Whether the operator opened this list.
 * @returns Rows to render, the hidden count, and whether to render an expander.
 */
export function foldSessionList(
  sessions: readonly NativeSessionRow[],
  limit: number,
  expanded: boolean,
): FoldedSessionList {
  const capped = capSessionList(sessions, limit)
  return {
    visible: expanded ? sessions : capped.visible,
    hidden: capped.hidden,
    expander: capped.hidden > 0,
  }
}

/** The collapse and opened-session-list sets a bulk view action rewrites. */
export interface CollapseView {
  /** Ids of collapsed folders, session folders, workspaces and buckets. */
  collapsed: string[]
  /** Ids of session lists the operator opened past the cap. */
  expanded: string[]
}

/**
 * Fold every container and drop the session lists the operator had opened.
 *
 * Bulk collapse folds Session lists too, so reopening a folder does not bring
 * back lists that were open before; bulk expand reopens only containers, so a
 * list stays folded until the operator opens it again. Both sets are returned
 * together so a caller cannot persist a mismatched pair.
 * @param view - Current collapse and opened-list sets.
 * @param ids - Container ids to collapse, in addition to the current set.
 * @returns The next sets, with `expanded` empty.
 */
export function collapseView(view: CollapseView, ids: readonly string[]): CollapseView {
  return {
    collapsed: [...new Set([...view.collapsed, ...ids])],
    expanded: [],
  }
}

/**
 * Reopen every container without touching the opened session lists.
 * @param view - Current collapse and opened-list sets.
 * @returns The next sets, with `collapsed` empty and `expanded` preserved.
 */
export function expandView(view: CollapseView): CollapseView {
  // Persistence replaces the whole view, so a document saved before `expanded`
  // existed rehydrates with the field missing despite the type.
  const expanded = Array.isArray(view.expanded) ? view.expanded : []
  return { collapsed: [], expanded: [...expanded] }
}

/** Empty roll-up accumulator. */
const ZERO: ActivityRollup = { running: 0, pending: 0, unread: 0, total: 0 }

/** Sum two roll-ups. */
function add(a: ActivityRollup, b: ActivityRollup): ActivityRollup {
  return {
    running: a.running + b.running,
    pending: a.pending + b.pending,
    unread: a.unread + b.unread,
    total: a.total + b.total,
  }
}

/** Roll one session list up. */
export function rollUpSessions(sessions: readonly NativeSessionRow[]): ActivityRollup {
  let running = 0
  let pending = 0
  let unread = 0
  for (const session of sessions) {
    if (session.running || session.runningSubagentCount > 0) running += 1
    if (session.pendingInteraction !== undefined) pending += 1
    if (session.completed) unread += 1
  }
  return { running, pending, unread, total: sessions.length }
}

/** Case-insensitive substring test that treats an empty needle as a match. */
function matches(haystack: string, needle: string): boolean {
  return needle === '' || haystack.toLowerCase().includes(needle)
}

/** Filter one session list by the local query; an empty query keeps everything. */
function filterSessions(sessions: readonly NativeSessionRow[], query: string): readonly NativeSessionRow[] {
  if (query === '') return sessions
  return sessions.filter(session => matches(session.title, query))
}

/** Mark ids present anywhere in a forest, for collapse defaults and tests. */
export function collectFolderIds(nodes: readonly SidebarNode[], into: Set<string> = new Set()): Set<string> {
  for (const node of nodes) {
    switch (node.kind) {
      case 'folder':
      case 'sessionFolder':
        into.add(node.id)
        collectFolderIds(node.children, into)
        break
      case 'unfiled':
        collectFolderIds(node.children, into)
        break
      case 'workspace':
        collectFolderIds(node.sessionFolders, into)
        break
    }
  }
  return into
}

/** Direct workspace children of one folder, in render order. */
function directWorkspaceIds(nodes: readonly SidebarNode[], folderId: string): readonly string[] {
  for (const node of nodes) {
    if (node.kind !== 'folder') continue
    if (node.id === folderId) {
      return node.children.flatMap(child => child.kind === 'workspace' ? [child.id] : [])
    }
    const nested = directWorkspaceIds(node.children, folderId)
    if (nested.length > 0) return nested
  }
  return []
}

/**
 * Insertion position for a workspace dropped before or after another workspace.
 *
 * Only a folder's explicitly placed workspaces can be addressed: a row claimed
 * by an auto-file rule carries no assignment, always sorts after the placed
 * ones, and so cannot say "before me". The source leaves the list first, so
 * moving a row down does not land it one slot early.
 * @param options - Projected forest, explicit assignments, destination folder, and the drop.
 * @returns The index to send with the assignment, or null when the drop is not addressable.
 */
export function workspaceInsertIndex(options: {
  /** Projected sidebar forest the region is rendering. */
  readonly nodes: readonly SidebarNode[]
  /** Explicit workspace placements from the document. */
  readonly assignments: OrganizerDocument['workspaceAssignments']
  /** Folder the target row sits in. */
  readonly folderId: string
  /** Workspace being dragged. */
  readonly sourceId: string
  /** Workspace row the pointer is over. */
  readonly targetId: string
  /** Which edge of the target row the pointer is on. */
  readonly edge: 'before' | 'after'
}): number | null {
  if (options.sourceId === options.targetId) return null
  const placed = directWorkspaceIds(options.nodes, options.folderId)
    .filter(id => options.assignments[id]?.folderId === options.folderId)
  if (!placed.includes(options.targetId)) return null
  const rest = placed.filter(id => id !== options.sourceId)
  const at = rest.indexOf(options.targetId)
  return options.edge === 'after' ? at + 1 : at
}

/**
 * Append position among a folder's explicitly placed workspaces.
 *
 * Counts rather than reading the largest stored order: legacy documents carry
 * duplicate and gapped orders, and the Host renumbers the container anyway.
 * @param assignments - Explicit workspace placements from the document.
 * @param folderId - Destination folder.
 * @param excluding - Workspace being moved, which cannot count itself.
 * @returns The index at the end of the folder's placed rows.
 */
export function workspaceEndIndex(
  assignments: OrganizerDocument['workspaceAssignments'],
  folderId: string,
  excluding: string,
): number {
  let count = 0
  for (const [id, assignment] of Object.entries(assignments)) {
    if (id !== excluding && assignment.folderId === folderId) count += 1
  }
  return count
}

/**
 * Project one workspace's session layer.
 * @param group - Native facts for the workspace.
 * @param layer - Stored session folders and assignments, or undefined.
 * @param collapsed - Collapsed ids.
 * @param depth - Depth of the workspace row.
 * @param query - Local filter.
 * @returns Session folders plus the loose session list.
 */
function projectSessionLayer(
  group: NativeGroupFacts,
  layer: OrganizerDocument['sessionFolders'][string] | undefined,
  collapsed: ReadonlySet<string>,
  depth: number,
  query: string,
): { folders: readonly SessionFolderNode[]; loose: readonly NativeSessionRow[]; hasFolders: boolean } {
  const sessions = filterSessions(group.sessions, query)
  const stored = layer?.folders ?? []
  if (stored.length === 0) return { folders: [], loose: sessions, hasFolders: false }

  const byId = new Map(stored.map(folder => [folder.id, folder]))
  const assignments = layer?.assignments ?? {}
  const memberIds = new Map<string, string[]>()
  const loose: NativeSessionRow[] = []
  for (const session of sessions) {
    const folderId = assignments[session.id]
    if (folderId === undefined || folderId === null || !byId.has(folderId)) {
      loose.push(session)
      continue
    }
    const bucket = memberIds.get(folderId)
    if (bucket === undefined) memberIds.set(folderId, [session.id])
    else bucket.push(session.id)
  }
  const rowsById = new Map(sessions.map(session => [session.id, session]))

  const walk = (nodes: readonly ForestNode<SessionFolder>[]): SessionFolderNode[] => nodes.map((node) => {
    const children = walk(node.children)
    const own = (memberIds.get(node.id) ?? [])
      .map(id => rowsById.get(id))
      .filter((row): row is NativeSessionRow => row !== undefined)
    const childActivity = children.reduce((sum, child) => add(sum, child.activity), ZERO)
    return {
      kind: 'sessionFolder',
      id: node.id,
      name: node.name,
      depth,
      ...(node.icon === undefined ? {} : { icon: node.icon }),
      ...(node.color === undefined ? {} : { color: node.color }),
      collapsed: collapsed.has(node.id),
      count: own.length + children.reduce((sum, child) => sum + child.count, 0),
      activity: add(rollUpSessions(own), childActivity),
      sessions: own,
      children,
    }
  })

  return { folders: walk(buildForest(stored)), loose, hasFolders: true }
}

/**
 * Build the sidebar tree.
 * @param options - Native facts, document, collapse set, filter, home.
 * @returns Root rows plus whether the zero-folder fallback applies.
 */
export function project(options: ProjectOptions): ProjectResult {
  const query = (options.query ?? '').trim().toLowerCase()
  const collapsed = options.collapsed
  const document = options.document

  const hasSessionFolders = Object.values(document.sessionFolders)
    .some(layer => layer.folders.length > 0)
  const flatFallback = document.workspaceFolders.length === 0 && !hasSessionFolders

  const ruleFolders = document.workspaceFolders
    .filter(folder => folder.autoRule !== undefined)
    .map(folder => ({ id: folder.id, order: folder.order, autoRule: folder.autoRule }))

  // Resolve membership once; manual entries win, then auto-rules, then unfiled.
  const membership = new Map<string, { folderId: string | null; manual: boolean; order: number }>()
  for (const group of options.groups) {
    const workspaceId = group.workspaceId
    if (workspaceId === undefined) continue
    const assignment = document.workspaceAssignments[workspaceId]
    if (assignment !== undefined) {
      membership.set(workspaceId, { folderId: assignment.folderId, manual: true, order: assignment.order })
      continue
    }
    const host = options.autofiled
    const claimed = host !== undefined && Object.prototype.hasOwnProperty.call(host, workspaceId)
      ? host[workspaceId] ?? undefined
      : group.path === undefined ? undefined : matchAutoRule(group.path, ruleFolders, options.home)
    membership.set(workspaceId, { folderId: claimed ?? null, manual: claimed === undefined, order: Number.POSITIVE_INFINITY })
  }

  const groupIndex = new Map(options.groups.map((group, position) => [group.key, position]))

  const buildWorkspace = (group: NativeGroupFacts, depth: number): WorkspaceNode => {
    const member = group.workspaceId === undefined ? undefined : membership.get(group.workspaceId)
    const assignment = group.workspaceId === undefined ? undefined : document.workspaceAssignments[group.workspaceId]
    const sessionLayer = group.workspaceId === undefined ? undefined : document.sessionFolders[group.workspaceId]
    const projected = projectSessionLayer(group, sessionLayer, collapsed, depth + 1, query)
    const folderActivity = projected.folders.reduce((sum, folder) => add(sum, folder.activity), ZERO)
    return {
      kind: 'workspace',
      id: group.key,
      name: group.label,
      depth,
      ...(assignment?.icon === undefined ? {} : { icon: assignment.icon }),
      ...(assignment?.color === undefined ? {} : { color: assignment.color }),
      group,
      count: projected.loose.length + projected.folders.reduce((sum, folder) => sum + folder.count, 0),
      activity: add(rollUpSessions(projected.loose), folderActivity),
      manual: member?.manual ?? true,
      sessions: projected.loose,
      sessionFolders: projected.folders,
      hasSessionFolders: projected.hasFolders,
    }
  }

  const byFolder = new Map<string, WorkspaceNode[]>()
  for (const group of options.groups) {
    if (group.workspaceId === undefined) continue
    if (query !== '' && !matches(group.label, query) && !filterSessions(group.sessions, query).length) continue
    const member = membership.get(group.workspaceId)
    if (member === undefined || member.folderId === null) continue
    const bucket = byFolder.get(member.folderId)
    const node = buildWorkspace(group, 0)
    if (bucket === undefined) byFolder.set(member.folderId, [node])
    else bucket.push(node)
  }
  for (const bucket of byFolder.values()) {
    bucket.sort((a, b) => {
      const left = membership.get(a.group.workspaceId ?? '')
      const right = membership.get(b.group.workspaceId ?? '')
      const orderDelta = (left?.order ?? Number.POSITIVE_INFINITY) - (right?.order ?? Number.POSITIVE_INFINITY)
      if (orderDelta !== 0) return orderDelta
      return (groupIndex.get(a.group.key) ?? 0) - (groupIndex.get(b.group.key) ?? 0)
    })
  }

  const stored = document.workspaceFolders
  const buildFolders = (nodes: readonly ForestNode<(typeof stored)[number]>[], depth: number): FolderNode[] =>
    nodes.map((node) => {
      const children = buildFolders(node.children, depth + 1)
      const members = byFolder.get(node.id) ?? []
      const workspaceNodes = members.map(member => withDepth(member, depth + 1, buildWorkspace))
      const childActivity = children.reduce((sum, child) => add(sum, child.activity), ZERO)
      const workspaceActivity = workspaceNodes.reduce((sum, child) => add(sum, child.activity), ZERO)
      return {
        kind: 'folder',
        id: node.id,
        name: node.name,
        depth,
        ...(node.icon === undefined ? {} : { icon: node.icon }),
        ...(node.color === undefined ? {} : { color: node.color }),
        ...(node.autoRule === undefined ? {} : { autoRule: node.autoRule }),
        collapsed: collapsed.has(node.id),
        count: workspaceNodes.length + children.reduce((sum, child) => sum + child.count, 0),
        activity: add(workspaceActivity, childActivity),
        children: [
          ...children,
          ...workspaceNodes.filter(workspace => query === '' || matches(workspace.name, query)
            || workspace.sessions.length > 0 || workspace.sessionFolders.length > 0),
        ],
      }
    })

  const folderNodes = buildFolders(buildForest(stored), 0)

  const unfiledWorkspaces: WorkspaceNode[] = []
  for (const group of options.groups) {
    if (group.workspaceId === undefined) continue
    if (query !== '' && !matches(group.label, query) && filterSessions(group.sessions, query).length === 0) continue
    const member = membership.get(group.workspaceId)
    if (member === undefined || member.folderId !== null) continue
    unfiledWorkspaces.push(buildWorkspace(group, 1))
  }
  unfiledWorkspaces.sort((a, b) => (groupIndex.get(a.group.key) ?? 0) - (groupIndex.get(b.group.key) ?? 0))

  const ungrouped = options.groups.find(group => group.workspaceId === undefined)
  const ungroupedNode = ungrouped === undefined
    ? undefined
    : { ...buildWorkspace(ungrouped, 0), id: UNGROUPED_NODE_ID }

  const nodes: SidebarNode[] = flatFallback
    ? options.groups.map(group => (group.workspaceId === undefined
      ? { ...buildWorkspace(group, 0), id: UNGROUPED_NODE_ID }
      : buildWorkspace(group, 0)))
    : [...folderNodes]

  // The bucket doubles as the "remove from folder" drop target, so it exists
  // whenever folders do — even when every workspace is currently filed.
  if (!flatFallback && document.workspaceFolders.length > 0) {
    nodes.push({
      kind: 'unfiled',
      id: UNFILED_NODE_ID,
      name: 'Unfiled',
      depth: 0,
      count: unfiledWorkspaces.length,
      activity: unfiledWorkspaces.reduce((sum, workspace) => add(sum, workspace.activity), ZERO),
      children: unfiledWorkspaces,
    })
  }
  if (ungroupedNode !== undefined && !flatFallback) nodes.push(ungroupedNode)

  if (query !== '') {
    return { nodes: pruneEmpty(nodes, query), flatFallback }
  }
  return { nodes, flatFallback }
}

/** Rebuild one workspace node at a new depth. */
function withDepth(
  node: WorkspaceNode,
  depth: number,
  rebuild: (group: NativeGroupFacts, depth: number) => WorkspaceNode,
): WorkspaceNode {
  return rebuild(node.group, depth)
}

/** Drop folders with no surviving content once a query is active. */
function pruneEmpty(nodes: readonly SidebarNode[], query: string): SidebarNode[] {
  const kept: SidebarNode[] = []
  for (const node of nodes) {
    if (node.kind === 'folder') {
      const children = pruneEmpty(node.children, query)
      const empty = children.length === 0
      const selfMatch = matches(node.name, query)
      if (empty && !selfMatch) continue
      kept.push({ ...node, children })
      continue
    }
    if (node.kind === 'unfiled') {
      const children = node.children.filter(child => child.kind === 'workspace')
      if (children.length === 0) continue
      kept.push({ ...node, children })
      continue
    }
    kept.push(node)
  }
  return kept
}
