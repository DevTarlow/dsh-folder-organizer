/**
 * Client state: one non-persisted store for the Host document, and one persisted
 * store for viewing preferences and collapse state.
 *
 * The Host is the single source of truth for organizer data; nothing about the
 * document is written to `localStorage`. Only ephemeral viewing state — mode,
 * ordering, archive filter, collapse set, opened session lists, session-list
 * length, and the search query — lives here, and collapse state is exactly the
 * "fallback" the design permits.
 *
 * @module dsh-folder-organizer/client/stores
 */

import { createSnapshotStore, defineStore } from '@deepseek-ai/dsh-client-store'
import type { EngineStoreHandle, SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { ArchivedFilter } from './native/tree.ts'
import { SESSION_LIST_LIMIT } from '../shared/organize.ts'
import type { SessionListLimit } from '../shared/organize.ts'
import type { OrganizerState } from '../shared/protocol.ts'

/** Lifecycle of the document fetch. */
export type OrganizerPhase = 'loading' | 'ready' | 'error'

/** Everything the region needs to render from Host state. */
export interface OrganizerUiState {
  readonly phase: OrganizerPhase
  /** Last authoritative state, kept across a failed refresh. */
  readonly state: OrganizerState | null
  /** Localized-able failure text; never a raw stack. */
  readonly error: string | null
  /** Transient success text (an import, a bulk archive). */
  readonly notice: string | null
}

/**
 * Create the organizer state store.
 * @returns A snapshot store starting in `loading`.
 */
export function createOrganizerStore(): SnapshotStore<OrganizerUiState> {
  return createSnapshotStore<OrganizerUiState>(
    { phase: 'loading', state: null, error: null, notice: null },
    { flush: 'sync' },
  )
}

/** Session-list grouping mode. */
export type ViewMode = 'folders' | 'flat'
/** Session order: saved manual positions or current recency. */
export type ViewOrderBy = 'manual' | 'updated'

/** Persisted viewing state. */
export interface ViewState {
  mode: ViewMode
  orderBy: ViewOrderBy
  archivedFilter: ArchivedFilter
  /** Ids of collapsed folders, session folders, workspaces and buckets. */
  collapsed: string[]
  /**
   * Session lists the operator opened past the cap, keyed `workspace:<id>` or
   * `sessionFolder:<id>`.
   */
  expanded: string[]
  /** Quiet Session rows each list shows before its "Show N more" row. */
  sessionLimit: SessionListLimit
  /** The local metadata filter (never persisted across reloads deliberately). */
  query: string
}

/** Declared action shape giving the exported factory a stable return type. */
type ViewActions = {
  setMode: (draft: ViewState, mode: ViewMode) => void
  setOrderBy: (draft: ViewState, orderBy: ViewOrderBy) => void
  setArchivedFilter: (draft: ViewState, filter: ArchivedFilter) => void
  toggleCollapsed: (draft: ViewState, id: string) => void
  setCollapsed: (draft: ViewState, id: string, collapsed: boolean) => void
  collapseAll: (draft: ViewState, ids: readonly string[]) => void
  expandAll: (draft: ViewState) => void
  toggleExpanded: (draft: ViewState, id: string) => void
  setSessionLimit: (draft: ViewState, limit: SessionListLimit) => void
  setQuery: (draft: ViewState, query: string) => void
}

/**
 * Create the persisted viewing store.
 *
 * Export the factory, never a module-level handle: a handle captured at module
 * scope pins one store identity across plugin reloads.
 * @returns The store handle.
 */
export function createViewStore(): EngineStoreHandle<ViewState, ViewActions> {
  return defineStore({
    init: (): ViewState => ({
      mode: 'folders',
      orderBy: 'updated',
      archivedFilter: 'default',
      collapsed: [],
      expanded: [],
      sessionLimit: SESSION_LIST_LIMIT,
      query: '',
    }),
    persist: 'dsh.folder-organizer.view.v1',
    actions: {
      setMode: (draft, mode) => { draft.mode = mode },
      setOrderBy: (draft, orderBy) => { draft.orderBy = orderBy },
      setArchivedFilter: (draft, filter) => { draft.archivedFilter = filter },
      setCollapsed: (draft, id, collapsed) => {
        const present = draft.collapsed.includes(id)
        if (collapsed && !present) draft.collapsed.push(id)
        if (!collapsed && present) draft.collapsed = draft.collapsed.filter(entry => entry !== id)
      },
      toggleCollapsed: (draft, id) => {
        draft.collapsed = draft.collapsed.includes(id)
          ? draft.collapsed.filter(entry => entry !== id)
          : [...draft.collapsed, id]
      },
      collapseAll: (draft, ids) => {
        draft.collapsed = [...new Set([...draft.collapsed, ...ids])]
        // Collapse all folds opened Session lists too; Expand all only reopens
        // containers, so a list stays folded until the operator opens it again.
        draft.expanded = []
      },
      expandAll: (draft) => { draft.collapsed = [] },
      // Persistence replaces the whole state, so a stored document from before
      // this field existed loads with no array at runtime despite the type.
      toggleExpanded: (draft, id) => {
        const current = Array.isArray(draft.expanded) ? draft.expanded : []
        draft.expanded = current.includes(id)
          ? current.filter(entry => entry !== id)
          : [...current, id]
      },
      setSessionLimit: (draft, limit) => { draft.sessionLimit = limit },
      setQuery: (draft, query) => { draft.query = query },
    },
  })
}

/** The exported handle type, used by the registration's `store` option. */
export type ViewStoreHandle = ReturnType<typeof createViewStore>
