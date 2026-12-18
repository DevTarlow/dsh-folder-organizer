/**
 * The `folder-organizer` locale namespace.
 *
 * The shipped `workspace` namespace is already registered by ui-workspace and a
 * second registration of the same `(namespace, locale)` pair throws, so the
 * organizer owns its own dictionary. Keys that describe native behaviour reuse
 * the shipped wording where the meaning is identical.
 *
 * @module dsh-folder-organizer/client/locale
 */
/** Simplified Chinese dictionary (the key-set source of truth). */
export declare const zh: {
    'section.workspaces': string;
    'section.sessions': string;
    'section.search': string;
    'search.placeholder': string;
    'search.clear': string;
    'search.messages': string;
    'search.noResults': string;
    'action.newFolder': string;
    'action.addWorkspace': string;
    'action.backup': string;
    'action.newSession': string;
    'action.collapseAll': string;
    'action.expandAll': string;
    'action.viewOptions': string;
    'action.settings': string;
    'menu.rename': string;
    'menu.delete': string;
    'menu.moveToFolder': string;
    'menu.style': string;
    'menu.autoRule': string;
    'menu.bulkArchive': string;
    'menu.newSession': string;
    'menu.newSubfolder': string;
    'menu.openInFileManager': string;
    'group.folders': string;
    'group.flat': string;
    'group.manual': string;
    'group.recent': string;
    'group.archived.hide': string;
    'group.archived.show': string;
    'group.archived.only': string;
    'group.sessionLimit': string;
    'sessionLimit.option': string;
    unfiled: string;
    'unfiled.suggestRule': string;
    unfiledSessions: string;
    ungrouped: string;
    'folder.namePlaceholder': string;
    'folder.create': string;
    'folder.createIn': string;
    'folder.renameTitle': string;
    'folder.deleteTitle': string;
    'folder.deleteBody': string;
    'folder.deleteBodySession': string;
    'move.title': string;
    'move.filter': string;
    'move.unfiled': string;
    'move.createNew': string;
    'move.confirm': string;
    'move.current': string;
    'style.title': string;
    'style.icons': string;
    'style.colors': string;
    'style.reset': string;
    'style.close': string;
    'settings.title': string;
    'settings.autoRule': string;
    'settings.autoRuleHint': string;
    'settings.folder': string;
    'settings.ruleMatches': string;
    'settings.ruleNoMatches': string;
    'settings.ruleShadowed': string;
    'settings.discardRuleTitle': string;
    'settings.discardRuleBody': string;
    'settings.discardRuleConfirm': string;
    'settings.save': string;
    'settings.clear': string;
    'settings.export': string;
    'settings.import': string;
    'settings.importConfirm': string;
    'settings.imported': string;
    'backup.title': string;
    'backup.description': string;
    'folder.createInside': string;
    'settings.failed': string;
    'bulk.title': string;
    'bulk.body': string;
    'bulk.idle': string;
    'bulk.skipped': string;
    'bulk.confirm': string;
    'bulk.cancel': string;
    'bulk.progress': string;
    'bulk.done': string;
    'bulk.failed': string;
    'bulk.none': string;
    'dialog.cancel': string;
    'dialog.confirm': string;
    'dialog.delete': string;
    'dialog.rename': string;
    'dialog.save': string;
    'workspace.renameTitle': string;
    'workspace.deleteTitle': string;
    'workspace.deleteBody': string;
    'workspace.alreadyExists': string;
    'workspace.moveHereTitle': string;
    'workspace.moveHereBody': string;
    'workspace.moveHere': string;
    'state.loading': string;
    'state.unavailable': string;
    'state.error': string;
    'state.retry': string;
    'activity.running': string;
    'activity.pending': string;
    'activity.unread': string;
    'badge.folders': string;
    'empty.noWorkspaces': string;
    'empty.noMatches': string;
    'session.new': string;
    'session.blank': string;
    'session.archivedNotOpenable': string;
    'session.id': string;
    'archive.running': string;
    'archive.pending': string;
    'archive.current': string;
    'archive.archived': string;
    'tree.label': string;
    'row.expand': string;
    'row.collapse': string;
    'row.menu': string;
    'row.showMore': string;
    'row.showFewer': string;
    'row.autoRule': string;
};
/** English dictionary, key-identical to the Chinese source of truth. */
export declare const en: Record<OrganizerKey, string>;
/** Key domain of the `folder-organizer` namespace (Chinese is the source of truth). */
export type OrganizerKey = keyof typeof zh;
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
    interface LocaleNamespaceMap {
        /** The sidebar organizer's own copy. */
        'folder-organizer': OrganizerKey;
    }
}
