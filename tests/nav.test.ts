/**
 * Navigation tests: the workspace-directory opener's request shape and its
 * failure paths, exercised over a partial client context.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createNav } from '../src/client/nav.ts'

/** One recorded open request. */
interface OpenRequest {
  readonly path: string
}

/** A client context whose only service is a fake Remote namespace. */
function contextWith(remote: unknown): Parameters<typeof createNav>[0] {
  return { get: (name: string) => (name === 'remote' ? remote : undefined) } as unknown as Parameters<typeof createNav>[0]
}

/** A client context with the workspace picker, list, and create seams. */
function contextWithWorkspaces(options: {
  pickDirectory: () => Promise<string | null>
  create: (input: { path: string }) => Promise<{ workspaceId: string; title: string }>
  known?: readonly string[]
}): Parameters<typeof createNav>[0] {
  return {
    get: () => undefined,
    uiWorkspace: { pickDirectory: options.pickDirectory },
    workspaces: {
      create: options.create,
      list: {
        getSnapshot: () => ({
          items: (options.known ?? []).map(workspaceId => ({ workspaceId })),
        }),
      },
    },
  } as unknown as Parameters<typeof createNav>[0]
}

describe('addWorkspace', () => {
  it('returns the created workspace and forwards the picked path', async () => {
    const paths: string[] = []
    const nav = createNav(contextWithWorkspaces({
      pickDirectory: async () => '/work/new',
      create: async (input) => {
        paths.push(input.path)
        return { workspaceId: 'w-new', title: 'New project' }
      },
    }))
    assert.deepEqual(await nav.addWorkspace(), { workspaceId: 'w-new', title: 'New project', created: true })
    assert.deepEqual(paths, ['/work/new'])
  })

  it('reports a directory that is already a workspace as not created', async () => {
    const nav = createNav(contextWithWorkspaces({
      pickDirectory: async () => '/work/old',
      known: ['w-old'],
      create: async () => ({ workspaceId: 'w-old', title: 'Old project' }),
    }))
    assert.deepEqual(await nav.addWorkspace(), { workspaceId: 'w-old', title: 'Old project', created: false })
  })

  it('returns null and creates nothing when the picker is cancelled', async () => {
    let created = false
    const nav = createNav(contextWithWorkspaces({
      pickDirectory: async () => null,
      create: async () => {
        created = true
        return { workspaceId: 'w-new', title: 'New project' }
      },
    }))
    assert.equal(await nav.addWorkspace(), null)
    assert.equal(created, false)
  })

  it('propagates a create failure', async () => {
    const nav = createNav(contextWithWorkspaces({
      pickDirectory: async () => '/work/new',
      create: async () => { throw new Error('workspace create failed') },
    }))
    await assert.rejects(() => nav.addWorkspace(), /workspace create failed/)
  })
})

describe('openInFileManager', () => {
  it('asks the Host to open the directory itself', async () => {
    const requests: OpenRequest[] = []
    const nav = createNav(contextWith({
      session: {
        openWorkspacePath: async (request: OpenRequest) => {
          requests.push(request)
          return { ok: true, value: { opened: true } }
        },
      },
    }))
    await nav.openInFileManager('/work/project')
    assert.deepEqual(requests, [{ path: '/work/project' }])
  })

  it('rejects with the Host failure so the region can report it', async () => {
    const nav = createNav(contextWith({
      session: {
        openWorkspacePath: async () => ({
          ok: false,
          error: { code: 'gateway/bad-request', message: 'Path has no verified Host path' },
        }),
      },
    }))
    await assert.rejects(() => nav.openInFileManager('/work/gone'), /gateway\/bad-request: Path has no verified Host path/)
  })

  it('rejects when the Remote namespace or its opener is absent', async () => {
    await assert.rejects(() => createNav(contextWith(undefined)).openInFileManager('/work/project'), /cannot open local paths/)
    await assert.rejects(() => createNav(contextWith({ session: {} })).openInFileManager('/work/project'), /cannot open local paths/)
  })
})
