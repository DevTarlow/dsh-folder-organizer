/**
 * The organizer's dialogs: name prompts, confirmations, the Move picker, the
 * bulk-archive confirmation, and folder settings with backup/restore.
 *
 * @module dsh-folder-organizer/client/ui/dialogs
 */

import { useId, useMemo, useRef, useState } from 'react'
import type { JSX } from 'react'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import { workspacesMatchingRule, workspacesShadowedByRule } from '../../shared/organize.ts'
import type { RulePreviewFolder, RulePreviewWorkspace } from '../../shared/organize.ts'
import { Icon } from '../icons.tsx'
import { Button, Modal, TextField } from './primitives.tsx'

/** One selectable folder in the Move picker. */
export interface MoveOption {
  readonly id: string
  readonly name: string
  readonly depth: number
  readonly disabled: boolean
}

/** Props of a single-field prompt. */
export interface NameDialogProps {
  readonly title: string
  readonly label: string
  readonly initial: string
  readonly placeholder: string
  readonly confirmLabel: string
  readonly cancelLabel?: string
  readonly maxLength?: number
  readonly hint?: string
  readonly onCancel: () => void
  readonly onSubmit: (value: string) => void
}

/**
 * Prompt for one folder name.
 * @param props - See {@link NameDialogProps}.
 * @returns The dialog.
 */
export function NameDialog(props: NameDialogProps): JSX.Element {
  const [value, setValue] = useState(props.initial)
  const trimmed = value.trim()
  const submit = (): void => {
    if (trimmed === '') return
    props.onSubmit(trimmed)
  }
  return (
    <Modal
      title={props.title}
      onClose={props.onCancel}
      actions={(
        <>
          <Button onClick={props.onCancel}>{props.cancelLabel ?? 'Cancel'}</Button>
          <Button variant="primary" disabled={trimmed === ''} onClick={submit}>{props.confirmLabel}</Button>
        </>
      )}
    >
      <TextField
        label={props.label}
        value={value}
        onChange={setValue}
        placeholder={props.placeholder}
        autoFocus
        onSubmit={submit}
        maxLength={props.maxLength ?? 80}
        {...(props.hint === undefined ? {} : { hint: props.hint })}
      />
    </Modal>
  )
}

/** Props of a destructive confirmation. */
export interface ConfirmDialogProps {
  readonly title: string
  readonly body: string
  readonly confirmLabel: string
  readonly cancelLabel?: string
  readonly danger?: boolean
  readonly onCancel: () => void
  readonly onConfirm: () => void
}

/**
 * Ask before a destructive or irreversible step.
 * @param props - See {@link ConfirmDialogProps}.
 * @returns The dialog.
 */
export function ConfirmDialog(props: ConfirmDialogProps): JSX.Element {
  return (
    <Modal
      title={props.title}
      description={props.body}
      onClose={props.onCancel}
      actions={(
        <>
          <Button onClick={props.onCancel}>{props.cancelLabel ?? 'Cancel'}</Button>
          <Button variant={props.danger === true ? 'danger' : 'primary'} autoFocus onClick={props.onConfirm}>
            {props.confirmLabel}
          </Button>
        </>
      )}
    >
      <div />
    </Modal>
  )
}

/** Props of the Move picker. */
export interface MoveDialogProps {
  readonly t: TranslateNS<'folder-organizer'>
  /** Every folder that can receive the item. */
  readonly options: readonly MoveOption[]
  /** The folder the item is in now, when it has one. */
  readonly currentId: string | null
  /** Resolves with the chosen folder, `null` for Unfiled, or `'new'` to create one. */
  readonly onChoose: (choice: string | null | 'new') => void
  readonly onCancel: () => void
}

/**
 * Filterable folder picker used by every "Move to folder…" action.
 * @param props - See {@link MoveDialogProps}.
 * @returns The dialog.
 */
export function MoveDialog({ t, options, currentId, onChoose, onCancel }: MoveDialogProps): JSX.Element {
  const [filter, setFilter] = useState('')
  const needle = filter.trim().toLowerCase()
  const visible = useMemo(
    () => options.filter(option => needle === '' || option.name.toLowerCase().includes(needle)),
    [options, needle],
  )
  return (
    <Modal
      title={t('move.title')}
      onClose={onCancel}
      actions={<Button onClick={onCancel}>{t('dialog.cancel')}</Button>}
    >
      <TextField label={t('move.filter')} value={filter} onChange={setFilter} autoFocus placeholder={t('move.filter')} />
      <div className="dfo-picker-list dfo-scroll" role="listbox" aria-label={t('move.title')}>
        {visible.map(option => (
          <button
            key={option.id}
            type="button"
            role="option"
            aria-selected={currentId === option.id}
            aria-disabled={option.disabled}
            className="dfo-picker-item"
            style={{ paddingLeft: 8 + option.depth * 14 }}
            disabled={option.disabled}
            onClick={() => onChoose(option.id)}
          >
            <Icon name="folder" size={13} />
            <span className="dfo-name">{option.name}</span>
            {currentId === option.id ? <span className="dfo-quiet">{t('move.current')}</span> : null}
          </button>
        ))}
        {visible.length === 0 ? <div className="dfo-empty">{t('empty.noMatches')}</div> : null}
      </div>
      <div className="dfo-menu-sep" role="separator" />
      <div className="dfo-picker-list">
        <button type="button" className="dfo-picker-item" aria-selected={currentId === null} onClick={() => onChoose(null)}>
          <Icon name="folder-open" size={13} />
          <span className="dfo-name">{t('move.unfiled')}</span>
        </button>
        <button type="button" className="dfo-picker-item" onClick={() => onChoose('new')}>
          <Icon name="folder-plus" size={13} />
          <span className="dfo-name">{t('move.createNew')}</span>
        </button>
      </div>
    </Modal>
  )
}

/** One session the bulk archive will act on or skip. */
export interface BulkItem {
  readonly id: string
  readonly title: string
  readonly reason?: string
}

/** Props of the bulk-archive confirmation. */
export interface BulkArchiveDialogProps {
  readonly t: TranslateNS<'folder-organizer'>
  readonly cancelLabel: string
  readonly scope: string
  readonly idle: readonly BulkItem[]
  readonly skipped: readonly BulkItem[]
  readonly busy: boolean
  readonly progress: { readonly done: number; readonly total: number } | null
  readonly onCancel: () => void
  readonly onConfirm: () => void
}

/**
 * Confirm archiving every idle session under one folder or workspace, naming
 * exactly what will be skipped and why.
 * @param props - See {@link BulkArchiveDialogProps}.
 * @returns The dialog.
 */
export function BulkArchiveDialog(props: BulkArchiveDialogProps): JSX.Element {
  const { t, idle, skipped } = props
  const disabled = idle.length === 0 || props.busy
  return (
    <Modal
      title={t('bulk.title')}
      description={t('bulk.body', { name: props.scope })}
      onClose={props.busy ? () => undefined : props.onCancel}
      actions={(
        <>
          <Button onClick={props.onCancel} disabled={props.busy}>{props.cancelLabel}</Button>
          <Button variant="primary" disabled={disabled} autoFocus onClick={props.onConfirm}>{t('bulk.confirm')}</Button>
        </>
      )}
    >
      {idle.length === 0 ? <p className="dfo-quiet">{t('bulk.none')}</p> : null}
      {idle.length > 0
        ? (
          <>
            <div className="dfo-popover-title">{t('bulk.idle')} · {idle.length}</div>
            <div className="dfo-counts">
              {idle.slice(0, 40).map(item => (
                <div key={item.id} className="dfo-count-row">
                  <span className="dfo-name">{item.title}</span>
                </div>
              ))}
            </div>
          </>
        )
        : null}
      {skipped.length > 0
        ? (
          <>
            <div className="dfo-popover-title">{t('bulk.skipped')} · {skipped.length}</div>
            <div className="dfo-counts">
              {skipped.slice(0, 40).map(item => (
                <div key={item.id} className="dfo-count-row">
                  <span className="dfo-name">{item.title}</span>
                  <span>{item.reason}</span>
                </div>
              ))}
            </div>
          </>
        )
        : null}
      {props.progress !== null
        ? <p className="dfo-quiet">{t('bulk.progress', { done: props.progress.done, total: props.progress.total })}</p>
        : null}
    </Modal>
  )
}

/** Props of the folder-settings dialog. */
export interface FolderSettingsDialogProps {
  readonly t: TranslateNS<'folder-organizer'>
  readonly folderId: string
  readonly folderName: string
  readonly rule: string
  readonly workspaces: readonly RulePreviewWorkspace[]
  /** Every stored folder and its rule, so the preview respects precedence. */
  readonly folders: readonly RulePreviewFolder[]
  /** Workspaces with an explicit assignment; auto-rules never claim them. */
  readonly manualWorkspaceIds: readonly string[]
  /** Destination choices when the dialog opens from a suggested unfiled rule. */
  readonly folderChoices?: readonly { readonly id: string; readonly name: string }[]
  readonly onChooseFolder?: (folderId: string) => void
  /** Open another folder's settings to edit the rule that is shadowing this one. */
  readonly onOpenFolder: (folderId: string) => void
  readonly home?: string
  readonly persisted: boolean
  readonly busy: boolean
  readonly onCancel: () => void
  readonly onSaveRule: (rule: string | null) => void
}

/**
 * Folder settings: the auto-file rule plus layout backup and restore.
 * @param props - See {@link FolderSettingsDialogProps}.
 * @returns The dialog.
 */
export function FolderSettingsDialog(props: FolderSettingsDialogProps): JSX.Element {
  const { t } = props
  const [rule, setRule] = useState(props.rule)
  const [pendingFolderId, setPendingFolderId] = useState<string | null>(null)
  const folderSelectId = useId()
  const matches = useMemo(
    () => workspacesMatchingRule(props.workspaces, rule, {
      ...(props.home === undefined ? {} : { home: props.home }),
      folderId: props.folderId,
      folders: props.folders,
      manualWorkspaceIds: props.manualWorkspaceIds,
    }),
    [props.workspaces, props.home, props.folderId, props.folders, props.manualWorkspaceIds, rule],
  )
  const shadowed = useMemo(
    () => workspacesShadowedByRule(props.workspaces, rule, {
      ...(props.home === undefined ? {} : { home: props.home }),
      folderId: props.folderId,
      folders: props.folders,
      manualWorkspaceIds: props.manualWorkspaceIds,
    }),
    [props.workspaces, props.home, props.folderId, props.folders, props.manualWorkspaceIds, rule],
  )
  const shadowingFolders = useMemo(() => {
    const seen = new Set<string>()
    const folders: { readonly id: string; readonly name: string; readonly rule: string }[] = []
    for (const item of shadowed) {
      if (seen.has(item.folderId)) continue
      seen.add(item.folderId)
      folders.push({ id: item.folderId, name: item.folderName ?? item.folderId, rule: item.rule })
    }
    return folders
  }, [shadowed])
  const pendingFolder = pendingFolderId === null
    ? undefined
    : shadowingFolders.find(folder => folder.id === pendingFolderId)

  if (pendingFolder !== undefined) {
    return (
      <ConfirmDialog
        title={t('settings.discardRuleTitle')}
        body={t('settings.discardRuleBody', { name: props.folderName, folder: pendingFolder.name })}
        confirmLabel={t('settings.discardRuleConfirm')}
        cancelLabel={t('dialog.cancel')}
        danger
        onCancel={() => setPendingFolderId(null)}
        onConfirm={() => {
          setPendingFolderId(null)
          props.onOpenFolder(pendingFolder.id)
        }}
      />
    )
  }

  return (
    <Modal
      title={`${t('settings.title')} · ${props.folderName}`}
      onClose={props.onCancel}
      actions={<Button onClick={props.onCancel}>{t('dialog.cancel')}</Button>}
    >
      <TextField
        label={t('settings.autoRule')}
        value={rule}
        onChange={setRule}
        placeholder="~/work/*"
        autoFocus
        hint={t('settings.autoRuleHint')}
        maxLength={200}
      />
      {props.folderChoices === undefined || props.onChooseFolder === undefined
        ? null
        : (
          <div className="dfo-field">
            <label htmlFor={folderSelectId}>{t('settings.folder')}</label>
            <select
              id={folderSelectId}
              className="dfo-text-input"
              value={props.folderId}
              onChange={(event) => { props.onChooseFolder?.(event.target.value) }}
            >
              {props.folderChoices.map(choice => (
                <option key={choice.id} value={choice.id}>{choice.name}</option>
              ))}
            </select>
          </div>
        )}
      <div className="dfo-popover-title">{t('settings.ruleMatches')} · {matches.length}</div>
      {matches.length === 0
        ? <p className="dfo-quiet">{t('settings.ruleNoMatches')}</p>
        : (
          <div className="dfo-counts">
            {matches.map(workspace => (
              <div key={workspace.id} className="dfo-count-row">
                <span className="dfo-name">{workspace.name}</span>
                <span title={workspace.path}>{workspace.path}</span>
              </div>
            ))}
          </div>
        )}
      {shadowed.length === 0
        ? null
        : (
          <div className="dfo-warn">
            <span>{t('settings.ruleShadowed', { count: shadowed.length })}</span>
            <div className="dfo-shadow-folders">
              {shadowingFolders.map(folder => (
                <button
                  key={folder.id}
                  type="button"
                  className="dfo-shadow-link"
                  disabled={props.busy}
                  onClick={() => {
                    if (rule === props.rule) {
                      props.onOpenFolder(folder.id)
                      return
                    }
                    setPendingFolderId(folder.id)
                  }}
                >
                  {folder.rule === '' ? folder.name : `${folder.name} (${folder.rule})`}
                </button>
              ))}
            </div>
          </div>
        )}
      <div className="dfo-actions" style={{ justifyContent: 'flex-start' }}>
        <Button
          variant="primary"
          disabled={props.busy || rule.trim() === ''}
          onClick={() => props.onSaveRule(rule.trim() === '' ? null : rule.trim())}
        >
          {t('settings.save')}
        </Button>
        <Button disabled={props.busy || props.rule === ''} onClick={() => props.onSaveRule(null)}>
          {t('settings.clear')}
        </Button>
      </div>
      {props.persisted ? null : <p className="dfo-warn">{t('state.unavailable')}</p>}
      <p className="dfo-quiet">{t('backup.description')}</p>
    </Modal>
  )
}

/** Props of the layout backup dialog. */
export interface BackupDialogProps {
  readonly t: TranslateNS<'folder-organizer'>
  readonly persisted: boolean
  readonly busy: boolean
  readonly onCancel: () => void
  readonly onExport: () => void
  readonly onImport: (json: string) => void
}

/**
 * Layout backup and restore, reachable with no folders at all so a backup can be
 * restored before the first folder exists. Importing asks for confirmation.
 * @param props - See {@link BackupDialogProps}.
 * @returns The dialog.
 */
export function BackupDialog(props: BackupDialogProps): JSX.Element {
  const { t } = props
  const [pendingName, setPendingName] = useState<string | null>(null)
  const [pendingJson, setPendingJson] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  if (pendingJson !== null) {
    return (
      <ConfirmDialog
        title={t('settings.import')}
        body={t('settings.importConfirm')}
        confirmLabel={t('dialog.confirm')}
        cancelLabel={t('dialog.cancel')}
        onCancel={() => {
          setPendingJson(null)
          setPendingName(null)
        }}
        onConfirm={() => {
          const json = pendingJson
          setPendingJson(null)
          setPendingName(null)
          props.onImport(json)
        }}
      />
    )
  }

  return (
    <Modal
      title={t('backup.title')}
      description={t('backup.description')}
      onClose={props.onCancel}
      actions={<Button onClick={props.onCancel}>{t('dialog.cancel')}</Button>}
    >
      {props.persisted ? null : <p className="dfo-warn">{t('state.unavailable')}</p>}
      <div className="dfo-actions" style={{ justifyContent: 'flex-start' }}>
        <Button onClick={props.onExport} disabled={props.busy}>{t('settings.export')}</Button>
        <Button onClick={() => fileInput.current?.click()} disabled={props.busy}>{t('settings.import')}</Button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file === undefined) return
          setPendingName(file.name)
          void file.text().then((json) => {
            setPendingJson(json)
          })
        }}
      />
      {pendingName === null ? null : <p className="dfo-quiet">{pendingName}</p>}
    </Modal>
  )
}
