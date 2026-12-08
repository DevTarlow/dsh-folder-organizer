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
import type { JSX, MouseEvent as ReactMouseEvent, ReactNode, RefObject } from 'react';
/** Props of a square icon button. */
export interface IconButtonProps {
    /** Accessible label. */
    readonly label: string;
    /** Optional keyboard shortcut hint for `aria-keyshortcuts`. */
    readonly shortcut?: string;
    /** Whether the controlled thing is expanded. */
    readonly expanded?: boolean;
    /** Whether the control is disabled. */
    readonly disabled?: boolean;
    /** Click handler. */
    readonly onClick: (event: ReactMouseEvent<HTMLButtonElement>) => void;
    /** Glyph. */
    readonly children: ReactNode;
    /** Extra class names. */
    readonly className?: string;
    /** Element id for `aria-activedescendant`-style references. */
    readonly id?: string;
}
/**
 * A 24px square icon button.
 * @param props - See {@link IconButtonProps}.
 * @returns The button.
 */
export declare function IconButton(props: IconButtonProps): JSX.Element;
/** Props of an anchored popover. */
export interface PopoverProps {
    /** Element the popover points at. */
    readonly anchor: RefObject<HTMLElement | null>;
    /** Dismiss callback. */
    readonly onClose: () => void;
    /** Popover body. */
    readonly children: ReactNode;
    /** Accessible name. */
    readonly label: string;
    /** Preferred width in CSS pixels. */
    readonly width?: number;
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
export declare function Popover({ anchor, onClose, children, label, width }: PopoverProps): JSX.Element | null;
/** Props of one menu row. */
export interface MenuItemProps {
    /** Localized label. */
    readonly children: ReactNode;
    /** Action. */
    readonly onSelect: () => void;
    /** Optional leading glyph. */
    readonly icon?: ReactNode;
    /** Render in the danger colour. */
    readonly danger?: boolean;
    /** Disable the row. */
    readonly disabled?: boolean;
    /** Draw a separator above. */
    readonly separator?: boolean;
    /** Render as a checked menu item (view options). */
    readonly checked?: boolean;
}
/**
 * One `menuitem` row.
 * @param props - See {@link MenuItemProps}.
 * @returns The row.
 */
export declare function MenuItem({ children, onSelect, icon, danger, disabled, separator, checked }: MenuItemProps): JSX.Element;
/** Props of a modal. */
export interface ModalProps {
    /** Dialog title; also its accessible name. */
    readonly title: string;
    /** Dismiss callback. */
    readonly onClose: () => void;
    /** Body. */
    readonly children: ReactNode;
    /** Footer actions. */
    readonly actions?: ReactNode;
    /** Optional secondary line under the title. */
    readonly description?: string;
}
/**
 * Render a modal dialog with a scrim, Escape handling, and focus return.
 * @param props - See {@link ModalProps}.
 * @returns The portalled dialog.
 */
export declare function Modal({ title, onClose, children, actions, description }: ModalProps): JSX.Element;
/** Props of one text field. */
export interface TextFieldProps {
    /** Field label. */
    readonly label: string;
    /** Current value. */
    readonly value: string;
    /** Change handler. */
    readonly onChange: (value: string) => void;
    /** Placeholder. */
    readonly placeholder?: string;
    /** Focus the field on mount. */
    readonly autoFocus?: boolean;
    /** Submit on Enter. */
    readonly onSubmit?: () => void;
    /** Optional hint under the field. */
    readonly hint?: string;
    /** Maximum length. */
    readonly maxLength?: number;
}
/**
 * A labelled text input.
 * @param props - See {@link TextFieldProps}.
 * @returns The field.
 */
export declare function TextField(props: TextFieldProps): JSX.Element;
/** Props of one dialog button. */
export interface ButtonProps {
    /** Label. */
    readonly children: ReactNode;
    /** Click handler. */
    readonly onClick: () => void;
    /** Visual variant. */
    readonly variant?: 'default' | 'primary' | 'danger';
    /** Disable the button. */
    readonly disabled?: boolean;
    /** Autofocus. */
    readonly autoFocus?: boolean;
}
/**
 * A dialog button.
 * @param props - See {@link ButtonProps}.
 * @returns The button.
 */
export declare function Button({ children, onClick, variant, disabled, autoFocus }: ButtonProps): JSX.Element;
