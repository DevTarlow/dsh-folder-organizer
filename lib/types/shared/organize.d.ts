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
import type { OrganizerDocument } from './schema.ts';
/** One session row as the native derivation produced it (presentation input). */
export interface NativeSessionRow {
    readonly id: string;
    readonly title: string;
    readonly blank: boolean;
    /** True when this row is the Session the main view is showing. */
    readonly current: boolean;
    readonly running: boolean;
    readonly runningSubagentCount: number;
    readonly pendingInteraction?: string;
    readonly completed: boolean;
    readonly failed: boolean;
    readonly pinned: boolean;
    readonly archived: boolean;
    readonly updatedAt: number;
    readonly cwd?: string;
}
/** One workspace section as the native derivation produced it. */
export interface NativeGroupFacts {
    /** Workspace id, or the empty string for the ungrouped bucket. */
    readonly key: string;
    readonly workspaceId?: string;
    readonly path?: string;
    readonly label: string;
    readonly containsCurrent: boolean;
    /** Complete, archive-filtered session rows in native order. */
    readonly sessions: readonly NativeSessionRow[];
}
/** Activity summed over one node's subtree. */
export interface ActivityRollup {
    /** Sessions running, or with a running direct subagent. */
    readonly running: number;
    /** Sessions awaiting a user interaction. */
    readonly pending: number;
    /** Sessions with an unread completion. */
    readonly unread: number;
    /** Every visible session in the subtree. */
    readonly total: number;
}
/** A folder row plus its subtree. */
export interface FolderNode {
    readonly kind: 'folder';
    readonly id: string;
    readonly name: string;
    readonly depth: number;
    readonly icon?: string;
    readonly color?: string;
    readonly autoRule?: string;
    readonly collapsed: boolean;
    /** Member workspaces in the subtree. */
    readonly count: number;
    readonly activity: ActivityRollup;
    readonly children: SidebarNode[];
}
/** A nested per-workspace session folder. */
export interface SessionFolderNode {
    readonly kind: 'sessionFolder';
    readonly id: string;
    readonly name: string;
    readonly depth: number;
    readonly icon?: string;
    readonly color?: string;
    readonly collapsed: boolean;
    readonly count: number;
    readonly activity: ActivityRollup;
    readonly sessions: readonly NativeSessionRow[];
    readonly children: SessionFolderNode[];
}
/** One workspace row: its identity, style, session folders and loose sessions. */
export interface WorkspaceNode {
    readonly kind: 'workspace';
    /** Workspace id, or the empty string for the ungrouped bucket. */
    readonly id: string;
    readonly name: string;
    readonly depth: number;
    readonly icon?: string;
    readonly color?: string;
    readonly group: NativeGroupFacts;
    /** Visible sessions in the subtree. */
    readonly count: number;
    readonly activity: ActivityRollup;
    /** True when a person placed this workspace here; false when an auto-rule did. */
    readonly manual: boolean;
    /** Sessions with no session folder, in native order. */
    readonly sessions: readonly NativeSessionRow[];
    readonly sessionFolders: readonly SessionFolderNode[];
    /** True when this workspace has at least one session folder (windows the loose bucket). */
    readonly hasSessionFolders: boolean;
}
/** The synthetic bucket for workspaces outside every folder. */
export interface UnfiledNode {
    readonly kind: 'unfiled';
    readonly id: string;
    readonly name: string;
    readonly depth: number;
    readonly count: number;
    readonly activity: ActivityRollup;
    readonly children: WorkspaceNode[];
}
/** One rendered row family. */
export type SidebarNode = FolderNode | WorkspaceNode | SessionFolderNode | UnfiledNode;
/** Projection inputs. */
export interface ProjectOptions {
    readonly groups: readonly NativeGroupFacts[];
    readonly document: OrganizerDocument;
    /** Folder and session-folder ids the operator collapsed. */
    readonly collapsed: ReadonlySet<string>;
    /** Case-insensitive local filter over workspace labels and session titles. */
    readonly query?: string;
    /** Home directory used to expand a leading `~` in auto-file rules. */
    readonly home?: string;
    /**
     * The Host's own auto-filing answer keyed by workspace id, when one was read.
     * It wins over local rule evaluation so both faces agree even before a rule's
     * path expansion is known here; an explicit `null` means "not auto-filed".
     */
    readonly autofiled?: Readonly<Record<string, string | null>>;
}
/** Projection output. */
export interface ProjectResult {
    /** Root rows in render order. */
    readonly nodes: readonly SidebarNode[];
    /** True when no folder of any kind exists: render the native flat list with no organizer chrome. */
    readonly flatFallback: boolean;
}
/** The ungrouped bucket's stable row id. */
export declare const UNGROUPED_NODE_ID = "\0ungrouped";
/** The unfiled bucket's stable row id. */
export declare const UNFILED_NODE_ID = "\0unfiled";
/** One current workspace a folder's auto-file rule preview can list. */
export interface RulePreviewWorkspace {
    readonly id: string;
    readonly name: string;
    readonly path: string;
}
/** One stored folder as the rule preview needs it for precedence. */
export interface RulePreviewFolder {
    readonly id: string;
    /** Display name, used when reporting that this folder shadows a previewed rule. */
    readonly name?: string;
    readonly order: number;
    readonly autoRule?: string;
}
/** Precedence inputs for previewing one folder's auto-file rule. */
export interface RulePreviewOptions {
    /** Home directory used to expand a leading `~` in rules. */
    readonly home?: string;
    /** Folder whose rule is being edited; defaults to a synthetic preview folder. */
    readonly folderId?: string;
    /** Every stored folder and its rule, so existing rules compete for paths. */
    readonly folders?: readonly RulePreviewFolder[];
    /** Workspaces with an explicit assignment; auto-rules never claim them. */
    readonly manualWorkspaceIds?: readonly string[];
}
/** One workspace a previewed rule matches but another folder's rule claims instead. */
export interface RulePreviewShadowed {
    readonly workspace: RulePreviewWorkspace;
    /** Folder whose rule wins for the workspace path. */
    readonly folderId: string;
    /** Display name of the winning folder when its folder was supplied. */
    readonly folderName?: string;
    /** Rule text on the winning folder. */
    readonly rule: string;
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
export declare function workspacesMatchingRule(workspaces: readonly RulePreviewWorkspace[], rule: string, options?: RulePreviewOptions): RulePreviewWorkspace[];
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
export declare function workspacesShadowedByRule(workspaces: readonly RulePreviewWorkspace[], rule: string, options?: RulePreviewOptions): RulePreviewShadowed[];
/** An auto-file rule inferred from unfiled workspaces sharing a parent directory. */
export interface AutoRuleSuggestion {
    /** Suggested rule text, such as `~/work/*`. */
    readonly rule: string;
    /** Last path segment of the shared parent, used to seed a folder name. */
    readonly name: string;
    /** Number of supplied workspaces the rule covers. */
    readonly count: number;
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
export declare function suggestAutoRule(workspaces: readonly RulePreviewWorkspace[], home?: string): AutoRuleSuggestion | undefined;
/** The quiet-row caps the view menu offers, smallest to largest. */
export declare const SESSION_LIST_LIMITS: readonly [3, 5, 8, 10];
/** One quiet-row cap the view menu can select. */
export type SessionListLimit = (typeof SESSION_LIST_LIMITS)[number];
/**
 * The default number of quiet Session rows one list shows before the region
 * folds the rest behind a "Show N more" row. The cap is per list (a workspace's
 * loose Sessions, one session folder's own Sessions, the ungrouped bucket), not
 * per workspace subtree: sessions a person filed into a folder stay visible in
 * that folder.
 */
export declare const SESSION_LIST_LIMIT: SessionListLimit;
/** A Session list split into the rows to render and how many the cap hides. */
export interface CappedSessionList {
    /** Rows to render now, in native order. */
    readonly visible: readonly NativeSessionRow[];
    /** Rows the cap hides behind the expander. */
    readonly hidden: number;
}
/**
 * Whether a row is never hidden by the cap: where you are, a pin, or a row
 * asking for you. Quiet (past) rows are the ones the cap trims.
 * @param row - One derived session row.
 * @returns True when the row must stay visible.
 */
export declare function isAlwaysVisibleSession(row: NativeSessionRow): boolean;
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
export declare function capSessionList(sessions: readonly NativeSessionRow[], limit?: number): CappedSessionList;
/**
 * Pick a usable cap from untrusted persisted state.
 *
 * A view store written before the setting existed has no `sessionLimit`, and a
 * hand-edited value may name a cap the menu does not offer; both fall back to
 * the default.
 * @param value - Stored cap, if any.
 * @returns One of {@link SESSION_LIST_LIMITS}.
 */
export declare function resolveSessionListLimit(value: unknown): SessionListLimit;
/** A Session list after the fold decision: rows to render and expander state. */
export interface FoldedSessionList extends CappedSessionList {
    /** Whether the list needs the "Show N more" / "Show fewer" row. */
    readonly expander: boolean;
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
export declare function foldSessionList(sessions: readonly NativeSessionRow[], limit: number, expanded: boolean): FoldedSessionList;
/** The collapse and opened-session-list sets a bulk view action rewrites. */
export interface CollapseView {
    /** Ids of collapsed folders, session folders, workspaces and buckets. */
    collapsed: string[];
    /** Ids of session lists the operator opened past the cap. */
    expanded: string[];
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
export declare function collapseView(view: CollapseView, ids: readonly string[]): CollapseView;
/**
 * Reopen every container without touching the opened session lists.
 * @param view - Current collapse and opened-list sets.
 * @returns The next sets, with `collapsed` empty and `expanded` preserved.
 */
export declare function expandView(view: CollapseView): CollapseView;
/** Roll one session list up. */
export declare function rollUpSessions(sessions: readonly NativeSessionRow[]): ActivityRollup;
/** Mark ids present anywhere in a forest, for collapse defaults and tests. */
export declare function collectFolderIds(nodes: readonly SidebarNode[], into?: Set<string>): Set<string>;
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
export declare function workspaceInsertIndex(options: {
    /** Projected sidebar forest the region is rendering. */
    readonly nodes: readonly SidebarNode[];
    /** Explicit workspace placements from the document. */
    readonly assignments: OrganizerDocument['workspaceAssignments'];
    /** Folder the target row sits in. */
    readonly folderId: string;
    /** Workspace being dragged. */
    readonly sourceId: string;
    /** Workspace row the pointer is over. */
    readonly targetId: string;
    /** Which edge of the target row the pointer is on. */
    readonly edge: 'before' | 'after';
}): number | null;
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
export declare function workspaceEndIndex(assignments: OrganizerDocument['workspaceAssignments'], folderId: string, excluding: string): number;
/**
 * Build the sidebar tree.
 * @param options - Native facts, document, collapse set, filter, home.
 * @returns Root rows plus whether the zero-folder fallback applies.
 */
export declare function project(options: ProjectOptions): ProjectResult;
