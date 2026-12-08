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
import type { NativeGroupFacts, NativeSessionRow } from '../../shared/organize.ts';
/** Session identity (upstream: `SessionId`). */
export type SessionId = string;
/** Workspace identity (upstream: `WorkspaceId`). */
export type WorkspaceId = string;
/** One list row, structurally the shipped `SessionSummary`. */
export interface SessionSummaryLike {
    readonly id: SessionId;
    readonly title?: string;
    readonly displayTitle?: string;
    readonly cwd?: string;
    readonly parentId?: SessionId;
    readonly origin?: string;
    readonly blank: boolean;
    readonly running: boolean;
    readonly updatedAt: number;
    readonly retainedBy?: {
        readonly mainView?: number;
    };
    readonly projectionValues?: Readonly<Record<string, unknown>>;
}
/** The sessions list snapshot, structurally the shipped `SessionListState`. */
export interface SessionListStateLike {
    readonly ids: readonly SessionId[];
    readonly byId: Readonly<Record<SessionId, SessionSummaryLike>>;
    readonly projectionsBySession?: Readonly<Record<SessionId, {
        readonly values?: Readonly<Record<string, unknown>>;
    }>>;
}
/** One workspace row, structurally the shipped `WorkspaceView`. */
export interface WorkspaceViewLike {
    readonly workspaceId: WorkspaceId;
    readonly path: string;
    readonly title: string;
    readonly sessionIds: readonly SessionId[];
    readonly createdAt: string;
}
/** One Session status entry, structurally the shipped `SessionStatus`. */
export interface SessionStatusLike {
    readonly running?: boolean;
    readonly pendingInteraction?: {
        readonly kind?: string;
    };
    readonly completionUnread?: boolean;
    readonly completionFailed?: boolean;
}
/** The status table keyed by Session id. */
export type SessionStatusesLike = ReadonlyMap<SessionId, SessionStatusLike>;
/** Archived-row visibility choice (upstream `ArchivedFilter`). */
export type ArchivedFilter = 'default' | 'show' | 'only';
/** Registry-global row state every derivation consumes. */
export interface SessionRowState {
    /** Pinned ids; pinned rows lead their section. */
    readonly pinnedSessionIds: readonly SessionId[];
    /** Registry-global archive set. */
    readonly archivedSessionIds: readonly SessionId[];
    /** Archived-row visibility. */
    readonly archivedFilter: ArchivedFilter;
}
/** Key for Sessions outside every Workspace. */
export declare const UNGROUPED_KEY = "";
/** Final path segment (upstream `workspaceTitleOf`). */
export declare function workspaceTitleOf(path: string): string;
/** The directory one Session works in (upstream `selectSessionDirectory`). */
export declare function selectSessionDirectory(state: SessionListStateLike, sessionId: SessionId): string | undefined;
/** Project a workspace's label, falling back to the directory basename. */
export declare function workspaceLabel(workspace: WorkspaceViewLike): string;
/** Known members newest first, with identity as the deterministic tie-break. */
export declare function orderByRecency(sessionIds: readonly SessionId[], summaries: SessionListStateLike['byId']): SessionId[];
/**
 * Reconcile a saved manual order with current membership: saved rows keep their
 * relative order, then pinned new rows, then the rest by recency, then archives.
 */
export declare function reconcileManualOrder(memberIds: readonly SessionId[], savedOrder: readonly string[] | undefined, summaries: SessionListStateLike['byId'], rowState?: Pick<SessionRowState, 'pinnedSessionIds' | 'archivedSessionIds'>): SessionId[];
/** Keep the selected provisional New Session ahead of either base order. */
export declare function pinCurrentBlank(order: readonly SessionId[], currentBlank: SessionId | undefined): SessionId[];
/**
 * Resolve the row representing the main view's Session (upstream semantics):
 * the Session retained by `mainView`, walking up out of a subagent or side
 * origin so the browser never highlights a hidden child.
 */
export declare function currentRowSessionId(list: SessionListStateLike): SessionId | undefined;
/** Ordering rule for the hierarchy-free flat list. */
export type SessionOrderBy = 'manual' | 'updated';
/** Saved manual order per workspace, plus the flat account (upstream `FLAT_SESSION_ORDER_KEY`). */
export interface SessionOrders {
    readonly byAccount: Readonly<Record<string, readonly SessionId[]>>;
}
/** Browser-local order account for the flat list. */
export declare const FLAT_SESSION_ORDER_KEY = "__flat_session_order__";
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
export declare function deriveGroups(list: SessionListStateLike, workspaces: readonly WorkspaceViewLike[], rowState: SessionRowState, statuses: SessionStatusesLike, orderBy?: SessionOrderBy, orders?: SessionOrders): NativeGroupFacts[];
/** Every visible Session id, including the current blank, in list order. */
export declare function visibleSessionIds(list: SessionListStateLike, rowState: SessionRowState): SessionId[];
/**
 * Members of the flat list in the selected order, pinned rows leading.
 * @param list - Sessions list snapshot.
 * @param rowState - Pin/archive state.
 * @param statuses - Unified status table.
 * @param orderBy - Manual or recency ordering.
 * @param orders - Saved manual orders.
 * @returns Ordered rows for the flat view.
 */
export declare function deriveFlat(list: SessionListStateLike, rowState: SessionRowState, statuses: SessionStatusesLike, orderBy: SessionOrderBy, orders: SessionOrders): NativeSessionRow[];
