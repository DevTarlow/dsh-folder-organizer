/**
 * The Host service behind `ctx.folderOrganizer` and the `/folder-organizer`
 * channel.
 *
 * Every mutation is serialized on one chain: read the authoritative document,
 * apply the pure transform, stamp and validate, persist, then echo. A rejected
 * write leaves the previous document in place and rejects the caller with a
 * stable code.
 *
 * @module dsh-folder-organizer/host/service
 */
import type { OrganizerDocument } from '../shared/schema.ts';
import type { AssignWorkspaceRequest, FolderOp, OrganizerExport, OrganizerImport, OrganizerMutation, OrganizerState, SessionFolderOp } from '../shared/protocol.ts';
import type { DomainStore } from './domain.ts';
/** One Host workspace as the organizer needs it. */
export interface HostWorkspace {
    readonly id: string;
    readonly path: string;
}
/** Ambient Host facts the service reads on demand (never cached). */
export interface ServiceEnvironment {
    /** Registered workspaces, or an empty list while the registry is unavailable. */
    readonly directories: () => readonly HostWorkspace[];
}
/** Monotonic id source, injectable for tests. */
export interface IdSource {
    makeId: (prefix: 'fo' | 'sf') => string;
}
/** Default random id source: `fo_`/`sf_` plus 12 hexadecimal characters. */
export declare const randomIds: IdSource;
/** The organizer service. */
export declare class FolderOrganizerService {
    private store;
    private readonly environment;
    private readonly ids;
    private chain;
    private closed;
    /**
     * @param store - Initial store (memory until the domain opens).
     * @param environment - Host facts read on demand.
     * @param ids - Id source; defaults to random ids.
     */
    constructor(store: DomainStore, environment: ServiceEnvironment, ids?: IdSource);
    /** Whether writes reach the storage medium. */
    get persisted(): boolean;
    /** Why the medium is unavailable, when it is. */
    get problem(): string | undefined;
    /**
     * Adopt a durable store, migrating any in-memory edits the operator made
     * before it opened. The previous store is closed.
     * @param next - The durable store.
     */
    attach(next: DomainStore): Promise<void>;
    /** Stop accepting work and release the store. */
    close(): Promise<void>;
    /** Serialize one mutation on the service chain. */
    private enqueue;
    /** Read the current document. */
    read(): OrganizerDocument;
    /** Host-evaluated auto-filing for workspaces with no explicit assignment. */
    private derivedLocations;
    /** Current state plus the Host's auto-filing answer. */
    getState(): OrganizerState;
    /**
     * Apply one workspace-folder mutation.
     * @param op - Validated operation.
     * @returns The authoritative post-write document.
     */
    mutateFolders(op: FolderOp): Promise<OrganizerMutation>;
    /**
     * Assign one workspace to a folder (or explicitly to Unfiled).
     * @param request - Validated payload.
     * @returns The authoritative post-write document.
     */
    assignWorkspace(request: AssignWorkspaceRequest): Promise<OrganizerMutation>;
    /**
     * Apply one per-workspace session-folder mutation.
     * @param workspaceId - Workspace whose session layer changes.
     * @param op - Validated operation.
     * @returns The authoritative post-write document.
     */
    mutateSessionFolders(workspaceId: string, op: SessionFolderOp): Promise<OrganizerMutation>;
    /** Serialize the current document as a backup. */
    exportConfig(): OrganizerExport;
    /**
     * Replace the whole document from a backup.
     *
     * Assignments and session layers naming a workspace the Host no longer knows
     * are dropped when the workspace registry can answer, so a backup from another
     * machine cannot leave dangling rows.
     * @param json - Backup text.
     * @returns The authoritative post-import document.
     */
    importConfig(json: string): Promise<OrganizerImport>;
    /** Reject work after teardown. */
    private assertOpen;
}
export { MemoryStore } from './domain.ts';
