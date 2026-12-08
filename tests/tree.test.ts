/**
 * Pure tree-engine tests: ordering, recovery, non-destructive moves and deletes,
 * and auto-file rule matching. Runs under `node --test` with no dependencies.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildForest,
  compileAutoRule,
  deleteFolder,
  isDescendantOf,
  isTreeError,
  matchAutoRule,
  moveFolder,
  normalizeOrders,
  stableStringify,
} from '../src/shared/tree.ts'
import type { TreeError } from '../src/shared/tree.ts'

/** One folder fixture. */
interface F {
  id: string
  parentId: string | null
  order: number
  name?: string
}

const folders = (...items: [string, string | null, number][]): F[] =>
  items.map(([id, parentId, order]) => ({ id, parentId, order, name: id }))

/** Assert a move succeeded and return its folder list. */
function moved(result: readonly F[] | TreeError): readonly F[] {
  assert.ok(Array.isArray(result), `expected folders, got ${JSON.stringify(result)}`)
  return result
}

/** Assert a move failed with a specific reason. */
function failed(result: readonly F[] | TreeError): TreeError {
  assert.ok(isTreeError(result), 'expected a TreeError')
  return result
}

describe('normalizeOrders', () => {
  it('rewrites each sibling bucket to contiguous orders while keeping entry order', () => {
    const input = folders(['a', null, 5], ['b', null, 9], ['c', 'a', 3], ['d', 'a', 7])
    const output = normalizeOrders(input)
    assert.deepEqual(output.map(folder => folder.order), [0, 1, 0, 1])
    assert.deepEqual(output.map(folder => folder.id), ['a', 'b', 'c', 'd'])
    assert.equal(output.length, input.length)
  })

  it('returns the same objects when already normal', () => {
    const input = folders(['a', null, 0], ['b', null, 1])
    const output = normalizeOrders(input)
    assert.equal(output[0], input[0])
    assert.equal(output[1], input[1])
  })
})

describe('buildForest', () => {
  it('sorts siblings by order then id', () => {
    const forest = buildForest(folders(['b', null, 0], ['a', null, 0], ['c', null, 1]))
    assert.deepEqual(forest.map(node => node.id), ['a', 'b', 'c'])
  })

  it('nests children under their parent', () => {
    const forest = buildForest(folders(['root', null, 0], ['kid', 'root', 0], ['grandkid', 'kid', 0]))
    assert.equal(forest.length, 1)
    assert.equal(forest[0]?.children[0]?.id, 'kid')
    assert.equal(forest[0]?.children[0]?.children[0]?.id, 'grandkid')
  })

  it('recovers an orphan parent to the root', () => {
    const forest = buildForest(folders(['orphan', 'missing', 2]))
    assert.deepEqual(forest.map(node => node.id), ['orphan'])
  })

  it('recovers a two-folder cycle by promoting the lowest id', () => {
    const forest = buildForest(folders(['x', 'y', 0], ['y', 'x', 0]))
    assert.equal(forest.length, 1)
    assert.equal(forest[0]?.id, 'x')
    assert.equal(forest[0]?.children[0]?.id, 'y')
  })

  it('recovers a longer cycle deterministically', () => {
    const forest = buildForest(folders(['c', 'b', 0], ['b', 'a', 0], ['a', 'c', 0]))
    assert.equal(forest.length, 1)
    assert.equal(forest[0]?.id, 'a')
  })

  it('treats a self-parent as a root', () => {
    const forest = buildForest(folders(['self', 'self', 0]))
    assert.deepEqual(forest.map(node => node.id), ['self'])
  })

  it('drops duplicate ids, keeping the first', () => {
    const forest = buildForest(folders(['dup', null, 0], ['dup', null, 1]))
    assert.equal(forest.length, 1)
    assert.equal(forest[0]?.order, 0)
  })

  it('is deterministic for identical input', () => {
    const input = folders(['b', null, 0], ['a', null, 0], ['c', 'a', 0])
    assert.deepEqual(buildForest(input), buildForest(input))
  })
})

describe('isDescendantOf', () => {
  it('answers for direct and deep descendants and never for self', () => {
    const list = folders(['a', null, 0], ['b', 'a', 0], ['c', 'b', 0])
    assert.equal(isDescendantOf(list, 'b', 'a'), true)
    assert.equal(isDescendantOf(list, 'c', 'a'), true)
    assert.equal(isDescendantOf(list, 'a', 'a'), false)
    assert.equal(isDescendantOf(list, 'a', 'c'), false)
  })

  it('terminates on a malformed cycle', () => {
    const list = folders(['a', 'b', 0], ['b', 'a', 0])
    assert.equal(isDescendantOf(list, 'a', 'zz'), false)
  })
})

describe('moveFolder', () => {
  it('reorders inside the same parent and renumbers siblings', () => {
    const list = folders(['a', null, 0], ['b', null, 1], ['c', null, 2])
    const result = moved(moveFolder(list, 'c', null, 0))
    assert.deepEqual(result.map(folder => [folder.id, folder.order]), [['a', 1], ['b', 2], ['c', 0]])
  })

  it('reparents and renumbers both buckets', () => {
    const list = folders(['root', null, 0], ['a', null, 0], ['b', null, 1], ['kid', 'root', 0])
    const result = moved(moveFolder(list, 'b', 'root', 1))
    const byId = new Map(result.map(folder => [folder.id, folder]))
    assert.equal(byId.get('b')?.parentId, 'root')
    assert.equal(byId.get('b')?.order, 1)
    assert.equal(byId.get('a')?.order, 0)
    assert.equal(byId.get('kid')?.order, 0)
  })

  it('clamps an out-of-range index', () => {
    const list = folders(['a', null, 0], ['b', null, 1], ['c', null, 2])
    const result = moved(moveFolder(list, 'a', null, 99))
    assert.equal(result.find(folder => folder.id === 'a')?.order, 2)
  })

  it('rejects self-parenting', () => {
    assert.deepEqual(failed(moveFolder(folders(['a', null, 0]), 'a', 'a', 0)), { error: 'self-parent' })
  })

  it('rejects moving an ancestor into its own descendant', () => {
    const list = folders(['a', null, 0], ['b', 'a', 0], ['c', 'b', 0])
    assert.deepEqual(failed(moveFolder(list, 'a', 'c', 0)), { error: 'cycle' })
  })

  it('rejects a missing source or target parent', () => {
    assert.deepEqual(failed(moveFolder(folders(['a', null, 0]), 'zz', null, 0)), { error: 'not-found' })
    assert.deepEqual(failed(moveFolder(folders(['a', null, 0]), 'a', 'zz', 0)), { error: 'parent-not-found' })
  })
})

describe('deleteFolder', () => {
  it('promotes children one level into the deleted slot', () => {
    const list = folders(['p', null, 0], ['x', 'p', 0], ['y', 'p', 1], ['q', null, 1])
    const assignments = { w1: { folderId: 'p' }, w2: { folderId: 'x' } }
    const result = deleteFolder(list, assignments, 'p')
    assert.equal(result.found, true)
    assert.deepEqual(result.promoted.sort(), ['x', 'y'])
    assert.deepEqual(result.unfiled, ['w1'])
    const byId = new Map(result.folders.map(folder => [folder.id, folder]))
    assert.equal(byId.get('x')?.parentId, null)
    assert.equal(byId.get('y')?.parentId, null)
    assert.equal(result.assignments.w1?.folderId, null)
    assert.equal(result.assignments.w2?.folderId, 'x')
    assert.deepEqual(result.folders.filter(folder => folder.parentId === null).map(folder => folder.id), ['x', 'y', 'q'])
  })

  it('normalizes the surviving sibling order', () => {
    const list = folders(['a', null, 0], ['b', null, 1], ['c', null, 2])
    const result = deleteFolder(list, {}, 'b')
    assert.deepEqual(result.folders.map(folder => [folder.id, folder.order]), [['a', 0], ['c', 1]])
  })

  it('reports a missing folder without changing anything', () => {
    const list = folders(['a', null, 0])
    const result = deleteFolder(list, { w: { folderId: 'a' } }, 'zz')
    assert.equal(result.found, false)
    assert.deepEqual(result.folders, list)
    assert.equal(result.assignments.w?.folderId, 'a')
  })
})

describe('auto-file rules', () => {
  const home = '/home/tarlow'

  it('matches a prefix on a segment boundary only', () => {
    const matcher = compileAutoRule('/work', home)
    assert.ok(matcher)
    assert.equal(matcher('/work'), true)
    assert.equal(matcher('/work/a/b'), true)
    assert.equal(matcher('/workbench'), false)
    assert.equal(matcher('/workshop/x'), false)
  })

  it('treats a trailing /* as "this directory and anything under it"', () => {
    const matcher = compileAutoRule('/work/*', home)
    assert.ok(matcher)
    assert.equal(matcher('/work'), true)
    assert.equal(matcher('/work/a'), true)
    assert.equal(matcher('/work/a/b'), true)
    assert.equal(matcher('/work-other'), false)
  })

  it('expands a leading tilde', () => {
    const matcher = compileAutoRule('~/work/*', home)
    assert.ok(matcher)
    assert.equal(matcher('/home/tarlow/work/demo'), true)
    assert.equal(matcher('/home/tarlow/workbench'), false)
  })

  it('keeps a single star inside one path segment', () => {
    const matcher = compileAutoRule('/work/*-app', home)
    assert.ok(matcher)
    assert.equal(matcher('/work/my-app'), true)
    assert.equal(matcher('/work/my/app'), false)
    assert.equal(matcher('/work/my-app/x'), false)
  })

  it('lets a double star cross separators', () => {
    const matcher = compileAutoRule('/work/**/app', home)
    assert.ok(matcher)
    assert.equal(matcher('/work/app'), false)
    assert.equal(matcher('/work/a/b/app'), true)
  })

  it('picks the longest matching rule', () => {
    const claimed = matchAutoRule('/home/tarlow/work/client/app', [
      { id: 'broad', order: 0, autoRule: '~/work/*' },
      { id: 'narrow', order: 5, autoRule: '~/work/client/*' },
    ], home)
    assert.equal(claimed, 'narrow')
  })

  it('falls back to order then id for equal-length rules', () => {
    const claimed = matchAutoRule('/srv/a/b', [
      { id: 'b', order: 1, autoRule: '/srv/*' },
      { id: 'a', order: 1, autoRule: '/srv/*' },
    ])
    assert.equal(claimed, 'a')
  })

  it('ignores folders without a rule and non-matching paths', () => {
    assert.equal(matchAutoRule('/srv/a', [{ id: 'x', order: 0 }]), undefined)
    assert.equal(matchAutoRule('/srv/a', [{ id: 'x', order: 0, autoRule: '~/nope/*' }], home), undefined)
    assert.equal(matchAutoRule('', [{ id: 'x', order: 0, autoRule: '/*' }]), undefined)
  })
})

describe('stableStringify', () => {
  it('orders keys recursively and ends with a newline', () => {
    assert.equal(stableStringify({ b: 1, a: [{ d: 2, c: 3 }] }), '{\n  "a": [\n    {\n      "c": 3,\n      "d": 2\n    }\n  ],\n  "b": 1\n}\n')
  })
})
