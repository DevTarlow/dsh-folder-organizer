/**
 * Host service tests: revision stamping, validation, auto-filing derivation,
 * import pruning and teardown, exercised over an in-memory store.
 */
import assert from 'node:assert/strict'
import { homedir } from 'node:os'
import { describe, it } from 'node:test'
import { FolderOrganizerService } from '../src/host/service.ts'
import type { HostWorkspace } from '../src/host/service.ts'
import { MemoryStore } from '../src/host/domain.ts'
import { emptyDocument, parseImport } from '../src/shared/schema.ts'
import { OrganizerError } from '../src/shared/errors.ts'

/** Deterministic ids. */
const ids = {
  makeId: (() => {
    let next = 0
    return (prefix: 'fo' | 'sf') => {
      next += 1
      return `${prefix}_${next}`
    }
  })(),
}

/** One workspace directory. */
function workspace(id: string, path: string): HostWorkspace {
  return { id, path }
}

/** A service over the given workspaces, with deterministic ids. */
function makeService(workspaces: HostWorkspace[] = []): FolderOrganizerService {
  const store = new MemoryStore()
  return new FolderOrganizerService(store, { directories: () => workspaces }, ids)
}

describe('getState', () => {
  it('serves an empty document and reports a non-durable store', () => {
    const service = makeService()
    const state = service.getState()
    assert.deepEqual(state.document, emptyDocument())
    assert.equal(state.persisted, false)
    assert.equal(state.revision, 0)
    assert.deepEqual(state.derived, {})
    assert.equal(state.home, homedir())
  })

  it('derives auto-filed locations for unassigned workspaces only', async () => {
    const service = makeService([workspace('w1', '/work/a'), workspace('w2', '/work/b'), workspace('w3', '/other')])
    const created = await service.mutateFolders({ kind: 'create', name: 'Work', parentId: null })
    const folderId = created.document.workspaceFolders[0]?.id
    assert.ok(folderId)
    await service.mutateFolders({ kind: 'setAutoRule', id: folderId, rule: '/work/*' })
    await service.assignWorkspace({ workspaceId: 'w2', folderId: null })

    const derived = service.getState().derived
    assert.equal(derived.w1, folderId)
    assert.equal(derived.w2, null)
    assert.equal(derived.w3, null)
  })
})

describe('mutations', () => {
  it('stamps a new revision and timestamp on every write', async () => {
    const service = makeService()
    const first = await service.mutateFolders({ kind: 'create', name: 'A', parentId: null })
    assert.equal(first.document.revision, 1)
    const second = await service.mutateFolders({ kind: 'create', name: 'B', parentId: null })
    assert.equal(second.document.revision, 2)
    assert.ok(Date.parse(second.document.updatedAt) >= Date.parse(first.document.updatedAt))
  })

  it('rejects an operation that would break an invariant, leaving the document intact', async () => {
    const service = makeService()
    await service.mutateFolders({ kind: 'create', name: 'A', parentId: null })
    await assert.rejects(
      () => service.mutateFolders({ kind: 'move', id: 'missing', parentId: null, index: 0 }),
      (error: unknown) => error instanceof OrganizerError && error.code === 'folder-organizer/not-found',
    )
    assert.equal(service.getState().document.revision, 1)
  })

  it('carries a workspace style override without moving the workspace', async () => {
    const service = makeService()
    const created = await service.mutateFolders({ kind: 'create', name: 'A', parentId: null })
    const folderId = created.document.workspaceFolders[0]?.id ?? ''
    const assigned = await service.assignWorkspace({ workspaceId: 'w1', folderId, icon: 'briefcase', color: 'blue' })
    assert.deepEqual(assigned.document.workspaceAssignments.w1, { folderId, order: 0, icon: 'briefcase', color: 'blue' })
    const restyled = await service.assignWorkspace({ workspaceId: 'w1', folderId, icon: null, color: null })
    assert.deepEqual(restyled.document.workspaceAssignments.w1, { folderId, order: 0 })
  })

  it('places a workspace at the requested index and renumbers the folder', async () => {
    const service = makeService([workspace('w1', '/w1'), workspace('w2', '/w2'), workspace('w3', '/w3')])
    const created = await service.mutateFolders({ kind: 'create', name: 'A', parentId: null })
    const folderId = created.document.workspaceFolders[0]?.id ?? ''
    await service.assignWorkspace({ workspaceId: 'w1', folderId, index: 0 })
    await service.assignWorkspace({ workspaceId: 'w2', folderId, index: 1 })
    const moved = await service.assignWorkspace({ workspaceId: 'w3', folderId, index: 1 })
    const order = Object.entries(moved.document.workspaceAssignments)
      .sort(([, left], [, right]) => left.order - right.order)
      .map(([id, assignment]) => [id, assignment.order])
    assert.deepEqual(order, [['w1', 0], ['w3', 1], ['w2', 2]])
    assert.equal(moved.document.revision, 4)
  })

  it('builds a per-workspace session layer and assigns sessions', async () => {
    const service = makeService()
    const created = await service.mutateSessionFolders('w1', { kind: 'create', name: 'Ideas', parentId: null })
    const folderId = created.document.sessionFolders.w1?.folders[0]?.id ?? ''
    assert.ok(folderId)
    const assigned = await service.mutateSessionFolders('w1', { kind: 'assignSession', sessionId: 's1', folderId })
    assert.equal(assigned.document.sessionFolders.w1?.assignments.s1, folderId)
  })
})

describe('export and import', () => {
  it('round-trips through the backup format', async () => {
    const service = makeService()
    const created = await service.mutateFolders({ kind: 'create', name: 'Work', parentId: null, icon: 'briefcase' })
    const exported = service.exportConfig()
    assert.equal(exported.revision, created.document.revision)

    const target = makeService()
    const imported = await target.importConfig(exported.json)
    assert.equal(imported.migrated, false)
    assert.equal(imported.document.workspaceFolders[0]?.name, 'Work')
    assert.equal(imported.document.revision, created.document.revision + 1)
  })

  it('refuses a foreign document version', async () => {
    const service = makeService()
    const bad = JSON.stringify({ ...emptyDocument(), version: 7 })
    await assert.rejects(
      () => service.importConfig(bad),
      (error: unknown) => error instanceof OrganizerError && error.code === 'folder-organizer/unsupported-version',
    )
  })

  it('refuses malformed JSON with a bad-request code', async () => {
    const service = makeService()
    await assert.rejects(
      () => service.importConfig('{nope'),
      (error: unknown) => error instanceof OrganizerError && error.code === 'folder-organizer/bad-request',
    )
  })

  it('prunes assignments and session layers for unknown workspaces', async () => {
    const source = makeService()
    const created = await source.mutateFolders({ kind: 'create', name: 'A', parentId: null })
    const folderId = created.document.workspaceFolders[0]?.id ?? ''
    await source.assignWorkspace({ workspaceId: 'known', folderId })
    await source.assignWorkspace({ workspaceId: 'gone', folderId })
    await source.mutateSessionFolders('gone', { kind: 'create', name: 'X', parentId: null })

    const target = makeService([workspace('known', '/known')])
    const imported = await target.importConfig(source.exportConfig().json)
    assert.equal(imported.migrated, true)
    assert.deepEqual(Object.keys(imported.document.workspaceAssignments), ['known'])
    assert.deepEqual(Object.keys(imported.document.sessionFolders), [])
  })

  it('accepts a document produced by parseImport', () => {
    const parsed = parseImport(JSON.stringify(emptyDocument()))
    assert.equal(parsed.ok, true)
  })
})

describe('attach and teardown', () => {
  it('migrates in-memory edits onto an empty durable store', async () => {
    const service = makeService()
    await service.mutateFolders({ kind: 'create', name: 'Local', parentId: null })
    const durable = new MemoryStore(emptyDocument())
    await service.attach(durable)
    assert.equal(durable.read().workspaceFolders[0]?.name, 'Local')
  })

  it('adopts the durable document when it already holds a layout', async () => {
    const service = makeService()
    await service.mutateFolders({ kind: 'create', name: 'Stale', parentId: null })
    const remote = { ...emptyDocument(), workspaceFolders: [{ id: 'fo_r', name: 'Remote', parentId: null, order: 0 }] }
    await service.attach(new MemoryStore(remote))
    assert.equal(service.getState().document.workspaceFolders[0]?.name, 'Remote')
  })

  it('rejects work after close', async () => {
    const service = makeService()
    await service.close()
    await assert.rejects(
      () => service.mutateFolders({ kind: 'create', name: 'A', parentId: null }),
      (error: unknown) => error instanceof OrganizerError && error.code === 'folder-organizer/unavailable',
    )
  })
})
