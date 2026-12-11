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

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type {} from '@deepseek-ai/dsh-api-workspace-controller/client'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'

/** The Host message-search face, read structurally. */
interface SearchFace {
  search?(query: string, signal: AbortSignal): Promise<
    | { readonly ok: true; readonly value: { readonly items: readonly { readonly sessionId: unknown; readonly snippet: string }[]; readonly hasMore: boolean } }
    | { readonly ok: false; readonly error: { readonly code: string; readonly message: string } }
  >
}

/**
 * The Host path opener, read structurally.
 *
 * A directory opens in its default application, which is the desktop's file
 * manager. Reading the shape here keeps the remotes package types out of the
 * browser half, exactly as {@link SearchFace} does for search.
 */
interface RemoteFace {
  readonly session?: {
    /** Open one Host path; a directory opens in the desktop's file manager. */
    openWorkspacePath?(request: { readonly path: string }): Promise<
      | { readonly ok: true; readonly value: unknown }
      | { readonly ok: false; readonly error: { readonly code: string; readonly message: string } }
    >
  }
}

/**
 * One directory adoption through the Add workspace flow.
 *
 * The Host create is idempotent by path: picking a directory that is already a
 * workspace resolves that row instead of registering a second one. Callers
 * need that distinction before filing the row into a folder.
 */
export interface AdoptedWorkspace {
  /** Host Workspace id, as a plain string. */
  readonly workspaceId: string
  /** User-visible title, used by notices about an existing workspace. */
  readonly title: string
  /** False when the picked directory was already a registered workspace. */
  readonly created: boolean
}

/** The navigation surface the region calls. */
export interface OrganizerNav {
  /** Select a session. */
  openSession(sessionId: string): void
  /** Connect a workspace and open its session. */
  openWorkspace(workspaceId: string): void
  /** Open (or reuse) a workspace's blank session. */
  startSession(workspaceId?: string): void
  /**
   * Pick a host directory and adopt it as a workspace.
   * @returns The adopted workspace and whether this call created it, or null
   * when the picker was cancelled.
   */
  addWorkspace(): Promise<AdoptedWorkspace | null>
  /** Open a workspace's directory in the Host desktop's file manager. */
  openInFileManager(path: string): Promise<void>
  /** Rename a Host workspace through the controller. */
  renameWorkspace(workspaceId: string, title: string): Promise<void>
  /** Remove a Host workspace registration. */
  deleteWorkspace(workspaceId: string): Promise<void>
  /** Archive one session. */
  archiveSession(sessionId: string): Promise<void>
  /** Unarchive one session. */
  unarchiveSession(sessionId: string): Promise<void>
  /** Search message content; absent when the sessions service is unavailable. */
  search?: (query: string, signal: AbortSignal) => Promise<{ items: { sessionId: string; snippet: string }[]; hasMore: boolean }>
}

/**
 * Build the navigation surface from the live client services.
 * @param ctx - Client plugin context.
 * @returns Navigation callbacks that never throw at call time.
 */
export function createNav(ctx: Context): OrganizerNav {
  // The region carries plain strings; the client services use branded ids. The
  // strings originate from those same services' snapshots, so the cast is a
  // brand boundary, not a validation gap.
  return {
    openSession: (sessionId) => {
      ctx.uiWorkspace.openSession(sessionId as never)
    },
    openWorkspace: (workspaceId) => {
      void ctx.uiWorkspace.openWorkspace(workspaceId as never).catch((error: unknown) => {
        ctx.logger.warn(`folder-organizer: opening a workspace failed: ${String(error)}`)
      })
    },
    startSession: (workspaceId) => {
      ctx.uiWorkspace.startSession(workspaceId as never)
    },
    addWorkspace: async () => {
      const path = await ctx.uiWorkspace.pickDirectory()
      if (path === null) return null
      // The controller resolves an existing row by path and drops the Host's
      // `created` flag, so compare the resolved id against the current list.
      const known = new Set(
        ctx.workspaces.list.getSnapshot().items.map(item => String(item.workspaceId)),
      )
      const workspace = await ctx.workspaces.create({ path })
      const workspaceId = String(workspace.workspaceId)
      return { workspaceId, title: workspace.title, created: !known.has(workspaceId) }
    },
    openInFileManager: async (path) => {
      // Resolving `session` on the `remote` service is a guarded namespace
      // access, not a plain property read: the browser half injects
      // `remote.session` in src/client/index.ts, which that access requires.
      const remote = ctx.get('remote') as unknown as RemoteFace | undefined
      const session = remote?.session
      if (session?.openWorkspacePath === undefined) {
        throw new Error('The Harness cannot open local paths in this profile.')
      }
      const result = await session.openWorkspacePath({ path })
      if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`)
    },
    renameWorkspace: (workspaceId, title) => ctx.workspaces.rename(workspaceId as never, title).then(() => undefined),
    deleteWorkspace: workspaceId => ctx.workspaces.delete(workspaceId as never),
    archiveSession: sessionId => ctx.workspaces.archiveSession(sessionId as never),
    unarchiveSession: sessionId => ctx.workspaces.unarchiveSession(sessionId as never),
    search: async (query, signal) => {
      // `ctx.sessions` is typed as the controller store here; the search face is
      // read structurally so a future store/service split cannot break the build.
      const service = ctx.get('sessions') as unknown as SearchFace | undefined
      if (service?.search === undefined) return { items: [], hasMore: false }
      const result = await service.search(query, signal)
      if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`)
      return {
        items: result.value.items.map(item => ({ sessionId: String(item.sessionId), snippet: item.snippet })),
        hasMore: result.value.hasMore,
      }
    },
  }
}
