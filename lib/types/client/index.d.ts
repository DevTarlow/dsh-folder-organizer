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
import type { Context } from '@deepseek-ai/cordis';
/**
 * Required services. `slots` waits for the sidebar's declaration through
 * `ctx.slots.inject`, so activation order between the two plugins is irrelevant;
 * the rest must exist before the region can render at all. `remote.desktopFiles` is
 * the namespace service behind `ctx.remote.desktopFiles`; the framework refuses that
 * property access from a fiber that has not injected it, so the workspace
 * file-manager opener depends on this entry.
 */
export declare const inject: string[];
/**
 * Activate the browser half.
 * @param ctx - Client plugin context.
 */
export declare function apply(ctx: Context): void;
