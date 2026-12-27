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

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-storage-domain'
import type {} from '@deepseek-ai/dsh-workspace'
import type {} from '@deepseek-ai/dsh-client-connection'
import type { DomainSpec } from '@deepseek-ai/dsh-storage-domain'
import { OrganizerError, toFailure } from '../shared/errors.ts'
import type { OrganizerFailure } from '../shared/errors.ts'
import {
  ENDPOINTS,
  isEndpoint,
  ORGANIZER_CHANNEL,
  REQUEST_SCHEMAS,
} from '../shared/protocol.ts'
import type {
  AssignWorkspaceRequest,
  MutateFoldersRequest,
  MutateSessionFoldersRequest,
  OrganizerEndpoint,
} from '../shared/protocol.ts'
import { folderOrganizerDomain, MemoryStore, storeFromDomain } from './domain.ts'
import { FolderOrganizerService } from './service.ts'
import type { HostWorkspace } from './service.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** The organizer's Host service: document reads and validated mutations. */
    folderOrganizer: FolderOrganizerService
  }
}

/** One RPC result shape; structurally the Connection channel's contract. */
type RpcResult =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly error: OrganizerFailure }

/** The subset of a Peer this handler reads. */
interface RpcPeer {
  readonly principal: { readonly kind: string }
}

/** A channel handler; structurally `ConnectionRpcHandler`. */
type RpcHandler = (
  endpoint: string,
  payload: unknown,
  signal: AbortSignal,
  peer: RpcPeer,
) => Promise<RpcResult>

/**
 * Registered workspaces with the main directory of each default environment,
 * or an empty list while the registry is unavailable.
 * @param ctx - Plugin context.
 * @returns Workspace id and main directory pairs.
 */
export function listWorkspaces(ctx: Context): HostWorkspace[] {
  const registry = ctx.get('workspaceRegistry')
  if (registry === undefined) return []
  return registry.list().map(workspace => ({
    id: String(workspace.id),
    path: registry.environments.mainDirectory(workspace.defaultEnvironmentId),
  }))
}

/** A coded failure result. */
function fail(error: OrganizerFailure): RpcResult {
  return { ok: false, error }
}

/** Route one validated endpoint. */
async function dispatch(
  service: FolderOrganizerService,
  endpoint: OrganizerEndpoint,
  payload: unknown,
): Promise<unknown> {
  switch (endpoint) {
    case ENDPOINTS.getState:
      return service.getState()
    case ENDPOINTS.mutateFolders:
      return service.mutateFolders((payload as MutateFoldersRequest).op)
    case ENDPOINTS.assignWorkspace:
      return service.assignWorkspace(payload as AssignWorkspaceRequest)
    case ENDPOINTS.mutateSessionFolders: {
      const request = payload as MutateSessionFoldersRequest
      return service.mutateSessionFolders(request.workspaceId, request.op)
    }
    case ENDPOINTS.exportConfig:
      return service.exportConfig()
    case ENDPOINTS.importConfig:
      return service.importConfig((payload as { json: string }).json)
  }
}

/**
 * Build the channel handler: owner-only, validated, and coded.
 * @param service - The organizer service.
 * @returns A handler the Connection channel can register.
 */
function createHandler(service: FolderOrganizerService): RpcHandler {
  return async (endpoint, payload, signal, peer) => {
    if (peer.principal.kind !== 'owner') {
      return fail({ code: 'folder-organizer/forbidden', message: 'Owner access required.', details: {} })
    }
    if (signal.aborted) {
      return fail({ code: 'folder-organizer/bad-request', message: 'request cancelled', details: {} })
    }
    if (!isEndpoint(endpoint)) {
      return fail({ code: 'folder-organizer/bad-request', message: `unknown endpoint "${endpoint}"`, details: { endpoint } })
    }
    const parsed = REQUEST_SCHEMAS[endpoint].safeParse(payload)
    if (!parsed.success) {
      const first = parsed.error.issues[0]
      return fail({
        code: 'folder-organizer/bad-request',
        message: `${first?.path.join('.') ?? 'payload'}: ${first?.message ?? 'invalid value'}`,
        details: { endpoint },
      })
    }
    try {
      return { ok: true, value: await dispatch(service, endpoint, parsed.data) }
    } catch (error) {
      return fail(toFailure(error))
    }
  }
}

/**
 * Activate the Host half.
 * @param ctx - Plugin context.
 */
export function apply(ctx: Context): void {
  const service = new FolderOrganizerService(new MemoryStore(), {
    directories: () => listWorkspaces(ctx),
  })
  ctx.provide('folderOrganizer', service)

  // Upgrade memory to durable storage when the domain facility is available.
  ctx.inject(['storageDomain'], (scope) => {
    void (async () => {
      try {
        const domain = await scope.storageDomain.open(folderOrganizerDomain as unknown as DomainSpec)
        await service.attach(storeFromDomain(domain))
        scope.effect(() => () => domain.close(), 'folder-organizer: storage domain')
      } catch (error: unknown) {
        ctx.logger.warn(
          `folder-organizer: the "${folderOrganizerDomain.name}" domain could not be opened; `
          + `layout changes stay in memory for this run: ${error instanceof Error ? error.message : String(error)}`,
        )
      }
    })()
  })

  // The browser half's only data route. Absent in a headless profile.
  ctx.inject(['connection', 'webServer'], (scope) => {
    scope.effect(
      () => scope.connection.rpc.handle(ORGANIZER_CHANNEL, createHandler(service)),
      `folder-organizer: ${ORGANIZER_CHANNEL} rpc channel`,
    )
  })

  ctx.effect(() => () => service.close(), 'folder-organizer: service')
}

export { FolderOrganizerService } from './service.ts'
export { folderOrganizerDomain, DOMAIN_NAME } from './domain.ts'
export { ORGANIZER_CHANNEL, ENDPOINTS } from '../shared/protocol.ts'
export type {
  FolderOp,
  OrganizerEndpoint,
  OrganizerExport,
  OrganizerImport,
  OrganizerMutation,
  OrganizerState,
  SessionFolderOp,
} from '../shared/protocol.ts'
export type {
  AccentColorId,
  Folder,
  FolderIconId,
  OrganizerDocument,
  SessionFolder,
  WorkspaceAssignment,
  WorkspaceSessionFolders,
} from '../shared/schema.ts'
export { parseDocument, parseImport, emptyDocument, validateInvariants } from '../shared/schema.ts'
export { buildForest, deleteFolder, matchAutoRule, moveFolder } from '../shared/tree.ts'

/** Re-exported so a consumer can classify a rethrown failure without importing errors.ts. */
export { OrganizerError } from '../shared/errors.ts'
