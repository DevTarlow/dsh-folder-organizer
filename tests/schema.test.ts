/**
 * Document schema tests: version guards, invariant messages, tolerant import.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  emptyDocument,
  MAX_NAME_LENGTH,
  parseDocument,
  parseImport,
  validateInvariants,
} from '../src/shared/schema.ts'
import type { Folder, OrganizerDocument } from '../src/shared/schema.ts'

/** Build one folder. */
function folder(id: string, parentId: string | null, order: number, extra: Partial<Folder> = {}): Folder {
  return { id, parentId, order, name: id, ...extra }
}

/** A valid document carrying the given folders. */
function withFolders(folders: Folder[], assignments: OrganizerDocument['workspaceAssignments'] = {}): OrganizerDocument {
  return { ...emptyDocument(), workspaceFolders: folders, workspaceAssignments: assignments }
}

describe('emptyDocument', () => {
  it('is accepted by the schema and carries no violation', () => {
    const parsed = parseDocument(emptyDocument())
    assert.equal(parsed.ok, true)
    assert.equal(validateInvariants(emptyDocument()), undefined)
  })
})

describe('parseDocument', () => {
  it('refuses a missing or unknown version before validating fields', () => {
    const missing = parseDocument({ ...emptyDocument(), version: undefined })
    assert.equal(missing.ok, false)
    if (!missing.ok) assert.equal(missing.code, 'unsupported-version')

    const future = parseDocument({ ...emptyDocument(), version: 2 })
    assert.equal(future.ok, false)
    if (!future.ok) assert.match(future.message, /version 2 is not supported/)
  })

  it('refuses a non-object', () => {
    const parsed = parseDocument('nope')
    assert.equal(parsed.ok, false)
    if (!parsed.ok) assert.equal(parsed.code, 'bad-request')
  })

  it('names the first invalid field', () => {
    const parsed = parseDocument({ ...emptyDocument(), workspaceFolders: [{ id: 'a' }] })
    assert.equal(parsed.ok, false)
    if (!parsed.ok) assert.match(parsed.message, /^workspaceFolders\.0\./)
  })

  it('trims names and rejects empty ones', () => {
    const ok = parseDocument(withFolders([folder('a', null, 0, { name: '  Work  ' })]))
    assert.equal(ok.ok, true)
    if (ok.ok) assert.equal(ok.document.workspaceFolders[0]?.name, 'Work')

    const empty = parseDocument(withFolders([folder('a', null, 0, { name: '   ' })]))
    assert.equal(empty.ok, false)
  })

  it('rejects an over-long name', () => {
    const parsed = parseDocument(withFolders([folder('a', null, 0, { name: 'x'.repeat(MAX_NAME_LENGTH + 1) })]))
    assert.equal(parsed.ok, false)
  })

  it('strips unknown fields instead of failing', () => {
    const parsed = parseDocument({
      ...emptyDocument(),
      futureTopLevel: true,
      workspaceFolders: [{ ...folder('a', null, 0), futureField: 1 }],
    })
    assert.equal(parsed.ok, true)
    if (!parsed.ok) return
    assert.equal('futureTopLevel' in parsed.document, false)
    assert.equal('futureField' in (parsed.document.workspaceFolders[0] ?? {}), false)
  })

  it('rejects unknown glyph and accent ids', () => {
    assert.equal(parseDocument(withFolders([folder('a', null, 0, { icon: 'nope' as never })])).ok, false)
    assert.equal(parseDocument(withFolders([folder('a', null, 0, { color: 'neon' as never })])).ok, false)
  })
})

describe('invariants', () => {
  it('reports a duplicate folder id', () => {
    const violation = validateInvariants(withFolders([folder('a', null, 0), folder('a', null, 1)]))
    assert.match(violation ?? '', /duplicated/)
  })

  it('reports a missing parent', () => {
    const violation = validateInvariants(withFolders([folder('a', 'ghost', 0)]))
    assert.match(violation ?? '', /missing parent/)
  })

  it('reports non-contiguous sibling orders', () => {
    const violation = validateInvariants(withFolders([folder('a', null, 0), folder('b', null, 2)]))
    assert.match(violation ?? '', /not contiguous/)
  })

  it('accepts contiguous orders per bucket', () => {
    const document = withFolders([folder('a', null, 0), folder('b', null, 1), folder('c', 'a', 0)])
    assert.equal(validateInvariants(document), undefined)
  })

  it('reports a workspace assignment naming a missing folder', () => {
    const violation = validateInvariants(withFolders([folder('a', null, 0)], { w: { folderId: 'ghost', order: 0 } }))
    assert.match(violation ?? '', /missing folder/)
  })

  it('reports a session assignment naming a missing folder', () => {
    const document: OrganizerDocument = {
      ...emptyDocument(),
      sessionFolders: { w: { folders: [folder('sf', null, 0)], assignments: { s: 'ghost' } } },
    }
    assert.match(validateInvariants(document) ?? '', /missing folder/)
  })

  it('accepts an explicit unfiled assignment', () => {
    const document = withFolders([folder('a', null, 0)], { w: { folderId: null, order: 0 } })
    assert.equal(validateInvariants(document), undefined)
  })

  it('reports a duplicated session-folder id', () => {
    const document: OrganizerDocument = {
      ...emptyDocument(),
      sessionFolders: { w: { folders: [folder('sf', null, 0), folder('sf', null, 1)], assignments: {} } },
    }
    assert.match(validateInvariants(document) ?? '', /duplicated/)
  })
})

describe('parseImport', () => {
  it('round-trips an exported document', () => {
    const document = withFolders([folder('a', null, 0, { name: 'Work', icon: 'briefcase', color: 'blue' })])
    const parsed = parseImport(JSON.stringify(document))
    assert.equal(parsed.ok, true)
    if (parsed.ok) assert.deepEqual(parsed.document, document)
  })

  it('refuses malformed JSON with a readable message', () => {
    const parsed = parseImport('{ nope')
    assert.equal(parsed.ok, false)
    if (!parsed.ok) assert.match(parsed.message, /not valid JSON/)
  })

  it('refuses a future version', () => {
    const parsed = parseImport(JSON.stringify({ ...emptyDocument(), version: 9 }))
    assert.equal(parsed.ok, false)
    if (!parsed.ok) assert.equal(parsed.code, 'unsupported-version')
  })
})
