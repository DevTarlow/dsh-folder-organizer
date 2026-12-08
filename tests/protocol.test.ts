/**
 * Wire-contract tests: channel shape and one accept/reject pair per endpoint.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assignWorkspaceRequestSchema,
  ENDPOINTS,
  folderOpSchema,
  importConfigRequestSchema,
  isEndpoint,
  mutateFoldersRequestSchema,
  mutateSessionFoldersRequestSchema,
  ORGANIZER_CHANNEL,
  REQUEST_SCHEMAS,
  sessionFolderOpSchema,
} from '../src/shared/protocol.ts'

describe('channel', () => {
  it('is one absolute segment accepted by the Host channel pattern', () => {
    assert.match(ORGANIZER_CHANNEL, /^\/[A-Za-z0-9._~-]+$/)
    assert.notEqual(ORGANIZER_CHANNEL, '/api')
  })

  it('exposes exactly the six endpoints and rejects anything else', () => {
    assert.deepEqual(Object.keys(REQUEST_SCHEMAS).sort(), [
      'assignWorkspace',
      'exportConfig',
      'getState',
      'importConfig',
      'mutateFolders',
      'mutateSessionFolders',
    ])
    assert.equal(isEndpoint('getState'), true)
    assert.equal(isEndpoint('nope'), false)
    assert.equal(isEndpoint('toString'), false)
    assert.equal(ENDPOINTS.mutateFolders, 'mutateFolders')
  })
})

describe('folder operations', () => {
  it('accepts create, rename, delete, move, style and rule ops', () => {
    const ops: unknown[] = [
      { kind: 'create', name: 'Work', parentId: null },
      { kind: 'create', name: 'Work', parentId: 'p', index: 0, icon: 'folder', color: 'blue' },
      { kind: 'rename', id: 'a', name: 'Renamed' },
      { kind: 'delete', id: 'a' },
      { kind: 'move', id: 'a', parentId: 'b', index: 2 },
      { kind: 'setStyle', id: 'a', icon: null, color: null },
      { kind: 'setAutoRule', id: 'a', rule: '~/work/*' },
      { kind: 'setAutoRule', id: 'a', rule: null },
    ]
    for (const op of ops) assert.equal(folderOpSchema.safeParse(op).success, true, JSON.stringify(op))
  })

  it('rejects an unknown kind, a missing name and a negative index', () => {
    assert.equal(folderOpSchema.safeParse({ kind: 'explode', id: 'a' }).success, false)
    assert.equal(folderOpSchema.safeParse({ kind: 'create', name: '', parentId: null }).success, false)
    assert.equal(folderOpSchema.safeParse({ kind: 'move', id: 'a', parentId: null, index: -1 }).success, false)
  })

  it('accepts every session op including assignment, but no auto rules', () => {
    assert.equal(sessionFolderOpSchema.safeParse({ kind: 'assignSession', sessionId: 's', folderId: null }).success, true)
    assert.equal(sessionFolderOpSchema.safeParse({ kind: 'setAutoRule', id: 'a', rule: 'x' }).success, false)
  })

  it('wraps ops in the mutateFolders payload', () => {
    assert.equal(mutateFoldersRequestSchema.safeParse({ op: { kind: 'delete', id: 'a' } }).success, true)
    assert.equal(mutateFoldersRequestSchema.safeParse({ op: null }).success, false)
    assert.equal(mutateFoldersRequestSchema.safeParse({}).success, false)
  })
})

describe('other endpoints', () => {
  it('validates workspace assignment', () => {
    assert.equal(assignWorkspaceRequestSchema.safeParse({ workspaceId: 'w', folderId: null }).success, true)
    assert.equal(assignWorkspaceRequestSchema.safeParse({ workspaceId: 'w', folderId: 'f', index: 3 }).success, true)
    assert.equal(assignWorkspaceRequestSchema.safeParse({ workspaceId: '', folderId: null }).success, false)
  })

  it('validates a session-folder mutation payload', () => {
    assert.equal(mutateSessionFoldersRequestSchema.safeParse({
      workspaceId: 'w',
      op: { kind: 'create', name: 'Ideas', parentId: null },
    }).success, true)
    assert.equal(mutateSessionFoldersRequestSchema.safeParse({ workspaceId: 'w' }).success, false)
  })

  it('caps an imported backup size', () => {
    assert.equal(importConfigRequestSchema.safeParse({ json: '{}' }).success, true)
    assert.equal(importConfigRequestSchema.safeParse({ json: 'x'.repeat(4 * 1024 * 1024 + 1) }).success, false)
  })
})
