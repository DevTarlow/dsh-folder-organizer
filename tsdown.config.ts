/**
 * tsdown configuration.
 *
 * The bundle is built with the DSH checkout's own client preset so the browser
 * artifact has exactly the shape the Web module table expects — a
 * `window.__ModuleLoader__.load({ id, factory })` registration whose externals
 * are the shared baseline. The preset is repository-internal, hence the absolute
 * import: this package has no dependencies and cannot install anything offline.
 *
 * `DSH_CHECKOUT` overrides the default location; `lib/` is committed, so an
 * installation never runs this file.
 */
import { homedir } from 'node:os'
import { join } from 'node:path'

const checkout = process.env.DSH_CHECKOUT ?? join(homedir(), 'deepseek-harness')
const preset = new URL('packages/client/tsdown.client.ts', `file://${checkout}/`).href
const { clientBundle } = await import(preset)

export default clientBundle(import.meta.dirname, ['src/index.ts'], {
  lib: {
    // Region comments name the machine path used to inline zod; keep the
    // committed Host bundle independent of where its checkout lived.
    inputOptions: { experimental: { attachDebugInfo: 'none' } },
  },
})
