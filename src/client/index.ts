/**
 * Browser half of `dsh-folder-organizer`.
 *
 * One registration: shadow the shipped `sidebar.workspaces` browser at a lower
 * priority (`-10`) so the organizer's region renders instead. The shipped entry
 * stays live and keeps owning its declared child slots, which is why this entry
 * declares none — and why the region renders the public `contextMenu.button`
 * factory for session rows, keeping every native and third-party session action
 * reachable. See `docs/DETAIL.md` for the consequences of shadowing a `single`
 * slot.
 *
 * @module dsh-folder-organizer/client
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-connection/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { createOrganizerApi } from './api.ts'
import { createNav } from './nav.ts'
import type { OrganizerConnection } from './rpc.ts'
import { createViewStore } from './stores.ts'
import { en, zh } from './locale.ts'
import { FolderOrganizerSidebar } from './ui/Sidebar.tsx'

/** Dictionary namespace owned by this plugin. */
const NS = 'folder-organizer'

/**
 * Required services. `slots` waits for the sidebar's declaration through
 * `ctx.slots.inject`, so activation order between the two plugins is irrelevant;
 * the rest must exist before the region can render at all. `remote.desktopFiles` is
 * the namespace service behind `ctx.remote.desktopFiles`; the framework refuses that
 * property access from a fiber that has not injected it, so the workspace
 * file-manager opener depends on this entry.
 */
export const inject = [
  'slots',
  'sessions',
  'workspaces',
  'uiWorkspace',
  'locale',
  'layout',
  'remoteAccess',
  'uiSession',
  'uiSession.sessionStatus',
  'contextMenus',
  'connection',
  'remote',
  'remote.desktopFiles',
]

/**
 * Activate the browser half.
 * @param ctx - Client plugin context.
 */
export function apply(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'folder-organizer: dictionaries')

  const api = createOrganizerApi({
    connection: () => ctx.get('connection') as OrganizerConnection | undefined,
  })
  const nav = createNav(ctx)
  const viewStore = createViewStore()

  ctx.effect(() => () => api.dispose(), 'folder-organizer: document store')

  ctx.slots.inject('sidebar.workspaces', () => ctx.slots.register(
    {
      name: 'sidebar.workspaces',
      priority: -10,
      store: viewStore,
      inject: () => ({ api, nav }),
      locale: NS,
    },
    FolderOrganizerSidebar,
  ))
}
