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
import type { JSX } from 'react';
/** Every glyph the organizer renders. */
export type IconName = 'folder' | 'folder-open' | 'briefcase' | 'home' | 'code' | 'book' | 'flask' | 'palette' | 'music' | 'globe' | 'terminal' | 'database' | 'rocket' | 'star' | 'bolt' | 'archive' | 'chevron-right' | 'chevron-down' | 'ellipsis' | 'search' | 'plus' | 'folder-plus' | 'settings' | 'close' | 'check' | 'pin' | 'sort' | 'dot';
/** Props of one icon. */
export interface IconProps {
    readonly name: IconName;
    /** Square size in CSS pixels; defaults to 16. */
    readonly size?: number;
    /** Extra class for colouring. */
    readonly className?: string;
}
/**
 * Render one inline SVG glyph.
 * @param props - Glyph name, size and class.
 * @returns The SVG element.
 */
export declare function Icon({ name, size, className }: IconProps): JSX.Element;
/** Curated emoji ids, stored in the same `icon` field as a glyph id. */
export declare const FOLDER_EMOJI: readonly {
    readonly id: string;
    readonly text: string;
    readonly label: string;
}[];
/** Every curated glyph offered by the folder picker. */
export declare const FOLDER_GLYPHS: readonly IconName[];
/** A stored icon id resolved to something renderable. */
export type ResolvedIcon = {
    readonly kind: 'glyph';
    readonly name: IconName;
} | {
    readonly kind: 'emoji';
    readonly text: string;
};
/**
 * Resolve a stored `icon` field to a glyph or an emoji.
 * @param id - Stored icon id.
 * @returns The resolved icon; the plain folder glyph when absent or unknown.
 */
export declare function resolveIcon(id: string | undefined): ResolvedIcon;
/**
 * Render a stored icon id at a fixed size.
 * @param props - Icon id and size.
 * @returns The glyph or emoji span.
 */
export declare function FolderIcon({ id, size }: {
    readonly id?: string;
    readonly size?: number;
}): JSX.Element;
