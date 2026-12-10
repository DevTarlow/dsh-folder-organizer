/**
 * Navigation the region borrows from the still-mounted ui-workspace plugin.
 *
 * Shadowing `sidebar.workspaces` removes the shipped browser component, not the
 * plugin: `ctx.uiWorkspace`, `ctx.workspaces`, and `ctx.sessions` stay live, so
 * opening sessions, creating workspaces, and archiving all keep native semantics
 * (including the shipped notices and dialogs).
 *
 * @module dsh-folder-organizer/client/nav
 */
import type { Context } from '@deepseek-ai/cordis';
/** The navigation surface the region calls. */
export interface OrganizerNav {
    /** Select a session. */
    openSession(sessionId: string): void;
    /** Connect a workspace and open its session. */
    openWorkspace(workspaceId: string): void;
    /** Open (or reuse) a workspace's blank session. */
    startSession(workspaceId?: string): void;
    /**
     * Pick a host directory and adopt it as a workspace.
     * @returns The created or idempotently resolved workspace id, or null when
     * the picker was cancelled.
     */
    addWorkspace(): Promise<string | null>;
    /** Open a workspace's directory in the Host desktop's file manager. */
    openInFileManager(path: string): Promise<void>;
    /** Rename a Host workspace through the controller. */
    renameWorkspace(workspaceId: string, title: string): Promise<void>;
    /** Remove a Host workspace registration. */
    deleteWorkspace(workspaceId: string): Promise<void>;
    /** Archive one session. */
    archiveSession(sessionId: string): Promise<void>;
    /** Unarchive one session. */
    unarchiveSession(sessionId: string): Promise<void>;
    /** Search message content; absent when the sessions service is unavailable. */
    search?: (query: string, signal: AbortSignal) => Promise<{
        items: {
            sessionId: string;
            snippet: string;
        }[];
        hasMore: boolean;
    }>;
}
/**
 * Build the navigation surface from the live client services.
 * @param ctx - Client plugin context.
 * @returns Navigation callbacks that never throw at call time.
 */
export declare function createNav(ctx: Context): OrganizerNav;
