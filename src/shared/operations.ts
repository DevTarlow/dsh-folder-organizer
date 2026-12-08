/**
 * Pure document transforms for every mutation the RPC channel exposes.
 *
 * Keeping them out of the service makes each rule testable without storage,
 * timers, or a Cordis context: the service only validates, bumps the revision,
 * persists, and echoes.
 *
 * @module dsh-folder-organizer/shared/operations
 */

import { OrganizerError } from './errors.ts'
import type { FolderOp, SessionFolderOp } from './protocol.ts'
import type { Folder, OrganizerDocument, SessionFolder, WorkspaceAssignment, WorkspaceSessionFolders } from './schema.ts'
import { deleteFolder, isTreeError, moveFolder } from './tree.ts'
import type { TreeError } from './tree.ts'

/** Ambient facts a transform may not compute itself. */
export interface OperationContext {
  /** Mint a fresh folder id with the given prefix. */
  readonly makeId: (prefix: 'fo' | 'sf') => string
}

/** Everything a fresh workspace folder starts with. */
function newWorkspaceFolder(id: string, name: string, parentId: string | null, order: number): Folder {
  return { id, name, parentId, order }
}

/** Everything a fresh session folder starts with. */
function newSessionFolder(id: string, name: string, parentId: string | null, order: number): SessionFolder {
  return { id, name, parentId, order }
}

/** Style facets a folder may carry. */
interface Styled {
  icon?: string
  color?: string
}

/** Replace or clear the icon and colour facets, dropping the keys when reset. */
function withStyle<T extends Styled>(base: T, icon: string | null, color: string | null): T {
  const { icon: _icon, color: _color, ...rest } = base
  return {
    ...rest,
    ...(icon === null ? {} : { icon }),
    ...(color === null ? {} : { color }),
  } as T
}

/** Replace or clear the auto-file rule, dropping the key when reset. */
function withRule(base: Folder, rule: string | null): Folder {
  const { autoRule: _rule, ...rest } = base
  return rule === null ? rest : { ...rest, autoRule: rule }
}

/** Turn a rejected tree operation into a coded failure. */
function throwTree(error: TreeError): never {
  throw new OrganizerError('folder-organizer/not-found', `folder operation rejected: ${error}`, { reason: error })
}

/** Next sibling order for a parent bucket. */
function endOrder(folders: readonly { parentId: string | null; order: number }[], parentId: string | null): number {
  let end = 0
  for (const folder of folders) {
    if ((folder.parentId ?? null) !== parentId) continue
    end = Math.max(end, folder.order + 1)
  }
  return end
}

/** Insert a new folder at `index` among its siblings, renumbering them. */
function insertAt<F extends { id: string; parentId: string | null; order: number }>(
  folders: readonly F[],
  folder: F,
  index: number | undefined,
): F[] {
  const siblings = folders
    .filter(candidate => (candidate.parentId ?? null) === (folder.parentId ?? null))
    .sort((a, b) => a.order - b.order)
  const position = index === undefined
    ? siblings.length
    : Math.max(0, Math.min(index, siblings.length))
  const sequence = [...siblings.slice(0, position), folder, ...siblings.slice(position)]
  const orders = new Map(sequence.map((candidate, order) => [candidate.id, order]))
  const untouched = folders.filter(candidate => (candidate.parentId ?? null) !== (folder.parentId ?? null))
  return [
    ...untouched,
    ...sequence.map(candidate => ({ ...candidate, order: orders.get(candidate.id) ?? candidate.order })),
  ]
}

/** Require a workspace folder by id. */
function requireFolder(document: OrganizerDocument, id: string): Folder {
  const folder = document.workspaceFolders.find(candidate => candidate.id === id)
  if (folder === undefined) throw new OrganizerError('folder-organizer/not-found', `folder "${id}" does not exist`, { id })
  return folder
}

/**
 * Apply one workspace-folder mutation.
 * @param document - Current document; never mutated.
 * @param op - Validated operation.
 * @param context - Id minting.
 * @returns The next document (revision and timestamp untouched).
 */
export function applyFolderOp(
  document: OrganizerDocument,
  op: FolderOp,
  context: OperationContext,
): OrganizerDocument {
  switch (op.kind) {
    case 'create': {
      if (op.parentId !== null && !document.workspaceFolders.some(folder => folder.id === op.parentId)) {
        throw new OrganizerError('folder-organizer/not-found', `parent folder "${op.parentId}" does not exist`, { id: op.parentId })
      }
      const folder = {
        ...newWorkspaceFolder(context.makeId('fo'), op.name, op.parentId, endOrder(document.workspaceFolders, op.parentId)),
        ...(op.icon === undefined ? {} : { icon: op.icon }),
        ...(op.color === undefined ? {} : { color: op.color }),
      }
      return { ...document, workspaceFolders: insertAt(document.workspaceFolders, folder, op.index) }
    }
    case 'rename': {
      requireFolder(document, op.id)
      return {
        ...document,
        workspaceFolders: document.workspaceFolders.map(folder => folder.id === op.id ? { ...folder, name: op.name } : folder),
      }
    }
    case 'delete': {
      const result = deleteFolder(document.workspaceFolders, document.workspaceAssignments, op.id)
      if (!result.found) throw new OrganizerError('folder-organizer/not-found', `folder "${op.id}" does not exist`, { id: op.id })
      return { ...document, workspaceFolders: result.folders, workspaceAssignments: result.assignments }
    }
    case 'move': {
      const moved = moveFolder(document.workspaceFolders, op.id, op.parentId, op.index)
      if (isTreeError(moved)) throwTree(moved)
      return { ...document, workspaceFolders: [...moved] }
    }
    case 'setStyle': {
      requireFolder(document, op.id)
      return {
        ...document,
        workspaceFolders: document.workspaceFolders.map(folder => folder.id === op.id
          ? withStyle(folder, op.icon, op.color)
          : folder),
      }
    }
    case 'setAutoRule': {
      requireFolder(document, op.id)
      return {
        ...document,
        workspaceFolders: document.workspaceFolders.map(folder => folder.id === op.id
          ? withRule(folder, op.rule)
          : folder),
      }
    }
  }
}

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
export function applyAssignWorkspace(
  document: OrganizerDocument,
  workspaceId: string,
  folderId: string | null,
  index: number | undefined,
  style?: {
    readonly icon: NonNullable<WorkspaceAssignment['icon']> | null
    readonly color: NonNullable<WorkspaceAssignment['color']> | null
  },
  hosts: readonly string[] = [],
): OrganizerDocument {
  if (folderId !== null && !document.workspaceFolders.some(folder => folder.id === folderId)) {
    throw new OrganizerError('folder-organizer/not-found', `folder "${folderId}" does not exist`, { id: folderId })
  }
  const previous = document.workspaceAssignments[workspaceId]
  const icon = style === undefined ? previous?.icon : style.icon === null ? undefined : style.icon
  const color = style === undefined ? previous?.color : style.color === null ? undefined : style.color
  const assignment = (order: number): WorkspaceAssignment => ({
    folderId,
    order,
    ...(icon === undefined ? {} : { icon }),
    ...(color === undefined ? {} : { color }),
  })
  if (index === undefined) {
    return {
      ...document,
      workspaceAssignments: { ...document.workspaceAssignments, [workspaceId]: assignment(previous?.order ?? 0) },
    }
  }

  // Positional placement. The region computed the index from the order it
  // renders, which is the stored order with the Host's registry order breaking
  // ties, then id; mirror that before renumbering so the row lands where the
  // drop line pointed even on documents that predate positional placement.
  const seats = new Map(hosts.map((id, seat) => [id, seat]))
  const seatOf = (id: string): number => seats.get(id) ?? Number.MAX_SAFE_INTEGER
  const placed = Object.entries(document.workspaceAssignments)
    .filter(([id, entry]) => id !== workspaceId
      && entry.folderId === folderId
      && (hosts.length === 0 || seats.has(id)))
    .sort(([leftId, left], [rightId, right]) => left.order - right.order
      || seatOf(leftId) - seatOf(rightId)
      || (leftId < rightId ? -1 : 1))
    .map(([id]) => id)
  const at = Math.max(0, Math.min(index, placed.length))
  const ordered = [...placed.slice(0, at), workspaceId, ...placed.slice(at)]
  const orders = new Map(ordered.map((id, order) => [id, order]))
  const next: Record<string, WorkspaceAssignment> = {}
  for (const [id, entry] of Object.entries(document.workspaceAssignments)) {
    const order = orders.get(id)
    next[id] = order === undefined ? entry : { ...entry, order }
  }
  // The source may not have an assignment yet (auto-filed, or never placed).
  next[workspaceId] = assignment(orders.get(workspaceId) ?? 0)
  return {
    ...document,
    workspaceAssignments: next,
  }
}

/**
 * Apply one per-workspace session-folder mutation.
 * @param document - Current document.
 * @param workspaceId - Workspace whose session layer changes.
 * @param op - Validated operation.
 * @param context - Id minting.
 * @returns The next document.
 */
export function applySessionFolderOp(
  document: OrganizerDocument,
  workspaceId: string,
  op: SessionFolderOp,
  context: OperationContext,
): OrganizerDocument {
  const layer: WorkspaceSessionFolders = document.sessionFolders[workspaceId] ?? { folders: [], assignments: {} }
  const next = (updated: WorkspaceSessionFolders): OrganizerDocument => ({
    ...document,
    sessionFolders: { ...document.sessionFolders, [workspaceId]: updated },
  })

  switch (op.kind) {
    case 'create': {
      if (op.parentId !== null && !layer.folders.some(folder => folder.id === op.parentId)) {
        throw new OrganizerError('folder-organizer/not-found', `session folder "${op.parentId}" does not exist`, { id: op.parentId })
      }
      const folder = {
        ...newSessionFolder(context.makeId('sf'), op.name, op.parentId, endOrder(layer.folders, op.parentId)),
        ...(op.icon === undefined ? {} : { icon: op.icon }),
        ...(op.color === undefined ? {} : { color: op.color }),
      }
      return next({ ...layer, folders: insertAt(layer.folders, folder, op.index) })
    }
    case 'rename': {
      if (!layer.folders.some(folder => folder.id === op.id)) {
        throw new OrganizerError('folder-organizer/not-found', `session folder "${op.id}" does not exist`, { id: op.id })
      }
      return next({
        ...layer,
        folders: layer.folders.map(folder => folder.id === op.id ? { ...folder, name: op.name } : folder),
      })
    }
    case 'delete': {
      const mapped = Object.fromEntries(Object.entries(layer.assignments).map(([sessionId, folderId]) => [sessionId, { folderId }]))
      const result = deleteFolder(layer.folders, mapped, op.id)
      if (!result.found) throw new OrganizerError('folder-organizer/not-found', `session folder "${op.id}" does not exist`, { id: op.id })
      const assignments = Object.fromEntries(
        Object.entries(result.assignments).map(([sessionId, value]) => [sessionId, value.folderId]),
      )
      return next({ folders: result.folders, assignments })
    }
    case 'move': {
      const moved = moveFolder(layer.folders, op.id, op.parentId, op.index)
      if (isTreeError(moved)) {
        throw new OrganizerError('folder-organizer/not-found', `session folder move rejected: ${moved.error}`, { reason: moved.error })
      }
      return next({ ...layer, folders: [...moved] })
    }
    case 'setStyle': {
      if (!layer.folders.some(folder => folder.id === op.id)) {
        throw new OrganizerError('folder-organizer/not-found', `session folder "${op.id}" does not exist`, { id: op.id })
      }
      return next({
        ...layer,
        folders: layer.folders.map(folder => folder.id === op.id
          ? withStyle(folder, op.icon, op.color)
          : folder),
      })
    }
    case 'assignSession': {
      if (op.folderId !== null && !layer.folders.some(folder => folder.id === op.folderId)) {
        throw new OrganizerError('folder-organizer/not-found', `session folder "${op.folderId}" does not exist`, { id: op.folderId })
      }
      const assignments = { ...layer.assignments }
      if (op.folderId === null) delete assignments[op.sessionId]
      else assignments[op.sessionId] = op.folderId
      return next({ ...layer, assignments })
    }
  }
}
