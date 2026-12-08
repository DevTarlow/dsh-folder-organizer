/**
 * Small controls the region owns: an icon button, an anchored popover, a modal,
 * and menu rows.
 *
 * These are written here rather than imported from a Harness Client package on
 * purpose (see `docs/DETAIL.md`); they keep the behaviours users rely on —
 * Escape closes, outside-click dismisses, focus returns, roles are correct.
 *
 * @module dsh-folder-organizer/client/ui/primitives
 */

import { useEffect, useId, useRef, useState } from 'react'
import { Icon } from '../icons.tsx'
import type { JSX, KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode, RefObject } from 'react'
import { createPortal } from 'react-dom'

/** Props of a square icon button. */
export interface IconButtonProps {
  /** Accessible label. */
  readonly label: string
  /** Optional keyboard shortcut hint for `aria-keyshortcuts`. */
  readonly shortcut?: string
  /** Whether the controlled thing is expanded. */
  readonly expanded?: boolean
  /** Whether the control is disabled. */
  readonly disabled?: boolean
  /** Click handler. */
  readonly onClick: (event: ReactMouseEvent<HTMLButtonElement>) => void
  /** Glyph. */
  readonly children: ReactNode
  /** Extra class names. */
  readonly className?: string
  /** Element id for `aria-activedescendant`-style references. */
  readonly id?: string
}

/**
 * A 24px square icon button.
 * @param props - See {@link IconButtonProps}.
 * @returns The button.
 */
export function IconButton(props: IconButtonProps): JSX.Element {
  return (
    <button
      type="button"
      id={props.id}
      className={props.className === undefined ? 'dfo-icon-btn' : `dfo-icon-btn ${props.className}`}
      aria-label={props.label}
      title={props.label}
      {...(props.shortcut === undefined ? {} : { 'aria-keyshortcuts': props.shortcut })}
      {...(props.expanded === undefined ? {} : { 'aria-expanded': props.expanded })}
      disabled={props.disabled === true}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  )
}

/** Move focus among menu items on arrow keys. */
function moveMenuFocus(container: HTMLElement, event: ReactKeyboardEvent): void {
  const items = [...container.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')]
  if (items.length === 0) return
  const current = items.indexOf(document.activeElement as HTMLElement)
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    items[(current + 1 + items.length) % items.length]?.focus()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    items[(current - 1 + items.length) % items.length]?.focus()
  } else if (event.key === 'Home') {
    event.preventDefault()
    items[0]?.focus()
  } else if (event.key === 'End') {
    event.preventDefault()
    items[items.length - 1]?.focus()
  }
}

/** Props of an anchored popover. */
export interface PopoverProps {
  /** Element the popover points at. */
  readonly anchor: RefObject<HTMLElement | null>
  /** Dismiss callback. */
  readonly onClose: () => void
  /** Popover body. */
  readonly children: ReactNode
  /** Accessible name. */
  readonly label: string
  /** Preferred width in CSS pixels. */
  readonly width?: number
}

/**
 * Render a popover next to its anchor, portalled to the document body.
 *
 * Portalling keeps the panel out of the sidebar's clipped scroller; the position
 * is computed once from the anchor's box on open, which is stable because the
 * sidebar does not scroll while a menu is open.
 * @param props - See {@link PopoverProps}.
 * @returns The portalled popover, or null before layout.
 */
export function Popover({ anchor, onClose, children, label, width = 220 }: PopoverProps): JSX.Element | null {
  const root = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<DOMRect | null>(null)

  useEffect(() => {
    setBox(anchor.current?.getBoundingClientRect() ?? null)
  }, [anchor])

  useEffect(() => {
    const element = root.current
    if (element === null) return
    const first = element.querySelector<HTMLElement>('[role="menuitem"], button, input')
    first?.focus()
  }, [])

  useEffect(() => {
    const onPointerDown = (event: MouseEvent): void => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (root.current?.contains(target) === true) return
      if (anchor.current?.contains(target) === true) return
      onClose()
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
        anchor.current?.focus()
      }
    }
    document.addEventListener('mousedown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('mousedown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [anchor, onClose])

  if (box === null) return null
  const margin = 8
  const estimated = 280
  const below = box.bottom + 4
  const above = box.top - estimated - 4
  const top = below + estimated > window.innerHeight - margin && above > margin ? above : below
  const left = Math.max(margin, Math.min(box.left, window.innerWidth - margin - width))
  return createPortal(
    <div
      ref={root}
      className="dfo-popover"
      role="menu"
      aria-label={label}
      style={{ top, left, width }}
      onKeyDown={(event) => {
        const element = root.current
        if (element !== null) moveMenuFocus(element, event)
      }}
    >
      {children}
    </div>,
    document.body,
  )
}

/** Props of one menu row. */
export interface MenuItemProps {
  /** Localized label. */
  readonly children: ReactNode
  /** Action. */
  readonly onSelect: () => void
  /** Optional leading glyph. */
  readonly icon?: ReactNode
  /** Render in the danger colour. */
  readonly danger?: boolean
  /** Disable the row. */
  readonly disabled?: boolean
  /** Draw a separator above. */
  readonly separator?: boolean
  /** Render as a checked menu item (view options). */
  readonly checked?: boolean
}

/**
 * One `menuitem` row.
 * @param props - See {@link MenuItemProps}.
 * @returns The row.
 */
export function MenuItem({ children, onSelect, icon, danger, disabled, separator, checked }: MenuItemProps): JSX.Element {
  const leading = checked === true ? <Icon name="check" size={13} /> : icon
  return (
    <>
      {separator === true ? <div className="dfo-menu-sep" role="separator" /> : null}
      <button
        type="button"
        role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
        {...(checked === undefined ? {} : { 'aria-checked': checked })}
        className={danger === true ? 'dfo-menu-item dfo-menu-item--danger' : 'dfo-menu-item'}
        disabled={disabled === true}
        onClick={(event) => {
          event.stopPropagation()
          onSelect()
        }}
      >
        {leading === undefined ? null : <span aria-hidden="true">{leading}</span>}
        <span>{children}</span>
      </button>
    </>
  )
}

/** Props of a modal. */
export interface ModalProps {
  /** Dialog title; also its accessible name. */
  readonly title: string
  /** Dismiss callback. */
  readonly onClose: () => void
  /** Body. */
  readonly children: ReactNode
  /** Footer actions. */
  readonly actions?: ReactNode
  /** Optional secondary line under the title. */
  readonly description?: string
}

/**
 * Render a modal dialog with a scrim, Escape handling, and focus return.
 * @param props - See {@link ModalProps}.
 * @returns The portalled dialog.
 */
export function Modal({ title, onClose, children, actions, description }: ModalProps): JSX.Element {
  const titleId = useId()
  const root = useRef<HTMLDivElement>(null)
  const restore = useRef<HTMLElement | null>(null)

  useEffect(() => {
    restore.current = typeof document === 'undefined' ? null : document.activeElement as HTMLElement | null
    const element = root.current
    const target = element?.querySelector<HTMLElement>('[data-autofocus]')
      ?? element?.querySelector<HTMLElement>('input, button')
    target?.focus()
    return () => {
      const previous = restore.current
      if (previous !== null && previous.isConnected) {
        previous.focus()
        return
      }
      // The opener may be the row or menu item this dialog just removed; hand
      // focus back to the region's single tab stop instead of `body`.
      globalThis.document?.querySelector<HTMLElement>('.dfo-list')?.focus()
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
        return
      }
      if (event.key !== 'Tab' || root.current === null) return
      const focusable = [...root.current.querySelectorAll<HTMLElement>('button, input, textarea, [href], select')]
        .filter(element => !element.hasAttribute('disabled'))
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  return createPortal(
    <div
      className="dfo-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div ref={root} className="dfo-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{title}</h2>
        {description === undefined ? null : <p>{description}</p>}
        {children}
        {actions === undefined ? null : <div className="dfo-actions">{actions}</div>}
      </div>
    </div>,
    document.body,
  )
}

/** Props of one text field. */
export interface TextFieldProps {
  /** Field label. */
  readonly label: string
  /** Current value. */
  readonly value: string
  /** Change handler. */
  readonly onChange: (value: string) => void
  /** Placeholder. */
  readonly placeholder?: string
  /** Focus the field on mount. */
  readonly autoFocus?: boolean
  /** Submit on Enter. */
  readonly onSubmit?: () => void
  /** Optional hint under the field. */
  readonly hint?: string
  /** Maximum length. */
  readonly maxLength?: number
}

/**
 * A labelled text input.
 * @param props - See {@link TextFieldProps}.
 * @returns The field.
 */
export function TextField(props: TextFieldProps): JSX.Element {
  const id = useId()
  return (
    <div className="dfo-field">
      <label htmlFor={id}>{props.label}</label>
      <input
        id={id}
        className="dfo-text-input"
        type="text"
        value={props.value}
        placeholder={props.placeholder ?? ''}
        maxLength={props.maxLength}
        autoFocus={props.autoFocus === true}
        data-autofocus={props.autoFocus === true ? '' : undefined}
        onChange={(event) => props.onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && props.onSubmit !== undefined) {
            event.preventDefault()
            props.onSubmit()
          }
        }}
      />
      {props.hint === undefined ? null : <span className="dfo-hint">{props.hint}</span>}
    </div>
  )
}

/** Props of one dialog button. */
export interface ButtonProps {
  /** Label. */
  readonly children: ReactNode
  /** Click handler. */
  readonly onClick: () => void
  /** Visual variant. */
  readonly variant?: 'default' | 'primary' | 'danger'
  /** Disable the button. */
  readonly disabled?: boolean
  /** Autofocus. */
  readonly autoFocus?: boolean
}

/**
 * A dialog button.
 * @param props - See {@link ButtonProps}.
 * @returns The button.
 */
export function Button({ children, onClick, variant = 'default', disabled, autoFocus }: ButtonProps): JSX.Element {
  const suffix = variant === 'primary' ? ' dfo-btn--primary' : variant === 'danger' ? ' dfo-btn--danger' : ''
  return (
    <button
      type="button"
      className={`dfo-btn${suffix}`}
      disabled={disabled === true}
      autoFocus={autoFocus === true}
      data-autofocus={autoFocus === true ? '' : undefined}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
