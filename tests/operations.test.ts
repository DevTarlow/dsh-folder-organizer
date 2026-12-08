/**
 * Document transform tests: the exact rules each RPC mutation applies.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { emptyDocument } from '../src/shared/schema.ts'
import type { OrganizerDocument } from '../src/shared/schema.ts'
import { applyAssignWorkspace, applyFolderOp, applySessionFolderOp } from '../src/shared/operations.ts'
import { OrganizerError } from '../src/shared/errors.ts'

/** Deterministic id minting. */
function mint(): { makeId: (prefix: 'fo' | 'sf') => string } {
  let next = 0
  return {
    makeId: (prefix) => {
      next += 1
      return `${prefix}_${next}`
    },
  }
}

/** Start from a document with no folders. */
function blank(): OrganizerDocument {
  return emptyDocument()
}

/** A document with one folder "fo_1" and the given explicit member orders. */
function withMembers(orders: Readonly<Record<string, number>>): OrganizerDocument {
  const created = applyFolderOp(blank(), { kind: 'create', name: 'A', parentId: null }, mint())
  const workspaceAssignments = Object.fromEntries(
    Object.entries(orders).map(([id, order]) => [id, { folderId: 'fo_1', order }]),
  )
  return { ...created, workspaceAssignments }
}

/** "fo_1" members as [id, order] pairs in render order. */
function memberOrders(document: OrganizerDocument): [string, number][] {
  return Object.entries(document.workspaceAssignments)
    .filter(([, assignment]) => assignment.folderId === 'fo_1')
    .sort(([, left], [, right]) => left.order - right.order)
    .map(([id, assignment]) => [id, assignment.order] as [string, number])
}

describe('applyFolderOp create/rename', () => {
  it('creates a root folder appended after its siblings', () => {
    const context = mint()
    let document = applyFolderOp(blank(), { kind: 'create', name: 'Work', parentId: null }, context)
    document = applyFolderOp(document, { kind: 'create', name: 'Play', parentId: null }, context)
    assert.deepEqual(document.workspaceFolders.map(folder => [folder.id, folder.order]), [['fo_1', 0], ['fo_2', 1]])
  })

  it('creates at an explicit index and renumbers siblings', () => {
    const context = mint()
    let document = applyFolderOp(blank(), { kind: 'create', name: 'A', parentId: null }, context)
    document = applyFolderOp(document, { kind: 'create', name: 'B', parentId: null }, context)
    document = applyFolderOp(document, { kind: 'create', name: 'C', parentId: null, index: 0 }, context)
    assert.deepEqual(document.workspaceFolders.map(folder => folder.name), ['C', 'A', 'B'])
    assert.deepEqual(document.workspaceFolders.map(folder => folder.order), [0, 1, 2])
  })

  it('nests under an existing parent and rejects a missing one', () => {
    const context = mint()
    let document = applyFolderOp(blank(), { kind: 'create', name: 'A', parentId: null }, context)
    document = applyFolderOp(document, { kind: 'create', name: 'Kid', parentId: 'fo_1' }, context)
    assert.equal(document.workspaceFolders[1]?.parentId, 'fo_1')
    assert.throws(
      () => applyFolderOp(document, { kind: 'create', name: 'Orphan', parentId: 'ghost' }, context),
      (error: unknown) => error instanceof OrganizerError && error.code === 'folder-organizer/not-found',
    )
  })

  it('renames in place and rejects an unknown id', () => {
    const context = mint()
    const document = applyFolderOp(blank(), { kind: 'create', name: 'A', parentId: null }, context)
    const renamed = applyFolderOp(document, { kind: 'rename', id: 'fo_1', name: 'B' }, context)
    assert.equal(renamed.workspaceFolders[0]?.name, 'B')
    assert.throws(() => applyFolderOp(renamed, { kind: 'rename', id: 'ghost', name: 'X' }, context))
  })
})

describe('applyFolderOp move/delete', () => {
  it('moves into a nested parent', () => {
    const context = mint()
    let document = applyFolderOp(blank(), { kind: 'create', name: 'A', parentId: null }, context)
    document = applyFolderOp(document, { kind: 'create', name: 'B', parentId: null }, context)
    document = applyFolderOp(document, { kind: 'move', id: 'fo_2', parentId: 'fo_1', index: 0 }, context)
    assert.equal(document.workspaceFolders.find(folder => folder.id === 'fo_2')?.parentId, 'fo_1')
  })

  it('refuses a move that would create a cycle', () => {
    const context = mint()
    let document = applyFolderOp(blank(), { kind: 'create', name: 'A', parentId: null }, context)
    document = applyFolderOp(document, { kind: 'create', name: 'B', parentId: 'fo_1' }, context)
    assert.throws(
      () => applyFolderOp(document, { kind: 'move', id: 'fo_1', parentId: 'fo_2', index: 0 }, context),
      (error: unknown) => error instanceof OrganizerError && error.code === 'folder-organizer/not-found',
    )
  })

  it('deletes a folder, promotes children and unfiles members', () => {
    const context = mint()
    let document = applyFolderOp(blank(), { kind: 'create', name: 'A', parentId: null }, context)
    document = applyFolderOp(document, { kind: 'create', name: 'Kid', parentId: 'fo_1' }, context)
    document = applyAssignWorkspace(document, 'w1', 'fo_1', undefined)
    const removed = applyFolderOp(document, { kind: 'delete', id: 'fo_1' }, context)
    assert.deepEqual(removed.workspaceFolders.map(folder => [folder.id, folder.parentId]), [['fo_2', null]])
    assert.equal(removed.workspaceAssignments.w1?.folderId, null)
  })
})

describe('applyFolderOp style and rule', () => {
  it('sets and resets icon and colour, dropping the keys on reset', () => {
    const context = mint()
    let document = applyFolderOp(blank(), { kind: 'create', name: 'A', parentId: null }, context)
    document = applyFolderOp(document, { kind: 'setStyle', id: 'fo_1', icon: 'briefcase', color: 'blue' }, context)
    assert.deepEqual([document.workspaceFolders[0]?.icon, document.workspaceFolders[0]?.color], ['briefcase', 'blue'])
    document = applyFolderOp(document, { kind: 'setStyle', id: 'fo_1', icon: null, color: null }, context)
    assert.equal('icon' in (document.workspaceFolders[0] ?? {}), false)
    assert.equal('color' in (document.workspaceFolders[0] ?? {}), false)
  })

  it('sets and clears an auto-file rule', () => {
    const context = mint()
    let document = applyFolderOp(blank(), { kind: 'create', name: 'A', parentId: null }, context)
    document = applyFolderOp(document, { kind: 'setAutoRule', id: 'fo_1', rule: '~/work/*' }, context)
    assert.equal(document.workspaceFolders[0]?.autoRule, '~/work/*')
    document = applyFolderOp(document, { kind: 'setAutoRule', id: 'fo_1', rule: null }, context)
    assert.equal('autoRule' in (document.workspaceFolders[0] ?? {}), false)
  })
})

describe('applyAssignWorkspace', () => {
  it('records a manual assignment at the first position of an empty folder', () => {
    const context = mint()
    let document = applyFolderOp(blank(), { kind: 'create', name: 'A', parentId: null }, context)
    document = applyFolderOp(document, { kind: 'setStyle', id: 'fo_1', icon: 'code', color: 'teal' }, context)
    document = applyAssignWorkspace(document, 'w1', 'fo_1', 2)
    assert.deepEqual(document.workspaceAssignments.w1, { folderId: 'fo_1', order: 0 })
  })

  it('keeps an explicit unfiled entry and rejects a missing folder', () => {
    let document = applyAssignWorkspace(blank(), 'w1', null, undefined)
    assert.equal(document.workspaceAssignments.w1?.folderId, null)
    assert.throws(() => applyAssignWorkspace(document, 'w1', 'ghost', undefined))
  })

  it('inserts between placed members and renumbers the folder', () => {
    const document = withMembers({ w1: 0, w2: 1, w3: 2 })
    const moved = applyAssignWorkspace(document, 'w4', 'fo_1', 1, undefined, ['w1', 'w2', 'w3', 'w4'])
    assert.deepEqual(memberOrders(moved), [['w1', 0], ['w4', 1], ['w2', 2], ['w3', 3]])
  })

  it('reorders a member already placed in the folder', () => {
    const document = withMembers({ w1: 0, w2: 1, w3: 2 })
    const moved = applyAssignWorkspace(document, 'w3', 'fo_1', 0, undefined, ['w1', 'w2', 'w3'])
    assert.deepEqual(memberOrders(moved), [['w3', 0], ['w1', 1], ['w2', 2]])
  })

  it('appends when the index runs past the placed members', () => {
    const document = withMembers({ w1: 0, w2: 1 })
    const moved = applyAssignWorkspace(document, 'w3', 'fo_1', 99, undefined, ['w1', 'w2', 'w3'])
    assert.deepEqual(memberOrders(moved), [['w1', 0], ['w2', 1], ['w3', 2]])
  })

  it('preserves the workspace style across a move into another folder', () => {
    const context = mint()
    let document = applyFolderOp(blank(), { kind: 'create', name: 'A', parentId: null }, context)
    document = applyFolderOp(document, { kind: 'create', name: 'B', parentId: null }, context)
    document = applyAssignWorkspace(document, 'w1', 'fo_2', undefined)
    document = applyAssignWorkspace(document, 'w1', 'fo_2', undefined, { icon: 'rocket', color: 'rose' })
    const moved = applyAssignWorkspace(document, 'w1', 'fo_1', 0, undefined, ['w1'])
    assert.deepEqual(moved.workspaceAssignments.w1, { folderId: 'fo_1', order: 0, icon: 'rocket', color: 'rose' })
  })

  it('breaks duplicate stored orders with the Host registry order', () => {
    const document = withMembers({ w1: 0, w2: 0 })
    // The region renders w2 before w1 because its registry seat comes first.
    const moved = applyAssignWorkspace(document, 'w3', 'fo_1', 1, undefined, ['w2', 'w1', 'w3'])
    assert.deepEqual(memberOrders(moved), [['w2', 0], ['w3', 1], ['w1', 2]])
  })

  it('leaves members the registry no longer knows out of the renumbering', () => {
    const document = withMembers({ ghost: 0, w1: 3 })
    const moved = applyAssignWorkspace(document, 'w2', 'fo_1', 1, undefined, ['w1', 'w2'])
    assert.equal(moved.workspaceAssignments.ghost?.order, 0)
    assert.deepEqual(memberOrders(moved).filter(([id]) => id !== 'ghost'), [['w1', 0], ['w2', 1]])
  })

  it('keeps the current order when no index is given', () => {
    const document = withMembers({ w1: 5, w2: 7 })
    const restyled = applyAssignWorkspace(document, 'w1', 'fo_1', undefined, { icon: 'code', color: null })
    assert.equal(restyled.workspaceAssignments.w1?.order, 5)
    assert.equal(restyled.workspaceAssignments.w2?.order, 7)
    assert.equal(restyled.workspaceAssignments.w1?.icon, 'code')
  })
})

describe('applySessionFolderOp', () => {
  it('creates a session layer on demand and assigns sessions', () => {
    const context = mint()
    let document = applySessionFolderOp(blank(), 'w1', { kind: 'create', name: 'Ideas', parentId: null }, context)
    assert.equal(document.sessionFolders.w1?.folders.length, 1)
    document = applySessionFolderOp(document, 'w1', { kind: 'assignSession', sessionId: 's1', folderId: 'sf_1' }, context)
    assert.equal(document.sessionFolders.w1?.assignments.s1, 'sf_1')
    document = applySessionFolderOp(document, 'w1', { kind: 'assignSession', sessionId: 's1', folderId: null }, context)
    assert.equal('s1' in (document.sessionFolders.w1?.assignments ?? {}), false)
  })

  it('deletes a session folder, promoting children and clearing assignments', () => {
    const context = mint()
    let document = applySessionFolderOp(blank(), 'w1', { kind: 'create', name: 'A', parentId: null }, context)
    document = applySessionFolderOp(document, 'w1', { kind: 'create', name: 'Kid', parentId: 'sf_1' }, context)
    document = applySessionFolderOp(document, 'w1', { kind: 'assignSession', sessionId: 's1', folderId: 'sf_1' }, context)
    document = applySessionFolderOp(document, 'w1', { kind: 'delete', id: 'sf_1' }, context)
    assert.deepEqual(document.sessionFolders.w1?.folders.map(folder => [folder.id, folder.parentId]), [['sf_2', null]])
    assert.equal(document.sessionFolders.w1?.assignments.s1, null)
  })

  it('never touches another workspace session layer', () => {
    const context = mint()
    let document = applySessionFolderOp(blank(), 'w1', { kind: 'create', name: 'A', parentId: null }, context)
    document = applySessionFolderOp(document, 'w2', { kind: 'create', name: 'B', parentId: null }, context)
    assert.equal(document.sessionFolders.w1?.folders[0]?.name, 'A')
    assert.equal(document.sessionFolders.w2?.folders[0]?.name, 'B')
  })
})
