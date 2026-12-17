/**
 * Projection tests: the zero-folder fallback, folder nesting, unfiled bucketing,
 * auto-file membership, session folders, activity roll-up and the local filter.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  capSessionList,
  collectFolderIds,
  collapseView,
  expandView,
  foldSessionList,
  resolveSessionListLimit,
  SESSION_LIST_LIMITS,
  SESSION_LIST_LIMIT,
  project,
  rollUpSessions,
  suggestAutoRule,
  UNFILED_NODE_ID,
  UNGROUPED_NODE_ID,
  workspacesMatchingRule,
  workspacesShadowedByRule,
  workspaceEndIndex,
  workspaceInsertIndex,
} from '../src/shared/organize.ts'
import type { CollapseView, NativeGroupFacts, NativeSessionRow, WorkspaceNode } from '../src/shared/organize.ts'
import { emptyDocument } from '../src/shared/schema.ts'
import type { Folder, OrganizerDocument, SessionFolder } from '../src/shared/schema.ts'

/** Build one session row. */
function session(id: string, overrides: Partial<NativeSessionRow> = {}): NativeSessionRow {
  return {
    id,
    title: id,
    blank: false,
    current: false,
    running: false,
    runningSubagentCount: 0,
    completed: false,
    failed: false,
    pinned: false,
    archived: false,
    updatedAt: 1,
    ...overrides,
  }
}

/** Build one native group. */
function group(workspaceId: string, label: string, sessions: NativeSessionRow[], path?: string): NativeGroupFacts {
  return { key: workspaceId, workspaceId, label, containsCurrent: false, sessions, ...(path === undefined ? {} : { path }) }
}

/** Build the ungrouped bucket. */
function ungrouped(sessions: NativeSessionRow[]): NativeGroupFacts {
  return { key: '', label: 'Ungrouped', containsCurrent: false, sessions }
}

/** Build one stored folder. */
function folder(id: string, parentId: string | null, order: number, extra: Partial<Folder> = {}): Folder {
  return { id, parentId, order, name: id, ...extra }
}

/** Build one stored session folder. */
function sessionFolder(id: string, parentId: string | null, order: number): SessionFolder {
  return { id, parentId, order, name: id }
}

/** A document with the given overrides. */
function doc(overrides: Partial<OrganizerDocument>): OrganizerDocument {
  return { ...emptyDocument(), ...overrides }
}

/** The projected root list. */
type ProjectNodes = ReturnType<typeof project>['nodes']

/** Flatten a tree into `kind:id` strings, for compact assertions. */
function outline(nodes: ProjectNodes): string[] {
  const out: string[] = []
  const walk = (items: readonly any[], depth: number): void => {
    for (const item of items) {
      out.push(`${'  '.repeat(depth)}${item.kind}:${item.id}`)
      if (item.kind === 'folder' || item.kind === 'unfiled') walk(item.children, depth + 1)
      if (item.kind === 'workspace') walk(item.sessionFolders, depth + 1)
    }
  }
  walk(nodes, 0)
  return out
}

/** Quiet rows named `s1..sn`. */
function quiet(count: number): NativeSessionRow[] {
  return Array.from({ length: count }, (_, index) => session(`s${index + 1}`))
}

describe('rollUpSessions', () => {
  it('counts running, pending and unread separately', () => {
    assert.deepEqual(rollUpSessions([
      session('a', { running: true }),
      session('b', { runningSubagentCount: 1, pendingInteraction: 'approval' }),
      session('c', { completed: true }),
      session('d'),
    ]), { running: 2, pending: 1, unread: 1, total: 4 })
  })
})

describe('capSessionList', () => {
  it('keeps a list at the limit whole', () => {
    const rows = quiet(SESSION_LIST_LIMIT)
    assert.deepEqual(capSessionList(rows), { visible: rows, hidden: 0 })
  })

  it('hides the quiet tail beyond the limit and preserves order', () => {
    const rows = quiet(SESSION_LIST_LIMIT + 3)
    const result = capSessionList(rows)
    assert.deepEqual(result.visible.map(row => row.id), ['s1', 's2', 's3', 's4', 's5'])
    assert.equal(result.hidden, 3)
  })

  it('never hides a row asking for you, a pin, or your place', () => {
    const rows = [
      ...quiet(SESSION_LIST_LIMIT),
      session('current', { current: true }),
      session('pinned', { pinned: true }),
      session('running', { running: true }),
      session('subagent', { runningSubagentCount: 1 }),
      session('waiting', { pendingInteraction: 'approval' }),
      session('unread', { completed: true }),
      session('failed', { failed: true }),
      session('quiet-tail'),
    ]
    const result = capSessionList(rows)
    assert.deepEqual(result.visible.map(row => row.id), [
      's1', 's2', 's3', 's4', 's5',
      'current', 'pinned', 'running', 'subagent', 'waiting', 'unread', 'failed',
    ])
    assert.equal(result.hidden, 1)
  })

  it('counts only quiet rows against the limit', () => {
    const rows = [
      session('pinned', { pinned: true }),
      ...quiet(4),
      session('running', { running: true }),
      session('quiet-tail-a'),
      session('quiet-tail-b'),
    ]
    assert.equal(rows.length, 8)
    const result = capSessionList(rows)
    assert.deepEqual(result.visible.map(row => row.id), [
      'pinned', 's1', 's2', 's3', 's4', 'running', 'quiet-tail-a',
    ])
    assert.equal(result.hidden, 1)
  })

  it('renders everything under an infinite limit', () => {
    const rows = quiet(SESSION_LIST_LIMIT + 4)
    assert.deepEqual(capSessionList(rows, Number.POSITIVE_INFINITY), { visible: rows, hidden: 0 })
  })

  it('has nothing to hide in an empty list', () => {
    assert.deepEqual(capSessionList([]), { visible: [], hidden: 0 })
  })
})

describe('foldSessionList', () => {
  it('renders every row of an expanded list and still reports the hidden count', () => {
    const rows = quiet(SESSION_LIST_LIMIT + 3)
    const result = foldSessionList(rows, SESSION_LIST_LIMIT, true)
    assert.deepEqual(result.visible, rows)
    assert.equal(result.hidden, 3)
    assert.equal(result.expander, true)
  })

  it('emits no expander for a list exactly at the limit', () => {
    const rows = quiet(SESSION_LIST_LIMIT)
    const result = foldSessionList(rows, SESSION_LIST_LIMIT, false)
    assert.deepEqual(result.visible, rows)
    assert.equal(result.hidden, 0)
    assert.equal(result.expander, false)
  })

  it('emits no expander under an infinite limit', () => {
    const rows = quiet(SESSION_LIST_LIMIT + 4)
    const result = foldSessionList(rows, Number.POSITIVE_INFINITY, false)
    assert.deepEqual(result.visible, rows)
    assert.equal(result.hidden, 0)
    assert.equal(result.expander, false)
  })
})

describe('collapseView and expandView', () => {
  it('collapse all empties the opened session lists', () => {
    const next = collapseView(
      { collapsed: ['folder-a'], expanded: ['workspace:w1', 'sessionFolder:sf1'] },
      ['folder-a', 'folder-b'],
    )
    assert.deepEqual(next.collapsed, ['folder-a', 'folder-b'])
    assert.deepEqual(next.expanded, [])
  })

  it('expand all only clears collapsed and leaves expanded untouched', () => {
    const next = expandView({ collapsed: ['folder-a', 'sf1'], expanded: ['workspace:w1'] })
    assert.deepEqual(next.collapsed, [])
    assert.deepEqual(next.expanded, ['workspace:w1'])
  })

  it('expand all tolerates a view stored before the field existed', () => {
    // Persistence replaces the whole state, so an older document rehydrates
    // without `expanded` despite the type.
    const legacy = { collapsed: ['folder-a'], expanded: undefined } as unknown as CollapseView
    assert.deepEqual(expandView(legacy), { collapsed: [], expanded: [] })
  })

  it('round-trips the original view when collapse all is followed by expand all', () => {
    const original = { collapsed: [], expanded: [] }
    const collapsed = collapseView(original, ['folder-a', 'sf1'])
    assert.deepEqual(expandView(collapsed), original)
  })
})

describe('resolveSessionListLimit', () => {
  it('keeps every offered cap', () => {
    for (const limit of SESSION_LIST_LIMITS) assert.equal(resolveSessionListLimit(limit), limit)
  })

  it('falls back to five for a missing or unknown stored value', () => {
    assert.equal(resolveSessionListLimit(undefined), SESSION_LIST_LIMIT)
    assert.equal(resolveSessionListLimit(4), SESSION_LIST_LIMIT)
    assert.equal(resolveSessionListLimit('8'), SESSION_LIST_LIMIT)
  })
})

describe('zero folders', () => {
  it('renders the native flat list with no folder chrome and no unfiled bucket', () => {
    const result = project({
      groups: [group('w1', 'one', [session('s1')]), group('w2', 'two', [])],
      document: emptyDocument(),
      collapsed: new Set(),
    })
    assert.equal(result.flatFallback, true)
    assert.deepEqual(outline(result.nodes), ['workspace:w1', 'workspace:w2'])
    assert.equal(result.nodes.some(node => node.kind === 'unfiled'), false)
  })

  it('keeps the ungrouped bucket last in flat mode without duplicating it', () => {
    const result = project({
      groups: [group('w1', 'one', []), ungrouped([session('s1')])],
      document: emptyDocument(),
      collapsed: new Set(),
    })
    assert.deepEqual(outline(result.nodes), ['workspace:w1', `workspace:${UNGROUPED_NODE_ID}`])
  })
})

describe('workspace folders', () => {
  it('nests folders and orders members by assignment order then host order', () => {
    const document = doc({
      workspaceFolders: [folder('f1', null, 0), folder('f2', 'f1', 0)],
      workspaceAssignments: {
        w1: { folderId: 'f1', order: 2 },
        w2: { folderId: 'f1', order: 0 },
        w3: { folderId: 'f2', order: 0 },
      },
    })
    const result = project({
      groups: [group('w1', 'one', []), group('w2', 'two', []), group('w3', 'three', [])],
      document,
      collapsed: new Set(),
    })
    assert.equal(result.flatFallback, false)
    assert.deepEqual(outline(result.nodes), [
      'folder:f1',
      '  folder:f2',
      '    workspace:w3',
      '  workspace:w2',
      '  workspace:w1',
      `unfiled:${UNFILED_NODE_ID}`,
    ])
    const f1 = result.nodes[0]
    assert.equal(f1?.kind, 'folder')
    if (f1?.kind === 'folder') {
      assert.equal(f1.count, 3)
      assert.equal(f1.depth, 0)
    }
  })

  it('emits an unfiled bucket only when a workspace is outside every folder', () => {
    const withUnfiled = project({
      groups: [group('w1', 'one', []), group('w2', 'two', [])],
      document: doc({ workspaceFolders: [folder('f1', null, 0)], workspaceAssignments: { w1: { folderId: 'f1', order: 0 } } }),
      collapsed: new Set(),
    })
    assert.deepEqual(outline(withUnfiled.nodes), ['folder:f1', '  workspace:w1', `unfiled:${UNFILED_NODE_ID}`, '  workspace:w2'])
    const everythingFiled = project({
      groups: [group('w1', 'one', [])],
      document: doc({ workspaceFolders: [folder('f1', null, 0)], workspaceAssignments: { w1: { folderId: 'f1', order: 0 } } }),
      collapsed: new Set(),
    })
    // The bucket stays as the "remove from folder" drop target, but is empty.
    const bucket = everythingFiled.nodes.find(node => node.kind === 'unfiled')
    assert.equal(bucket?.kind, 'unfiled')
    if (bucket?.kind === 'unfiled') assert.equal(bucket.count, 0)
  })

  it('rolls activity and counts up onto collapsed ancestors', () => {
    const document = doc({
      workspaceFolders: [folder('f1', null, 0), folder('f2', 'f1', 0)],
      workspaceAssignments: {
        w1: { folderId: 'f1', order: 0 },
        w2: { folderId: 'f2', order: 0 },
      },
    })
    const result = project({
      groups: [
        group('w1', 'one', [session('s1', { running: true })]),
        group('w2', 'two', [session('s2', { completed: true }), session('s3')]),
      ],
      document,
      collapsed: new Set(['f1']),
    })
    const f1 = result.nodes[0]
    assert.equal(f1?.kind, 'folder')
    if (f1?.kind === 'folder') {
      assert.equal(f1.collapsed, true)
      assert.equal(f1.count, 2)
      assert.deepEqual(f1.activity, { running: 1, pending: 0, unread: 1, total: 3 })
    }
  })

  it('auto-files unassigned workspaces and never overrides a manual unfiled entry', () => {
    const document = doc({
      workspaceFolders: [folder('f1', null, 0, { autoRule: '/work/*' }), folder('f2', null, 1)],
      workspaceAssignments: { w2: { folderId: null, order: 0 } },
    })
    const result = project({
      groups: [
        group('w1', 'one', [], '/work/client'),
        group('w2', 'two', [], '/work/scratch'),
        group('w3', 'three', [], '/elsewhere'),
      ],
      document,
      collapsed: new Set(),
    })
    assert.deepEqual(outline(result.nodes), [
      'folder:f1',
      '  workspace:w1',
      'folder:f2',
      `unfiled:${UNFILED_NODE_ID}`,
      '  workspace:w2',
      '  workspace:w3',
    ])
    const f1 = result.nodes[0]
    if (f1?.kind === 'folder') {
      const member = f1.children[0] as WorkspaceNode
      assert.equal(member.manual, false)
    }
    const unfiled = result.nodes.find(node => node.kind === 'unfiled')
    if (unfiled?.kind === 'unfiled') assert.equal((unfiled.children[0] as WorkspaceNode).manual, true)
  })
})

describe('workspacesMatchingRule', () => {
  const home = '/home/tester'
  const workspaces = [
    { id: 'w1', name: 'App', path: '/home/tester/work/app' },
    { id: 'w2', name: 'Site', path: '/home/tester/work/site' },
    { id: 'w3', name: 'Other', path: '/srv/other' },
  ]

  it('shows the distinct matches for two different rules', () => {
    const appRule = workspacesMatchingRule(workspaces, '~/work/app/*', { home })
    const srvRule = workspacesMatchingRule(workspaces, '/srv/**', { home })
    assert.deepEqual(appRule.map(workspace => workspace.id), ['w1'])
    assert.deepEqual(srvRule.map(workspace => workspace.id), ['w3'])
    assert.equal(appRule.length, 1)
    assert.equal(srvRule.length, 1)
  })

  it('matches nothing for an empty rule', () => {
    assert.deepEqual(workspacesMatchingRule(workspaces, '   ', { home }), [])
  })

  it('never presents a manually assigned workspace as will be filed', () => {
    const preview = workspacesMatchingRule(workspaces, '~/work/*', {
      home,
      folderId: 'f1',
      folders: [{ id: 'f1', order: 0 }],
      manualWorkspaceIds: ['w1'],
    })
    assert.deepEqual(preview.map(workspace => workspace.id), ['w2'])
  })

  it('keeps an earlier folder rule in place for a shared path', () => {
    const preview = workspacesMatchingRule(workspaces, '~/work/*', {
      home,
      folderId: 'later',
      folders: [
        { id: 'earlier', order: 0, autoRule: '~/work/*' },
        { id: 'later', order: 1, autoRule: '~/work/*' },
      ],
      manualWorkspaceIds: [],
    })
    assert.deepEqual(preview, [])
  })

  it('excludes paths claimed by a more specific folder rule', () => {
    const preview = workspacesMatchingRule(workspaces, '~/work/*', {
      home,
      folderId: 'later',
      folders: [
        { id: 'specific', order: 5, autoRule: '~/work/app/*' },
        { id: 'later', order: 1, autoRule: '~/work/*' },
      ],
      manualWorkspaceIds: [],
    })
    assert.deepEqual(preview.map(workspace => workspace.id), ['w2'])
  })

  it('reports a path claimed by a more specific folder rule as shadowed', () => {
    const appOnly = [{ id: 'w1', name: 'App', path: '/home/tester/work/app' }]
    const options = {
      home,
      folderId: 'general',
      folders: [
        { id: 'specific', name: 'App folder', order: 5, autoRule: '~/work/app/*' },
        { id: 'general', name: 'Work', order: 1, autoRule: '~/work/*' },
      ],
      manualWorkspaceIds: [],
    }
    assert.deepEqual(workspacesMatchingRule(appOnly, '~/work/*', options), [])
    const shadowed = workspacesShadowedByRule(appOnly, '~/work/*', options)
    assert.equal(shadowed.length, 1)
    assert.equal(shadowed[0]?.workspace.id, 'w1')
    assert.equal(shadowed[0]?.folderId, 'specific')
    assert.equal(shadowed[0]?.folderName, 'App folder')
    assert.equal(shadowed[0]?.rule, '~/work/app/*')
  })

  it('does not report manual or unrelated workspaces as shadowed', () => {
    const options = {
      home,
      folderId: 'general',
      folders: [
        { id: 'specific', name: 'App folder', order: 5, autoRule: '~/work/app/*' },
        { id: 'general', name: 'Work', order: 1, autoRule: '~/work/*' },
      ],
      manualWorkspaceIds: ['w1'],
    }
    assert.deepEqual(workspacesShadowedByRule(workspaces, '~/work/*', options), [])
  })
})

describe('suggestAutoRule', () => {
  const home = '/home/tester'

  it('suggests ~/work/* for two unfiled workspaces under ~/work/', () => {
    const workspaces = [
      { id: 'w1', name: 'App', path: '/home/tester/work/app' },
      { id: 'w2', name: 'Site', path: '/home/tester/work/site' },
    ]
    const suggestion = suggestAutoRule(workspaces, home)
    assert.deepEqual(suggestion, { rule: '~/work/*', name: 'work', count: 2 })
    const preview = workspacesMatchingRule(workspaces, suggestion?.rule ?? '', {
      home,
      folderId: 'f1',
      folders: [{ id: 'f1', order: 0 }],
      manualWorkspaceIds: [],
    })
    assert.equal(preview.length, 2)
  })

  it('does not suggest a rule for one workspace or for the home directory alone', () => {
    assert.equal(suggestAutoRule([{ id: 'w1', name: 'App', path: '/home/tester/work/app' }], home), undefined)
    assert.equal(suggestAutoRule([
      { id: 'w1', name: 'App', path: '/home/tester/work/app' },
      { id: 'w2', name: 'Site', path: '/home/tester/projects/site' },
    ], home), undefined)
  })

  it('formats an absolute rule outside the home directory', () => {
    const suggestion = suggestAutoRule([
      { id: 'w1', name: 'App', path: '/srv/work/app' },
      { id: 'w2', name: 'Site', path: '/srv/work/site' },
    ], home)
    assert.deepEqual(suggestion, { rule: '/srv/work/*', name: 'work', count: 2 })
  })
})

describe('session folders', () => {
  it('groups assigned sessions and keeps loose ones direct', () => {
    const document = doc({
      workspaceFolders: [folder('f1', null, 0)],
      workspaceAssignments: { w1: { folderId: 'f1', order: 0 } },
      sessionFolders: {
        w1: {
          folders: [sessionFolder('sf1', null, 0)],
          assignments: { s1: 'sf1' },
        },
      },
    })
    const result = project({
      groups: [group('w1', 'one', [session('s1'), session('s2')])],
      document,
      collapsed: new Set(),
    })
    const f1 = result.nodes[0]
    assert.equal(f1?.kind, 'folder')
    if (f1?.kind !== 'folder') return
    const workspace = f1.children[0] as WorkspaceNode
    assert.equal(workspace.hasSessionFolders, true)
    assert.deepEqual(workspace.sessions.map(row => row.id), ['s2'])
    assert.equal(workspace.sessionFolders.length, 1)
    assert.deepEqual(workspace.sessionFolders[0]?.sessions.map(row => row.id), ['s1'])
    assert.equal(workspace.count, 2)
  })

  it('treats session folders alone as organizer state, not a zero-folder fallback', () => {
    const document = doc({
      sessionFolders: { w1: { folders: [sessionFolder('sf1', null, 0)], assignments: {} } },
    })
    const result = project({ groups: [group('w1', 'one', [])], document, collapsed: new Set() })
    assert.equal(result.flatFallback, false)
  })

  it('carries the current flag through to loose and foldered session rows', () => {
    const document = doc({
      workspaceFolders: [folder('f1', null, 0)],
      workspaceAssignments: { w1: { folderId: 'f1', order: 0 } },
      sessionFolders: {
        w1: { folders: [sessionFolder('sf1', null, 0)], assignments: { s1: 'sf1' } },
      },
    })
    const result = project({
      groups: [group('w1', 'one', [session('s1', { current: true }), session('s2')])],
      document,
      collapsed: new Set(),
    })
    const f1 = result.nodes[0]
    if (f1?.kind !== 'folder') return assert.fail('expected a folder row')
    const workspace = f1.children[0] as WorkspaceNode
    assert.deepEqual(workspace.sessions.map(row => [row.id, row.current]), [['s2', false]])
    assert.deepEqual(workspace.sessionFolders[0]?.sessions.map(row => [row.id, row.current]), [['s1', true]])
  })
})

describe('local filter', () => {
  it('keeps matching workspaces, sessions and their ancestor folders', () => {
    const document = doc({
      workspaceFolders: [folder('f1', null, 0), folder('f2', null, 1)],
      workspaceAssignments: {
        w1: { folderId: 'f1', order: 0 },
        w2: { folderId: 'f2', order: 0 },
      },
    })
    const result = project({
      groups: [
        group('w1', 'Alpha project', [session('s1', { title: 'deploy notes' })]),
        group('w2', 'Beta', [session('s2', { title: 'unrelated' })]),
      ],
      document,
      collapsed: new Set(),
      query: 'alpha',
    })
    assert.deepEqual(outline(result.nodes), ['folder:f1', '  workspace:w1'])
  })

  it('keeps a workspace whose session title matches', () => {
    const document = doc({
      workspaceFolders: [folder('f1', null, 0)],
      workspaceAssignments: { w1: { folderId: 'f1', order: 0 } },
    })
    const result = project({
      groups: [group('w1', 'one', [session('s1', { title: 'deploy notes' })])],
      document,
      collapsed: new Set(),
      query: 'deploy',
    })
    const f1 = result.nodes[0]
    if (f1?.kind !== 'folder') return
    const workspace = f1.children[0] as WorkspaceNode
    assert.equal(workspace.sessions.length, 1)
  })
})

describe('collectFolderIds', () => {
  it('collects workspace and session folder ids', () => {
    const document = doc({
      workspaceFolders: [folder('f1', null, 0), folder('f2', 'f1', 0)],
      workspaceAssignments: { w1: { folderId: 'f2', order: 0 } },
      sessionFolders: { w1: { folders: [sessionFolder('sf1', null, 0)], assignments: {} } },
    })
    const result = project({
      groups: [group('w1', 'one', [])],
      document,
      collapsed: new Set(),
    })
    assert.deepEqual([...collectFolderIds(result.nodes)].sort(), ['f1', 'f2', 'sf1'])
  })
})

describe('workspaceInsertIndex', () => {
  /** A document with one folder holding the given workspaces in order. */
  function ordered(...ids: string[]): OrganizerDocument {
    return doc({
      workspaceFolders: [folder('f1', null, 0)],
      workspaceAssignments: Object.fromEntries(ids.map((id, order) => [id, { folderId: 'f1', order }])),
    })
  }

  it('takes the source out before locating the target slot', () => {
    const document = ordered('g1', 'g2', 'g3')
    const result = project({
      groups: [group('g1', 'one', []), group('g2', 'two', []), group('g3', 'three', [])],
      document,
      collapsed: new Set(),
    })
    const facts = { nodes: result.nodes, assignments: document.workspaceAssignments, folderId: 'f1' }
    assert.equal(workspaceInsertIndex({ ...facts, sourceId: 'g1', targetId: 'g2', edge: 'before' }), 0)
    assert.equal(workspaceInsertIndex({ ...facts, sourceId: 'g1', targetId: 'g3', edge: 'after' }), 2)
    assert.equal(workspaceInsertIndex({ ...facts, sourceId: 'g1', targetId: 'g1', edge: 'before' }), null)
  })

  it('finds placed workspaces inside a nested folder', () => {
    const document = doc({
      workspaceFolders: [folder('f1', null, 0), folder('f2', 'f1', 0)],
      workspaceAssignments: { g1: { folderId: 'f2', order: 0 }, g2: { folderId: 'f2', order: 1 } },
    })
    const result = project({
      groups: [group('g1', 'one', []), group('g2', 'two', [])],
      document,
      collapsed: new Set(),
    })
    assert.equal(workspaceInsertIndex({
      nodes: result.nodes,
      assignments: document.workspaceAssignments,
      folderId: 'f2',
      sourceId: 'g1',
      targetId: 'g2',
      edge: 'after',
    }), 1)
  })

  it('refuses a row with no explicit placement', () => {
    const document = doc({ workspaceFolders: [folder('f1', null, 0)] })
    const result = project({
      groups: [group('g1', 'one', []), group('g2', 'two', [])],
      document,
      collapsed: new Set(),
      autofiled: { g2: 'f1' },
    })
    assert.equal(workspaceInsertIndex({
      nodes: result.nodes,
      assignments: document.workspaceAssignments,
      folderId: 'f1',
      sourceId: 'g1',
      targetId: 'g2',
      edge: 'before',
    }), null)
  })

  it('has nothing to address in the flat list', () => {
    const document = emptyDocument()
    const result = project({
      groups: [group('g1', 'one', []), group('g2', 'two', [])],
      document,
      collapsed: new Set(),
    })
    assert.equal(workspaceInsertIndex({
      nodes: result.nodes,
      assignments: document.workspaceAssignments,
      folderId: 'f1',
      sourceId: 'g1',
      targetId: 'g2',
      edge: 'before',
    }), null)
  })
})

describe('workspaceEndIndex', () => {
  it('counts the folder members a move can slide past', () => {
    const assignments = {
      a: { folderId: 'f1', order: 0 },
      b: { folderId: 'f1', order: 0 },
      c: { folderId: 'f2', order: 9 },
      d: { folderId: null, order: 0 },
    }
    assert.equal(workspaceEndIndex(assignments, 'f1', 'b'), 1)
    assert.equal(workspaceEndIndex(assignments, 'f1', 'ghost'), 2)
    assert.equal(workspaceEndIndex(assignments, 'f2', 'a'), 1)
    assert.equal(workspaceEndIndex({}, 'f1', 'a'), 0)
  })
})
