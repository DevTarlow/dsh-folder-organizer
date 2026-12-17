/**
 * The organizer's sidebar region — it fills `sidebar.workspaces` in place of the
 * shipped browser.
 *
 * Responsibilities split three ways: the forked native derivations decide what
 * the shipped sidebar would have shown (`../native/tree.ts`), the pure
 * projection decides where folders put it (`../../shared/organize.ts`), and this
 * module owns interaction — the keyboard cursor, drag and drop, menus, and
 * dialogs.
 *
 * @module dsh-folder-organizer/client/ui/Sidebar
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { DragEvent as ReactDragEvent, JSX } from 'react'
import type {
  InjectFace, PropsLocale, PropsRenderFactories, PropsRuntime, PropsStore,
} from '@deepseek-ai/dsh-client-ui-slots/client'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type {} from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type { OrganizerApi } from '../api.ts'
import type { AdoptedWorkspace, OrganizerNav } from '../nav.ts'
import type { ViewStoreHandle } from '../stores.ts'
import type { SessionRowState } from '../native/tree.ts'
import { currentRowSessionId, deriveGroups } from '../native/tree.ts'
import { foldSessionList, project, resolveSessionListLimit, SESSION_LIST_LIMITS, suggestAutoRule, UNFILED_NODE_ID, UNGROUPED_NODE_ID, workspaceEndIndex, workspaceInsertIndex } from '../../shared/organize.ts'
import type {
  AutoRuleSuggestion, FolderNode, NativeGroupFacts, NativeSessionRow, RulePreviewFolder, RulePreviewWorkspace, SessionFolderNode, SidebarNode, WorkspaceNode,
} from '../../shared/organize.ts'
import { emptyDocument } from '../../shared/schema.ts'
import type { OrganizerDocument } from '../../shared/schema.ts'
import { Icon } from '../icons.tsx'
import { STYLES } from '../theme.ts'
import { BackupDialog, BulkArchiveDialog, ConfirmDialog, FolderSettingsDialog, MoveDialog, NameDialog } from './dialogs.tsx'
import type { BulkItem, MoveOption } from './dialogs.tsx'
import { MenuItem, Popover } from './primitives.tsx'
import { BucketRow, FolderLikeRow, MoreRow, SessionRow, StylePopover, SuggestionRow, WorkspaceRow } from './rows.tsx'
import type { DragPayload, DropTarget, DropZone, MenuAction, RowsContext, RowDragProps, StyleTarget } from './rows.tsx'

/** The organizer's props: framework shares plus the inject face. */
export type FolderOrganizerSidebarProps =
  PropsRuntime<'sidebar.workspaces'>
  & PropsRenderFactories
  & PropsStore<ViewStoreHandle>
  & InjectFace<{ readonly api: OrganizerApi; readonly nav: OrganizerNav }>
  & PropsLocale<'folder-organizer'>

/** One flattened render row. */
type RenderRow =
  | { readonly kind: 'folder'; readonly key: string; readonly depth: number; readonly node: FolderNode }
  | { readonly kind: 'sessionFolder'; readonly key: string; readonly depth: number; readonly node: SessionFolderNode; readonly workspace: WorkspaceNode }
  | { readonly kind: 'workspace'; readonly key: string; readonly depth: number; readonly node: WorkspaceNode; readonly parentFolderId: string | null }
  | { readonly kind: 'bucket'; readonly key: string; readonly depth: number; readonly id: string; readonly label: string; readonly count: number }
  | { readonly kind: 'session'; readonly key: string; readonly depth: number; readonly node: NativeSessionRow; readonly workspace: WorkspaceNode }
  | { readonly kind: 'more'; readonly key: string; readonly depth: number; readonly containerId: string; readonly count: number; readonly expanded: boolean }
  | { readonly kind: 'suggestion'; readonly key: string; readonly depth: number; readonly suggestion: AutoRuleSuggestion }

/** Collapse and list-fold state the flatten pass reads. */
interface FlattenState {
  /** Folder, workspace, and bucket ids the operator collapsed. */
  readonly collapsed: ReadonlySet<string>
  /** Session lists the operator opened past the cap. */
  readonly expanded: ReadonlySet<string>
  /** Quiet rows each list shows before folding; infinite while filtering. */
  readonly sessionLimit: number
  /** Suggested auto-file rule shown under the Unfiled bucket, when one exists. */
  readonly suggestion?: AutoRuleSuggestion
}

/** What a Move dialog moves. */
interface MoveSubject {
  readonly kind: 'folder' | 'sessionFolder' | 'workspace' | 'session'
  readonly id: string
  readonly workspaceId?: string
  readonly currentFolderId: string | null
}

/** What a bulk-archive dialog acts on. */
interface BulkSubject {
  readonly kind: 'folder' | 'workspace'
  readonly name: string
  readonly workspaceIds: readonly string[]
}

/** Which dialog is open. */
type Dialog =
  | { readonly kind: 'newFolder'; readonly parentId: string | null }
  | { readonly kind: 'renameFolder'; readonly id: string; readonly name: string }
  | { readonly kind: 'deleteFolder'; readonly id: string; readonly name: string }
  | { readonly kind: 'newSessionFolder'; readonly workspaceId: string; readonly parentId: string | null }
  | { readonly kind: 'renameSessionFolder'; readonly workspaceId: string; readonly id: string; readonly name: string }
  | { readonly kind: 'deleteSessionFolder'; readonly workspaceId: string; readonly id: string; readonly name: string }
  | { readonly kind: 'move'; readonly subject: MoveSubject }
  | { readonly kind: 'bulk'; readonly subject: BulkSubject }
  | { readonly kind: 'settings'; readonly folderId: string; readonly name: string; readonly rule: string; readonly chooseFolder?: boolean }
  | { readonly kind: 'renameWorkspace'; readonly id: string; readonly title: string }
  | { readonly kind: 'deleteWorkspace'; readonly id: string; readonly title: string }
  | {
    readonly kind: 'moveWorkspaceHere'
    readonly workspaceId: string
    readonly title: string
    readonly sourceFolderId: string
    readonly targetFolderId: string
  }
  | { readonly kind: 'style'; readonly target: StyleTarget; readonly rowKey: string }
  | { readonly kind: 'backup' }

/** Subscribe to one plain snapshot source. */
function useSnapshot<T>(source: { getSnapshot(): T; subscribe(fn: () => void): () => void }): T {
  const subscribe = useCallback((fn: () => void) => source.subscribe(fn), [source])
  const getSnapshot = useCallback(() => source.getSnapshot(), [source])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/** One folder's parent id from the document. */
function parentOfFolder(document: OrganizerDocument, id: string): string | null {
  return document.workspaceFolders.find(folder => folder.id === id)?.parentId ?? null
}

/** Session-folder children of one parent, ordered. */
function childSessionFolders(document: OrganizerDocument, workspaceId: string, parentId: string | null): readonly { id: string; name: string; order: number }[] {
  return (document.sessionFolders[workspaceId]?.folders ?? [])
    .filter(folder => folder.parentId === parentId)
    .sort((a, b) => a.order - b.order)
}

/** Flatten a projected forest into the render list, honouring collapse and list folds. */
function flatten(
  nodes: readonly SidebarNode[],
  state: FlattenState,
  out: RenderRow[],
  depth: number,
  parentFolderId: string | null,
): void {
  for (const node of nodes) {
    switch (node.kind) {
      case 'folder':
        out.push({ kind: 'folder', key: node.id, depth, node })
        if (!state.collapsed.has(node.id)) flatten(node.children, state, out, depth + 1, node.id)
        break
      case 'unfiled':
        out.push({ kind: 'bucket', key: node.id, depth, id: node.id, label: node.name, count: node.count })
        if (!state.collapsed.has(node.id)) {
          if (node.id === UNFILED_NODE_ID && state.suggestion !== undefined) {
            out.push({ kind: 'suggestion', key: `suggestion:${node.id}`, depth: depth + 1, suggestion: state.suggestion })
          }
          for (const child of node.children) {
            if (child.kind === 'workspace') pushWorkspace(child, state, out, depth + 1, null)
          }
        }
        break
      case 'workspace':
        if (node.group.workspaceId === undefined) {
          out.push({ kind: 'bucket', key: node.id, depth, id: node.id, label: '', count: node.count })
          if (!state.collapsed.has(node.id)) {
            pushSessionList(state, node, node.sessions, `workspace:${node.id}`, out, depth + 1)
          }
        } else {
          pushWorkspace(node, state, out, depth, parentFolderId)
        }
        break
      default:
        break
    }
  }
}

/** Append one workspace and, when expanded, its session folders and sessions. */
function pushWorkspace(
  node: WorkspaceNode,
  state: FlattenState,
  out: RenderRow[],
  depth: number,
  parentFolderId: string | null,
): void {
  out.push({ kind: 'workspace', key: node.id, depth, node, parentFolderId })
  if (state.collapsed.has(node.id)) return
  for (const folder of node.sessionFolders) pushSessionFolder(folder, node, state, out, depth + 1)
  pushSessionList(state, node, node.sessions, `workspace:${node.id}`, out, depth + 1)
}

/** Append one session folder, its children, and its sessions. */
function pushSessionFolder(
  node: SessionFolderNode,
  workspace: WorkspaceNode,
  state: FlattenState,
  out: RenderRow[],
  depth: number,
): void {
  out.push({ kind: 'sessionFolder', key: node.id, depth, node, workspace })
  if (state.collapsed.has(node.id)) return
  for (const child of node.children) pushSessionFolder(child, workspace, state, out, depth + 1)
  pushSessionList(state, workspace, node.sessions, `sessionFolder:${node.id}`, out, depth + 1)
}

/**
 * Append one list of sessions, folding the quiet tail behind an expander.
 *
 * The shared fold helper decides which rows render and whether an expander is
 * needed; this only turns the result into render rows.
 */
function pushSessionList(
  state: FlattenState,
  workspace: WorkspaceNode,
  sessions: readonly NativeSessionRow[],
  containerId: string,
  out: RenderRow[],
  depth: number,
): void {
  const expanded = state.expanded.has(containerId)
  const folded = foldSessionList(sessions, state.sessionLimit, expanded)
  for (const session of folded.visible) {
    out.push({ kind: 'session', key: `session:${workspace.id}:${session.id}`, depth, node: session, workspace })
  }
  if (!folded.expander) return
  out.push({ kind: 'more', key: `more:${containerId}`, depth, containerId, count: folded.hidden, expanded })
}

/** Every collapsible id in a projected forest. */
function collectCollapsible(nodes: readonly SidebarNode[], into: string[] = []): string[] {
  for (const node of nodes) {
    if (node.kind === 'folder' || node.kind === 'sessionFolder' || node.kind === 'unfiled') {
      into.push(node.id)
      collectCollapsible(node.children, into)
    } else if (node.kind === 'workspace') {
      into.push(node.id)
      collectCollapsible(node.sessionFolders, into)
    }
  }
  return into
}

/** Workspace ids inside one folder subtree. */
function workspaceIdsOf(node: FolderNode | WorkspaceNode, into: string[] = []): string[] {
  if (node.kind === 'workspace') {
    if (node.id !== '') into.push(node.id)
    return into
  }
  for (const child of node.children) {
    if (child.kind === 'workspace' || child.kind === 'folder') workspaceIdsOf(child, into)
  }
  return into
}

/**
 * The organizer region.
 * @param props - Framework shares plus the inject face.
 * @returns The region.
 */
export function FolderOrganizerSidebar(props: FolderOrganizerSidebarProps): JSX.Element {
  const { t, api, nav, wide, expandSidebar, useSectionScroller, useSessions, useSessionStatus, useWorkspaces } = props
  const view = props.useStore(state => state)
  const { actions } = props
  const ui = useSnapshot(api.store)
  const list = useSessions(state => state)
  const workspaceSnapshot = useWorkspaces(state => state)
  const statuses = useSessionStatus(state => state)
  const { bindScrollerRef } = useSectionScroller()

  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [menuRow, setMenuRow] = useState<string | null>(null)
  const [viewMenu, setViewMenu] = useState(false)
  const [bulk, setBulk] = useState<{ idle: BulkItem[]; skipped: BulkItem[] }>({ idle: [], skipped: [] })
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null)
  const [settingsBusy, setSettingsBusy] = useState(false)
  const [searchHits, setSearchHits] = useState<{ sessionId: string; snippet: string }[]>([])
  const dragRef = useRef<DragPayload | null>(null)
  const [drop, setDrop] = useState<{ id: string; zone: DropZone } | null>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const viewAnchor = useRef<HTMLButtonElement>(null)

  const document = ui.state?.document ?? emptyDocument()
  const persisted = ui.state?.persisted ?? true
  const collapsed = useMemo(() => new Set(view.collapsed), [view.collapsed])
  // Persisted state from before the field existed loads without the array at
  // runtime (the whole snapshot is replaced), so guard the read.
  const expanded = useMemo(() => new Set(Array.isArray(view.expanded) ? view.expanded : []), [view.expanded])
  const preferredSessionLimit = resolveSessionListLimit(view.sessionLimit)
  // A search must never hide a match behind a click, so it lifts the cap.
  const sessionLimit = view.query.trim() === '' ? preferredSessionLimit : Number.POSITIVE_INFINITY
  const rowState: SessionRowState = useMemo(() => ({
    pinnedSessionIds: workspaceSnapshot.pinnedSessionIds,
    archivedSessionIds: workspaceSnapshot.archivedSessionIds,
    archivedFilter: view.archivedFilter,
  }), [workspaceSnapshot.pinnedSessionIds, workspaceSnapshot.archivedSessionIds, view.archivedFilter])

  const groups = useMemo<NativeGroupFacts[]>(
    () => deriveGroups(list, workspaceSnapshot.items, rowState, statuses, view.orderBy),
    [list, workspaceSnapshot.items, rowState, statuses, view.orderBy],
  )
  const ruleWorkspaces = useMemo<RulePreviewWorkspace[]>(
    () => groups.flatMap(group => group.workspaceId === undefined || group.path === undefined
      ? []
      : [{ id: group.workspaceId, name: group.label, path: group.path }]),
    [groups],
  )
  const ruleFolders = useMemo<RulePreviewFolder[]>(
    () => document.workspaceFolders.map(folder => ({
      id: folder.id,
      name: folder.name,
      order: folder.order,
      ...(folder.autoRule === undefined ? {} : { autoRule: folder.autoRule }),
    })),
    [document.workspaceFolders],
  )
  const manualWorkspaceIds = useMemo(
    () => Object.keys(document.workspaceAssignments),
    [document.workspaceAssignments],
  )

  // Flat mode is the zero-folder layout applied to the current document.
  const effectiveDocument: OrganizerDocument = view.mode === 'flat'
    ? { ...document, workspaceFolders: [], sessionFolders: {} }
    : document

  const projected = useMemo(() => project({
    groups,
    document: effectiveDocument,
    collapsed,
    query: view.query,
    ...(ui.state?.derived === undefined ? {} : { autofiled: ui.state.derived }),
  }), [groups, effectiveDocument, collapsed, view.query, ui.state?.derived])

  const folderChoices = useMemo(() => {
    const out: { readonly id: string; readonly name: string }[] = []
    const walk = (nodes: readonly SidebarNode[]): void => {
      for (const node of nodes) {
        if (node.kind !== 'folder') continue
        out.push({ id: node.id, name: node.name })
        walk(node.children)
      }
    }
    walk(projected.nodes)
    return out
  }, [projected.nodes])

  const unfiledSuggestion = useMemo<AutoRuleSuggestion | undefined>(() => {
    if (projected.flatFallback || view.query.trim() !== '') return undefined
    const bucket = projected.nodes.find(node => node.kind === 'unfiled')
    if (bucket?.kind !== 'unfiled') return undefined
    const candidates = bucket.children.flatMap(workspace => workspace.group.path === undefined
      || document.workspaceAssignments[workspace.id] !== undefined
      ? []
      : [{ id: workspace.id, name: workspace.name, path: workspace.group.path }])
    return suggestAutoRule(candidates, ui.state?.home)
  }, [projected, document.workspaceAssignments, view.query, ui.state?.home])

  const openSuggestedRule = useCallback((suggestion: AutoRuleSuggestion) => {
    const target = folderChoices.find(folder => folder.name.toLowerCase() === suggestion.name.toLowerCase())
      ?? folderChoices[0]
    if (target === undefined) return
    setDialog({ kind: 'settings', folderId: target.id, name: target.name, rule: suggestion.rule, chooseFolder: true })
  }, [folderChoices])

  const chooseSettingsFolder = useCallback((folderId: string) => {
    setDialog((current) => {
      if (current?.kind !== 'settings') return current
      const folder = document.workspaceFolders.find(candidate => candidate.id === folderId)
      if (folder === undefined) return current
      return { ...current, folderId: folder.id, name: folder.name }
    })
  }, [document.workspaceFolders])

  const openShadowingFolder = useCallback((folderId: string) => {
    setDialog((current) => {
      if (current?.kind !== 'settings') return current
      const folder = document.workspaceFolders.find(candidate => candidate.id === folderId)
      if (folder === undefined) return current
      return { kind: 'settings', folderId: folder.id, name: folder.name, rule: folder.autoRule ?? '' }
    })
  }, [document.workspaceFolders])

  const rows = useMemo<RenderRow[]>(() => {
    const out: RenderRow[] = []
    flatten(projected.nodes, {
      collapsed,
      expanded,
      sessionLimit,
      ...(unfiledSuggestion === undefined ? {} : { suggestion: unfiledSuggestion }),
    }, out, 0, null)
    return out
  }, [projected.nodes, collapsed, expanded, sessionLimit, unfiledSuggestion])

  const currentSessionId = useMemo(() => currentRowSessionId(list), [list])

  // `aria-activedescendant` does not scroll by itself: the tree container keeps
  // DOM focus, so keep the cursored row visible ourselves.
  useEffect(() => {
    if (activeKey === null) return
    globalThis.document?.getElementById(`row-${activeKey}`)?.scrollIntoView({ block: 'nearest' })
  }, [activeKey])
  const collapsible = useMemo(() => collectCollapsible(projected.nodes), [projected.nodes])

  // Content search: the Host owns message matching; the region owns the surface.
  useEffect(() => {
    const query = view.query.trim()
    if (query === '') {
      setSearchHits([])
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void nav.search?.(query, controller.signal).then(
        result => { if (!controller.signal.aborted) setSearchHits(result.items) },
        () => { if (!controller.signal.aborted) setSearchHits([]) },
      )
    }, 250)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [view.query, nav])

  const toggleCollapse = useCallback((id: string) => { actions.toggleCollapsed(id) }, [actions])
  const toggleExpanded = useCallback((id: string) => { actions.toggleExpanded(id) }, [actions])
  const isCollapsed = useCallback((id: string) => collapsed.has(id), [collapsed])

  const activateWorkspace = useCallback((node: WorkspaceNode) => {
    if (node.id === '') return
    const latest = [...node.group.sessions].filter(row => !row.archived).sort((a, b) => b.updatedAt - a.updatedAt)[0]
    if (latest !== undefined) nav.openSession(latest.id)
    else nav.openWorkspace(node.id)
  }, [nav])

  const activateSession = useCallback((row: NativeSessionRow) => {
    if (row.archived) {
      api.notify(t('session.archivedNotOpenable'))
      return
    }
    nav.openSession(row.id)
  }, [api, nav, t])

  // ---------------------------------------------------------------------------
  // Menus
  // ---------------------------------------------------------------------------

  const styleFor = useCallback((target: StyleTarget) => {
    const apply = (icon: string | null, color: string | null): void => {
      if (target.kind === 'workspace') {
        // An auto-filed workspace has no explicit assignment; writing `null` here
        // would unfile it and permanently suppress the rule. Use the Host's
        // projected membership instead.
        const folderId = document.workspaceAssignments[target.id]?.folderId
          ?? (ui.state?.derived?.[target.id] ?? null)
        void api.assignWorkspace(target.id, folderId, undefined, { icon, color }).catch(error => api.report(error))
        return
      }
      const op = { kind: 'setStyle' as const, id: target.id, icon: icon as never, color: color as never }
      const request = target.kind === 'folder'
        ? api.mutateFolders(op)
        : target.workspaceId === undefined ? Promise.resolve() : api.mutateSessionFolders(target.workspaceId, op)
      void request.catch(error => api.report(error))
    }
    return { icon: target.icon, color: target.color, onPick: apply }
  }, [api, document, ui.state?.derived])

  /**
   * File one workspace at the end of a folder's placed rows.
   *
   * The API facade reports its own failure, so a rejected assignment is
   * swallowed here; the folder is revealed only after a successful write.
   */
  const fileWorkspace = useCallback(async (workspaceId: string, folderId: string): Promise<void> => {
    const index = workspaceEndIndex(document.workspaceAssignments, folderId, workspaceId)
    try {
      await api.assignWorkspace(workspaceId, folderId, index)
    } catch {
      return
    }
    // Reveal the folder so the filed row is visible when it was collapsed.
    actions.setCollapsed(folderId, false)
  }, [actions, api, document.workspaceAssignments])

  /**
   * Create a workspace and file it into one folder.
   *
   * The picker is the same Host flow as the header **+**; the assignment is
   * explicit so an auto-file rule cannot take the new row somewhere else. The
   * Host resolves a directory that is already a workspace instead of creating
   * another row. An unfiled workspace can still be filed here. One that already
   * has an explicit folder elsewhere asks whether to move it; one already in
   * this folder keeps the notice.
   */
  const addWorkspaceToFolder = useCallback(async (folderId: string): Promise<void> => {
    let adopted: AdoptedWorkspace | null
    try {
      adopted = await nav.addWorkspace()
    } catch (error) {
      api.report(error)
      return
    }
    if (adopted === null) return
    const existingFolderId = document.workspaceAssignments[adopted.workspaceId]?.folderId
    if (existingFolderId !== undefined && existingFolderId !== null) {
      if (existingFolderId === folderId) {
        api.notify(t('workspace.alreadyExists', { name: adopted.title }))
        return
      }
      // Moving an existing row is the operator's call, not a side effect of
      // picking a directory that happened to back it.
      setDialog({
        kind: 'moveWorkspaceHere',
        workspaceId: adopted.workspaceId,
        title: adopted.title,
        sourceFolderId: existingFolderId,
        targetFolderId: folderId,
      })
      return
    }
    await fileWorkspace(adopted.workspaceId, folderId)
  }, [api, document.workspaceAssignments, fileWorkspace, nav, t])

  const folderMenu = useCallback((node: FolderNode): MenuAction[] => [
    { id: 'add-workspace', label: t('action.addWorkspace'), icon: <Icon name="plus" size={13} />, run: () => { void addWorkspaceToFolder(node.id) } },
    { id: 'new-subfolder', label: t('menu.newSubfolder'), icon: <Icon name="folder-plus" size={13} />, run: () => setDialog({ kind: 'newFolder', parentId: node.id }) },
    { id: 'rename', label: t('menu.rename'), icon: <Icon name="sort" size={13} />, run: () => setDialog({ kind: 'renameFolder', id: node.id, name: node.name }) },
    {
      id: 'move',
      label: t('menu.moveToFolder'),
      icon: <Icon name="folder" size={13} />,
      run: () => setDialog({ kind: 'move', subject: { kind: 'folder', id: node.id, currentFolderId: parentOfFolder(document, node.id) } }),
    },
    { id: 'style', label: t('menu.style'), icon: <Icon name="palette" size={13} />, run: () => setDialog({ kind: 'style', rowKey: `row-${node.id}`, target: { kind: 'folder', id: node.id, ...(node.icon === undefined ? {} : { icon: node.icon }), ...(node.color === undefined ? {} : { color: node.color }) } }) },
    { id: 'rule', label: t('menu.autoRule'), icon: <Icon name="bolt" size={13} />, run: () => setDialog({ kind: 'settings', folderId: node.id, name: node.name, rule: node.autoRule ?? '' }) },
    {
      id: 'bulk',
      label: t('menu.bulkArchive'),
      icon: <Icon name="archive" size={13} />,
      separator: true,
      run: () => openBulk({ kind: 'folder', name: node.name, workspaceIds: workspaceIdsOf(node) }),
    },
    { id: 'delete', label: t('menu.delete'), icon: <Icon name="close" size={13} />, danger: true, run: () => setDialog({ kind: 'deleteFolder', id: node.id, name: node.name }) },
  ], [addWorkspaceToFolder, document, t])

  const sessionFolderMenu = useCallback((node: SessionFolderNode, workspaceId: string): MenuAction[] => [
    { id: 'new-subfolder', label: t('menu.newSubfolder'), icon: <Icon name="folder-plus" size={13} />, run: () => setDialog({ kind: 'newSessionFolder', workspaceId, parentId: node.id }) },
    { id: 'rename', label: t('menu.rename'), icon: <Icon name="sort" size={13} />, run: () => setDialog({ kind: 'renameSessionFolder', workspaceId, id: node.id, name: node.name }) },
    { id: 'style', label: t('menu.style'), icon: <Icon name="palette" size={13} />, run: () => setDialog({ kind: 'style', rowKey: `row-${node.id}`, target: { kind: 'sessionFolder', workspaceId, id: node.id, ...(node.icon === undefined ? {} : { icon: node.icon }), ...(node.color === undefined ? {} : { color: node.color }) } }) },
    { id: 'delete', label: t('menu.delete'), icon: <Icon name="close" size={13} />, danger: true, separator: true, run: () => setDialog({ kind: 'deleteSessionFolder', workspaceId, id: node.id, name: node.name }) },
  ], [t])

  const workspaceMenu = useCallback((node: WorkspaceNode): MenuAction[] => [
    { id: 'new-session', label: t('menu.newSession'), icon: <Icon name="plus" size={13} />, run: () => nav.startSession(node.id) },
    { id: 'new-session-folder', label: t('menu.newSubfolder'), icon: <Icon name="folder-plus" size={13} />, disabled: node.id === '', run: () => setDialog({ kind: 'newSessionFolder', workspaceId: node.id, parentId: null }) },
    {
      id: 'open-in-file-manager',
      label: t('menu.openInFileManager'),
      icon: <Icon name="folder-open" size={13} />,
      disabled: node.id === '' || node.group.path === undefined,
      run: () => {
        const path = node.group.path
        if (path === undefined) return
        void nav.openInFileManager(path).catch(error => api.report(error))
      },
    },
    { id: 'style', label: t('menu.style'), icon: <Icon name="palette" size={13} />, disabled: node.id === '', run: () => setDialog({ kind: 'style', rowKey: `row-${node.id}`, target: { kind: 'workspace', id: node.id, ...(node.icon === undefined ? {} : { icon: node.icon }), ...(node.color === undefined ? {} : { color: node.color }) } }) },
    { id: 'rename', label: t('menu.rename'), icon: <Icon name="sort" size={13} />, disabled: node.id === '', separator: true, run: () => setDialog({ kind: 'renameWorkspace', id: node.id, title: node.name }) },
    { id: 'delete', label: t('menu.delete'), icon: <Icon name="close" size={13} />, danger: true, disabled: node.id === '', run: () => setDialog({ kind: 'deleteWorkspace', id: node.id, title: node.name }) },
    {
      id: 'move',
      label: t('menu.moveToFolder'),
      icon: <Icon name="folder" size={13} />,
      disabled: node.id === '',
      separator: true,
      run: () => setDialog({ kind: 'move', subject: { kind: 'workspace', id: node.id, currentFolderId: document.workspaceAssignments[node.id]?.folderId ?? null } }),
    },
    {
      id: 'bulk',
      label: t('menu.bulkArchive'),
      icon: <Icon name="archive" size={13} />,
      disabled: node.id === '',
      run: () => openBulk({ kind: 'workspace', name: node.name, workspaceIds: node.id === '' ? [] : [node.id] }),
    },
  ], [api, document, nav, t])

  // ---------------------------------------------------------------------------
  // Drag and drop
  // ---------------------------------------------------------------------------

  const dropTargetOf = useCallback((id: string): DropZone | null => (drop?.id === id ? drop.zone : null), [drop])

  const performDrop = useCallback(async (source: DragPayload, target: DropTarget, zone: DropZone): Promise<void> => {
    if (source.kind === 'folder') {
      if (target.kind !== 'folder' || target.id === source.id) return
      const targetFolder = document.workspaceFolders.find(folder => folder.id === target.id)
      if (targetFolder === undefined) return
      if (zone === 'inside') {
        await api.mutateFolders({ kind: 'move', id: source.id, parentId: target.id, index: 0 })
        return
      }
      const parentId = targetFolder.parentId
      const siblings = document.workspaceFolders
        .filter(folder => folder.parentId === parentId && folder.id !== source.id)
        .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1))
      const at = Math.max(0, siblings.findIndex(folder => folder.id === target.id))
      await api.mutateFolders({ kind: 'move', id: source.id, parentId, index: zone === 'before' ? at : at + 1 })
      return
    }
    if (source.kind === 'workspace') {
      if (target.kind === 'folder') {
        await api.assignWorkspace(
          source.workspaceId,
          target.id,
          workspaceEndIndex(document.workspaceAssignments, target.id, source.workspaceId),
        )
      } else if (target.kind === 'bucket') await api.assignWorkspace(source.workspaceId, null)
      else if (target.kind === 'workspace' && typeof target.parentFolderId === 'string') {
        const index = workspaceInsertIndex({
          nodes: projected.nodes,
          assignments: document.workspaceAssignments,
          folderId: target.parentFolderId,
          sourceId: source.workspaceId,
          targetId: target.id,
          edge: zone === 'after' ? 'after' : 'before',
        })
        if (index !== null) await api.assignWorkspace(source.workspaceId, target.parentFolderId, index)
      }
      return
    }
    if (source.kind === 'sessionFolder') {
      if (target.kind === 'workspace' && target.id === source.workspaceId) {
        await api.mutateSessionFolders(source.workspaceId, { kind: 'move', id: source.id, parentId: null, index: 0 })
      } else if (target.kind === 'sessionFolder' && target.workspaceId === source.workspaceId && target.id !== source.id) {
        await api.mutateSessionFolders(source.workspaceId, { kind: 'move', id: source.id, parentId: target.id, index: 0 })
      }
      return
    }
    if (target.kind === 'sessionFolder' && target.workspaceId === source.workspaceId) {
      await api.mutateSessionFolders(source.workspaceId, { kind: 'assignSession', sessionId: source.sessionId, folderId: target.id })
    } else if (target.kind === 'workspace' && target.id === source.workspaceId) {
      await api.mutateSessionFolders(source.workspaceId, { kind: 'assignSession', sessionId: source.sessionId, folderId: null })
    }
  }, [api, document, projected.nodes])

  const zoneFor = useCallback((event: ReactDragEvent<HTMLElement>, target: DropTarget, source: DragPayload | null): DropZone | null => {
    if (source === null) return null
    if (source.kind === 'workspace' && target.kind === 'workspace') {
      // A rule-filed row has no placement to sit next to, and a filtered list
      // undercounts members, so neither can address an insertion point.
      const folderId = target.parentFolderId
      if (view.query.trim() !== '' || typeof folderId !== 'string') return null
      const box = event.currentTarget.getBoundingClientRect()
      const ratio = box.height === 0 ? 0.5 : (event.clientY - box.top) / box.height
      const edge = ratio < 0.5 ? 'before' : 'after'
      return workspaceInsertIndex({
        nodes: projected.nodes,
        assignments: document.workspaceAssignments,
        folderId,
        sourceId: source.workspaceId,
        targetId: target.id,
        edge,
      }) === null ? null : edge
    }
    if (source.kind === 'folder') {
      if (target.kind !== 'folder' || source.id === target.id) return null
    } else if (source.kind === 'workspace') {
      if (target.kind !== 'folder' && target.kind !== 'bucket') return null
    } else if (source.kind === 'sessionFolder') {
      if (target.kind !== 'sessionFolder' && target.kind !== 'workspace') return null
      if (target.kind === 'sessionFolder' && target.workspaceId !== source.workspaceId) return null
      if (target.kind === 'workspace' && target.id !== source.workspaceId) return null
    } else {
      if (target.kind !== 'sessionFolder' && target.kind !== 'workspace') return null
      if (target.kind === 'sessionFolder' && target.workspaceId !== source.workspaceId) return null
      if (target.kind === 'workspace' && target.id !== source.workspaceId) return null
    }
    if (source.kind !== 'folder' || target.kind !== 'folder') return 'inside'
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = box.height === 0 ? 0.5 : (event.clientY - box.top) / box.height
    return ratio < 0.25 ? 'before' : ratio > 0.75 ? 'after' : 'inside'
  }, [document.workspaceAssignments, projected.nodes, view.query])

  const dragProps = useCallback((source: DragPayload | null, target: DropTarget): RowDragProps => ({
    draggable: source !== null,
    onDragStart: (event) => {
      if (source === null) return
      dragRef.current = source
      event.dataTransfer.effectAllowed = 'move'
      try {
        event.dataTransfer.setData('text/plain', 'dsh-folder-organizer')
      } catch {
        // Some carriers refuse data payloads; the ref already carries the drag.
      }
    },
    onDragOver: (event) => {
      const zone = zoneFor(event, target, dragRef.current)
      if (zone === null) {
        setDrop(null)
        return
      }
      event.preventDefault()
      event.stopPropagation()
      event.dataTransfer.dropEffect = 'move'
      setDrop(current => (current?.id === target.id && current.zone === zone ? current : { id: target.id, zone }))
    },
    onDragLeave: (event) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
      setDrop(current => (current?.id === target.id ? null : current))
    },
    onDrop: (event) => {
      event.preventDefault()
      event.stopPropagation()
      const carried = dragRef.current
      const zone = zoneFor(event, target, carried)
      dragRef.current = null
      setDrop(null)
      if (carried !== null && zone !== null) {
        void performDrop(carried, target, zone).catch(error => api.report(error))
      }
    },
    onDragEnd: () => {
      dragRef.current = null
      setDrop(null)
    },
  }), [api, performDrop, zoneFor])

  const rowsContext: RowsContext = useMemo(() => ({
    t,
    activeId: activeKey,
    isCollapsed,
    toggleCollapse,
    activateWorkspace,
    activateSession: (_node, row) => activateSession(row),
    folderMenu,
    sessionFolderMenu,
    workspaceMenu,
    styleFor,
    sessionMenuSlot: row => props.renderFactorySlot('contextMenu.button', {
      target: { kind: 'session', value: { sessionId: row.id as never, displayTitle: row.title } },
      label: t('row.menu'),
      size: 'row',
      opener: `folder-organizer:${row.id}`,
    }),
    dropOf: dropTargetOf,
    dragProps,
  }), [t, activeKey, isCollapsed, toggleCollapse, activateWorkspace, activateSession, folderMenu, sessionFolderMenu, workspaceMenu, styleFor, props, dropTargetOf, dragProps])

  // ---------------------------------------------------------------------------
  // Bulk archive
  // ---------------------------------------------------------------------------

  /** Split the target's sessions into idle and skipped, then open the dialog. */
  function openBulk(subject: BulkSubject): void {
    const idle: BulkItem[] = []
    const skipped: BulkItem[] = []
    const selected = groups.filter(group => group.workspaceId !== undefined && subject.workspaceIds.includes(group.workspaceId))
    for (const group of selected) {
      for (const row of group.sessions) {
        const title = row.title === '' ? row.id.slice(0, 8) : row.title
        if (row.archived) skipped.push({ id: row.id, title, reason: t('archive.archived') })
        else if (row.id === currentSessionId) skipped.push({ id: row.id, title, reason: t('archive.current') })
        else if (row.running || row.runningSubagentCount > 0) skipped.push({ id: row.id, title, reason: t('archive.running') })
        else if (row.pendingInteraction !== undefined) skipped.push({ id: row.id, title, reason: t('archive.pending') })
        else idle.push({ id: row.id, title })
      }
    }
    setBulk({ idle, skipped })
    setDialog({ kind: 'bulk', subject })
  }

  /** Download the layout as a JSON backup. */
  function exportLayout(): void {
    void api.exportJson().then((json) => {
      const dom = globalThis.document
      if (dom === undefined) return
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = dom.createElement('a')
      link.href = url
      link.download = `folder-organizer-${new Date().toISOString().slice(0, 10)}.json`
      link.click()
      URL.revokeObjectURL(url)
    }, error => api.report(error))
  }

  /** Replace the layout from a backup file. */
  function importLayout(json: string): void {
    if (json === '') return
    setSettingsBusy(true)
    void api.importJson(json)
      .then((result) => {
        api.notify(result.migrated ? t('settings.imported') : t('settings.imported'))
        setDialog(null)
      })
      .catch(error => api.report(error))
      .finally(() => setSettingsBusy(false))
  }

  /** Archive every idle session, then report the outcome. */
  async function runBulk(): Promise<void> {
    setBulkBusy(true)
    let done = 0
    let failed = 0
    for (const item of bulk.idle) {
      try {
        await nav.archiveSession(item.id)
      } catch {
        failed += 1
      }
      done += 1
      setBulkProgress({ done, total: bulk.idle.length })
    }
    setBulkBusy(false)
    setBulkProgress(null)
    setDialog(null)
    api.notify(failed === 0 ? t('bulk.done', { count: done - failed }) : t('bulk.failed', { count: failed }))
  }

  // ---------------------------------------------------------------------------
  // Keyboard
  // ---------------------------------------------------------------------------

  // A collapse, delete, or filter can remove the cursored row; fall back to the
  // first visible row instead of leaving `aria-activedescendant` dangling.
  useEffect(() => {
    if (activeKey === null) return
    if (rows.some(row => row.key === activeKey)) return
    setActiveKey(rows[0]?.key ?? null)
  }, [rows, activeKey])

  const activeIndex = rows.findIndex(row => row.key === activeKey)

  const moveTo = (index: number): void => {
    const next = rows[Math.max(0, Math.min(index, rows.length - 1))]
    if (next !== undefined) setActiveKey(next.key)
  }

  const openMoveFor = (row: RenderRow): void => {
    if (row.kind === 'folder') {
      setDialog({ kind: 'move', subject: { kind: 'folder', id: row.node.id, currentFolderId: parentOfFolder(document, row.node.id) } })
    } else if (row.kind === 'workspace' && row.node.id !== '') {
      setDialog({ kind: 'move', subject: { kind: 'workspace', id: row.node.id, currentFolderId: document.workspaceAssignments[row.node.id]?.folderId ?? null } })
    } else if (row.kind === 'sessionFolder') {
      setDialog({
        kind: 'move',
        subject: {
          kind: 'sessionFolder',
          id: row.node.id,
          workspaceId: row.workspace.id,
          currentFolderId: document.sessionFolders[row.workspace.id]?.folders.find(folder => folder.id === row.node.id)?.parentId ?? null,
        },
      })
    } else if (row.kind === 'session' && row.workspace.id !== UNGROUPED_NODE_ID) {
      setDialog({
        kind: 'move',
        subject: {
          kind: 'session',
          id: row.node.id,
          workspaceId: row.workspace.id,
          currentFolderId: document.sessionFolders[row.workspace.id]?.assignments[row.node.id] ?? null,
        },
      })
    }
  }

  const activateRow = (row: RenderRow): void => {
    switch (row.kind) {
      case 'folder':
      case 'sessionFolder':
      case 'bucket':
        toggleCollapse(row.key)
        break
      case 'workspace':
        activateWorkspace(row.node)
        break
      case 'session':
        activateSession(row.node)
        break
      case 'more':
        toggleExpanded(row.containerId)
        break
      case 'suggestion':
        openSuggestedRule(row.suggestion)
        break
    }
  }

  const menuActions = (row: RenderRow | undefined): MenuAction[] => {
    if (row === undefined) return []
    switch (row.kind) {
      case 'folder': return folderMenu(row.node)
      case 'sessionFolder': return sessionFolderMenu(row.node, row.workspace.id)
      case 'workspace': return workspaceMenu(row.node)
      default: return []
    }
  }

  const onTreeKeyDown = (event: React.KeyboardEvent<HTMLElement>): void => {
    const row = activeIndex < 0 ? undefined : rows[activeIndex]
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        moveTo(activeIndex + 1)
        return
      case 'ArrowUp':
        event.preventDefault()
        moveTo(activeIndex <= 0 ? 0 : activeIndex - 1)
        return
      case 'Home':
        event.preventDefault()
        moveTo(0)
        return
      case 'End':
        event.preventDefault()
        moveTo(rows.length - 1)
        return
      case 'ArrowRight':
        if (row === undefined) return
        event.preventDefault()
        if (row.kind === 'more') {
          if (!row.expanded) toggleExpanded(row.containerId)
          else moveTo(activeIndex + 1)
        } else if (collapsed.has(row.key)) toggleCollapse(row.key)
        else moveTo(activeIndex + 1)
        return
      case 'ArrowLeft': {
        if (row === undefined) return
        event.preventDefault()
        if (row.kind === 'more' && row.expanded) {
          toggleExpanded(row.containerId)
          return
        }
        if (row.kind !== 'more' && !collapsed.has(row.key) && rows[activeIndex + 1]?.depth === row.depth + 1) {
          toggleCollapse(row.key)
          return
        }
        for (let index = activeIndex - 1; index >= 0; index -= 1) {
          const candidate = rows[index]
          if (candidate !== undefined && candidate.depth === row.depth - 1) {
            setActiveKey(candidate.key)
            return
          }
        }
        return
      }
      case 'Enter':
      case ' ':
        if (row === undefined) return
        event.preventDefault()
        activateRow(row)
        return
      case 'F10':
        if (!event.shiftKey || row === undefined) return
        event.preventDefault()
        setMenuRow(row.key)
        return
      case 'm':
      case 'M':
        if (row === undefined || event.metaKey || event.ctrlKey || event.altKey) return
        event.preventDefault()
        openMoveFor(row)
        return
      default:
    }
  }

  // ---------------------------------------------------------------------------
  // Move dialog options
  // ---------------------------------------------------------------------------

  const moveOptions = (subject: MoveSubject): MoveOption[] => {
    if (subject.kind === 'folder') {
      const out: MoveOption[] = []
      const walk = (nodes: readonly SidebarNode[], depth: number): void => {
        for (const node of nodes) {
          if (node.kind !== 'folder') continue
          let cursor: string | null = node.id
          let inside = false
          for (let guard = 0; cursor !== null && guard < 1000; guard += 1) {
            if (cursor === subject.id) { inside = true; break }
            cursor = parentOfFolder(document, cursor)
          }
          out.push({ id: node.id, name: node.name, depth, disabled: inside })
          walk(node.children, depth + 1)
        }
      }
      walk(projected.nodes, 0)
      return out
    }
    if (subject.kind === 'session') {
      const out: MoveOption[] = []
      const workspaceId = subject.workspaceId ?? ''
      const walk = (parentId: string | null, depth: number): void => {
        for (const folder of childSessionFolders(document, workspaceId, parentId)) {
          out.push({ id: folder.id, name: folder.name, depth, disabled: false })
          walk(folder.id, depth + 1)
        }
      }
      walk(null, 0)
      return out
    }
    if (subject.kind === 'sessionFolder') {
      const out: MoveOption[] = []
      const workspaceId = subject.workspaceId ?? ''
      const all = document.sessionFolders[workspaceId]?.folders ?? []
      const descendants = new Set<string>()
      const collect = (parentId: string): void => {
        for (const folder of all.filter(candidate => candidate.parentId === parentId)) {
          descendants.add(folder.id)
          collect(folder.id)
        }
      }
      collect(subject.id)
      const walk = (parentId: string | null, depth: number): void => {
        for (const folder of childSessionFolders(document, workspaceId, parentId)) {
          out.push({ id: folder.id, name: folder.name, depth, disabled: folder.id === subject.id || descendants.has(folder.id) })
          walk(folder.id, depth + 1)
        }
      }
      walk(null, 0)
      return out
    }
    const out: MoveOption[] = []
    const walk = (nodes: readonly SidebarNode[], depth: number): void => {
      for (const node of nodes) {
        if (node.kind !== 'folder') continue
        out.push({ id: node.id, name: node.name, depth, disabled: false })
        walk(node.children, depth + 1)
      }
    }
    walk(projected.nodes, 0)
    return out
  }

  const chooseMove = (choice: string | null | 'new'): void => {
    if (dialog?.kind !== 'move') return
    const subject = dialog.subject
    if (choice === 'new') {
      setDialog({ kind: 'newFolder', parentId: null })
      return
    }
    setDialog(null)
    if (subject.kind === 'folder') {
      void api.mutateFolders({ kind: 'move', id: subject.id, parentId: typeof choice === 'string' ? choice : null, index: 0 }).catch(error => api.report(error))
      return
    }
    if (subject.kind === 'workspace') {
      void api.assignWorkspace(subject.id, typeof choice === 'string' ? choice : null).catch(error => api.report(error))
      return
    }
    if (subject.kind === 'session') {
      if (subject.workspaceId !== undefined) {
        void api.mutateSessionFolders(subject.workspaceId, {
          kind: 'assignSession',
          sessionId: subject.id,
          folderId: typeof choice === 'string' ? choice : null,
        }).catch(error => api.report(error))
      }
      return
    }
    if (subject.workspaceId !== undefined) {
      void api.mutateSessionFolders(subject.workspaceId, { kind: 'move', id: subject.id, parentId: typeof choice === 'string' ? choice : null, index: 0 }).catch(error => api.report(error))
    }
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  if (!wide) {
    return (
      <div className="dfo-root">
        <style data-plugin="dsh-folder-organizer">{STYLES}</style>
        <div className="dfo-rail">
          <button
            type="button"
            className="dfo-icon-btn"
            aria-label={t('section.search')}
            onClick={() => {
              expandSidebar()
              window.setTimeout(() => searchInput.current?.focus(), 0)
            }}
          >
            <Icon name="search" size={18} />
          </button>
          <button
            type="button"
            className="dfo-icon-btn"
            aria-label={t('action.newFolder')}
            title={t('action.newFolder')}
            onClick={() => {
              expandSidebar()
              setDialog({ kind: 'newFolder', parentId: null })
            }}
          >
            <Icon name="folder-plus" size={18} />
          </button>
          <button
            type="button"
            className="dfo-icon-btn"
            aria-label={t('action.addWorkspace')}
            title={t('action.addWorkspace')}
            onClick={() => {
              expandSidebar()
              void nav.addWorkspace().catch(error => api.report(error))
            }}
          >
            <Icon name="plus" size={18} />
          </button>
        </div>
      </div>
    )
  }

  const menuRowData = menuRow === null ? undefined : rows.find(row => row.key === menuRow)

  return (
    <div className="dfo-root">
      <style data-plugin="dsh-folder-organizer">{STYLES}</style>

      <div className="dfo-header" data-sidebar-workspace-header="">
        <span className="dfo-label">{view.mode === 'flat' ? t('section.sessions') : t('section.workspaces')}</span>
        <div className="dfo-header-actions">
          <button
            ref={viewAnchor}
            type="button"
            className="dfo-icon-btn"
            aria-label={t('action.viewOptions')}
            title={t('action.viewOptions')}
            aria-haspopup="menu"
            aria-expanded={viewMenu}
            onClick={() => setViewMenu(open => !open)}
          >
            <Icon name="sort" size={14} />
          </button>
          <button type="button" className="dfo-icon-btn" aria-label={t('action.newFolder')} title={t('action.newFolder')} onClick={() => setDialog({ kind: 'newFolder', parentId: null })}>
            <Icon name="folder-plus" size={15} />
          </button>
          <button type="button" className="dfo-icon-btn" aria-label={t('action.addWorkspace')} title={t('action.addWorkspace')} onClick={() => { void nav.addWorkspace().catch(error => api.report(error)) }}>
            <Icon name="plus" size={16} />
          </button>
          <button type="button" className="dfo-icon-btn" aria-label={t('action.backup')} title={t('action.backup')} onClick={() => setDialog({ kind: 'backup' })}>
            <Icon name="settings" size={15} />
          </button>
        </div>
      </div>

      {viewMenu
        ? (
          <Popover anchor={viewAnchor} label={t('action.viewOptions')} onClose={() => setViewMenu(false)}>
            <div className="dfo-popover-title">{t('group.folders')}</div>
            <MenuItem checked={view.mode === 'folders'} onSelect={() => { actions.setMode('folders'); setViewMenu(false) }}>{t('group.folders')}</MenuItem>
            <MenuItem checked={view.mode === 'flat'} onSelect={() => { actions.setMode('flat'); setViewMenu(false) }}>{t('group.flat')}</MenuItem>
            <div className="dfo-menu-sep" role="separator" />
            <MenuItem checked={view.orderBy === 'manual'} onSelect={() => { actions.setOrderBy('manual'); setViewMenu(false) }}>{t('group.manual')}</MenuItem>
            <MenuItem checked={view.orderBy === 'updated'} onSelect={() => { actions.setOrderBy('updated'); setViewMenu(false) }}>{t('group.recent')}</MenuItem>
            <div className="dfo-menu-sep" role="separator" />
            <MenuItem checked={view.archivedFilter === 'default'} onSelect={() => { actions.setArchivedFilter('default'); setViewMenu(false) }}>{t('group.archived.hide')}</MenuItem>
            <MenuItem checked={view.archivedFilter === 'show'} onSelect={() => { actions.setArchivedFilter('show'); setViewMenu(false) }}>{t('group.archived.show')}</MenuItem>
            <MenuItem checked={view.archivedFilter === 'only'} onSelect={() => { actions.setArchivedFilter('only'); setViewMenu(false) }}>{t('group.archived.only')}</MenuItem>
            <div className="dfo-menu-sep" role="separator" />
            <div className="dfo-popover-title">{t('group.sessionLimit')}</div>
            {SESSION_LIST_LIMITS.map(limit => (
              <MenuItem
                key={limit}
                checked={preferredSessionLimit === limit}
                onSelect={() => { actions.setSessionLimit(limit); setViewMenu(false) }}
              >
                {t('sessionLimit.option', { count: limit })}
              </MenuItem>
            ))}
            {projected.flatFallback
              ? null
              : (
                <>
                  <div className="dfo-menu-sep" role="separator" />
                  <MenuItem onSelect={() => { actions.collapseAll(collapsible); setViewMenu(false) }}>{t('action.collapseAll')}</MenuItem>
                  <MenuItem onSelect={() => { actions.expandAll(); setViewMenu(false) }}>{t('action.expandAll')}</MenuItem>
                </>
              )}
          </Popover>
        )
        : null}

      <div className="dfo-search">
        <Icon name="search" size={13} />
        <input
          ref={searchInput}
          className="dfo-input"
          type="search"
          value={view.query}
          placeholder={t('search.placeholder')}
          aria-label={t('section.search')}
          maxLength={500}
          onChange={(event) => actions.setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Escape') actions.setQuery('') }}
        />
        {view.query === ''
          ? null
          : (
            <button type="button" className="dfo-icon-btn" aria-label={t('search.clear')} onClick={() => actions.setQuery('')}>
              <Icon name="close" size={12} />
            </button>
          )}
      </div>

      {ui.phase === 'loading' && ui.state === null ? <div className="dfo-banner">{t('state.loading')}</div> : null}
      {ui.phase === 'error' && ui.state === null
        ? (
          <div className="dfo-banner">
            <span className="dfo-error">{t('state.error')}</span>{' '}
            <button type="button" className="dfo-btn" onClick={() => api.refresh()}>{t('state.retry')}</button>
          </div>
        )
        : null}
      {persisted ? null : <div className="dfo-banner dfo-warn">{t('state.unavailable')}</div>}
      {ui.error !== null && ui.state !== null ? <div className="dfo-banner dfo-error">{ui.error}</div> : null}
      {ui.notice === null ? null : <div className="dfo-banner">{ui.notice}</div>}

      <div
        ref={bindScrollerRef}
        className="dfo-list"
        data-sidebar-list-area=""
        role="tree"
        aria-label={t('tree.label')}
        tabIndex={0}
        aria-activedescendant={activeKey === null ? undefined : `row-${activeKey}`}
        onKeyDown={onTreeKeyDown}
        onFocus={() => { if (activeKey === null && rows[0] !== undefined) setActiveKey(rows[0].key) }}
      >
        {rows.length === 0
          ? (
            <div className="dfo-empty">
              {view.query === '' ? t('empty.noWorkspaces') : null}
              {view.query !== '' && searchHits.length === 0 ? t('empty.noMatches') : null}
              {view.query === '' && workspaceSnapshot.items.length === 0
                ? (
                  <div className="dfo-actions" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
                    <button type="button" className="dfo-btn" onClick={() => { void nav.addWorkspace().catch(error => api.report(error)) }}>
                      {t('action.addWorkspace')}
                    </button>
                  </div>
                )
                : null}
            </div>
          )
          : rows.map(row => renderRow(row))}

        {view.query !== '' && searchHits.length > 0
          ? (
            <div className="dfo-unfiled">
              <div className="dfo-popover-title">{t('search.messages')}</div>
              {searchHits.slice(0, 20).map(hit => (
                <button
                  key={hit.sessionId}
                  type="button"
                  className="dfo-row dfo-row--session"
                  style={{ width: '100%', border: 0, background: 'transparent', textAlign: 'left', font: 'inherit', color: 'inherit' }}
                  onClick={() => nav.openSession(hit.sessionId)}
                >
                  <span className="dfo-twisty-spacer" />
                  <span className="dfo-name" title={hit.snippet}>{hit.snippet}</span>
                </button>
              ))}
            </div>
          )
          : null}
      </div>

      {menuRowData === undefined
        ? null
        : (() => {
          const element = globalThis.document?.getElementById(`row-${menuRowData.key}`) ?? null
          const items = menuActions(menuRowData)
          if (element === null || items.length === 0) return null
          return (
            <Popover anchor={{ current: element }} label={t('row.menu')} onClose={() => setMenuRow(null)}>
              {items.map(action => (
                <MenuItem
                  key={action.id}
                  icon={action.icon}
                  danger={action.danger}
                  disabled={action.disabled}
                  separator={action.separator}
                  onSelect={() => { setMenuRow(null); action.run() }}
                >
                  {action.label}
                </MenuItem>
              ))}
            </Popover>
          )
        })()}

      {dialog === null ? null : renderDialog()}
    </div>
  )

  /** Render one flattened row. */
  function renderRow(row: RenderRow): JSX.Element {
    switch (row.kind) {
      case 'folder':
        return (
          <FolderLikeRow
            key={row.key}
            rowKey={`row-${row.key}`}
            id={row.node.id}
            name={row.node.name}
            depth={row.depth}
            {...(row.node.icon === undefined ? {} : { icon: row.node.icon })}
            {...(row.node.color === undefined ? {} : { color: row.node.color })}
            {...(row.node.autoRule === undefined ? {} : { autoRule: row.node.autoRule })}
            count={row.node.count}
            activity={row.node.activity}
            ctx={rowsContext}
            menu={folderMenu(row.node)}
            styleTarget={{ kind: 'folder', id: row.node.id, ...(row.node.icon === undefined ? {} : { icon: row.node.icon }), ...(row.node.color === undefined ? {} : { color: row.node.color }) }}
            drag={dragProps({ kind: 'folder', id: row.node.id }, { id: row.node.id, kind: 'folder' })}
            toggleable
            bold
            expandLabel={t('badge.folders', { count: row.node.count })}
          />
        )
      case 'bucket':
        return (
          <BucketRow
            key={row.key}
            rowKey={`row-${row.key}`}
            id={row.id}
            label={row.label === '' ? t('ungrouped') : row.id === UNFILED_NODE_ID ? t('unfiled') : row.label}
            count={row.count}
            depth={row.depth}
            ctx={rowsContext}
            drag={dragProps(null, { id: row.id, kind: 'bucket' })}
          />
        )
      case 'suggestion':
        return (
          <SuggestionRow
            key={row.key}
            rowKey={`row-${row.key}`}
            id={row.key}
            depth={row.depth}
            label={t('unfiled.suggestRule', { count: row.suggestion.count, rule: row.suggestion.rule })}
            ctx={rowsContext}
            onSelect={() => openSuggestedRule(row.suggestion)}
          />
        )
      case 'workspace':
        return (
          <WorkspaceRow
            key={row.key}
            rowKey={`row-${row.key}`}
            node={row.node}
            ctx={rowsContext}
            menu={workspaceMenu(row.node)}
            drag={dragProps(
              row.node.id === '' ? null : { kind: 'workspace', workspaceId: row.node.id, folderId: row.parentFolderId },
              { id: row.node.id, kind: 'workspace', parentFolderId: row.parentFolderId },
            )}
          />
        )
      case 'sessionFolder':
        return (
          <FolderLikeRow
            key={row.key}
            rowKey={`row-${row.key}`}
            id={row.node.id}
            name={row.node.name}
            depth={row.depth}
            {...(row.node.icon === undefined ? {} : { icon: row.node.icon })}
            {...(row.node.color === undefined ? {} : { color: row.node.color })}
            count={row.node.count}
            activity={row.node.activity}
            ctx={rowsContext}
            menu={sessionFolderMenu(row.node, row.workspace.id)}
            styleTarget={{ kind: 'sessionFolder', id: row.node.id, workspaceId: row.workspace.id, ...(row.node.icon === undefined ? {} : { icon: row.node.icon }), ...(row.node.color === undefined ? {} : { color: row.node.color }) }}
            drag={dragProps({ kind: 'sessionFolder', workspaceId: row.workspace.id, id: row.node.id }, { id: row.node.id, kind: 'sessionFolder', workspaceId: row.workspace.id })}
            toggleable
            expandLabel={t('badge.folders', { count: row.node.count })}
          />
        )
      case 'session':
        return (
          <SessionRow
            key={row.key}
            rowKey={`row-${row.key}`}
            row={row.node}
            parent={row.workspace}
            depth={row.depth}
            ctx={rowsContext}
            drag={dragProps(
              row.workspace.id === UNGROUPED_NODE_ID ? null : { kind: 'session', workspaceId: row.workspace.id, sessionId: row.node.id },
              { id: row.workspace.id, kind: 'workspace', workspaceId: row.workspace.id },
            )}
          />
        )
      case 'more':
        return (
          <MoreRow
            key={row.key}
            rowKey={`row-${row.key}`}
            rowId={row.key}
            depth={row.depth}
            count={row.count}
            expanded={row.expanded}
            ctx={rowsContext}
            onToggle={() => toggleExpanded(row.containerId)}
          />
        )
    }
  }

  /** Render the open dialog. */
  function renderDialog(): JSX.Element | null {
    if (dialog === null) return null
    switch (dialog.kind) {
      case 'newFolder': {
        const parentName = dialog.parentId === null
          ? undefined
          : document.workspaceFolders.find(folder => folder.id === dialog.parentId)?.name
        return (
          <NameDialog
            title={parentName === undefined ? t('folder.create') : t('folder.createInside', { name: parentName })}
            label={t('folder.namePlaceholder')}
            initial=""
            placeholder={t('folder.namePlaceholder')}
            confirmLabel={t('folder.create')}
            onCancel={() => setDialog(null)}
            onSubmit={(name) => {
              setDialog(null)
              // Creating in the flat layout would be invisible: reveal the tree
              // and open the parent so the new row is where the user expects it.
              actions.setMode('folders')
              if (dialog.parentId !== null) actions.setCollapsed(dialog.parentId, false)
              void api.mutateFolders({ kind: 'create', name, parentId: dialog.parentId }).catch(error => api.report(error))
            }}
          />
        )
      }
      case 'renameFolder':
        return (
          <NameDialog
            title={t('folder.renameTitle')}
            label={t('folder.namePlaceholder')}
            initial={dialog.name}
            placeholder={t('folder.namePlaceholder')}
            confirmLabel={t('dialog.rename')}
            onCancel={() => setDialog(null)}
            onSubmit={(name) => {
              setDialog(null)
              void api.mutateFolders({ kind: 'rename', id: dialog.id, name }).catch(error => api.report(error))
            }}
          />
        )
      case 'deleteFolder':
        return (
          <ConfirmDialog
            title={t('folder.deleteTitle')}
            body={t('folder.deleteBody', { name: dialog.name })}
            confirmLabel={t('dialog.delete')}
            cancelLabel={t('dialog.cancel')}
            danger
            onCancel={() => setDialog(null)}
            onConfirm={() => {
              setDialog(null)
              void api.mutateFolders({ kind: 'delete', id: dialog.id }).catch(error => api.report(error))
            }}
          />
        )
      case 'newSessionFolder':
        return (
          <NameDialog
            title={t('folder.create')}
            label={t('folder.namePlaceholder')}
            initial=""
            placeholder={t('folder.namePlaceholder')}
            confirmLabel={t('folder.create')}
            onCancel={() => setDialog(null)}
            onSubmit={(name) => {
              setDialog(null)
              actions.setCollapsed(dialog.workspaceId, false)
              if (dialog.parentId !== null) actions.setCollapsed(dialog.parentId, false)
              void api.mutateSessionFolders(dialog.workspaceId, { kind: 'create', name, parentId: dialog.parentId }).catch(error => api.report(error))
            }}
          />
        )
      case 'renameSessionFolder':
        return (
          <NameDialog
            title={t('folder.renameTitle')}
            label={t('folder.namePlaceholder')}
            initial={dialog.name}
            placeholder={t('folder.namePlaceholder')}
            confirmLabel={t('dialog.rename')}
            onCancel={() => setDialog(null)}
            onSubmit={(name) => {
              setDialog(null)
              void api.mutateSessionFolders(dialog.workspaceId, { kind: 'rename', id: dialog.id, name }).catch(error => api.report(error))
            }}
          />
        )
      case 'deleteSessionFolder':
        return (
          <ConfirmDialog
            title={t('folder.deleteTitle')}
            body={t('folder.deleteBodySession', { name: dialog.name })}
            confirmLabel={t('dialog.delete')}
            cancelLabel={t('dialog.cancel')}
            danger
            onCancel={() => setDialog(null)}
            onConfirm={() => {
              setDialog(null)
              void api.mutateSessionFolders(dialog.workspaceId, { kind: 'delete', id: dialog.id }).catch(error => api.report(error))
            }}
          />
        )
      case 'renameWorkspace':
        return (
          <NameDialog
            title={t('workspace.renameTitle')}
            label={t('workspace.renameTitle')}
            initial={dialog.title}
            placeholder={dialog.title}
            confirmLabel={t('dialog.rename')}
            onCancel={() => setDialog(null)}
            onSubmit={(title) => {
              setDialog(null)
              void nav.renameWorkspace(dialog.id, title).catch(error => api.report(error))
            }}
          />
        )
      case 'deleteWorkspace':
        return (
          <ConfirmDialog
            title={t('workspace.deleteTitle')}
            body={t('workspace.deleteBody', { name: dialog.title })}
            confirmLabel={t('dialog.delete')}
            cancelLabel={t('dialog.cancel')}
            danger
            onCancel={() => setDialog(null)}
            onConfirm={() => {
              setDialog(null)
              void nav.deleteWorkspace(dialog.id).catch(error => api.report(error))
            }}
          />
        )
      case 'moveWorkspaceHere': {
        const sourceName = document.workspaceFolders.find(folder => folder.id === dialog.sourceFolderId)?.name
        const targetName = document.workspaceFolders.find(folder => folder.id === dialog.targetFolderId)?.name
        return (
          <ConfirmDialog
            title={t('workspace.moveHereTitle')}
            body={t('workspace.moveHereBody', { name: dialog.title, folder: sourceName ?? t('unfiled'), target: targetName ?? t('unfiled') })}
            confirmLabel={t('workspace.moveHere')}
            cancelLabel={t('dialog.cancel')}
            onCancel={() => setDialog(null)}
            onConfirm={() => {
              setDialog(null)
              void fileWorkspace(dialog.workspaceId, dialog.targetFolderId)
            }}
          />
        )
      }
      case 'move':
        return (
          <MoveDialog
            t={t}
            options={moveOptions(dialog.subject)}
            currentId={dialog.subject.currentFolderId}
            onChoose={chooseMove}
            onCancel={() => setDialog(null)}
          />
        )
      case 'settings':
        return (
          <FolderSettingsDialog
            key={dialog.chooseFolder === true ? 'destination' : dialog.folderId}
            t={t}
            folderId={dialog.folderId}
            folderName={dialog.name}
            rule={dialog.rule}
            workspaces={ruleWorkspaces}
            folders={ruleFolders}
            manualWorkspaceIds={manualWorkspaceIds}
            onOpenFolder={openShadowingFolder}
            {...(dialog.chooseFolder === true
              ? { folderChoices, onChooseFolder: chooseSettingsFolder }
              : {})}
            home={ui.state?.home}
            persisted={persisted}
            busy={settingsBusy}
            onCancel={() => setDialog(null)}
            onSaveRule={(rule) => {
              setSettingsBusy(true)
              void api.mutateFolders({ kind: 'setAutoRule', id: dialog.folderId, rule })
                .then(() => setDialog(null))
                .catch(error => api.report(error))
                .finally(() => setSettingsBusy(false))
            }}
          />
        )
      case 'style': {
        const element = globalThis.document?.getElementById(dialog.rowKey) ?? null
        if (element === null) return null
        return (
          <StylePopover
            anchor={{ current: element }}
            target={dialog.target}
            ctx={rowsContext}
            onClose={() => setDialog(null)}
          />
        )
      }
      case 'backup':
        return (
          <BackupDialog
            t={t}
            persisted={persisted}
            busy={settingsBusy}
            onCancel={() => setDialog(null)}
            onExport={exportLayout}
            onImport={importLayout}
          />
        )
      case 'bulk':
        return (
          <BulkArchiveDialog
            t={t}
            cancelLabel={t('dialog.cancel')}
            scope={dialog.subject.name}
            idle={bulk.idle}
            skipped={bulk.skipped}
            busy={bulkBusy}
            progress={bulkProgress}
            onCancel={() => {
              if (bulkBusy) return
              setDialog(null)
              setBulkProgress(null)
            }}
            onConfirm={() => { void runBulk() }}
          />
        )
      default:
        return null
    }
  }
}
