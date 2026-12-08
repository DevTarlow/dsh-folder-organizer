/**
 * Tests for the forked native derivations.
 *
 * These lock the behaviours the shipped sidebar guarantees — host order, pinned
 * fronting, archive filtering, blank-session selection, subagent suppression,
 * main-view resolution, recency vs manual ordering — so the replacement can be
 * compared against the original's documented contract.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  currentRowSessionId,
  deriveFlat,
  deriveGroups,
  FLAT_SESSION_ORDER_KEY,
  orderByRecency,
  reconcileManualOrder,
  visibleSessionIds,
  workspaceLabel,
} from '../src/client/native/tree.ts'
import type { SessionListStateLike, SessionRowState, SessionStatusLike, SessionSummaryLike, WorkspaceViewLike } from '../src/client/native/tree.ts'

/** One session summary. */
function summary(id: string, overrides: Partial<SessionSummaryLike> = {}): SessionSummaryLike {
  return { id, title: id, blank: false, running: false, updatedAt: 1, retainedBy: {}, ...overrides }
}

/** One session list snapshot. */
function listOf(
  items: SessionSummaryLike[],
  projectionsBySession: SessionListStateLike['projectionsBySession'] = {},
): SessionListStateLike {
  return {
    ids: items.map(item => item.id),
    byId: Object.fromEntries(items.map(item => [item.id, item])),
    projectionsBySession,
  }
}

/** One workspace. */
function workspace(id: string, sessionIds: string[], path = `/work/${id}`, title = ''): WorkspaceViewLike {
  return { workspaceId: id, path, title, sessionIds, createdAt: '2026-01-01T00:00:00.000Z' }
}

/** Default row state. */
function rowState(overrides: Partial<SessionRowState> = {}): SessionRowState {
  return { pinnedSessionIds: [], archivedSessionIds: [], archivedFilter: 'default', ...overrides }
}

/** No statuses. */
const NO_STATUS: ReadonlyMap<string, SessionStatusLike> = new Map()

describe('orderByRecency', () => {
  it('sorts newest first and breaks ties by id', () => {
    const summaries = {
      a: summary('a', { updatedAt: 10 }),
      b: summary('b', { updatedAt: 30 }),
      c: summary('c', { updatedAt: 10 }),
    }
    assert.deepEqual(orderByRecency(['a', 'b', 'c'], summaries), ['b', 'a', 'c'])
  })

  it('omits members without a summary', () => {
    assert.deepEqual(orderByRecency(['ghost'], {}), [])
  })
})

describe('reconcileManualOrder', () => {
  it('keeps saved order, then pinned new rows, then recency', () => {
    const summaries = {
      a: summary('a', { updatedAt: 10 }),
      b: summary('b', { updatedAt: 20 }),
      c: summary('c', { updatedAt: 30 }),
    }
    const order = reconcileManualOrder(['a', 'b', 'c'], ['c'], summaries, { pinnedSessionIds: ['a'], archivedSessionIds: [] })
    assert.deepEqual(order, ['a', 'c', 'b'])
  })

  it('never re-adds an archived id through the pin list', () => {
    const summaries = { a: summary('a'), b: summary('b') }
    const order = reconcileManualOrder(['a', 'b'], undefined, summaries, { pinnedSessionIds: ['a'], archivedSessionIds: ['a'] })
    assert.deepEqual(order, ['b', 'a'])
  })
})

describe('visibleSessionIds', () => {
  it('hides other blanks, subagent and side children, and archives by default', () => {
    const list = listOf([
      summary('main', { retainedBy: { mainView: 1 } }),
      summary('blank', { blank: true }),
      summary('child', { origin: 'subagent', parentId: 'main' }),
      summary('side', { origin: 'side', parentId: 'main' }),
      summary('old', {}),
    ])
    const visible = visibleSessionIds(list, rowState({ archivedSessionIds: ['old'] }))
    assert.deepEqual(visible, ['main'])
  })

  it('shows archives when the filter asks for them', () => {
    const list = listOf([summary('a'), summary('b')])
    assert.deepEqual(visibleSessionIds(list, rowState({ archivedSessionIds: ['b'], archivedFilter: 'show' })), ['a', 'b'])
    assert.deepEqual(visibleSessionIds(list, rowState({ archivedSessionIds: ['b'], archivedFilter: 'only' })), ['b'])
  })
})

describe('currentRowSessionId', () => {
  it('returns the main-view session', () => {
    const list = listOf([summary('a'), summary('b', { retainedBy: { mainView: 1 } })])
    assert.equal(currentRowSessionId(list), 'b')
  })

  it('walks up out of a subagent session', () => {
    const list = listOf([
      summary('parent'),
      summary('child', { origin: 'subagent', parentId: 'parent', retainedBy: { mainView: 2 } }),
    ])
    assert.equal(currentRowSessionId(list), 'parent')
  })

  it('terminates on a missing parent', () => {
    const list = listOf([summary('child', { origin: 'subagent', parentId: 'ghost', retainedBy: { mainView: 1 } })])
    assert.equal(currentRowSessionId(list), 'child')
  })
})

describe('deriveGroups', () => {
  it('keeps host workspace order and appends the ungrouped bucket', () => {
    const list = listOf([summary('s1'), summary('stray')])
    const groups = deriveGroups(list, [workspace('w1', ['s1']), workspace('w2', [])], rowState(), NO_STATUS)
    assert.deepEqual(groups.map(group => group.key), ['w1', 'w2', ''])
    assert.deepEqual(groups[2]?.sessions.map(row => row.id), ['stray'])
  })

  it('labels a workspace from its title, then its directory name', () => {
    const list = listOf([])
    const titled = deriveGroups(list, [workspace('w1', [], '/a/b', 'My work')], rowState(), NO_STATUS)
    assert.equal(titled[0]?.label, 'My work')
    const untitled = deriveGroups(list, [workspace('w2', [], '/a/b')], rowState(), NO_STATUS)
    assert.equal(untitled[0]?.label, 'b')
    assert.equal(workspaceLabel(workspace('w3', [], '/')), '/')
  })

  it('fronts pinned rows inside their workspace', () => {
    const list = listOf([summary('a', { updatedAt: 3 }), summary('b', { updatedAt: 2 }), summary('c', { updatedAt: 1 })])
    const groups = deriveGroups(list, [workspace('w1', ['a', 'b', 'c'])], rowState({ pinnedSessionIds: ['c'] }), NO_STATUS)
    assert.deepEqual(groups[0]?.sessions.map(row => row.id), ['c', 'a', 'b'])
  })

  it('orders by recency when asked', () => {
    const list = listOf([summary('old', { updatedAt: 1 }), summary('new', { updatedAt: 9 })])
    const groups = deriveGroups(list, [workspace('w1', ['old', 'new'])], rowState(), NO_STATUS, 'updated')
    assert.deepEqual(groups[0]?.sessions.map(row => row.id), ['new', 'old'])
  })

  it('keeps saved manual order when asked', () => {
    const list = listOf([summary('a', { updatedAt: 1 }), summary('b', { updatedAt: 9 })])
    const groups = deriveGroups(
      list,
      [workspace('w1', ['a', 'b'])],
      rowState(),
      NO_STATUS,
      'manual',
      { byAccount: { w1: ['b', 'a'] } },
    )
    assert.deepEqual(groups[0]?.sessions.map(row => row.id), ['b', 'a'])
  })

  it('drops groups with no visible member under the archived-only filter', () => {
    const list = listOf([summary('a')])
    const groups = deriveGroups(list, [workspace('w1', ['a'])], rowState({ archivedFilter: 'only' }), NO_STATUS)
    assert.deepEqual(groups, [])
  })

  it('projects the per-session flags from the status table', () => {
    const list = listOf([summary('a', { running: false })])
    const statuses = new Map([['a', { running: true, completionUnread: true, pendingInteraction: { kind: 'approval' } }]])
    const groups = deriveGroups(list, [workspace('w1', ['a'])], rowState(), statuses)
    const row = groups[0]?.sessions[0]
    assert.equal(row?.running, true)
    assert.equal(row?.completed, true)
    assert.equal(row?.pendingInteraction, 'approval')
  })

  it('fills cwd from the projection, then the header directory', () => {
    const list = listOf(
      [summary('a', { cwd: '/header' }), summary('b', { cwd: '/header' })],
      { a: { values: { workingDirectory: '/projected' } } },
    )
    const groups = deriveGroups(list, [workspace('w1', ['a', 'b'])], rowState(), NO_STATUS)
    assert.equal(groups[0]?.sessions[0]?.cwd, '/projected')
    assert.equal(groups[0]?.sessions[1]?.cwd, '/header')
  })
})

describe('deriveFlat', () => {
  it('orders by recency or by the saved flat account', () => {
    const list = listOf([summary('a', { updatedAt: 1 }), summary('b', { updatedAt: 9 })])
    const recent = deriveFlat(list, rowState(), NO_STATUS, 'updated', { byAccount: {} })
    assert.deepEqual(recent.map(row => row.id), ['b', 'a'])
    const manual = deriveFlat(list, rowState(), NO_STATUS, 'manual', { byAccount: { [FLAT_SESSION_ORDER_KEY]: ['a', 'b'] } })
    assert.deepEqual(manual.map(row => row.id), ['a', 'b'])
  })

  it('fronts pinned rows in the flat list too', () => {
    const list = listOf([summary('a', { updatedAt: 9 }), summary('b', { updatedAt: 1 })])
    const rows = deriveFlat(list, rowState({ pinnedSessionIds: ['b'] }), NO_STATUS, 'updated', { byAccount: {} })
    assert.deepEqual(rows.map(row => row.id), ['b', 'a'])
  })
})

describe('current session marking', () => {
  it('marks only the main-view session on workspace rows', () => {
    const list = listOf([summary('a'), summary('b', { retainedBy: { mainView: 1 } })])
    const groups = deriveGroups(list, [workspace('w1', ['a', 'b'])], rowState(), NO_STATUS)
    assert.deepEqual(groups[0]?.sessions.map(row => [row.id, row.current]), [['a', false], ['b', true]])
  })

  it('marks the workspace row that contains the main-view session', () => {
    const list = listOf([summary('a'), summary('b', { retainedBy: { mainView: 1 } })])
    const groups = deriveGroups(
      list,
      [workspace('w1', ['a']), workspace('w2', ['b'])],
      rowState(),
      NO_STATUS,
    )
    assert.deepEqual(groups.map(group => group.containsCurrent), [false, true])
    assert.deepEqual(groups[1]?.sessions.map(row => row.current), [true])
  })

  it('marks the parent row after walking out of a subagent session', () => {
    const list = listOf([
      summary('parent'),
      summary('child', { origin: 'subagent', parentId: 'parent', retainedBy: { mainView: 1 } }),
    ])
    const groups = deriveGroups(list, [workspace('w1', ['parent'])], rowState(), NO_STATUS)
    assert.deepEqual(groups[0]?.sessions.map(row => [row.id, row.current]), [['parent', true]])
  })

  it('marks it in the flat list too', () => {
    const list = listOf([summary('a'), summary('b', { retainedBy: { mainView: 1 } })])
    const rows = deriveFlat(list, rowState(), NO_STATUS, 'updated', { byAccount: {} })
    assert.deepEqual(rows.map(row => [row.id, row.current]), [['a', false], ['b', true]])
  })

  it('marks nothing when no session is retained by the main view', () => {
    const list = listOf([summary('a'), summary('b')])
    const rows = deriveFlat(list, rowState(), NO_STATUS, 'updated', { byAccount: {} })
    assert.deepEqual(rows.map(row => row.current), [false, false])
  })
})
