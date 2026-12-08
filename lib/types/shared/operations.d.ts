/**
 * Pure document transforms for every mutation the RPC channel exposes.
 *
 * Keeping them out of the service makes each rule testable without storage,
 * timers, or a Cordis context: the service only validates, bumps the revision,
 * persists, and echoes.
 *
 * @module dsh-folder-organizer/shared/operations
 */
import type { FolderOp, SessionFolderOp } from './protocol.ts';
import type { OrganizerDocument, WorkspaceAssignment } from './schema.ts';
/** Ambient facts a transform may not compute itself. */
export interface OperationContext {
    /** Mint a fresh folder id with the given prefix. */
    readonly makeId: (prefix: 'fo' | 'sf') => string;
}
/**
 * Apply one workspace-folder mutation.
 * @param document - Current document; never mutated.
 * @param op - Validated operation.
 * @param context - Id minting.
 * @returns The next document (revision and timestamp untouched).
 */
export declare function applyFolderOp(document: OrganizerDocument, op: FolderOp, context: OperationContext): OrganizerDocument;
/**
 * Assign a workspace to a folder, or to `null` for an explicit unfiled entry.
 * @param document - Current document.
 * @param workspaceId - Workspace identity.
 * @param folderId - Target folder, or null.
 * @param index - 0-based position among the folder's explicitly placed
 *   workspaces; the target container is renumbered around it. Omitted keeps the
 *   workspace's current order, which is what style-only edits need.
 * @param style - Optional icon and colour override.
 * @param hosts - Host-registry order of workspaces, used only to break duplicate
 *   stored orders the way the region's projection does.
 * @returns The next document.
 */
export declare function applyAssignWorkspace(document: OrganizerDocument, workspaceId: string, folderId: string | null, index: number | undefined, style?: {
    readonly icon: NonNullable<WorkspaceAssignment['icon']> | null;
    readonly color: NonNullable<WorkspaceAssignment['color']> | null;
}, hosts?: readonly string[]): OrganizerDocument;
/**
 * Apply one per-workspace session-folder mutation.
 * @param document - Current document.
 * @param workspaceId - Workspace whose session layer changes.
 * @param op - Validated operation.
 * @param context - Id minting.
 * @returns The next document.
 */
export declare function applySessionFolderOp(document: OrganizerDocument, workspaceId: string, op: SessionFolderOp, context: OperationContext): OrganizerDocument;
