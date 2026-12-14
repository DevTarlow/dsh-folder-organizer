/**
 * The wire contract between the Host service and the browser half: one absolute
 * Connection RPC channel, six endpoints, and a Zod request schema per endpoint.
 *
 * Why a generic Connection channel instead of a generated Typert namespace: the
 * Remote artifacts are produced by the DSH monorepo build and mounted by
 * `@deepseek-ai/dsh-api-remotes`, a list an out-of-tree package cannot join. The
 * generic channel is the supported route for a package-owned endpoint set
 * (`HostConnectionRpc.handle`), and it carries the same guarantees: authenticated
 * transport, a validated payload, and one structured result envelope.
 *
 * @module dsh-folder-organizer/shared/protocol
 */

import { z } from 'zod'
import {
  ACCENT_COLOR_IDS,
  FOLDER_ICON_IDS,
  MAX_ID_LENGTH,
  MAX_KEY_LENGTH,
  MAX_NAME_LENGTH,
  MAX_RULE_LENGTH,
} from './schema.ts'
import type { OrganizerDocument } from './schema.ts'
import type { OrganizerFailure } from './errors.ts'

/** Absolute Connection RPC channel. One segment: `[A-Za-z0-9._~-]`. */
export const ORGANIZER_CHANNEL = '/folder-organizer'

/** Largest accepted backup; a richer layout is a bug, not a use case. */
export const MAX_IMPORT_BYTES = 4 * 1024 * 1024

const id = z.string().min(1).max(MAX_ID_LENGTH)
const name = z.string().trim().min(1).max(MAX_NAME_LENGTH)
const parentId = id.nullable()
const index = z.number().int().min(0).max(10_000)
const icon = z.enum(FOLDER_ICON_IDS).nullable()
const color = z.enum(ACCENT_COLOR_IDS).nullable()

/** A create op: a fresh folder under `parentId`, inserted at `index` when given. */
export const createFolderOpSchema = z.object({
  kind: z.literal('create'),
  name,
  parentId,
  index: index.optional(),
  icon: z.enum(FOLDER_ICON_IDS).optional(),
  color: z.enum(ACCENT_COLOR_IDS).optional(),
})
/** A rename op. */
export const renameFolderOpSchema = z.object({ kind: z.literal('rename'), id, name })
/** A delete op; children promote one level and members become unfiled. */
export const deleteFolderOpSchema = z.object({ kind: z.literal('delete'), id })
/** A move op; `parentId: null` targets the root. */
export const moveFolderOpSchema = z.object({ kind: z.literal('move'), id, parentId, index })
/** A style op; `null` resets that facet to the theme default. */
export const setStyleFolderOpSchema = z.object({ kind: z.literal('setStyle'), id, icon, color })
/** An auto-file rule op; `null` clears the rule. */
export const setAutoRuleFolderOpSchema = z.object({
  kind: z.literal('setAutoRule'),
  id,
  rule: z.string().trim().min(1).max(MAX_RULE_LENGTH).nullable(),
})

/** Every workspace-folder mutation. */
export const folderOpSchema = z.discriminatedUnion('kind', [
  createFolderOpSchema,
  renameFolderOpSchema,
  deleteFolderOpSchema,
  moveFolderOpSchema,
  setStyleFolderOpSchema,
  setAutoRuleFolderOpSchema,
])
/** Every session-folder mutation, plus session assignment. */
export const sessionFolderOpSchema = z.discriminatedUnion('kind', [
  createFolderOpSchema,
  renameFolderOpSchema,
  deleteFolderOpSchema,
  moveFolderOpSchema,
  setStyleFolderOpSchema,
  z.object({ kind: z.literal('assignSession'), sessionId: z.string().min(1).max(MAX_KEY_LENGTH), folderId: id.nullable() }),
])

/** `getState` payload: nothing. */
export const getStateRequestSchema = z.unknown()
/** `mutateFolders` payload. */
export const mutateFoldersRequestSchema = z.object({ op: folderOpSchema })
/** `assignWorkspace` payload; the style facets are optional overrides. */
export const assignWorkspaceRequestSchema = z.object({
  workspaceId: z.string().min(1).max(MAX_KEY_LENGTH),
  folderId: id.nullable(),
  index: index.optional(),
  icon: z.enum(FOLDER_ICON_IDS).nullable().optional(),
  color: z.enum(ACCENT_COLOR_IDS).nullable().optional(),
})
/** `mutateSessionFolders` payload. */
export const mutateSessionFoldersRequestSchema = z.object({
  workspaceId: z.string().min(1).max(MAX_KEY_LENGTH),
  op: sessionFolderOpSchema,
})
/** `exportConfig` payload: nothing. */
export const exportConfigRequestSchema = z.unknown()
/** `importConfig` payload. */
export const importConfigRequestSchema = z.object({ json: z.string().min(2).max(MAX_IMPORT_BYTES) })

/** A workspace-folder mutation. */
export type FolderOp = z.infer<typeof folderOpSchema>
/** A session-folder mutation. */
export type SessionFolderOp = z.infer<typeof sessionFolderOpSchema>
/** `assignWorkspace` payload. */
export type AssignWorkspaceRequest = z.infer<typeof assignWorkspaceRequestSchema>
/** `mutateFolders` payload. */
export type MutateFoldersRequest = z.infer<typeof mutateFoldersRequestSchema>
/** `mutateSessionFolders` payload. */
export type MutateSessionFoldersRequest = z.infer<typeof mutateSessionFoldersRequestSchema>

/** `getState` result. */
export interface OrganizerState {
  readonly document: OrganizerDocument
  /** False when the profile mounts no `storageDomain`; state then lives in memory only. */
  readonly persisted: boolean
  /** Monotonic write counter, equal to `document.revision`. */
  readonly revision: number
  /** Host-evaluated auto-filing: workspace id to the folder that claims it. */
  readonly derived: Readonly<Record<string, string | null>>
  /** Host home directory used to expand a leading `~` in auto-file rules. */
  readonly home: string
}

/** A mutation result: the authoritative post-write document. */
export interface OrganizerMutation {
  readonly document: OrganizerDocument
}

/** `exportConfig` result. */
export interface OrganizerExport {
  readonly json: string
  readonly revision: number
}

/** `importConfig` result. */
export interface OrganizerImport extends OrganizerMutation {
  /** True when the incoming document had to be re-stamped or re-normalized. */
  readonly migrated: boolean
}

/** Successful endpoint value. */
export type OrganizerValue = OrganizerState | OrganizerMutation | OrganizerExport | OrganizerImport

/** One RPC result envelope. */
export type OrganizerResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: OrganizerFailure }

/** The six endpoint names. */
export const ENDPOINTS = {
  getState: 'getState',
  mutateFolders: 'mutateFolders',
  assignWorkspace: 'assignWorkspace',
  mutateSessionFolders: 'mutateSessionFolders',
  exportConfig: 'exportConfig',
  importConfig: 'importConfig',
} as const

/** One endpoint name. */
export type OrganizerEndpoint = (typeof ENDPOINTS)[keyof typeof ENDPOINTS]

/** Endpoint to request schema, for Host-side dispatch validation. */
export const REQUEST_SCHEMAS: Readonly<Record<OrganizerEndpoint, z.ZodType>> = {
  getState: getStateRequestSchema,
  mutateFolders: mutateFoldersRequestSchema,
  assignWorkspace: assignWorkspaceRequestSchema,
  mutateSessionFolders: mutateSessionFoldersRequestSchema,
  exportConfig: exportConfigRequestSchema,
  importConfig: importConfigRequestSchema,
}

/**
 * Narrow an untrusted endpoint string to a known endpoint.
 * @param value - Wire endpoint.
 * @returns The endpoint name, or undefined when unknown.
 */
export function isEndpoint(value: string): value is OrganizerEndpoint {
  return Object.prototype.hasOwnProperty.call(ENDPOINTS, value)
}
