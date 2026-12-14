/**
 * The region's action layer: one facade over the channel and the document
 * store, shared by every row, dialog, and the plugin's slot inject face.
 *
 * Every mutation writes the Host's authoritative document back into the store,
 * so the UI never renders a speculative layout that the Host did not accept.
 *
 * @module dsh-folder-organizer/client/api
 */

import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { OrganizerFailure } from '../shared/errors.ts'
import type {
  AssignWorkspaceRequest,
  FolderOp,
  OrganizerImport,
  OrganizerMutation,
  SessionFolderOp,
} from '../shared/protocol.ts'
import type { OrganizerDocument } from '../shared/schema.ts'
import { OrganizerClientError, createOrganizerRpc } from './rpc.ts'
import type { OrganizerConnection, OrganizerRpc } from './rpc.ts'
import { createOrganizerStore } from './stores.ts'
import type { OrganizerUiState } from './stores.ts'

/** How long a success notice stays before the UI may clear it. */
const NOTICE_MS = 4000

/** The action facade the UI receives. */
export interface OrganizerApi {
  /** Host document and fetch lifecycle. */
  readonly store: SnapshotStore<OrganizerUiState>
  /** Whether the RPC channel exists in this profile. */
  readonly available: boolean
  /** Refetch the whole state. */
  refresh(): void
  /** Apply a workspace-folder mutation. */
  mutateFolders(op: FolderOp): Promise<void>
  /** Assign a workspace to a folder, or to Unfiled; optional icon/colour overrides. */
  assignWorkspace(
    workspaceId: string,
    folderId: string | null,
    index?: number,
    style?: { readonly icon: string | null; readonly color: string | null },
  ): Promise<void>
  /** Apply a per-workspace session-folder mutation. */
  mutateSessionFolders(workspaceId: string, op: SessionFolderOp): Promise<void>
  /** Serialize the current layout. */
  exportJson(): Promise<string>
  /** Replace the layout from a backup, reporting how many rows were pruned. */
  importJson(json: string): Promise<OrganizerImport>
  /** Show a transient success notice. */
  notify(text: string): void
  /** Clear the transient notice. */
  clearNotice(): void
  /** Report a failure in the region without throwing. */
  report(error: unknown): void
  /** Detach listeners and abort in-flight reads. */
  dispose(): void
}

/** Human-readable text for any failure. */
function textOf(error: unknown): string {
  if (error instanceof OrganizerClientError) return `${error.code}: ${error.message}`
  if (error instanceof Error) return error.message
  return String(error)
}

/** Narrow a thrown value to the Host's coded failure, when it is one. */
export function failureOf(error: unknown): OrganizerFailure | undefined {
  return error instanceof OrganizerClientError
    ? { code: error.code as OrganizerFailure['code'], message: error.message, details: error.details }
    : undefined
}

/** Options for {@link createOrganizerApi}. */
export interface OrganizerApiOptions {
  /** Reads the current Connection service. */
  readonly connection: () => OrganizerConnection | undefined
  /** Hook for tests; defaults to `globalThis.window`. */
  readonly window?: Pick<Window, 'addEventListener' | 'removeEventListener' | 'setTimeout' | 'clearTimeout'> | undefined
}

/**
 * Create the action facade and start the initial fetch.
 * @param options - Connection resolver plus an optional window override.
 * @returns The facade.
 */
export function createOrganizerApi(options: OrganizerApiOptions): OrganizerApi {
  const store = createOrganizerStore()
  const rpc: OrganizerRpc = createOrganizerRpc(options.connection)
  const win = options.window ?? (typeof window === 'undefined' ? undefined : window)
  let disposed = false
  let inflight: AbortController | undefined
  let noticeTimer: number | undefined

  const patch = (next: Partial<OrganizerUiState>): void => {
    store.set({ ...store.getSnapshot(), ...next })
  }

  const clearNotice = (): void => {
    if (noticeTimer !== undefined) {
      win?.clearTimeout(noticeTimer)
      noticeTimer = undefined
    }
    if (store.getSnapshot().notice !== null) patch({ notice: null })
  }

  const notify = (text: string): void => {
    clearNotice()
    patch({ notice: text })
    noticeTimer = win?.setTimeout(() => {
      noticeTimer = undefined
      if (!disposed) patch({ notice: null })
    }, NOTICE_MS)
  }

  const report = (error: unknown): void => {
    patch({ error: textOf(error) })
  }

  const refresh = (): void => {
    if (disposed) return
    inflight?.abort()
    const controller = new AbortController()
    inflight = controller
    const first = store.getSnapshot().state === null
    if (first) patch({ phase: 'loading', error: null })
    void rpc.getState(controller.signal).then(
      (state) => {
        if (disposed || controller.signal.aborted) return
        patch({ phase: 'ready', state, error: null })
      },
      (error: unknown) => {
        if (disposed || controller.signal.aborted) return
        patch({ phase: 'error', error: textOf(error) })
      },
    )
  }

  const adopt = (document: OrganizerDocument): void => {
    const current = store.getSnapshot().state
    patch({
      phase: 'ready',
      error: null,
      state: {
        document,
        persisted: current?.persisted ?? true,
        revision: document.revision,
        derived: current?.derived ?? {},
        home: current?.home ?? '',
      },
    })
  }

  const apply = async (operation: () => Promise<OrganizerMutation>): Promise<void> => {
    clearNotice()
    try {
      const result = await operation()
      if (!disposed) {
        adopt(result.document)
        // The mutation echo carries the layout but not the re-derived auto-filing,
        // so ask the Host once more; the document it returns is identical.
        refresh()
      }
    } catch (error: unknown) {
      if (!disposed) report(error)
      throw error
    }
  }

  const api: OrganizerApi = {
    store,
    available: rpc.available,
    refresh,
    mutateFolders: op => apply(() => rpc.mutateFolders(op)),
    assignWorkspace: (workspaceId, folderId, index, style) => apply(() => rpc.assignWorkspace({
      workspaceId,
      folderId,
      ...(index === undefined ? {} : { index }),
      ...(style === undefined ? {} : { icon: style.icon as AssignWorkspaceRequest['icon'], color: style.color as AssignWorkspaceRequest['color'] }),
    } satisfies AssignWorkspaceRequest)),
    mutateSessionFolders: (workspaceId, op) => apply(() => rpc.mutateSessionFolders({ workspaceId, op })),
    async exportJson() {
      const result = await rpc.exportConfig()
      return result.json
    },
    async importJson(json) {
      clearNotice()
      const result = await rpc.importConfig(json)
      if (!disposed) {
        adopt(result.document)
        refresh()
      }
      return result
    },
    notify,
    clearNotice,
    report,
    dispose() {
      disposed = true
      inflight?.abort()
      if (noticeTimer !== undefined) win?.clearTimeout(noticeTimer)
    },
  }

  // Keep a second window's edits visible: the channel has no server push.
  const onWake = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    refresh()
  }
  win?.addEventListener('focus', onWake)
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onWake)
  const originalDispose = api.dispose
  api.dispose = () => {
    win?.removeEventListener('focus', onWake)
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onWake)
    originalDispose()
  }

  refresh()
  return api
}
