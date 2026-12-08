/**
 * Pure folder-forest engine: deterministic sibling ordering, orphan and cycle
 * recovery, non-destructive moves, non-destructive deletion, and auto-file rule
 * matching.
 *
 * This module imports nothing. It is shared by the Host half (validation before
 * a durable write), the browser half (rendering) and the raw `node --test`
 * suite, so it must stay dependency-free and side-effect-free.
 *
 * @module dsh-folder-organizer/shared/tree
 */

/** The smallest folder shape the engine needs; extra fields ride along untouched. */
export interface FolderLike {
  readonly id: string
  readonly parentId: string | null
  readonly order: number
}

/** One folder with its resolved children, in display order. */
export type ForestNode<F extends FolderLike> = F & { readonly children: ForestNode<F>[] }

/** A folder carrying an auto-file rule, as `matchAutoRule` consumes it. */
export interface AutoRuleFolder {
  readonly id: string
  readonly order: number
  readonly autoRule?: string
}

/** Result of a rejected tree operation, carrying a stable reason code. */
export interface TreeError {
  readonly error: 'not-found' | 'parent-not-found' | 'self-parent' | 'cycle' | 'invalid-index'
}

/**
 * Narrow a move/delete result to its failure shape.
 * @param value - Result of a tree operation.
 * @returns True when the value carries a stable reason code.
 */
export function isTreeError(value: unknown): value is TreeError {
  return value !== null && typeof value === 'object' && 'error' in value
}

/** Sibling maps keyed by resolved parent (`''` is the root bucket). */
function byParent<F extends FolderLike>(folders: readonly F[]): Map<string, F[]> {
  const buckets = new Map<string, F[]>()
  for (const folder of folders) {
    const key = folder.parentId ?? ''
    const bucket = buckets.get(key)
    if (bucket === undefined) buckets.set(key, [folder])
    else bucket.push(folder)
  }
  for (const bucket of buckets.values()) bucket.sort(compareSiblings)
  return buckets
}

/** Deterministic sibling comparison: explicit order first, id as the tie-break. */
function compareSiblings(a: FolderLike, b: FolderLike): number {
  if (a.order !== b.order) return a.order - b.order
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/**
 * Rewrite sibling `order` values to contiguous `0..n-1` per parent bucket.
 *
 * The returned array keeps the caller's entry order; only `order` changes, so a
 * caller can replace its list without re-deriving identity or losing fields.
 * @param folders - Folders to normalize.
 * @returns A new array with corrected orders.
 */
export function normalizeOrders<F extends FolderLike>(folders: readonly F[]): F[] {
  const buckets = byParent(folders)
  const orders = new Map<string, number>()
  for (const bucket of buckets.values()) {
    bucket.forEach((folder, index) => orders.set(folder.id, index))
  }
  return folders.map(folder => {
    const order = orders.get(folder.id)
    return order === undefined || order === folder.order ? folder : { ...folder, order }
  })
}

/**
 * Build the display forest.
 *
 * Recovery rules, applied without mutating the input:
 * - duplicate ids: the first occurrence wins, later ones are dropped;
 * - `parentId` naming an absent folder (or itself) becomes a root;
 * - a parent cycle promotes the lowest-id member of the cycle to root;
 * - siblings sort by `(order, id)`, so identical input yields identical output.
 * @param folders - Flat folder list, in any order.
 * @returns Root nodes with resolved children in display order.
 */
export function buildForest<F extends FolderLike>(folders: readonly F[]): ForestNode<F>[] {
  const unique = new Map<string, F>()
  for (const folder of folders) if (!unique.has(folder.id)) unique.set(folder.id, folder)

  const parentOf = new Map<string, string | null>()
  for (const folder of unique.values()) {
    const parent = folder.parentId
    parentOf.set(folder.id, parent !== null && parent !== folder.id && unique.has(parent) ? parent : null)
  }
  breakCycles(parentOf)

  const nodes = new Map<string, ForestNode<F>>()
  for (const folder of unique.values()) nodes.set(folder.id, { ...folder, children: [] })
  const roots: ForestNode<F>[] = []
  for (const [id, node] of nodes) {
    const parent = parentOf.get(id) ?? null
    const parentNode = parent === null ? undefined : nodes.get(parent)
    if (parentNode === undefined) roots.push(node)
    else parentNode.children.push(node)
  }
  sortTree(roots)
  return roots
}

/** Promote the lowest-id member of every parent cycle to root, in place. */
function breakCycles(parentOf: Map<string, string | null>): void {
  // 0 = unvisited, 1 = on the current walk, 2 = settled.
  const state = new Map<string, 0 | 1 | 2>()
  for (const start of parentOf.keys()) {
    if (state.get(start) === 2) continue
    const path: string[] = []
    const position = new Map<string, number>()
    let current: string | null = start
    while (current !== null) {
      const seen = state.get(current) ?? 0
      if (seen === 2) break
      if (seen === 1) {
        const begin = position.get(current)
        if (begin !== undefined) {
          let promote = path[begin] as string
          for (const member of path.slice(begin)) if (member < promote) promote = member
          parentOf.set(promote, null)
        }
        break
      }
      state.set(current, 1)
      position.set(current, path.length)
      path.push(current)
      current = parentOf.get(current) ?? null
    }
    for (const member of path) state.set(member, 2)
  }
}

/** Sort a forest in place, recursively. */
function sortTree<F extends FolderLike>(nodes: ForestNode<F>[]): void {
  nodes.sort(compareSiblings)
  for (const node of nodes) sortTree(node.children as ForestNode<F>[])
}

/**
 * Whether `candidate` sits anywhere inside `ancestorId`'s subtree.
 * @param folders - Flat folder list.
 * @param candidate - Id to test.
 * @param ancestorId - Id whose descendants are searched.
 * @returns True when `candidate` is a descendant (never for the id itself).
 */
export function isDescendantOf(
  folders: readonly FolderLike[],
  candidate: string,
  ancestorId: string,
): boolean {
  const parentOf = new Map<string, string | null>()
  for (const folder of folders) parentOf.set(folder.id, folder.parentId)
  let current = parentOf.get(candidate) ?? null
  const seen = new Set<string>()
  while (current !== null) {
    if (current === ancestorId) return true
    if (seen.has(current)) return false
    seen.add(current)
    current = parentOf.get(current) ?? null
  }
  return false
}

/**
 * Move a folder to a new parent and sibling index.
 *
 * Rejects self-parenting and moving an ancestor into its own descendant; both
 * would make the subtree unreachable. Sibling orders on the source and target
 * buckets are re-normalized to contiguous `0..n-1`.
 * @param folders - Flat folder list.
 * @param sourceId - Folder to move.
 * @param targetParentId - New parent, or null for the root.
 * @param targetIndex - Insertion index among the target's children; clamped.
 * @returns The new list, or a stable `TreeError`.
 */
export function moveFolder<F extends FolderLike>(
  folders: readonly F[],
  sourceId: string,
  targetParentId: string | null,
  targetIndex: number,
): readonly F[] | TreeError {
  const source = folders.find(folder => folder.id === sourceId)
  if (source === undefined) return { error: 'not-found' }
  if (targetParentId !== null && !folders.some(folder => folder.id === targetParentId)) {
    return { error: 'parent-not-found' }
  }
  if (targetParentId === sourceId) return { error: 'self-parent' }
  if (targetParentId !== null && isDescendantOf(folders, targetParentId, sourceId)) return { error: 'cycle' }

  const oldParent = source.parentId ?? null
  const reparented = folders.map(folder => folder.id === sourceId ? { ...folder, parentId: targetParentId } : folder)

  const targetSiblings = reparented
    .filter(folder => folder.id !== sourceId && (folder.parentId ?? null) === targetParentId)
    .sort(compareSiblings)
  const requested = Math.trunc(targetIndex)
  const index = Math.max(0, Math.min(Number.isFinite(requested) ? requested : targetSiblings.length, targetSiblings.length))
  const targetOrder = new Map<string, number>()
  const sequence = [
    ...targetSiblings.slice(0, index).map(folder => folder.id),
    sourceId,
    ...targetSiblings.slice(index).map(folder => folder.id),
  ]
  sequence.forEach((id, position) => targetOrder.set(id, position))

  const oldOrder = new Map<string, number>()
  if (oldParent !== targetParentId) {
    reparented
      .filter(folder => folder.id !== sourceId && (folder.parentId ?? null) === oldParent)
      .sort(compareSiblings)
      .forEach((folder, position) => oldOrder.set(folder.id, position))
  }

  return reparented.map((folder) => {
    const order = folder.id === sourceId
      ? targetOrder.get(folder.id)
      : targetOrder.get(folder.id) ?? oldOrder.get(folder.id)
    return order === undefined || order === folder.order ? folder : { ...folder, order }
  })
}

/**
 * Delete one folder without deleting anything it groups.
 *
 * Direct child folders are promoted to the deleted folder's parent and take its
 * slot; every member of the deleted folder (and only that folder) becomes
 * unfiled. Sibling orders are re-normalized.
 * @param folders - Flat folder list.
 * @param assignments - Members keyed by id, each naming a folder or null.
 * @param folderId - Folder to delete.
 * @returns The new folders and assignments plus what changed.
 */
export function deleteFolder<F extends FolderLike, A extends { folderId: string | null }>(
  folders: readonly F[],
  assignments: Readonly<Record<string, A>>,
  folderId: string,
): {
  folders: F[]
  assignments: Record<string, A>
  promoted: string[]
  unfiled: string[]
  found: boolean
} {
  const target = folders.find(folder => folder.id === folderId)
  if (target === undefined) {
    return {
      folders: [...folders],
      assignments: { ...assignments },
      promoted: [],
      unfiled: [],
      found: false,
    }
  }

  const parentId = target.parentId
  const siblings = folders
    .filter(folder => folder.id !== folderId && (folder.parentId ?? null) === (parentId ?? null))
    .sort(compareSiblings)
  const slot = siblings.filter(folder => compareSiblings(folder, target) < 0).length
  const children = folders
    .filter(folder => folder.id !== folderId && folder.parentId === folderId)
    .sort(compareSiblings)
  const promoted = children.map(child => child.id)
  const nextSiblings = [
    ...siblings.slice(0, slot),
    ...children.map(child => ({ ...child, parentId, order: 0 })),
    ...siblings.slice(slot),
  ].map((folder, index) => ({ ...folder, order: index }))

  const untouched = folders.filter(folder => folder.id !== folderId
    && (folder.parentId ?? null) !== (parentId ?? null)
    && folder.parentId !== folderId)
  const nextFolders = [...untouched, ...nextSiblings]

  const nextAssignments: Record<string, A> = {}
  const unfiled: string[] = []
  for (const [id, value] of Object.entries(assignments)) {
    if (value.folderId !== folderId) {
      nextAssignments[id] = value
      continue
    }
    nextAssignments[id] = { ...value, folderId: null }
    unfiled.push(id)
  }

  return { folders: nextFolders, assignments: nextAssignments, promoted, unfiled, found: true }
}

/** Expand a leading `~` in a rule or path against the Home directory. */
function expandHome(value: string, home: string | undefined): string {
  if (!value.startsWith('~')) return value
  if (home === undefined || home === '') return value
  if (value === '~') return home
  if (value.startsWith('~/')) return `${home}${value.slice(1)}`
  return value
}

/** Collapse duplicate separators and a trailing separator (except the root). */
function normalizePath(value: string): string {
  const collapsed = value.replace(/\/{2,}/g, '/')
  return collapsed.length > 1 && collapsed.endsWith('/') ? collapsed.slice(0, -1) : collapsed
}

/** Escape one literal run for a regular expression. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Compile one auto-file rule into an absolute-path matcher.
 *
 * Accepted forms:
 * - a path prefix (`/work`, `/work/`, `~/work`): matches the path itself and
 *   anything beneath it, always on a segment boundary;
 * - a trailing `/*` (`~/work/*`): the same prefix rule without requiring a
 *   further segment;
 * - a glob with `*` (one segment) and `**` (any depth), anchored at both ends.
 * @param rule - Rule text from a folder.
 * @param home - Home directory used to expand a leading `~`.
 * @returns A matcher, or undefined when the rule is empty.
 */
export function compileAutoRule(rule: string, home?: string): ((path: string) => boolean) | undefined {
  const raw = normalizePath(expandHome(rule.trim(), home))
  if (raw === '') return undefined
  if (raw.includes('*')) {
    const prefixOnly = raw.endsWith('/*') && raw.indexOf('*', 0) === raw.length - 1
    if (prefixOnly) {
      const base = raw.slice(0, -2)
      return path => path === base || path.startsWith(`${base}/`)
    }
    let pattern = ''
    for (let index = 0; index < raw.length; index += 1) {
      const char = raw[index] as string
      if (char === '*') {
        if (raw[index + 1] === '*') {
          pattern += '.*'
          index += 1
        } else {
          pattern += '[^/]*'
        }
        continue
      }
      pattern += escapeRegExp(char)
    }
    const matcher = new RegExp(`^${pattern}$`)
    return path => matcher.test(path)
  }
  const base = normalizePath(raw)
  return path => path === base || path.startsWith(`${base}/`)
}

/**
 * Pick the folder whose auto-file rule claims a workspace path.
 *
 * The longest matching rule wins (most specific); ties fall back to `(order, id)`
 * so the result is deterministic. Callers must only consult this for workspaces
 * with no explicit assignment.
 * @param workspacePath - Absolute workspace directory.
 * @param folders - Folders that may carry rules.
 * @param home - Home directory used to expand a leading `~`.
 * @returns The winning folder id, or undefined when nothing matches.
 */
export function matchAutoRule(
  workspacePath: string,
  folders: readonly AutoRuleFolder[],
  home?: string,
): string | undefined {
  const path = normalizePath(workspacePath)
  if (path === '') return undefined
  const candidates: { id: string; order: number; length: number }[] = []
  for (const folder of folders) {
    const rule = folder.autoRule
    if (rule === undefined || rule.trim() === '') continue
    const matcher = compileAutoRule(rule, home)
    if (matcher === undefined || !matcher(path)) continue
    candidates.push({ id: folder.id, order: folder.order, length: rule.trim().length })
  }
  candidates.sort((a, b) => b.length - a.length || a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return candidates[0]?.id
}

/** Recursively order object keys so serialized output is byte-stable. */
function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (value === null || typeof value !== 'object') return value
  const source = value as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(source).sort()) out[key] = sortKeys(source[key])
  return out
}

/**
 * Serialize a document deterministically (stable key order, two-space indent,
 * trailing newline) so backups diff cleanly and round-trip byte-for-byte.
 * @param value - Any JSON-compatible value.
 * @returns The serialized text.
 */
export function stableStringify(value: unknown): string {
  return `${JSON.stringify(sortKeys(value), null, 2)}\n`
}
