/**
 * Row components for the organizer tree.
 *
 * Presentational: ordering, membership, drop targets and the keyboard cursor all
 * arrive from the region; each row owns only its popover state.
 *
 * @module dsh-folder-organizer/client/ui/rows
 */
import type { DragEvent as ReactDragEvent, JSX, ReactNode } from 'react';
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { FolderNode, NativeSessionRow, SessionFolderNode, UnfiledNode, WorkspaceNode } from '../../shared/organize.ts';
/** Which drop affordance a row currently draws. */
export type DropZone = 'before' | 'after' | 'inside';
/** One in-flight drag. */
export type DragPayload = {
    readonly kind: 'folder';
    readonly id: string;
} | {
    readonly kind: 'sessionFolder';
    readonly workspaceId: string;
    readonly id: string;
} | {
    readonly kind: 'workspace';
    readonly workspaceId: string;
    readonly folderId: string | null;
} | {
    readonly kind: 'session';
    readonly workspaceId: string;
    readonly sessionId: string;
};
/** A row a drag can land on. */
export interface DropTarget {
    /** Row identity (folder id, workspace id, session-folder id, or a bucket id). */
    readonly id: string;
    /** Family, which decides what the drop means. */
    readonly kind: 'folder' | 'workspace' | 'sessionFolder' | 'bucket';
    /** Owning workspace for session-folder and workspace targets. */
    readonly workspaceId?: string;
    /** Folder a workspace row sits in; null or absent outside a folder (Unfiled, flat list). */
    readonly parentFolderId?: string | null;
}
/** One row menu entry. */
export interface MenuAction {
    readonly id: string;
    readonly label: string;
    readonly icon?: ReactNode;
    readonly danger?: boolean;
    readonly disabled?: boolean;
    readonly separator?: boolean;
    readonly run: () => void;
}
/** What a style popover edits. */
export interface StyleTarget {
    readonly kind: 'folder' | 'sessionFolder' | 'workspace';
    readonly id: string;
    readonly workspaceId?: string;
    readonly icon?: string;
    readonly color?: string;
}
/** Drag handlers one row spreads onto its element. */
export interface RowDragProps {
    readonly draggable: boolean;
    readonly onDragStart: (event: ReactDragEvent<HTMLElement>) => void;
    readonly onDragOver: (event: ReactDragEvent<HTMLElement>) => void;
    readonly onDragLeave: (event: ReactDragEvent<HTMLElement>) => void;
    readonly onDrop: (event: ReactDragEvent<HTMLElement>) => void;
    readonly onDragEnd: (event: ReactDragEvent<HTMLElement>) => void;
}
/** Everything rows call back into. */
export interface RowsContext {
    readonly t: TranslateNS<'folder-organizer'>;
    /** The row holding the keyboard cursor. */
    readonly activeId: string | null;
    /** Whether a folder-like row is collapsed. */
    readonly isCollapsed: (id: string) => boolean;
    /** Toggle a folder-like row. */
    readonly toggleCollapse: (id: string) => void;
    /** Open a workspace's default session. */
    readonly activateWorkspace: (node: WorkspaceNode) => void;
    /** Open a session row. */
    readonly activateSession: (node: WorkspaceNode, row: NativeSessionRow) => void;
    /** Menu entries for a folder row. */
    readonly folderMenu: (node: FolderNode) => MenuAction[];
    /** Menu entries for a session folder. */
    readonly sessionFolderMenu: (node: SessionFolderNode, workspaceId: string) => MenuAction[];
    /** Menu entries for a workspace row. */
    readonly workspaceMenu: (node: WorkspaceNode) => MenuAction[];
    /** Style popover wiring for one target. */
    readonly styleFor: (target: StyleTarget) => {
        readonly icon?: string;
        readonly color?: string;
        readonly onPick: (icon: string | null, color: string | null) => void;
    };
    /** The native session context-menu button, rendered by the region. */
    readonly sessionMenuSlot: (row: NativeSessionRow) => ReactNode;
    /** Current drop affordance for a row id. */
    readonly dropOf: (id: string) => DropZone | null;
    /** Drag handlers for one source and one target. */
    readonly dragProps: (source: DragPayload | null, target: DropTarget) => RowDragProps;
}
/** Compact relative time; the sidebar only needs a coarse bucket. */
export declare function relativeTime(timestamp: number, now?: number): string;
/** Props shared by folder-like rows. */
interface FolderLikeRowProps {
    /** DOM id so the tree can point `aria-activedescendant` at this row. */
    readonly rowKey: string;
    readonly id: string;
    readonly name: string;
    readonly depth: number;
    readonly icon?: string;
    readonly color?: string;
    readonly count: number;
    readonly activity: {
        running: number;
        pending: number;
        unread: number;
        total: number;
    };
    /** Path rule that auto-files matching workspaces into this folder. */
    readonly autoRule?: string;
    readonly ctx: RowsContext;
    readonly menu: MenuAction[];
    readonly styleTarget?: StyleTarget;
    readonly drag: RowDragProps;
    readonly toggleable: boolean;
    readonly bold?: boolean;
    readonly expandLabel: string;
}
/** One folder-like row. */
export declare function FolderLikeRow(props: FolderLikeRowProps): JSX.Element;
/** The icon/colour picker, mounted only while open. */
export declare function StylePopover({ anchor, target, ctx, onClose }: {
    readonly anchor: React.RefObject<HTMLElement | null>;
    readonly target: StyleTarget;
    readonly ctx: RowsContext;
    readonly onClose: () => void;
}): JSX.Element;
/** Props of one workspace row. */
export interface WorkspaceRowProps {
    /** DOM id so the tree can point `aria-activedescendant` at this row. */
    readonly rowKey: string;
    readonly node: WorkspaceNode;
    readonly ctx: RowsContext;
    readonly menu: MenuAction[];
    readonly drag: RowDragProps;
}
/** A workspace row. */
export declare function WorkspaceRow({ node, ctx, menu, drag, rowKey }: WorkspaceRowProps): JSX.Element;
/** Props of one session row. */
export interface SessionRowProps {
    /** DOM id so the tree can point `aria-activedescendant` at this row. */
    readonly rowKey: string;
    readonly row: NativeSessionRow;
    readonly parent: WorkspaceNode;
    readonly depth: number;
    readonly ctx: RowsContext;
    readonly drag: RowDragProps;
}
/** One session row. */
export declare function SessionRow({ row, parent, depth, ctx, drag, rowKey }: SessionRowProps): JSX.Element;
/** Props of the "show N more" row that folds a long session list. */
export interface MoreRowProps {
    /** DOM id so the tree can point `aria-activedescendant` at this row. */
    readonly rowKey: string;
    /** Row identity used for the keyboard cursor. */
    readonly rowId: string;
    readonly depth: number;
    /** Sessions the cap currently hides. */
    readonly count: number;
    /** Whether the list is open. */
    readonly expanded: boolean;
    readonly ctx: RowsContext;
    /** Toggle this list open or closed. */
    readonly onToggle: () => void;
}
/**
 * The row that opens or folds a long session list.
 *
 * The treeitem owns the toggle so `aria-expanded` and the accessible name
 * describe one control; a nested button would duplicate the action.
 */
export declare function MoreRow({ rowKey, rowId, depth, count, expanded, ctx, onToggle }: MoreRowProps): JSX.Element;
/** Props of a bucket header. */
export interface BucketRowProps {
    /** DOM id so the tree can point `aria-activedescendant` at this row. */
    readonly rowKey: string;
    readonly id: string;
    readonly label: string;
    readonly count: number;
    readonly depth: number;
    readonly ctx: RowsContext;
    readonly drag: RowDragProps;
}
/** A bucket header (Unfiled, or the ungrouped session bucket). */
export declare function BucketRow({ id, label, count, depth, ctx, drag, rowKey }: BucketRowProps): JSX.Element;
/** Props of the suggested auto-file rule row under Unfiled. */
export interface SuggestionRowProps {
    /** DOM id so the tree can point `aria-activedescendant` at this row. */
    readonly rowKey: string;
    /** Row identity used by the keyboard cursor. */
    readonly id: string;
    readonly depth: number;
    readonly label: string;
    readonly ctx: RowsContext;
    readonly onSelect: () => void;
}
/** The suggested auto-file rule offered inside the Unfiled bucket. */
export declare function SuggestionRow({ rowKey, id, depth, label, ctx, onSelect }: SuggestionRowProps): JSX.Element;
/** Rows are exported individually; this keeps the module's public surface explicit. */
export type { FolderNode, SessionFolderNode, UnfiledNode, WorkspaceNode };
