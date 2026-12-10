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
import type { EngineStoreHandle, SnapshotStore } from '@deepseek-ai/dsh-client-store';
import type { ArchivedFilter } from './native/tree.ts';
import type { SessionListLimit } from '../shared/organize.ts';
import type { OrganizerState } from '../shared/protocol.ts';
/** Lifecycle of the document fetch. */
export type OrganizerPhase = 'loading' | 'ready' | 'error';
/** Everything the region needs to render from Host state. */
export interface OrganizerUiState {
    readonly phase: OrganizerPhase;
    /** Last authoritative state, kept across a failed refresh. */
    readonly state: OrganizerState | null;
    /** Localized-able failure text; never a raw stack. */
    readonly error: string | null;
    /** Transient success text (an import, a bulk archive). */
    readonly notice: string | null;
}
/**
 * Create the organizer state store.
 * @returns A snapshot store starting in `loading`.
 */
export declare function createOrganizerStore(): SnapshotStore<OrganizerUiState>;
/** Session-list grouping mode. */
export type ViewMode = 'folders' | 'flat';
/** Session order: saved manual positions or current recency. */
export type ViewOrderBy = 'manual' | 'updated';
/** Persisted viewing state. */
export interface ViewState {
    mode: ViewMode;
    orderBy: ViewOrderBy;
    archivedFilter: ArchivedFilter;
    /** Ids of collapsed folders, session folders, workspaces and buckets. */
    collapsed: string[];
    /**
     * Session lists the operator opened past the cap, keyed `workspace:<id>` or
     * `sessionFolder:<id>`.
     */
    expanded: string[];
    /** Quiet Session rows each list shows before its "Show N more" row. */
    sessionLimit: SessionListLimit;
    /** The local metadata filter (never persisted across reloads deliberately). */
    query: string;
}
/** Declared action shape giving the exported factory a stable return type. */
type ViewActions = {
    setMode: (draft: ViewState, mode: ViewMode) => void;
    setOrderBy: (draft: ViewState, orderBy: ViewOrderBy) => void;
    setArchivedFilter: (draft: ViewState, filter: ArchivedFilter) => void;
    toggleCollapsed: (draft: ViewState, id: string) => void;
    setCollapsed: (draft: ViewState, id: string, collapsed: boolean) => void;
    collapseAll: (draft: ViewState, ids: readonly string[]) => void;
    expandAll: (draft: ViewState) => void;
    toggleExpanded: (draft: ViewState, id: string) => void;
    setSessionLimit: (draft: ViewState, limit: SessionListLimit) => void;
    setQuery: (draft: ViewState, query: string) => void;
};
/**
 * Create the persisted viewing store.
 *
 * Export the factory, never a module-level handle: a handle captured at module
 * scope pins one store identity across plugin reloads.
 * @returns The store handle.
 */
export declare function createViewStore(): EngineStoreHandle<ViewState, ViewActions>;
/** The exported handle type, used by the registration's `store` option. */
export type ViewStoreHandle = ReturnType<typeof createViewStore>;
export {};
