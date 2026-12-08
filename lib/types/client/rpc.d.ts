/**
 * Typed client over the `/folder-organizer` Connection channel.
 *
 * The browser carrier answers with the channel's result envelope; this module
 * unwraps it into values or an {@link OrganizerClientError} carrying the stable
 * code, so the UI can localize a failure without parsing prose.
 *
 * @module dsh-folder-organizer/client/rpc
 */
import type { OrganizerFailure } from '../shared/errors.ts';
import type { AssignWorkspaceRequest, FolderOp, MutateSessionFoldersRequest, OrganizerExport, OrganizerImport, OrganizerMutation, OrganizerState, SessionFolderOp } from '../shared/protocol.ts';
/** One raw result envelope. */
type RawResult = {
    readonly ok: true;
    readonly value: unknown;
} | {
    readonly ok: false;
    readonly error: OrganizerFailure;
};
/** The subset of `ctx.connection` this plugin uses. */
export interface OrganizerConnection {
    readonly rpc: {
        call(channel: string, endpoint: string, payload: unknown, signal?: AbortSignal): Promise<RawResult | unknown>;
    };
}
/** A failure returned by the Host, keeping its stable code. */
export declare class OrganizerClientError extends Error {
    /** Stable wire code. */
    readonly code: string;
    /** Structured context. */
    readonly details: Record<string, unknown>;
    /**
     * @param failure - The Host's failure envelope.
     */
    constructor(failure: OrganizerFailure);
}
/** The channel client. */
export interface OrganizerRpc {
    /** Whether a Connection service was available when the plugin activated. */
    readonly available: boolean;
    /** Read the whole state. */
    getState(signal?: AbortSignal): Promise<OrganizerState>;
    /** Apply a workspace-folder mutation. */
    mutateFolders(op: FolderOp, signal?: AbortSignal): Promise<OrganizerMutation>;
    /** Assign a workspace to a folder, or to Unfiled; optional style overrides. */
    assignWorkspace(request: AssignWorkspaceRequest, signal?: AbortSignal): Promise<OrganizerMutation>;
    /** Apply a per-workspace session-folder mutation. */
    mutateSessionFolders(request: MutateSessionFoldersRequest, signal?: AbortSignal): Promise<OrganizerMutation>;
    /** Serialize a backup. */
    exportConfig(signal?: AbortSignal): Promise<OrganizerExport>;
    /** Replace the document from a backup. */
    importConfig(json: string, signal?: AbortSignal): Promise<OrganizerImport>;
}
/**
 * Create the channel client.
 * @param resolve - Reads the current Connection service, or undefined when absent.
 * @returns A client that rejects with {@link OrganizerClientError} on a coded failure.
 */
export declare function createOrganizerRpc(resolve: () => OrganizerConnection | undefined): OrganizerRpc;
/** Convenience re-export for callers that build a session-folder op. */
export type { FolderOp, SessionFolderOp };
