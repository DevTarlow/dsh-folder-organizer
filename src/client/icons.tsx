/**
 * The organizer's icon set.
 *
 * Original 24×24 stroke geometry, deliberately independent of
 * `@deepseek-ai/dsh-client-ui-primitives`: a foreign bundle that imports that
 * package breaks the moment one export is renamed, and the DSH authoring rules
 * tell plugins to write their own controls. Nothing here loads a font, an image,
 * or the network — every glyph is inline SVG.
 *
 * @module dsh-folder-organizer/client/icons
 */

import type { JSX } from 'react'

/** Every glyph the organizer renders. */
export type IconName =
  | 'folder'
  | 'folder-open'
  | 'briefcase'
  | 'home'
  | 'code'
  | 'book'
  | 'flask'
  | 'palette'
  | 'music'
  | 'globe'
  | 'terminal'
  | 'database'
  | 'rocket'
  | 'star'
  | 'bolt'
  | 'archive'
  | 'chevron-right'
  | 'chevron-down'
  | 'ellipsis'
  | 'search'
  | 'plus'
  | 'folder-plus'
  | 'settings'
  | 'close'
  | 'check'
  | 'pin'
  | 'sort'
  | 'dot'

/** Stroked path data per glyph. */
const STROKE_PATHS: Partial<Record<IconName, string>> = {
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  'folder-open': 'M3 8V7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1M3 8h18l-2 10H5z',
  briefcase: 'M3 8h18v11H3zM9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18',
  home: 'M4 11l8-7 8 7M6 10v9h12v-9',
  code: 'M9 8l-4 4 4 4M15 8l4 4-4 4',
  book: 'M6 4h12v16H8a2 2 0 0 1-2-2zM6 16h12',
  flask: 'M10 3h4M11 3v6l-5 8a2 2 0 0 0 2 3h8a2 2 0 0 0 2-3l-5-8V3',
  palette: 'M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 0-4 2 2 0 0 1 2-2h2a4 4 0 0 0 4-4 9 9 0 0 0-9-8z',
  music: 'M9 18V6l10-2v12',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  terminal: 'M4 6h16v12H4zM8 10l2 2-2 2M13 14h4',
  database: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  rocket: 'M12 3c3 2 5 5 5 9l-5 4-5-4c0-4 2-7 5-9zM9 16l-2 5 4-2M15 16l2 5-4-2',
  star: 'M12 4l2.4 5 5.6.7-4 3.9 1 5.4-5-2.7-5 2.7 1-5.4-4-3.9 5.6-.7z',
  bolt: 'M13 3 6 13h5l-1 8 7-10h-5z',
  archive: 'M3 5h18v4H3zM5 9v10h14V9M10 13h4',
  'chevron-right': 'M9 6l6 6-6 6',
  'chevron-down': 'M6 9l6 6 6-6',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  plus: 'M12 5v14M5 12h14',
  'folder-plus': 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 10v6M9 13h6',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 13l4 4L19 7',
  pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
  sort: 'M7 6h10M7 12h7M7 18h4',
}

/** Filled glyphs that need circles rather than a stroked path. */
const DOTS: Partial<Record<IconName, readonly [number, number][]>> = {
  ellipsis: [[6, 12], [12, 12], [18, 12]],
  dot: [[12, 12]],
  palette: [[8, 9], [12, 7], [16, 9]],
  music: [[8, 18], [18, 16]],
}

/** Props of one icon. */
export interface IconProps {
  readonly name: IconName
  /** Square size in CSS pixels; defaults to 16. */
  readonly size?: number
  /** Extra class for colouring. */
  readonly className?: string
}

/**
 * Render one inline SVG glyph.
 * @param props - Glyph name, size and class.
 * @returns The SVG element.
 */
export function Icon({ name, size = 16, className }: IconProps): JSX.Element {
  const path = STROKE_PATHS[name]
  const dots = DOTS[name]
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {path === undefined ? null : <path d={path} />}
      {dots === undefined
        ? null
        : dots.map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={name === 'ellipsis' ? 1.4 : 1.6} fill="currentColor" />)}
    </svg>
  )
}

/** Curated emoji ids, stored in the same `icon` field as a glyph id. */
export const FOLDER_EMOJI: readonly { readonly id: string; readonly text: string; readonly label: string }[] = [
  { id: 'emoji-folder', text: '\u{1F4C1}', label: 'Folder' },
  { id: 'emoji-briefcase', text: '\u{1F4BC}', label: 'Briefcase' },
  { id: 'emoji-rocket', text: '\u{1F680}', label: 'Rocket' },
  { id: 'emoji-star', text: '\u2B50', label: 'Star' },
  { id: 'emoji-bolt', text: '\u26A1', label: 'Bolt' },
  { id: 'emoji-book', text: '\u{1F4DA}', label: 'Books' },
  { id: 'emoji-art', text: '\u{1F3A8}', label: 'Art' },
  { id: 'emoji-globe', text: '\u{1F30D}', label: 'Globe' },
]

/** Every curated glyph offered by the folder picker. */
export const FOLDER_GLYPHS: readonly IconName[] = [
  'folder',
  'folder-open',
  'briefcase',
  'home',
  'code',
  'book',
  'flask',
  'palette',
  'music',
  'globe',
  'terminal',
  'database',
  'rocket',
  'star',
  'bolt',
  'archive',
]

/** A stored icon id resolved to something renderable. */
export type ResolvedIcon =
  | { readonly kind: 'glyph'; readonly name: IconName }
  | { readonly kind: 'emoji'; readonly text: string }

/**
 * Resolve a stored `icon` field to a glyph or an emoji.
 * @param id - Stored icon id.
 * @returns The resolved icon; the plain folder glyph when absent or unknown.
 */
export function resolveIcon(id: string | undefined): ResolvedIcon {
  const emoji = FOLDER_EMOJI.find(candidate => candidate.id === id)
  if (emoji !== undefined) return { kind: 'emoji', text: emoji.text }
  if (id !== undefined && (FOLDER_GLYPHS as readonly string[]).includes(id)) {
    return { kind: 'glyph', name: id as IconName }
  }
  return { kind: 'glyph', name: 'folder' }
}

/**
 * Render a stored icon id at a fixed size.
 * @param props - Icon id and size.
 * @returns The glyph or emoji span.
 */
export function FolderIcon({ id, size = 14 }: { readonly id?: string; readonly size?: number }): JSX.Element {
  const icon = resolveIcon(id)
  if (icon.kind === 'emoji') {
    return <span className="dfo-emoji" style={{ fontSize: size }} aria-hidden="true">{icon.text}</span>
  }
  return <Icon name={icon.name} size={size} />
}
