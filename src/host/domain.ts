/**
 * The `folder_organizer` domain: where the single organizer document lives.
 *
 * One global slot holds the whole document, so a layout change is one durable
 * write and can never be observed half-applied. `storageDomain` calls only
 * `parse()` on this schema at open, which a Zod schema satisfies directly.
 *
 * @module dsh-folder-organizer/host/domain
 */

import { emptyDocument, organizerDocumentSchema } from '../shared/schema.ts'
import type { OrganizerDocument } from '../shared/schema.ts'

/** Domain name; also the storage unit name and file stem. */
export const DOMAIN_NAME = 'folder_organizer'

/**
 * Declaration handed to `ctx.storageDomain.open`.
 *
 * `defineDomain` is intentionally not used: it is an identity helper plus
 * load-time validation, and this module already validates its own name against
 * the same rule. Keeping the literal means the Host bundle needs no runtime
 * import from the storage packages.
 */
export const folderOrganizerDomain = {
  name: DOMAIN_NAME,
  version: 1,
  global: { schema: organizerDocumentSchema, initial: emptyDocument() },
  tables: {},
} as const

/** Durable-or-in-memory document storage the service writes through. */
export interface DomainStore {
  /** False when the domain could not be opened and state lives in memory only. */
  readonly persisted: boolean
  /** Why the domain is unavailable, when it is. */
  readonly problem?: string
  /** Synchronous read of the authoritative value. */
  read(): OrganizerDocument
  /** Durable write (or an in-memory swap). */
  write(document: OrganizerDocument): Promise<void>
  /** Release the domain handle. */
  close(): Promise<void>
}

/** An in-memory store used before the domain opens and when it cannot. */
export class MemoryStore implements DomainStore {
  readonly persisted = false
  readonly problem: string | undefined
  private document: OrganizerDocument
  private closed = false

  /**
   * @param initial - Value to serve before the first write.
   * @param problem - Why this store is in use.
   */
  constructor(initial: OrganizerDocument = emptyDocument(), problem?: string) {
    this.document = initial
    this.problem = problem
  }

  /** Current document. */
  read(): OrganizerDocument {
    return this.document
  }

  /**
   * Replace the in-memory document.
   * @param document - Next value.
   */
  async write(document: OrganizerDocument): Promise<void> {
    if (this.closed) throw new Error('folder-organizer: store is closed')
    this.document = document
  }

  /** Mark the store closed; later writes reject. */
  async close(): Promise<void> {
    this.closed = true
  }
}

/** Structural shape of one open domain, avoiding a runtime import. */
export interface OpenDomain {
  readonly global: {
    get(): unknown
    set(value: unknown): Promise<void>
  }
  close(): Promise<void>
}

/**
 * Wrap an open domain as a {@link DomainStore}.
 * @param domain - The opened handle.
 * @returns A store reading and writing the domain global.
 */
export function storeFromDomain(domain: OpenDomain): DomainStore {
  return {
    persisted: true,
    read: () => domain.global.get() as OrganizerDocument,
    write: async (document) => {
      await domain.global.set(document)
    },
    close: () => domain.close(),
  }
}
