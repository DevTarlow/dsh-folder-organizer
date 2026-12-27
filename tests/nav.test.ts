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

/** A client context whose only service is a fake Sessions service. */
function contextWithSessions(sessions: unknown): Parameters<typeof createNav>[0] {
  return { get: (name: string) => (name === 'sessions' ? sessions : undefined) } as unknown as Parameters<typeof createNav>[0]
}

/** A client context with the workspace picker and create seams. */
function contextWithWorkspaces(options: {
  pickDirectory: () => Promise<string | null>
  create: (input: { path: string }) => Promise<{ workspaceId: string; title: string }>
}): Parameters<typeof createNav>[0] {
  return {
    get: () => undefined,
    uiWorkspace: { pickDirectory: options.pickDirectory },
    workspaces: { create: options.create },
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
    assert.deepEqual(await nav.addWorkspace(), { workspaceId: 'w-new', title: 'New project' })
    assert.deepEqual(paths, ['/work/new'])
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
      desktopFiles: {
        open: async (request: OpenRequest) => {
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
      desktopFiles: {
        open: async () => ({
          ok: false,
          error: { code: 'gateway/bad-request', message: 'Path has no verified Host path' },
        }),
      },
    }))
    await assert.rejects(() => nav.openInFileManager('/work/gone'), /gateway\/bad-request: Path has no verified Host path/)
  })

  it('rejects when the Remote namespace or its opener is absent', async () => {
    await assert.rejects(() => createNav(contextWith(undefined)).openInFileManager('/work/project'), /cannot open local paths/)
    await assert.rejects(() => createNav(contextWith({})).openInFileManager('/work/project'), /cannot open local paths/)
    await assert.rejects(() => createNav(contextWith({ desktopFiles: {} })).openInFileManager('/work/project'), /cannot open local paths/)
  })
})

describe('search', () => {
  it('collects every streamed matches frame and the done frame', async () => {
    const requests: { request: { readonly query: string }; signal: AbortSignal }[] = []
    const nav = createNav(contextWithSessions({
      searchStream: (request: { readonly query: string }, signal: AbortSignal) => (async function* () {
        requests.push({ request, signal })
        yield { type: 'matches' as const, items: [{ sessionId: 's1', snippet: 'first' }] }
        yield { type: 'matches' as const, items: [{ sessionId: 's2', snippet: 'second' }] }
        yield { type: 'done' as const, hasMore: true }
      })(),
    }))
    const controller = new AbortController()
    const search = nav.search
    assert.ok(search)
    assert.deepEqual(await search('needle', controller.signal), {
      items: [
        { sessionId: 's1', snippet: 'first' },
        { sessionId: 's2', snippet: 'second' },
      ],
      hasMore: true,
    })
    assert.deepEqual(requests[0]?.request, { query: 'needle' })
    assert.equal(requests[0]?.signal, controller.signal)
  })

  it('returns an empty answer without a streaming search face', async () => {
    const nav = createNav(contextWithSessions({}))
    assert.deepEqual(await nav.search!('needle', new AbortController().signal), { items: [], hasMore: false })
  })

  it('propagates a stream failure', async () => {
    const nav = createNav(contextWithSessions({
      searchStream: () => (async function* () {
        yield { type: 'matches' as const, items: [] }
        throw new Error('search failed')
      })(),
    }))
    await assert.rejects(() => nav.search!('needle', new AbortController().signal), /search failed/)
  })
})
