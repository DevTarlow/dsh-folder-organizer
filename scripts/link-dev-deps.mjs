/**
 * Link the development-only packages the offline toolchain needs.
 *
 * This workspace has no network access (the npm cache is read-only), so instead
 * of `npm install` it symlinks the packages already present in the DSH checkout.
 * `node_modules/` is git-ignored and nothing here is shipped.
 *
 * Everything else resolves through `tsconfig.json` `paths` (types) or the browser
 * module table (runtime), which is why only these few are needed.
 */
import { existsSync, lstatSync, mkdirSync, rmSync, symlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const checkout = resolve(process.env.DSH_CHECKOUT ?? join(homedir(), 'deepseek-harness'))

/** `[package name, directory under the checkout]`. */
const PACKAGES = [
  ['zod', 'node_modules/zod'],
  ['@types/node', 'node_modules/@types/node'],
  ['@types/react', 'node_modules/@types/react'],
  ['@types/react-dom', 'node_modules/@types/react-dom'],
]

if (!existsSync(join(checkout, 'node_modules'))) {
  console.error(`link-dev-deps: no node_modules under ${checkout}; set DSH_CHECKOUT to a built DSH checkout`)
  process.exit(2)
}

const modulesDir = join(root, 'node_modules')
mkdirSync(modulesDir, { recursive: true })

// `tsconfig.json` cannot expand environment variables, so its `paths` resolve
// checkout packages through this git-ignored link instead of an absolute path.
const checkoutLink = join(modulesDir, 'dsh-checkout')
if (existsSync(checkoutLink) || isSymlink(checkoutLink)) rmSync(checkoutLink, { recursive: true, force: true })
symlinkSync(checkout, checkoutLink, 'junction')

for (const [name, relative] of PACKAGES) {
  const target = join(checkout, relative)
  if (!existsSync(target)) {
    console.error(`link-dev-deps: ${target} is missing; set DSH_CHECKOUT to a built DSH checkout`)
    process.exit(2)
  }
  const link = join(modulesDir, ...name.split('/'))
  mkdirSync(dirname(link), { recursive: true })
  if (existsSync(link) || isSymlink(link)) rmSync(link, { recursive: true, force: true })
  symlinkSync(target, link, 'junction')
  console.log(`link-dev-deps: ${name} -> ${target}`)
}

/** Whether a path exists as a symlink (including a dangling one). */
function isSymlink(path) {
  try {
    return lstatSync(path).isSymbolicLink()
  } catch {
    return false
  }
}
