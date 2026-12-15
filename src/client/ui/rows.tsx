/**
 * Row components for the organizer tree.
 *
 * Presentational: ordering, membership, drop targets and the keyboard cursor all
 * arrive from the region; each row owns only its popover state.
 *
 * @module dsh-folder-organizer/client/ui/rows
 */

import { useId, useRef, useState } from 'react'
import type { CSSProperties, DragEvent as ReactDragEvent, JSX, ReactNode } from 'react'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { FolderNode, NativeSessionRow, SessionFolderNode, UnfiledNode, WorkspaceNode } from '../../shared/organize.ts'
import { FOLDER_EMOJI, FOLDER_GLYPHS, FolderIcon, Icon } from '../icons.tsx'
import { ACCENTS, accentValue } from '../theme.ts'
import { MenuItem, Popover } from './primitives.tsx'

/** Which drop affordance a row currently draws. */
export type DropZone = 'before' | 'after' | 'inside'

/** One in-flight drag. */
export type DragPayload =
  | { readonly kind: 'folder'; readonly id: string }
  | { readonly kind: 'sessionFolder'; readonly workspaceId: string; readonly id: string }
  | { readonly kind: 'workspace'; readonly workspaceId: string; readonly folderId: string | null }
  | { readonly kind: 'session'; readonly workspaceId: string; readonly sessionId: string }

/** A row a drag can land on. */
export interface DropTarget {
  /** Row identity (folder id, workspace id, session-folder id, or a bucket id). */
  readonly id: string
  /** Family, which decides what the drop means. */
  readonly kind: 'folder' | 'workspace' | 'sessionFolder' | 'bucket'
  /** Owning workspace for session-folder and workspace targets. */
  readonly workspaceId?: string
  /** Folder a workspace row sits in; null or absent outside a folder (Unfiled, flat list). */
  readonly parentFolderId?: string | null
}

/** One row menu entry. */
export interface MenuAction {
  readonly id: string
  readonly label: string
  readonly icon?: ReactNode
  readonly danger?: boolean
  readonly disabled?: boolean
  readonly separator?: boolean
  readonly run: () => void
}

/** What a style popover edits. */
export interface StyleTarget {
  readonly kind: 'folder' | 'sessionFolder' | 'workspace'
  readonly id: string
  readonly workspaceId?: string
  readonly icon?: string
  readonly color?: string
}

/** Drag handlers one row spreads onto its element. */
export interface RowDragProps {
  readonly draggable: boolean
  readonly onDragStart: (event: ReactDragEvent<HTMLElement>) => void
  readonly onDragOver: (event: ReactDragEvent<HTMLElement>) => void
  readonly onDragLeave: (event: ReactDragEvent<HTMLElement>) => void
  readonly onDrop: (event: ReactDragEvent<HTMLElement>) => void
  readonly onDragEnd: (event: ReactDragEvent<HTMLElement>) => void
}

/** Everything rows call back into. */
export interface RowsContext {
  readonly t: TranslateNS<'folder-organizer'>
  /** The row holding the keyboard cursor. */
  readonly activeId: string | null
  /** Whether a folder-like row is collapsed. */
  readonly isCollapsed: (id: string) => boolean
  /** Toggle a folder-like row. */
  readonly toggleCollapse: (id: string) => void
  /** Open a workspace's default session. */
  readonly activateWorkspace: (node: WorkspaceNode) => void
  /** Open a session row. */
  readonly activateSession: (node: WorkspaceNode, row: NativeSessionRow) => void
  /** Menu entries for a folder row. */
  readonly folderMenu: (node: FolderNode) => MenuAction[]
  /** Menu entries for a session folder. */
  readonly sessionFolderMenu: (node: SessionFolderNode, workspaceId: string) => MenuAction[]
  /** Menu entries for a workspace row. */
  readonly workspaceMenu: (node: WorkspaceNode) => MenuAction[]
  /** Style popover wiring for one target. */
  readonly styleFor: (target: StyleTarget) => {
    readonly icon?: string
    readonly color?: string
    readonly onPick: (icon: string | null, color: string | null) => void
  }
  /** The native session context-menu button, rendered by the region. */
  readonly sessionMenuSlot: (row: NativeSessionRow) => ReactNode
  /** Current drop affordance for a row id. */
  readonly dropOf: (id: string) => DropZone | null
  /** Drag handlers for one source and one target. */
  readonly dragProps: (source: DragPayload | null, target: DropTarget) => RowDragProps
}

/** Indentation style from the row depth. */
function depthStyle(depth: number): CSSProperties {
  return { '--dfo-depth': depth } as CSSProperties
}

/** Compact relative time; the sidebar only needs a coarse bucket. */
export function relativeTime(timestamp: number, now = Date.now()): string {
  const delta = Math.max(0, now - timestamp)
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour
  if (delta < minute) return 'now'
  if (delta < hour) return `${Math.floor(delta / minute)}m`
  if (delta < day) return `${Math.floor(delta / hour)}h`
  if (delta < 7 * day) return `${Math.floor(delta / day)}d`
  return new Date(timestamp).toLocaleDateString()
}

/** Activity dots for one node, hidden while nothing is happening. */
function ActivityDots({ activity, t }: {
  readonly activity: { running: number; pending: number; unread: number }
  readonly t: TranslateNS<'folder-organizer'>
}): JSX.Element | null {
  const marks: { key: string; title: string }[] = []
  if (activity.running > 0) marks.push({ key: 'running', title: t('activity.running', { count: activity.running }) })
  if (activity.pending > 0) marks.push({ key: 'pending', title: t('activity.pending', { count: activity.pending }) })
  if (activity.unread > 0) marks.push({ key: 'unread', title: t('activity.unread', { count: activity.unread }) })
  if (marks.length === 0) return null
  return (
    <span style={{ display: 'inline-flex', gap: 3, flex: '0 0 auto' }} aria-hidden="true">
      {marks.map(mark => <span key={mark.key} className={`dfo-dot dfo-dot--${mark.key}`} />)}
    </span>
  )
}

/** Props shared by folder-like rows. */
interface FolderLikeRowProps {
  /** DOM id so the tree can point `aria-activedescendant` at this row. */
  readonly rowKey: string
  readonly id: string
  readonly name: string
  readonly depth: number
  readonly icon?: string
  readonly color?: string
  readonly count: number
  readonly activity: { running: number; pending: number; unread: number; total: number }
  /** Path rule that auto-files matching workspaces into this folder. */
  readonly autoRule?: string
  readonly ctx: RowsContext
  readonly menu: MenuAction[]
  readonly styleTarget?: StyleTarget
  readonly drag: RowDragProps
  readonly toggleable: boolean
  readonly bold?: boolean
  readonly expandLabel: string
}

/** One folder-like row. */
export function FolderLikeRow(props: FolderLikeRowProps): JSX.Element {
  const { ctx, id } = props
  const [menuOpen, setMenuOpen] = useState(false)
  const [styleOpen, setStyleOpen] = useState(false)
  const menuAnchor = useRef<HTMLButtonElement>(null)
  const styleAnchor = useRef<HTMLButtonElement>(null)
  const collapsed = ctx.isCollapsed(id)
  const drop = ctx.dropOf(id)
  const accent = accentValue(props.color)

  return (
    <div
      className={props.bold === true ? 'dfo-row dfo-row--folder' : 'dfo-row'}
      style={depthStyle(props.depth)}
      role="treeitem"
      id={props.rowKey}
      data-row-id={id}
      data-active={ctx.activeId === id}
      aria-level={props.depth + 1}
      aria-expanded={!collapsed}
      {...(drop === null ? {} : { 'data-drop': drop })}
      onClick={() => ctx.toggleCollapse(id)}
      {...props.drag}
    >
      <button
        type="button"
        className="dfo-twisty"
        tabIndex={-1}
        aria-label={collapsed ? ctx.t('row.expand') : ctx.t('row.collapse')}
        onClick={(event) => {
          event.stopPropagation()
          ctx.toggleCollapse(id)
        }}
      >
        <Icon name={collapsed ? 'chevron-right' : 'chevron-down'} size={13} />
      </button>

      <button
        ref={styleAnchor}
        type="button"
        className="dfo-leading"
        tabIndex={-1}
        aria-label={ctx.t('menu.style')}
        title={ctx.t('menu.style')}
        style={accent === undefined ? undefined : { color: accent }}
        onClick={(event) => {
          event.stopPropagation()
          if (props.styleTarget !== undefined) {
            setMenuOpen(false)
            setStyleOpen(true)
          }
        }}
      >
        <FolderIcon id={props.icon} size={14} />
      </button>

      <span className="dfo-name" title={props.name}>{props.name}</span>

      {props.autoRule === undefined
        ? null
        : (
          <span className="dfo-rule" role="img" aria-label={ctx.t('row.autoRule')} title={props.autoRule}>
            <Icon name="bolt" size={11} />
          </span>
        )}

      {collapsed && props.count > 0
        ? <span className="dfo-badge" aria-label={ctx.t('badge.folders', { count: props.count })}>{props.count}</span>
        : null}
      {collapsed && (props.activity.running > 0 || props.activity.pending > 0 || props.activity.unread > 0)
        ? <span className="dfo-pulse" title={props.expandLabel} />
        : null}
      <ActivityDots activity={props.activity} t={ctx.t} />

      {props.menu.length > 0
        ? (
          <button
            ref={menuAnchor}
            type="button"
            className="dfo-icon-btn"
            tabIndex={-1}
            aria-label={ctx.t('row.menu')}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={(event) => {
              event.stopPropagation()
              setMenuOpen(open => !open)
            }}
          >
            <Icon name="ellipsis" size={14} />
          </button>
        )
        : null}

      {menuOpen
        ? (
          <Popover anchor={menuAnchor} label={ctx.t('row.menu')} onClose={() => setMenuOpen(false)}>
            {props.menu.map(action => (
              <MenuItem
                key={action.id}
                icon={action.icon}
                danger={action.danger}
                disabled={action.disabled}
                separator={action.separator}
                onSelect={() => {
                  setMenuOpen(false)
                  action.run()
                }}
              >
                {action.label}
              </MenuItem>
            ))}
          </Popover>
        )
        : null}

      {styleOpen && props.styleTarget !== undefined
        ? <StylePopover anchor={styleAnchor} target={props.styleTarget} ctx={ctx} onClose={() => setStyleOpen(false)} />
        : null}
    </div>
  )
}

/** The icon/colour picker, mounted only while open. */
export function StylePopover({ anchor, target, ctx, onClose }: {
  readonly anchor: React.RefObject<HTMLElement | null>
  readonly target: StyleTarget
  readonly ctx: RowsContext
  readonly onClose: () => void
}): JSX.Element {
  const wiring = ctx.styleFor(target)
  return (
    <Popover anchor={anchor} label={ctx.t('style.title')} onClose={onClose} width={252}>
      <div className="dfo-popover-title">{ctx.t('style.icons')}</div>
      <div className="dfo-glyph-grid">
        {FOLDER_GLYPHS.map(glyph => (
          <button
            key={glyph}
            type="button"
            role="menuitem"
            className="dfo-glyph"
            aria-pressed={wiring.icon === glyph}
            aria-label={glyph}
            onClick={() => {
              wiring.onPick(glyph, wiring.color ?? null)
              onClose()
            }}
          >
            <Icon name={glyph} size={15} />
          </button>
        ))}
        {FOLDER_EMOJI.map(emoji => (
          <button
            key={emoji.id}
            type="button"
            role="menuitem"
            className="dfo-glyph"
            aria-pressed={wiring.icon === emoji.id}
            aria-label={emoji.label}
            onClick={() => {
              wiring.onPick(emoji.id, wiring.color ?? null)
              onClose()
            }}
          >
            <span className="dfo-emoji" style={{ fontSize: 15 }} aria-hidden="true">{emoji.text}</span>
          </button>
        ))}
      </div>
      <div className="dfo-popover-title">{ctx.t('style.colors')}</div>
      <div className="dfo-swatches">
        <button
          type="button"
          role="menuitem"
          className="dfo-swatch dfo-swatch--reset"
          aria-pressed={wiring.color === undefined}
          aria-label={ctx.t('style.reset')}
          onClick={() => {
            wiring.onPick(wiring.icon ?? null, null)
            onClose()
          }}
        >
          <Icon name="close" size={9} />
        </button>
        {ACCENTS.map(accent => (
          <button
            key={accent.id}
            type="button"
            role="menuitem"
            className="dfo-swatch"
            style={{ background: accent.value }}
            aria-pressed={wiring.color === accent.id}
            aria-label={accent.label}
            onClick={() => {
              wiring.onPick(wiring.icon ?? null, accent.id)
              onClose()
            }}
          />
        ))}
      </div>
      <div className="dfo-menu-sep" role="separator" />
      <MenuItem
        icon={<Icon name="close" size={13} />}
        onSelect={() => {
          wiring.onPick(null, null)
          onClose()
        }}
      >
        {ctx.t('style.reset')}
      </MenuItem>
    </Popover>
  )
}

/** Props of one workspace row. */
export interface WorkspaceRowProps {
  /** DOM id so the tree can point `aria-activedescendant` at this row. */
  readonly rowKey: string
  readonly node: WorkspaceNode
  readonly ctx: RowsContext
  readonly menu: MenuAction[]
  readonly drag: RowDragProps
}

/** A workspace row. */
export function WorkspaceRow({ node, ctx, menu, drag, rowKey }: WorkspaceRowProps): JSX.Element {
  const [menuOpen, setMenuOpen] = useState(false)
  const [styleOpen, setStyleOpen] = useState(false)
  const menuAnchor = useRef<HTMLButtonElement>(null)
  const styleAnchor = useRef<HTMLButtonElement>(null)
  const collapsed = ctx.isCollapsed(node.id)
  const drop = ctx.dropOf(node.id)
  const accent = accentValue(node.color)

  return (
    <div
      className="dfo-row"
      style={depthStyle(node.depth)}
      role="treeitem"
      id={rowKey}
      aria-level={node.depth + 1}
      aria-expanded={!collapsed}
      data-row-id={node.id}
      data-active={ctx.activeId === node.id}
      {...(drop === null ? {} : { 'data-drop': drop })}
      {...drag}
    >
      <button
        type="button"
        className="dfo-twisty"
        tabIndex={-1}
        aria-label={collapsed ? ctx.t('row.expand') : ctx.t('row.collapse')}
        onClick={(event) => {
          event.stopPropagation()
          ctx.toggleCollapse(node.id)
        }}
      >
        <Icon name={collapsed ? 'chevron-right' : 'chevron-down'} size={13} />
      </button>

      <button
        ref={styleAnchor}
        type="button"
        className="dfo-leading"
        tabIndex={-1}
        aria-label={ctx.t('menu.style')}
        title={ctx.t('menu.style')}
        style={accent === undefined ? undefined : { color: accent }}
        onClick={(event) => {
          event.stopPropagation()
          setMenuOpen(false)
          setStyleOpen(true)
        }}
      >
        <FolderIcon id={node.icon ?? 'briefcase'} size={14} />
      </button>

      <span className="dfo-name" title={node.name} onClick={() => ctx.activateWorkspace(node)}>
        {node.name}
      </span>

      {node.count > 0 ? <span className="dfo-meta">{node.count}</span> : null}
      <ActivityDots activity={node.activity} t={ctx.t} />

      <button
        ref={menuAnchor}
        type="button"
        className="dfo-icon-btn"
        tabIndex={-1}
        aria-label={ctx.t('row.menu')}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={(event) => {
          event.stopPropagation()
          setMenuOpen(open => !open)
        }}
      >
        <Icon name="ellipsis" size={14} />
      </button>

      {menuOpen
        ? (
          <Popover anchor={menuAnchor} label={ctx.t('row.menu')} onClose={() => setMenuOpen(false)}>
            {menu.map(action => (
              <MenuItem
                key={action.id}
                icon={action.icon}
                danger={action.danger}
                disabled={action.disabled}
                separator={action.separator}
                onSelect={() => {
                  setMenuOpen(false)
                  action.run()
                }}
              >
                {action.label}
              </MenuItem>
            ))}
          </Popover>
        )
        : null}

      {styleOpen
        ? (
          <StylePopover
            anchor={styleAnchor}
            target={{
              kind: 'workspace',
              id: node.id,
              ...(node.icon === undefined ? {} : { icon: node.icon }),
              ...(node.color === undefined ? {} : { color: node.color }),
            }}
            ctx={ctx}
            onClose={() => setStyleOpen(false)}
          />
        )
        : null}
    </div>
  )
}

/** Props of one session row. */
export interface SessionRowProps {
  /** DOM id so the tree can point `aria-activedescendant` at this row. */
  readonly rowKey: string
  readonly row: NativeSessionRow
  readonly parent: WorkspaceNode
  readonly depth: number
  readonly ctx: RowsContext
  readonly drag: RowDragProps
}

/** One session row. */
export function SessionRow({ row, parent, depth, ctx, drag, rowKey }: SessionRowProps): JSX.Element {
  const id = `session:${parent.id}:${row.id}`
  const dot = row.running
    ? 'running'
    : row.pendingInteraction !== undefined
      ? 'pending'
      : row.failed
        ? 'failed'
        : row.completed ? 'unread' : undefined
  return (
    <div
      className="dfo-row dfo-row--session"
      style={depthStyle(depth)}
      role="treeitem"
      id={rowKey}
      aria-level={depth + 1}
      data-row-id={id}
      data-active={ctx.activeId === id}
      data-archived={row.archived}
      data-blank={row.blank}
      data-current={row.current}
      aria-current={row.current ? 'true' : undefined}
      onClick={() => ctx.activateSession(parent, row)}
      {...drag}
    >
      {dot === undefined
        ? <span className="dfo-twisty-spacer" />
        : <span className="dfo-twisty" aria-hidden="true"><span className={`dfo-dot dfo-dot--${dot}`} /></span>}
      <span className="dfo-name" title={row.title === '' ? ctx.t('session.blank') : row.title}>
        {row.blank ? ctx.t('session.new') : row.title === '' ? row.id.slice(0, 8) : row.title}
      </span>
      {row.pinned && !row.archived ? <Icon name="pin" size={11} /> : null}
      {row.updatedAt > 0 ? <span className="dfo-meta">{relativeTime(row.updatedAt)}</span> : null}
      <span onClick={event => event.stopPropagation()}>{ctx.sessionMenuSlot(row)}</span>
    </div>
  )
}

/** Props of the "show N more" row that folds a long session list. */
export interface MoreRowProps {
  /** DOM id so the tree can point `aria-activedescendant` at this row. */
  readonly rowKey: string
  /** Row identity used for the keyboard cursor. */
  readonly rowId: string
  readonly depth: number
  /** Sessions the cap currently hides. */
  readonly count: number
  /** Whether the list is open. */
  readonly expanded: boolean
  readonly ctx: RowsContext
  /** Toggle this list open or closed. */
  readonly onToggle: () => void
}

/**
 * The row that opens or folds a long session list.
 *
 * The treeitem owns the toggle so `aria-expanded` and the accessible name
 * describe one control; a nested button would duplicate the action.
 */
export function MoreRow({ rowKey, rowId, depth, count, expanded, ctx, onToggle }: MoreRowProps): JSX.Element {
  const label = expanded ? ctx.t('row.showFewer') : ctx.t('row.showMore', { count })
  return (
    <div
      className="dfo-row dfo-row--more"
      style={depthStyle(depth)}
      role="treeitem"
      id={rowKey}
      data-row-id={rowId}
      data-active={ctx.activeId === rowId}
      aria-level={depth + 1}
      aria-expanded={expanded}
      onClick={onToggle}
    >
      <span className="dfo-twisty-spacer" />
      <span className="dfo-more-label">
        <Icon name={expanded ? 'chevron-down' : 'chevron-right'} size={13} />
        <span>{label}</span>
      </span>
    </div>
  )
}

/** Props of a bucket header. */
export interface BucketRowProps {
  /** DOM id so the tree can point `aria-activedescendant` at this row. */
  readonly rowKey: string
  readonly id: string
  readonly label: string
  readonly count: number
  readonly depth: number
  readonly ctx: RowsContext
  readonly drag: RowDragProps
}

/** A bucket header (Unfiled, or the ungrouped session bucket). */
export function BucketRow({ id, label, count, depth, ctx, drag, rowKey }: BucketRowProps): JSX.Element {
  const collapsed = ctx.isCollapsed(id)
  const drop = ctx.dropOf(id)
  const labelId = useId()
  return (
    <div
      className="dfo-row"
      role="treeitem"
      aria-labelledby={labelId}
      aria-level={depth + 1}
      aria-expanded={!collapsed}
      id={rowKey}
      data-row-id={id}
      data-active={ctx.activeId === id}
      {...(drop === null ? {} : { 'data-drop': drop })}
      onClick={() => ctx.toggleCollapse(id)}
      {...drag}
    >
      <button
        type="button"
        className="dfo-twisty"
        tabIndex={-1}
        aria-label={collapsed ? ctx.t('row.expand') : ctx.t('row.collapse')}
        onClick={(event) => {
          event.stopPropagation()
          ctx.toggleCollapse(id)
        }}
      >
        <Icon name={collapsed ? 'chevron-right' : 'chevron-down'} size={13} />
      </button>
      <Icon name="folder-open" size={13} />
      <span className="dfo-name" id={labelId}>{label}</span>
      {count > 0 ? <span className="dfo-badge">{count}</span> : null}
    </div>
  )
}

/** Props of the suggested auto-file rule row under Unfiled. */
export interface SuggestionRowProps {
  /** DOM id so the tree can point `aria-activedescendant` at this row. */
  readonly rowKey: string
  /** Row identity used by the keyboard cursor. */
  readonly id: string
  readonly depth: number
  readonly label: string
  readonly ctx: RowsContext
  readonly onSelect: () => void
}

/** The suggested auto-file rule offered inside the Unfiled bucket. */
export function SuggestionRow({ rowKey, id, depth, label, ctx, onSelect }: SuggestionRowProps): JSX.Element {
  return (
    <div
      className="dfo-row dfo-row--suggestion"
      style={depthStyle(depth)}
      role="treeitem"
      id={rowKey}
      data-row-id={id}
      data-active={ctx.activeId === id}
      aria-level={depth + 1}
      onClick={onSelect}
    >
      <span className="dfo-twisty-spacer" />
      <span className="dfo-rule" aria-hidden="true"><Icon name="bolt" size={11} /></span>
      <span className="dfo-name" title={label}>{label}</span>
    </div>
  )
}

/** Rows are exported individually; this keeps the module's public surface explicit. */
export type { FolderNode, SessionFolderNode, UnfiledNode, WorkspaceNode }
