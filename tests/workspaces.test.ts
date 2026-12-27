/**
 * Host workspace lookup tests: each workspace directory comes from the main
 * directory of its default environment.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { listWorkspaces } from '../src/host/index.ts'

/** A Host context whose only service is a fake workspace registry. */
function contextWithRegistry(registry: unknown): Parameters<typeof listWorkspaces>[0] {
  return {
    get: (name: string) => (name === 'workspaceRegistry' ? registry : undefined),
  } as unknown as Parameters<typeof listWorkspaces>[0]
}

describe('listWorkspaces', () => {
  it('resolves every workspace through its default environment', () => {
    const ctx = contextWithRegistry({
      list: () => [
        { id: 'w1', defaultEnvironmentId: 'e1' },
        { id: 'w2', defaultEnvironmentId: 'e2' },
      ],
      environments: {
        mainDirectory: (id: string) => (id === 'e1' ? '/work/alpha' : '/work/beta'),
      },
    })
    assert.deepEqual(listWorkspaces(ctx), [
      { id: 'w1', path: '/work/alpha' },
      { id: 'w2', path: '/work/beta' },
    ])
  })

  it('returns no workspaces while the registry is unavailable', () => {
    assert.deepEqual(listWorkspaces(contextWithRegistry(undefined)), [])
  })
})
