/**
 * Host half of `dsh-folder-organizer`.
 *
 * Composition: one service (`ctx.folderOrganizer`) over one storage domain, plus
 * one authenticated Connection RPC channel the browser half drives. Both the
 * domain and the channel are optional services: when either is absent the plugin
 * still activates — the document simply lives in memory and no channel opens —
 * because a missing sidebar region would be far worse than a non-durable one.
 *
 * @module dsh-folder-organizer/host
 */
import type { Context } from '@deepseek-ai/cordis';
import { FolderOrganizerService } from './service.ts';
import type { HostWorkspace } from './service.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        /** The organizer's Host service: document reads and validated mutations. */
        folderOrganizer: FolderOrganizerService;
    }
}
/**
 * Registered workspaces with the main directory of each default environment,
 * or an empty list while the registry is unavailable.
 * @param ctx - Plugin context.
 * @returns Workspace id and main directory pairs.
 */
export declare function listWorkspaces(ctx: Context): HostWorkspace[];
/**
 * Activate the Host half.
 * @param ctx - Plugin context.
 */
export declare function apply(ctx: Context): void;
export { FolderOrganizerService } from './service.ts';
export { folderOrganizerDomain, DOMAIN_NAME } from './domain.ts';
export { ORGANIZER_CHANNEL, ENDPOINTS } from '../shared/protocol.ts';
export type { FolderOp, OrganizerEndpoint, OrganizerExport, OrganizerImport, OrganizerMutation, OrganizerState, SessionFolderOp, } from '../shared/protocol.ts';
export type { AccentColorId, Folder, FolderIconId, OrganizerDocument, SessionFolder, WorkspaceAssignment, WorkspaceSessionFolders, } from '../shared/schema.ts';
export { parseDocument, parseImport, emptyDocument, validateInvariants } from '../shared/schema.ts';
export { buildForest, deleteFolder, matchAutoRule, moveFolder } from '../shared/tree.ts';
/** Re-exported so a consumer can classify a rethrown failure without importing errors.ts. */
export { OrganizerError } from '../shared/errors.ts';
