/**
 * The organizer's dialogs: name prompts, confirmations, the Move picker, the
 * bulk-archive confirmation, and folder settings with backup/restore.
 *
 * @module dsh-folder-organizer/client/ui/dialogs
 */
import type { JSX } from 'react';
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { RulePreviewFolder, RulePreviewWorkspace } from '../../shared/organize.ts';
/** One selectable folder in the Move picker. */
export interface MoveOption {
    readonly id: string;
    readonly name: string;
    readonly depth: number;
    readonly disabled: boolean;
}
/** Props of a single-field prompt. */
export interface NameDialogProps {
    readonly title: string;
    readonly label: string;
    readonly initial: string;
    readonly placeholder: string;
    readonly confirmLabel: string;
    readonly cancelLabel?: string;
    readonly maxLength?: number;
    readonly hint?: string;
    readonly onCancel: () => void;
    readonly onSubmit: (value: string) => void;
}
/**
 * Prompt for one folder name.
 * @param props - See {@link NameDialogProps}.
 * @returns The dialog.
 */
export declare function NameDialog(props: NameDialogProps): JSX.Element;
/** Props of a destructive confirmation. */
export interface ConfirmDialogProps {
    readonly title: string;
    readonly body: string;
    readonly confirmLabel: string;
    readonly cancelLabel?: string;
    readonly danger?: boolean;
    readonly onCancel: () => void;
    readonly onConfirm: () => void;
}
/**
 * Ask before a destructive or irreversible step.
 * @param props - See {@link ConfirmDialogProps}.
 * @returns The dialog.
 */
export declare function ConfirmDialog(props: ConfirmDialogProps): JSX.Element;
/** Props of the Move picker. */
export interface MoveDialogProps {
    readonly t: TranslateNS<'folder-organizer'>;
    /** Every folder that can receive the item. */
    readonly options: readonly MoveOption[];
    /** The folder the item is in now, when it has one. */
    readonly currentId: string | null;
    /** Resolves with the chosen folder, `null` for Unfiled, or `'new'` to create one. */
    readonly onChoose: (choice: string | null | 'new') => void;
    readonly onCancel: () => void;
}
/**
 * Filterable folder picker used by every "Move to folder…" action.
 * @param props - See {@link MoveDialogProps}.
 * @returns The dialog.
 */
export declare function MoveDialog({ t, options, currentId, onChoose, onCancel }: MoveDialogProps): JSX.Element;
/** One session the bulk archive will act on or skip. */
export interface BulkItem {
    readonly id: string;
    readonly title: string;
    readonly reason?: string;
}
/** Props of the bulk-archive confirmation. */
export interface BulkArchiveDialogProps {
    readonly t: TranslateNS<'folder-organizer'>;
    readonly cancelLabel: string;
    readonly scope: string;
    readonly idle: readonly BulkItem[];
    readonly skipped: readonly BulkItem[];
    readonly busy: boolean;
    readonly progress: {
        readonly done: number;
        readonly total: number;
    } | null;
    readonly onCancel: () => void;
    readonly onConfirm: () => void;
}
/**
 * Confirm archiving every idle session under one folder or workspace, naming
 * exactly what will be skipped and why.
 * @param props - See {@link BulkArchiveDialogProps}.
 * @returns The dialog.
 */
export declare function BulkArchiveDialog(props: BulkArchiveDialogProps): JSX.Element;
/** Props of the folder-settings dialog. */
export interface FolderSettingsDialogProps {
    readonly t: TranslateNS<'folder-organizer'>;
    readonly folderId: string;
    readonly folderName: string;
    readonly rule: string;
    readonly workspaces: readonly RulePreviewWorkspace[];
    /** Every stored folder and its rule, so the preview respects precedence. */
    readonly folders: readonly RulePreviewFolder[];
    /** Workspaces with an explicit assignment; auto-rules never claim them. */
    readonly manualWorkspaceIds: readonly string[];
    /** Destination choices when the dialog opens from a suggested unfiled rule. */
    readonly folderChoices?: readonly {
        readonly id: string;
        readonly name: string;
    }[];
    readonly onChooseFolder?: (folderId: string) => void;
    /** Open another folder's settings to edit the rule that is shadowing this one. */
    readonly onOpenFolder: (folderId: string) => void;
    readonly home?: string;
    readonly persisted: boolean;
    readonly busy: boolean;
    readonly onCancel: () => void;
    readonly onSaveRule: (rule: string | null) => void;
}
/**
 * Folder settings: the auto-file rule plus layout backup and restore.
 * @param props - See {@link FolderSettingsDialogProps}.
 * @returns The dialog.
 */
export declare function FolderSettingsDialog(props: FolderSettingsDialogProps): JSX.Element;
/** Props of the layout backup dialog. */
export interface BackupDialogProps {
    readonly t: TranslateNS<'folder-organizer'>;
    readonly persisted: boolean;
    readonly busy: boolean;
    readonly onCancel: () => void;
    readonly onExport: () => void;
    readonly onImport: (json: string) => void;
}
/**
 * Layout backup and restore, reachable with no folders at all so a backup can be
 * restored before the first folder exists. Importing asks for confirmation.
 * @param props - See {@link BackupDialogProps}.
 * @returns The dialog.
 */
export declare function BackupDialog(props: BackupDialogProps): JSX.Element;
