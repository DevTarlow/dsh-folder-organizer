/**
 * The organizer's sidebar region — it fills `sidebar.workspaces` in place of the
 * shipped browser.
 *
 * Responsibilities split three ways: the forked native derivations decide what
 * the shipped sidebar would have shown (`../native/tree.ts`), the pure
 * projection decides where folders put it (`../../shared/organize.ts`), and this
 * module owns interaction — the keyboard cursor, drag and drop, menus, and
 * dialogs.
 *
 * @module dsh-folder-organizer/client/ui/Sidebar
 */
import type { JSX } from 'react';
import type { InjectFace, PropsLocale, PropsRenderFactories, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { OrganizerApi } from '../api.ts';
import type { OrganizerNav } from '../nav.ts';
import type { ViewStoreHandle } from '../stores.ts';
/** The organizer's props: framework shares plus the inject face. */
export type FolderOrganizerSidebarProps = PropsRuntime<'sidebar.workspaces'> & PropsRenderFactories & PropsStore<ViewStoreHandle> & InjectFace<{
    readonly api: OrganizerApi;
    readonly nav: OrganizerNav;
}> & PropsLocale<'folder-organizer'>;
/**
 * The organizer region.
 * @param props - Framework shares plus the inject face.
 * @returns The region.
 */
export declare function FolderOrganizerSidebar(props: FolderOrganizerSidebarProps): JSX.Element;
