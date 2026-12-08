/**
 * Session/Workspace derivations for the sidebar, adapted from
 * `@deepseek-ai/dsh-client-ui-workspace`'s `src/client/tree.ts` (MIT, DeepSeek).
 *
 * Why a copy: an out-of-tree bundle cannot import the shipped component, and the
 * shipped derivations are private to that package. Copying preserves the exact
 * native ordering, pinning, archive-filter, blank-session and ungrouped rules
 * rather than approximating them. The changes are deliberate:
 *
 * - local structural types replace the DSH package types, so this module has no
 *   type dependency outside the repository and stays unit-testable;
 * - three tiny helpers (`selectSessionDirectory`, `workspaceTitleOf`,
 *   `assertNever`) are inlined with their original semantics; the upstream
 *   package documents `directories` as inline-only for exactly this reason;
 * - the content-search derivation is dropped: the region asks the Host
 *   (`sessions.search`) for content matches and filters metadata locally;
 * - group membership is always derived (never `[]` for a collapsed group) so
 *   collapsed folders can still report rolled-up activity; the region owns
 *   collapse at render time.
 *
 * @module dsh-folder-organizer/client/native/tree
 */

import type { NativeGroupFacts, NativeSessionRow } from '../../shared/organize.ts'

/** Session identity (upstream: `SessionId`). */
export type SessionId = string
/** Workspace identity (upstream: `WorkspaceId`). */
export type WorkspaceId = string

/** One list row, structurally the shipped `SessionSummary`. */
export interface SessionSummaryLike {
  readonly id: SessionId
  readonly title?: string
  readonly displayTitle?: string
  readonly cwd?: string
  readonly parentId?: SessionId
  readonly origin?: string
  readonly blank: boolean
  readonly running: boolean
  readonly updatedAt: number
  readonly retainedBy?: { readonly mainView?: number }
  readonly projectionValues?: Readonly<Record<string, unknown>>
}

/** The sessions list snapshot, structurally the shipped `SessionListState`. */
export interface SessionListStateLike {
  readonly ids: readonly SessionId[]
  readonly byId: Readonly<Record<SessionId, SessionSummaryLike>>
  readonly projectionsBySession?: Readonly<Record<SessionId, { readonly values?: Readonly<Record<string, unknown>> }>>
}

/** One workspace row, structurally the shipped `WorkspaceView`. */
export interface WorkspaceViewLike {
  readonly workspaceId: WorkspaceId
  readonly path: string
  readonly title: string
  readonly sessionIds: readonly SessionId[]
  readonly createdAt: string
}

/** One Session status entry, structurally the shipped `SessionStatus`. */
export interface SessionStatusLike {
  readonly running?: boolean
  readonly pendingInteraction?: { readonly kind?: string }
  readonly completionUnread?: boolean
  readonly completionFailed?: boolean
}

/** The status table keyed by Session id. */
export type SessionStatusesLike = ReadonlyMap<SessionId, SessionStatusLike>

/** Archived-row visibility choice (upstream `ArchivedFilter`). */
export type ArchivedFilter = 'default' | 'show' | 'only'

/** Registry-global row state every derivation consumes. */
export interface SessionRowState {
  /** Pinned ids; pinned rows lead their section. */
  readonly pinnedSessionIds: readonly SessionId[]
  /** Registry-global archive set. */
  readonly archivedSessionIds: readonly SessionId[]
  /** Archived-row visibility. */
  readonly archivedFilter: ArchivedFilter
}

/** Key for Sessions outside every Workspace. */
export const UNGROUPED_KEY = ''

/** Exhaustiveness backstop (upstream `assertNever`). */
function assertNever(value: never): never {
  throw new Error(`unexpected value: ${String(value)}`)
}

/** Final path segment (upstream `workspaceTitleOf`). */
export function workspaceTitleOf(path: string): string {
  const trimmed = path.replace(/[/\\]+$/, '')
  const separator = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
  return trimmed.slice(separator + 1)
}

/** The directory one Session works in (upstream `selectSessionDirectory`). */
export function selectSessionDirectory(state: SessionListStateLike, sessionId: SessionId): string | undefined {
  const projected = (values: Readonly<Record<string, unknown>> | undefined, key: string): string | undefined => {
    if (values === undefined) return undefined
    const value: unknown = Reflect.get(values, key)
    return typeof value === 'string' ? value : undefined
  }
  return projected(state.projectionsBySession?.[sessionId]?.values, 'workingDirectory')
    ?? projected(state.byId[sessionId]?.projectionValues, 'workingDirectory')
    ?? state.byId[sessionId]?.cwd
}

/** Project a workspace's label, falling back to the directory basename. */
export function workspaceLabel(workspace: WorkspaceViewLike): string {
  const title = workspace.title.trim()
  if (title !== '') return title
  const base = workspaceTitleOf(workspace.path)
  return base !== '' ? base : workspace.path
}

/** Known members newest first, with identity as the deterministic tie-break. */
export function orderByRecency(
  sessionIds: readonly SessionId[],
  summaries: SessionListStateLike['byId'],
): SessionId[] {
  return sessionIds.flatMap((id) => {
    const summary = summaries[id]
    if (summary === undefined) return []
    return [{ id, rank: summary.updatedAt }]
  })
    .sort((left, right) => {
      if (left.rank !== right.rank) return right.rank - left.rank
      return left.id < right.id ? -1 : 1
    })
    .map(member => member.id)
}

/**
 * Reconcile a saved manual order with current membership: saved rows keep their
 * relative order, then pinned new rows, then the rest by recency, then archives.
 */
export function reconcileManualOrder(
  memberIds: readonly SessionId[],
  savedOrder: readonly string[] | undefined,
  summaries: SessionListStateLike['byId'],
  rowState?: Pick<SessionRowState, 'pinnedSessionIds' | 'archivedSessionIds'>,
): SessionId[] {
  const members = new Map(memberIds.map(id => [id, id]))
  const included = new Set<string>()
  const ordered: SessionId[] = []
  for (const key of savedOrder ?? []) {
    const id = members.get(key)
    if (id === undefined || included.has(key)) continue
    ordered.push(id)
    included.add(key)
  }
  const archived = new Set(rowState?.archivedSessionIds)
  const pins: SessionId[] = []
  for (const sessionId of rowState?.pinnedSessionIds ?? []) {
    const id = members.get(sessionId)
    if (id === undefined || included.has(id) || archived.has(id) || summaries[id] === undefined) continue
    pins.push(id)
    included.add(id)
  }
  const ordinary: SessionId[] = []
  const archives: SessionId[] = []
  for (const id of orderByRecency([...members.values()].filter(member => !included.has(member)), summaries)) {
    if (archived.has(id)) archives.push(id)
    else ordinary.push(id)
  }
  return [...pins, ...ordered, ...ordinary, ...archives]
}

/** Keep the selected provisional New Session ahead of either base order. */
export function pinCurrentBlank(order: readonly SessionId[], currentBlank: SessionId | undefined): SessionId[] {
  if (currentBlank === undefined) return [...order]
  return [currentBlank, ...order.filter(id => id !== currentBlank)]
}

/** Ordinary sessions are visible; among blank sessions only the current one is. */
function sessionVisible(
  session: SessionSummaryLike,
  current: SessionId | undefined,
  archived: ReadonlySet<SessionId>,
  archivedFilter: ArchivedFilter,
): boolean {
  if (session.origin === 'subagent' || session.origin === 'side') return false
  if (session.blank && session.id !== current) return false
  switch (archivedFilter) {
    case 'default':
      return !archived.has(session.id)
    case 'show':
      return true
    case 'only':
      return archived.has(session.id)
    default:
      return assertNever(archivedFilter)
  }
}

/**
 * Resolve the row representing the main view's Session (upstream semantics):
 * the Session retained by `mainView`, walking up out of a subagent or side
 * origin so the browser never highlights a hidden child.
 */
export function currentRowSessionId(list: SessionListStateLike): SessionId | undefined {
  let session: SessionSummaryLike | undefined = Object.values(list.byId)
    .find(row => (row.retainedBy?.mainView ?? 0) > 0)
  const seen = new Set<SessionId>()
  while ((session?.origin === 'subagent' || session?.origin === 'side') && session.parentId !== undefined && !seen.has(session.id)) {
    seen.add(session.id)
    const parent = list.byId[session.parentId]
    if (parent === undefined) break
    session = parent
  }
  return session?.id
}

/** Keep the placeholder first, then pinned, then the rest, preserving caller order. */
function sectionMembers(
  members: readonly SessionSummaryLike[],
  pinned: ReadonlySet<SessionId>,
  archived: ReadonlySet<SessionId>,
): SessionSummaryLike[] {
  const placeholders: SessionSummaryLike[] = []
  const leading: SessionSummaryLike[] = []
  const rest: SessionSummaryLike[] = []
  for (const member of members) {
    if (member.blank) placeholders.push(member)
    else if (!archived.has(member.id) && pinned.has(member.id)) leading.push(member)
    else rest.push(member)
  }
  return [...placeholders, ...leading, ...rest]
}

/** The row title; blank sessions localize their own label. */
function sessionTitle(session: SessionSummaryLike): string {
  return session.blank ? '' : (session.title?.trim() ?? '')
}

/** Keep pending-interaction kinds the UI renders. */
function visiblePendingKind(kind: string | undefined): string | undefined {
  return kind === 'approval' || kind === 'plan-review' || kind === 'question' ? kind : undefined
}

/** Running direct children in the loaded subagent catalog. */
function runningChildCount(list: SessionListStateLike, parentId: SessionId, statuses: SessionStatusesLike): number {
  const catalog = list.projectionsBySession?.[parentId]?.values?.['subagentCatalog']
  if (!Array.isArray(catalog)) return 0
  let count = 0
  for (const child of catalog) {
    if (child === null || typeof child !== 'object') continue
    const id = Reflect.get(child, 'id')
    if (typeof id !== 'string') continue
    const running = statuses.get(id)?.running ?? list.byId[id]?.running
    if (running === true) count += 1
  }
  return count
}

/** Project one summary into a presentation row. */
function sessionNode(
  session: SessionSummaryLike,
  list: SessionListStateLike,
  statuses: SessionStatusesLike,
  current: SessionId | undefined,
  pinned: ReadonlySet<SessionId>,
  archived: ReadonlySet<SessionId>,
): NativeSessionRow {
  const status = statuses.get(session.id)
  const pendingInteraction = visiblePendingKind(status?.pendingInteraction?.kind)
  const root = selectSessionDirectory(list, session.id)
  return {
    id: session.id,
    title: sessionTitle(session),
    blank: session.blank,
    current: session.id === current,
    running: status?.running ?? session.running,
    runningSubagentCount: runningChildCount(list, session.id, statuses),
    completed: status?.completionUnread === true,
    failed: status?.completionFailed === true,
    pinned: !archived.has(session.id) && pinned.has(session.id),
    archived: archived.has(session.id),
    updatedAt: session.updatedAt,
    ...(root === undefined || root === '' ? {} : { cwd: root }),
    ...(pendingInteraction === undefined ? {} : { pendingInteraction }),
  }
}

/** Ordering rule for the hierarchy-free flat list. */
export type SessionOrderBy = 'manual' | 'updated'

/** Saved manual order per workspace, plus the flat account (upstream `FLAT_SESSION_ORDER_KEY`). */
export interface SessionOrders {
  readonly byAccount: Readonly<Record<string, readonly SessionId[]>>
}

/** Browser-local order account for the flat list. */
export const FLAT_SESSION_ORDER_KEY = '__flat_session_order__'

/** Members of one workspace in the selected order, pinned rows leading. */
function workspaceMembers(
  workspace: WorkspaceViewLike,
  summaries: SessionListStateLike['byId'],
  rowState: SessionRowState,
  orderBy: SessionOrderBy,
  orders: SessionOrders,
): SessionSummaryLike[] {
  const members = workspace.sessionIds
    .map(id => summaries[id])
    .filter((summary): summary is SessionSummaryLike => summary !== undefined)
  if (orderBy === 'updated') {
    // The shipped browser pre-orders each workspace's members by recency before
    // deriving groups; keep that behaviour so the two implementations agree.
    const byId = new Map(members.map(summary => [summary.id, summary]))
    return orderByRecency(members.map(summary => summary.id), summaries)
      .flatMap((id) => {
        const summary = byId.get(id)
        return summary === undefined ? [] : [summary]
      })
  }
  const ordered = reconcileManualOrder(
    members.map(session => session.id),
    orders.byAccount[workspace.workspaceId],
    summaries,
    rowState,
  )
  const byId = new Map(members.map(session => [session.id, session]))
  return ordered.flatMap((id) => {
    const summary = byId.get(id)
    return summary === undefined ? [] : [summary]
  })
}

/**
 * Group Sessions by Workspace, with the ungrouped bucket last.
 *
 * The archive filter keeps membership slots, so unarchiving restores position;
 * only the blank session belonging to the current view is visible.
 * @param list - Sessions list snapshot.
 * @param workspaces - Real workspaces in Host order.
 * @param rowState - Pin and archive membership plus the archived filter.
 * @param statuses - Unified status table.
 * @param orderBy - Manual or recency ordering.
 * @param orders - Saved manual orders.
 * @returns Complete group facts with every visible session derived.
 */
export function deriveGroups(
  list: SessionListStateLike,
  workspaces: readonly WorkspaceViewLike[],
  rowState: SessionRowState,
  statuses: SessionStatusesLike,
  orderBy: SessionOrderBy = 'updated',
  orders: SessionOrders = { byAccount: {} },
): NativeGroupFacts[] {
  const archived = new Set(rowState.archivedSessionIds)
  const pinned = new Set(rowState.pinnedSessionIds)
  const current = currentRowSessionId(list)
  const groups: NativeGroupFacts[] = []
  const accounted = new Set<SessionId>()

  for (const workspace of workspaces) {
    const members: SessionSummaryLike[] = []
    for (const id of workspace.sessionIds) {
      const summary = list.byId[id]
      if (summary === undefined) continue
      accounted.add(id)
      if (!sessionVisible(summary, current, archived, rowState.archivedFilter)) continue
      members.push(summary)
    }
    if (rowState.archivedFilter === 'only' && members.length === 0) continue
    const ordered = workspaceMembers(workspace, list.byId, rowState, orderBy, orders)
      .filter(member => members.some(candidate => candidate.id === member.id))
    const rows = sectionMembers(ordered, pinned, archived)
      .map(session => sessionNode(session, list, statuses, current, pinned, archived))
    groups.push({
      key: String(workspace.workspaceId),
      workspaceId: String(workspace.workspaceId),
      path: workspace.path,
      label: workspaceLabel(workspace),
      containsCurrent: current !== undefined && rows.some(row => row.id === current),
      sessions: rows,
    })
  }

  const stray = list.ids
    .map(id => list.byId[id])
    .filter((summary): summary is SessionSummaryLike => summary !== undefined
      && !accounted.has(summary.id)
      && sessionVisible(summary, current, archived, rowState.archivedFilter))
  if (stray.length > 0) {
    const saved = orders.byAccount[FLAT_SESSION_ORDER_KEY]
    const ids = saved === undefined
      ? orderByRecency(stray.map(session => session.id), list.byId)
      : reconcileManualOrder(stray.map(session => session.id), saved, list.byId)
    const byId = new Map(stray.map(session => [session.id, session]))
    const ordered = ids.flatMap((id) => {
      const summary = byId.get(id)
      return summary === undefined ? [] : [summary]
    })
    const rows = sectionMembers(ordered, pinned, archived)
      .map(session => sessionNode(session, list, statuses, current, pinned, archived))
    groups.push({
      key: UNGROUPED_KEY,
      label: 'Ungrouped',
      containsCurrent: current !== undefined && rows.some(row => row.id === current),
      sessions: rows,
    })
  }
  return groups
}

/** Every visible Session id, including the current blank, in list order. */
export function visibleSessionIds(
  list: SessionListStateLike,
  rowState: SessionRowState,
): SessionId[] {
  const archived = new Set(rowState.archivedSessionIds)
  const current = currentRowSessionId(list)
  return list.ids.filter((id) => {
    const summary = list.byId[id]
    return summary !== undefined && sessionVisible(summary, current, archived, rowState.archivedFilter)
  })
}

/**
 * Members of the flat list in the selected order, pinned rows leading.
 * @param list - Sessions list snapshot.
 * @param rowState - Pin/archive state.
 * @param statuses - Unified status table.
 * @param orderBy - Manual or recency ordering.
 * @param orders - Saved manual orders.
 * @returns Ordered rows for the flat view.
 */
export function deriveFlat(
  list: SessionListStateLike,
  rowState: SessionRowState,
  statuses: SessionStatusesLike,
  orderBy: SessionOrderBy,
  orders: SessionOrders,
): NativeSessionRow[] {
  const archived = new Set(rowState.archivedSessionIds)
  const pinned = new Set(rowState.pinnedSessionIds)
  const current = currentRowSessionId(list)
  const memberIds = visibleSessionIds(list, rowState)
  const ordered = orderBy === 'updated'
    ? orderByRecency(memberIds, list.byId)
    : reconcileManualOrder(memberIds, orders.byAccount[FLAT_SESSION_ORDER_KEY], list.byId, rowState)
  const byId = new Map(memberIds.flatMap((id) => {
    const summary = list.byId[id]
    return summary === undefined ? [] : [[id, summary] as const]
  }))
  return sectionMembers(
    ordered.flatMap((id) => {
      const summary = byId.get(id)
      return summary === undefined ? [] : [summary]
    }),
    pinned,
    archived,
  ).map(session => sessionNode(session, list, statuses, current, pinned, archived))
}
