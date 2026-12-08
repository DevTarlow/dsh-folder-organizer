/**
 * The region's action layer: one facade over the channel and the document
 * store, shared by every row, dialog, and the plugin's slot inject face.
 *
 * Every mutation writes the Host's authoritative document back into the store,
 * so the UI never renders a speculative layout that the Host did not accept.
 *
 * @module dsh-folder-organizer/client/api
 */
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store';
import type { OrganizerFailure } from '../shared/errors.ts';
import type { FolderOp, OrganizerImport, SessionFolderOp } from '../shared/protocol.ts';
import type { OrganizerConnection } from './rpc.ts';
import type { OrganizerUiState } from './stores.ts';
/** The action facade the UI receives. */
export interface OrganizerApi {
    /** Host document and fetch lifecycle. */
    readonly store: SnapshotStore<OrganizerUiState>;
    /** Whether the RPC channel exists in this profile. */
    readonly available: boolean;
    /** Refetch the whole state. */
    refresh(): void;
    /** Apply a workspace-folder mutation. */
    mutateFolders(op: FolderOp): Promise<void>;
    /** Assign a workspace to a folder, or to Unfiled; optional icon/colour overrides. */
    assignWorkspace(workspaceId: string, folderId: string | null, index?: number, style?: {
        readonly icon: string | null;
        readonly color: string | null;
    }): Promise<void>;
    /** Apply a per-workspace session-folder mutation. */
    mutateSessionFolders(workspaceId: string, op: SessionFolderOp): Promise<void>;
    /** Serialize the current layout. */
    exportJson(): Promise<string>;
    /** Replace the layout from a backup, reporting how many rows were pruned. */
    importJson(json: string): Promise<OrganizerImport>;
    /** Show a transient success notice. */
    notify(text: string): void;
    /** Clear the transient notice. */
    clearNotice(): void;
    /** Report a failure in the region without throwing. */
    report(error: unknown): void;
    /** Detach listeners and abort in-flight reads. */
    dispose(): void;
}
/** Narrow a thrown value to the Host's coded failure, when it is one. */
export declare function failureOf(error: unknown): OrganizerFailure | undefined;
/** Options for {@link createOrganizerApi}. */
export interface OrganizerApiOptions {
    /** Reads the current Connection service. */
    readonly connection: () => OrganizerConnection | undefined;
    /** Hook for tests; defaults to `globalThis.window`. */
    readonly window?: Pick<Window, 'addEventListener' | 'removeEventListener' | 'setTimeout' | 'clearTimeout'> | undefined;
}
/**
 * Create the action facade and start the initial fetch.
 * @param options - Connection resolver plus an optional window override.
 * @returns The facade.
 */
export declare function createOrganizerApi(options: OrganizerApiOptions): OrganizerApi;
