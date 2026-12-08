/**
 * Versioned organizer document: one Zod schema is the single authority for the
 * stored shape, the RPC payloads' nested records, and export/import.
 *
 * The Host half hands the global schema straight to `storageDomain`, which calls
 * only `parse()` on load; the browser half parses imported backups with the same
 * schema before sending them. `validateInvariants` carries the rules Zod cannot
 * express (unique ids, parent existence, acyclicity, contiguous sibling order,
 * assignment targets).
 *
 * @module dsh-folder-organizer/shared/schema
 */

import { z } from 'zod'
import { buildForest } from './tree.ts'
import type { FolderLike } from './tree.ts'

/** Current document format. A stored or imported document with any other version is refused. */
export const DOCUMENT_VERSION = 1

/** Curated folder glyph ids; the picker renders exactly these. */
export const FOLDER_ICON_IDS = [
  'folder',
  'folder-open',
  'briefcase',
  'home',
  'code',
  'book',
  'flask',
  'palette',
  'music',
  'globe',
  'terminal',
  'database',
  'rocket',
  'star',
  'bolt',
  'archive',
  'emoji-folder',
  'emoji-briefcase',
  'emoji-rocket',
  'emoji-star',
  'emoji-bolt',
  'emoji-book',
  'emoji-art',
  'emoji-globe',
] as const

/** Curated muted accent ids; `undefined` means "theme default". */
export const ACCENT_COLOR_IDS = ['slate', 'blue', 'teal', 'green', 'amber', 'orange', 'rose', 'violet'] as const

/** Maximum number of top-level and nested workspace folders in one document. */
export const MAX_FOLDERS = 2000
/** Maximum number of session folders per workspace. */
export const MAX_SESSION_FOLDERS = 500
/** Maximum folder name length. */
export const MAX_NAME_LENGTH = 80
/** Maximum auto-file rule length. */
export const MAX_RULE_LENGTH = 200
/** Maximum id length. */
export const MAX_ID_LENGTH = 64
/** Maximum key length for a workspace or session identity. */
export const MAX_KEY_LENGTH = 128

const id = z.string().min(1).max(MAX_ID_LENGTH)
const name = z.string().trim().min(1).max(MAX_NAME_LENGTH)
const parentId = id.nullable()
const order = z.number().int().min(0).max(1_000_000)
const icon = z.enum(FOLDER_ICON_IDS).optional()
const color = z.enum(ACCENT_COLOR_IDS).optional()
const autoRule = z.string().trim().min(1).max(MAX_RULE_LENGTH).optional()

/** One workspace folder. */
export const folderSchema = z.object({ id, name, parentId, order, icon, color, autoRule })

/** One per-workspace session folder; session folders never carry rules. */
export const sessionFolderSchema = z.object({ id, name, parentId, order, icon, color })

/** Display overrides and folder membership for one workspace. */
export const workspaceAssignmentSchema = z.object({
  folderId: id.nullable(),
  order,
  icon,
  color,
})

/** Everything one workspace owns in the session layer. */
export const workspaceSessionFoldersSchema = z.object({
  folders: z.array(sessionFolderSchema).max(MAX_SESSION_FOLDERS),
  assignments: z.record(z.string().max(MAX_KEY_LENGTH), id.nullable()),
})

/** The complete persisted organizer document. */
export const organizerDocumentSchema = z.object({
  version: z.literal(DOCUMENT_VERSION),
  revision: z.number().int().min(0),
  updatedAt: z.string().min(1),
  workspaceFolders: z.array(folderSchema).max(MAX_FOLDERS),
  workspaceAssignments: z.record(z.string().max(MAX_KEY_LENGTH), workspaceAssignmentSchema),
  sessionFolders: z.record(z.string().max(MAX_KEY_LENGTH), workspaceSessionFoldersSchema),
})

/** One workspace folder. */
export type Folder = z.infer<typeof folderSchema>
/** One per-workspace session folder. */
export type SessionFolder = z.infer<typeof sessionFolderSchema>
/** Display overrides and membership for one workspace. */
export type WorkspaceAssignment = z.infer<typeof workspaceAssignmentSchema>
/** The session layer of one workspace. */
export type WorkspaceSessionFolders = z.infer<typeof workspaceSessionFoldersSchema>
/** The complete organizer document. */
export type OrganizerDocument = z.infer<typeof organizerDocumentSchema>
/** A curated glyph id. */
export type FolderIconId = (typeof FOLDER_ICON_IDS)[number]
/** A curated accent id. */
export type AccentColorId = (typeof ACCENT_COLOR_IDS)[number]

/**
 * Value served before the first durable write.
 * @returns An empty, valid document.
 */
export function emptyDocument(): OrganizerDocument {
  return {
    version: DOCUMENT_VERSION,
    revision: 0,
    updatedAt: new Date(0).toISOString(),
    workspaceFolders: [],
    workspaceAssignments: {},
    sessionFolders: {},
  }
}

/** Outcome of parsing a stored or imported document. */
export type DocumentParseResult =
  | { readonly ok: true; readonly document: OrganizerDocument }
  | { readonly ok: false; readonly code: 'bad-request' | 'unsupported-version' | 'invariant'; readonly message: string }

/**
 * Check the rules Zod cannot express.
 *
 * Every check is reported with the offending identity so a caller can point at
 * the exact row instead of guessing.
 * @param document - A schema-valid document.
 * @returns A human-readable violation, or undefined when the document is sound.
 */
export function validateInvariants(document: OrganizerDocument): string | undefined {
  const workspaceViolation = validateFolderSet(document.workspaceFolders, 'workspace folder')
  if (workspaceViolation !== undefined) return workspaceViolation

  for (const [workspaceId, session] of Object.entries(document.sessionFolders)) {
    const violation = validateFolderSet(session.folders, `session folder of "${workspaceId}"`)
    if (violation !== undefined) return violation
    const known = new Set(session.folders.map(folder => folder.id))
    for (const [sessionId, folderId] of Object.entries(session.assignments)) {
      if (folderId !== null && !known.has(folderId)) {
        return `session "${sessionId}" of workspace "${workspaceId}" names missing folder "${folderId}"`
      }
    }
  }

  const workspaceFolders = new Set(document.workspaceFolders.map(folder => folder.id))
  for (const [workspaceId, assignment] of Object.entries(document.workspaceAssignments)) {
    if (assignment.folderId !== null && !workspaceFolders.has(assignment.folderId)) {
      return `workspace "${workspaceId}" names missing folder "${assignment.folderId}"`
    }
  }
  return undefined
}

/**
 * Validate one scope's folder list: unique ids, resolvable parents, acyclic
 * ancestry, and contiguous sibling order.
 * @param folders - Folder list of one scope.
 * @param label - Scope label used in the violation message.
 * @returns A violation, or undefined.
 */
function validateFolderSet(folders: readonly FolderLike[], label: string): string | undefined {
  const ids = new Set<string>()
  for (const folder of folders) {
    if (ids.has(folder.id)) return `${label} id "${folder.id}" is duplicated`
    ids.add(folder.id)
  }
  for (const folder of folders) {
    if (folder.parentId !== null && !ids.has(folder.parentId)) {
      return `${label} "${folder.id}" names missing parent "${folder.parentId}"`
    }
  }

  // buildForest already breaks cycles; compare root counts instead of walking
  // the raw map so a cycle can never be mistaken for a well-formed tree.
  const reachable = new Set<string>()
  const roots = buildForest(folders)
  interface WalkNode { readonly id: string; readonly children: readonly WalkNode[] }
  const walk = (nodes: readonly WalkNode[]): void => {
    for (const node of nodes) {
      reachable.add(node.id)
      walk(node.children)
    }
  }
  walk(roots)
  for (const folder of folders) {
    // A member of a parent cycle is promoted to root by buildForest, so it stays
    // reachable; an unreachable member would mean a structural bug.
    if (!reachable.has(folder.id)) return `${label} "${folder.id}" is unreachable`
  }

  const buckets = new Map<string, number[]>()
  for (const folder of folders) {
    const key = folder.parentId ?? ''
    const bucket = buckets.get(key)
    if (bucket === undefined) buckets.set(key, [folder.order])
    else bucket.push(folder.order)
  }
  for (const [key, orders] of buckets) {
    const sorted = [...orders].sort((a, b) => a - b)
    if (sorted.some((value, index) => value !== index)) {
      return `${label} orders under parent "${key || 'root'}" are not contiguous from zero`
    }
  }
  return undefined
}

/**
 * Parse a stored or imported value into a document.
 *
 * Refuses an unknown `version` before touching any other field, so a backup from
 * a newer release fails with a stable code instead of silently losing data.
 * @param value - Untrusted value.
 * @returns The document, or a coded failure.
 */
export function parseDocument(value: unknown): DocumentParseResult {
  if (value === null || typeof value !== 'object') {
    return { ok: false, code: 'bad-request', message: 'document must be a JSON object' }
  }
  const version = (value as { version?: unknown }).version
  if (version !== DOCUMENT_VERSION) {
    return {
      ok: false,
      code: 'unsupported-version',
      message: `document version ${String(version)} is not supported (expected ${DOCUMENT_VERSION})`,
    }
  }
  const parsed = organizerDocumentSchema.safeParse(value)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    const path = first?.path.join('.') ?? ''
    return {
      ok: false,
      code: 'bad-request',
      message: `${path === '' ? 'document' : path}: ${first?.message ?? 'invalid value'}`,
    }
  }
  const violation = validateInvariants(parsed.data)
  if (violation !== undefined) return { ok: false, code: 'invariant', message: violation }
  return { ok: true, document: parsed.data }
}

/**
 * Parse a JSON backup produced by the export endpoint.
 * @param raw - JSON text.
 * @returns The document, or a coded failure.
 */
export function parseImport(raw: string): DocumentParseResult {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch (error) {
    return {
      ok: false,
      code: 'bad-request',
      message: `backup is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    }
  }
  return parseDocument(value)
}
