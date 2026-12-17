/**
 * Offline build: emit declarations with the checkout's `tsc`, then bundle with
 * the checkout's `tsdown` (which supplies the browser-factory wrapper).
 *
 * Usage: `node scripts/build.mjs` (or `npm run build`).
 * Environment: `DSH_CHECKOUT` selects the built DSH checkout.
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const checkout = resolve(process.env.DSH_CHECKOUT ?? join(homedir(), 'deepseek-harness'))
const bin = join(checkout, 'node_modules', '.bin')

if (!existsSync(bin)) {
  console.error(`build: no toolchain at ${bin}; set DSH_CHECKOUT to a built DSH checkout (see AGENTS.md)`)
  process.exit(2)
}

/** Run one tool from the checkout, inheriting stdio. */
function run(tool, args) {
  const executable = join(bin, tool)
  if (!existsSync(executable)) {
    console.error(`build: ${executable} is missing; the DSH checkout is incomplete`)
    process.exit(2)
  }
  console.log(`build: ${tool} ${args.join(' ')}`)
  const result = spawnSync(executable, args, { cwd: root, stdio: 'inherit', env: { ...process.env, DSH_CHECKOUT: checkout } })
  if (result.error !== undefined) {
    console.error(`build: ${tool} failed to start: ${result.error.message}`)
    process.exit(1)
  }
  if (result.status !== 0) {
    console.error(`build: ${tool} exited with ${String(result.status)}`)
    process.exit(result.status ?? 1)
  }
}

run('tsc', ['-p', 'tsconfig.build.json'])
run('tsdown', ['--config', resolve(root, 'tsdown.config.ts'), '--config-loader', 'native', '--logLevel', 'info'])
console.log('build: done')
