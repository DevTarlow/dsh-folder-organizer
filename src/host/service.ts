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

import { homedir } from 'node:os'
import { OrganizerError } from '../shared/errors.ts'
import { applyAssignWorkspace, applyFolderOp, applySessionFolderOp } from '../shared/operations.ts'
import type { OperationContext } from '../shared/operations.ts'
import { parseImport, validateInvariants } from '../shared/schema.ts'
import type { OrganizerDocument } from '../shared/schema.ts'
import { matchAutoRule, stableStringify } from '../shared/tree.ts'
import type { AssignWorkspaceRequest, FolderOp, OrganizerExport, OrganizerImport, OrganizerMutation, OrganizerState, SessionFolderOp } from '../shared/protocol.ts'
import type { DomainStore } from './domain.ts'

/** One Host workspace as the organizer needs it. */
export interface HostWorkspace {
  readonly id: string
  readonly path: string
}

/** Ambient Host facts the service reads on demand (never cached). */
export interface ServiceEnvironment {
  /** Registered workspaces, or an empty list while the registry is unavailable. */
  readonly directories: () => readonly HostWorkspace[]
}

/** Monotonic id source, injectable for tests. */
export interface IdSource {
  makeId: (prefix: 'fo' | 'sf') => string
}

/** Default random id source: `fo_`/`sf_` plus 12 hexadecimal characters. */
export const randomIds: IdSource = {
  makeId: (prefix) => {
    const bytes = new Uint8Array(6)
    crypto.getRandomValues(bytes)
    return `${prefix}_${Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')}`
  },
}

/** Stamp a document with a new revision and timestamp, then validate it. */
function stamp(document: OrganizerDocument): OrganizerDocument {
  const next: OrganizerDocument = {
    ...document,
    revision: document.revision + 1,
    updatedAt: new Date().toISOString(),
  }
  const violation = validateInvariants(next)
  if (violation !== undefined) {
    throw new OrganizerError('folder-organizer/invariant', violation)
  }
  return next
}

/** The organizer service. */
export class FolderOrganizerService {
  private store: DomainStore
  private readonly environment: ServiceEnvironment
  private readonly ids: IdSource
  private chain: Promise<unknown> = Promise.resolve()
  private closed = false

  /**
   * @param store - Initial store (memory until the domain opens).
   * @param environment - Host facts read on demand.
   * @param ids - Id source; defaults to random ids.
   */
  constructor(store: DomainStore, environment: ServiceEnvironment, ids: IdSource = randomIds) {
    this.store = store
    this.environment = environment
    this.ids = ids
  }

  /** Whether writes reach the storage medium. */
  get persisted(): boolean {
    return this.store.persisted
  }

  /** Why the medium is unavailable, when it is. */
  get problem(): string | undefined {
    return this.store.problem
  }

  /**
   * Adopt a durable store, migrating any in-memory edits the operator made
   * before it opened. The previous store is closed.
   * @param next - The durable store.
   */
  async attach(next: DomainStore): Promise<void> {
    const current = this.store
    const local = current.read()
    const remote = next.read()
    // A memory document that already carries edits wins when the medium is
    // empty; otherwise the medium is authoritative.
    if (!current.persisted && local.revision > 0 && remote.workspaceFolders.length === 0
      && Object.keys(remote.workspaceAssignments).length === 0 && Object.keys(remote.sessionFolders).length === 0) {
      await next.write(local)
    }
    this.store = next
    await current.close()
  }

  /** Stop accepting work and release the store. */
  async close(): Promise<void> {
    this.closed = true
    await this.chain.catch(() => undefined)
    await this.store.close()
  }

  /** Serialize one mutation on the service chain. */
  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const run = this.chain.then(operation, operation)
    this.chain = run.catch(() => undefined)
    return run
  }

  /** Read the current document. */
  read(): OrganizerDocument {
    return this.store.read()
  }

  /** Host-evaluated auto-filing for workspaces with no explicit assignment. */
  private derivedLocations(document: OrganizerDocument): Readonly<Record<string, string | null>> {
    const derived: Record<string, string | null> = {}
    const rules = document.workspaceFolders
      .filter(folder => folder.autoRule !== undefined)
      .map(folder => ({ id: folder.id, order: folder.order, autoRule: folder.autoRule }))
    const home = homedir()
    for (const workspace of this.environment.directories()) {
      const assignment = document.workspaceAssignments[workspace.id]
      derived[workspace.id] = assignment === undefined
        ? matchAutoRule(workspace.path, rules, home) ?? null
        : assignment.folderId
    }
    return derived
  }

  /** Current state plus the Host's auto-filing answer. */
  getState(): OrganizerState {
    const document = this.store.read()
    return {
      document,
      persisted: this.store.persisted,
      revision: document.revision,
      derived: this.derivedLocations(document),
      home: homedir(),
    }
  }

  /**
   * Apply one workspace-folder mutation.
   * @param op - Validated operation.
   * @returns The authoritative post-write document.
   */
  async mutateFolders(op: FolderOp): Promise<OrganizerMutation> {
    const context: OperationContext = { makeId: this.ids.makeId }
    return this.enqueue(async () => {
      this.assertOpen()
      const next = stamp(applyFolderOp(this.store.read(), op, context))
      await this.store.write(next)
      return { document: next }
    })
  }

  /**
   * Assign one workspace to a folder (or explicitly to Unfiled).
   * @param request - Validated payload.
   * @returns The authoritative post-write document.
   */
  async assignWorkspace(request: AssignWorkspaceRequest): Promise<OrganizerMutation> {
    return this.enqueue(async () => {
      this.assertOpen()
      const style = request.icon === undefined && request.color === undefined
        ? undefined
        : { icon: request.icon ?? null, color: request.color ?? null }
      const hosts = this.environment.directories().map(workspace => workspace.id)
      const next = stamp(applyAssignWorkspace(this.store.read(), request.workspaceId, request.folderId, request.index, style, hosts))
      await this.store.write(next)
      return { document: next }
    })
  }

  /**
   * Apply one per-workspace session-folder mutation.
   * @param workspaceId - Workspace whose session layer changes.
   * @param op - Validated operation.
   * @returns The authoritative post-write document.
   */
  async mutateSessionFolders(
    workspaceId: string,
    op: SessionFolderOp,
  ): Promise<OrganizerMutation> {
    const context: OperationContext = { makeId: this.ids.makeId }
    return this.enqueue(async () => {
      this.assertOpen()
      const next = stamp(applySessionFolderOp(this.store.read(), workspaceId, op, context))
      await this.store.write(next)
      return { document: next }
    })
  }

  /** Serialize the current document as a backup. */
  exportConfig(): OrganizerExport {
    const document = this.store.read()
    return { json: stableStringify(document), revision: document.revision }
  }

  /**
   * Replace the whole document from a backup.
   *
   * Assignments and session layers naming a workspace the Host no longer knows
   * are dropped when the workspace registry can answer, so a backup from another
   * machine cannot leave dangling rows.
   * @param json - Backup text.
   * @returns The authoritative post-import document.
   */
  async importConfig(json: string): Promise<OrganizerImport> {
    return this.enqueue(async () => {
      this.assertOpen()
      const parsed = parseImport(json)
      if (!parsed.ok) {
        const code = parsed.code === 'unsupported-version'
          ? 'folder-organizer/unsupported-version'
          : parsed.code === 'invariant' ? 'folder-organizer/invariant' : 'folder-organizer/bad-request'
        throw new OrganizerError(code, parsed.message)
      }
      const known = this.environment.directories()
      let migrated = false
      let candidate = parsed.document
      if (known.length > 0) {
        const ids = new Set(known.map(workspace => workspace.id))
        const assignments = Object.fromEntries(
          Object.entries(candidate.workspaceAssignments).filter(([workspaceId]) => ids.has(workspaceId)),
        )
        const sessionFolders = Object.fromEntries(
          Object.entries(candidate.sessionFolders).filter(([workspaceId]) => ids.has(workspaceId)),
        )
        migrated = Object.keys(assignments).length !== Object.keys(candidate.workspaceAssignments).length
          || Object.keys(sessionFolders).length !== Object.keys(candidate.sessionFolders).length
        candidate = { ...candidate, workspaceAssignments: assignments, sessionFolders }
      }
      const next = stamp(candidate)
      await this.store.write(next)
      return { document: next, migrated }
    })
  }

  /** Reject work after teardown. */
  private assertOpen(): void {
    if (this.closed) throw new OrganizerError('folder-organizer/unavailable', 'the organizer service is shutting down')
  }
}

export { MemoryStore } from './domain.ts'
