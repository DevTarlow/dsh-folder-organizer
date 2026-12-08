/**
 * Pure folder-forest engine: deterministic sibling ordering, orphan and cycle
 * recovery, non-destructive moves, non-destructive deletion, and auto-file rule
 * matching.
 *
 * This module imports nothing. It is shared by the Host half (validation before
 * a durable write), the browser half (rendering) and the raw `node --test`
 * suite, so it must stay dependency-free and side-effect-free.
 *
 * @module dsh-folder-organizer/shared/tree
 */
/** The smallest folder shape the engine needs; extra fields ride along untouched. */
export interface FolderLike {
    readonly id: string;
    readonly parentId: string | null;
    readonly order: number;
}
/** One folder with its resolved children, in display order. */
export type ForestNode<F extends FolderLike> = F & {
    readonly children: ForestNode<F>[];
};
/** A folder carrying an auto-file rule, as `matchAutoRule` consumes it. */
export interface AutoRuleFolder {
    readonly id: string;
    readonly order: number;
    readonly autoRule?: string;
}
/** Result of a rejected tree operation, carrying a stable reason code. */
export interface TreeError {
    readonly error: 'not-found' | 'parent-not-found' | 'self-parent' | 'cycle' | 'invalid-index';
}
/**
 * Narrow a move/delete result to its failure shape.
 * @param value - Result of a tree operation.
 * @returns True when the value carries a stable reason code.
 */
export declare function isTreeError(value: unknown): value is TreeError;
/**
 * Rewrite sibling `order` values to contiguous `0..n-1` per parent bucket.
 *
 * The returned array keeps the caller's entry order; only `order` changes, so a
 * caller can replace its list without re-deriving identity or losing fields.
 * @param folders - Folders to normalize.
 * @returns A new array with corrected orders.
 */
export declare function normalizeOrders<F extends FolderLike>(folders: readonly F[]): F[];
/**
 * Build the display forest.
 *
 * Recovery rules, applied without mutating the input:
 * - duplicate ids: the first occurrence wins, later ones are dropped;
 * - `parentId` naming an absent folder (or itself) becomes a root;
 * - a parent cycle promotes the lowest-id member of the cycle to root;
 * - siblings sort by `(order, id)`, so identical input yields identical output.
 * @param folders - Flat folder list, in any order.
 * @returns Root nodes with resolved children in display order.
 */
export declare function buildForest<F extends FolderLike>(folders: readonly F[]): ForestNode<F>[];
/**
 * Whether `candidate` sits anywhere inside `ancestorId`'s subtree.
 * @param folders - Flat folder list.
 * @param candidate - Id to test.
 * @param ancestorId - Id whose descendants are searched.
 * @returns True when `candidate` is a descendant (never for the id itself).
 */
export declare function isDescendantOf(folders: readonly FolderLike[], candidate: string, ancestorId: string): boolean;
/**
 * Move a folder to a new parent and sibling index.
 *
 * Rejects self-parenting and moving an ancestor into its own descendant; both
 * would make the subtree unreachable. Sibling orders on the source and target
 * buckets are re-normalized to contiguous `0..n-1`.
 * @param folders - Flat folder list.
 * @param sourceId - Folder to move.
 * @param targetParentId - New parent, or null for the root.
 * @param targetIndex - Insertion index among the target's children; clamped.
 * @returns The new list, or a stable `TreeError`.
 */
export declare function moveFolder<F extends FolderLike>(folders: readonly F[], sourceId: string, targetParentId: string | null, targetIndex: number): readonly F[] | TreeError;
/**
 * Delete one folder without deleting anything it groups.
 *
 * Direct child folders are promoted to the deleted folder's parent and take its
 * slot; every member of the deleted folder (and only that folder) becomes
 * unfiled. Sibling orders are re-normalized.
 * @param folders - Flat folder list.
 * @param assignments - Members keyed by id, each naming a folder or null.
 * @param folderId - Folder to delete.
 * @returns The new folders and assignments plus what changed.
 */
export declare function deleteFolder<F extends FolderLike, A extends {
    folderId: string | null;
}>(folders: readonly F[], assignments: Readonly<Record<string, A>>, folderId: string): {
    folders: F[];
    assignments: Record<string, A>;
    promoted: string[];
    unfiled: string[];
    found: boolean;
};
/**
 * Compile one auto-file rule into an absolute-path matcher.
 *
 * Accepted forms:
 * - a path prefix (`/work`, `/work/`, `~/work`): matches the path itself and
 *   anything beneath it, always on a segment boundary;
 * - a trailing `/*` (`~/work/*`): the same prefix rule without requiring a
 *   further segment;
 * - a glob with `*` (one segment) and `**` (any depth), anchored at both ends.
 * @param rule - Rule text from a folder.
 * @param home - Home directory used to expand a leading `~`.
 * @returns A matcher, or undefined when the rule is empty.
 */
export declare function compileAutoRule(rule: string, home?: string): ((path: string) => boolean) | undefined;
/**
 * Pick the folder whose auto-file rule claims a workspace path.
 *
 * The longest matching rule wins (most specific); ties fall back to `(order, id)`
 * so the result is deterministic. Callers must only consult this for workspaces
 * with no explicit assignment.
 * @param workspacePath - Absolute workspace directory.
 * @param folders - Folders that may carry rules.
 * @param home - Home directory used to expand a leading `~`.
 * @returns The winning folder id, or undefined when nothing matches.
 */
export declare function matchAutoRule(workspacePath: string, folders: readonly AutoRuleFolder[], home?: string): string | undefined;
/**
 * Serialize a document deterministically (stable key order, two-space indent,
 * trailing newline) so backups diff cleanly and round-trip byte-for-byte.
 * @param value - Any JSON-compatible value.
 * @returns The serialized text.
 */
export declare function stableStringify(value: unknown): string;
