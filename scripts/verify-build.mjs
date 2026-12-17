/**
 * Verify the committed build and the bundle manifest.
 *
 * This is the guard that keeps an offline, dependency-free package honest:
 *  1. the three shipped artifacts exist and are non-empty;
 *  2. the Host bundle is self-contained (only `node:` and relative imports) —
 *     a linked package outside the profile cannot resolve a bare specifier;
 *  3. the browser bundle registers itself with the module table under the
 *     package name and requests only baseline modules;
 *  4. `package.json` carries the fields the Loader and the Client scan read;
 *  5. `cordis.patch.yml` is exactly the documented insert row;
 *  6. display metadata (title/description) exists for both locales;
 *  7. the public type surface exports the document and the channel.
 *
 * Usage: `node scripts/verify-build.mjs` (or `npm run verify`).
 */
import { createRequire } from 'node:module'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const checkout = resolve(process.env.DSH_CHECKOUT ?? join(homedir(), 'deepseek-harness'))
const failures = []

/** Record one human-readable failure. */
function fail(message) {
  failures.push(message)
}

/** Read a repository file as UTF-8. */
function read(relative) {
  return readFileSync(join(root, relative), 'utf8')
}

/** Read a repository JSON file. */
function readJson(relative) {
  return JSON.parse(read(relative))
}

/** Every baseline module a foreign browser bundle may require. */
const BASELINE = new Set([
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  'zod',
  '@tanstack/react-virtual',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-dockkit',
])

// 1. Artifacts -----------------------------------------------------------------
for (const relative of ['lib/index.js', 'lib/client.js', 'lib/types/index.d.ts']) {
  const path = join(root, relative)
  if (!existsSync(path)) {
    fail(`missing artifact ${relative}; run \`npm run build\``)
  } else if (statSync(path).size === 0) {
    fail(`artifact ${relative} is empty`)
  }
}

// 2. Host self-containment ------------------------------------------------------
const host = existsSync(join(root, 'lib/index.js')) ? read('lib/index.js') : ''
for (const specifier of specifiersOf(host)) {
  if (!specifier.startsWith('node:') && !specifier.startsWith('.') && !specifier.startsWith('/')) {
    fail(`lib/index.js imports "${specifier}"; the Host half must import only node: builtins and relative files`)
  }
}

// 3. Browser bundle contract ----------------------------------------------------
const client = existsSync(join(root, 'lib/client.js')) ? read('lib/client.js') : ''
if (!client.trimStart().startsWith('window.__ModuleLoader__.load(')) {
  fail('lib/client.js does not start with `window.__ModuleLoader__.load(`; it is not a loadable browser bundle')
} else {
  const manifest = readJson('package.json')
  const id = /id:`([^`]+)`/.exec(client)?.[1] ?? /id:"([^"]+)"/.exec(client)?.[1]
  if (id !== manifest.name) {
    fail(`lib/client.js registers id ${JSON.stringify(id)} but package.json names ${JSON.stringify(manifest.name)}`)
  }
  const allowed = new Set([...BASELINE, ...(manifest.dsh?.client?.inject ?? [])])
  for (const specifier of specifiersOf(client)) {
    const bare = specifier.endsWith('/client') ? specifier.slice(0, -'/client'.length) : specifier
    if (!allowed.has(specifier) && !allowed.has(bare)) {
      fail(`lib/client.js requires "${specifier}", which is neither a baseline module nor a dsh.client.inject entry`)
    }
  }
}

// 4. Manifest -------------------------------------------------------------------
const manifest = readJson('package.json')
const expect = (condition, message) => { if (!condition) fail(message) }
expect(manifest.type === 'module', 'package.json must set "type": "module"')
expect(typeof manifest.name === 'string' && manifest.name.length > 0, 'package.json needs a name')
expect(manifest.dsh?.manifestVersion === 1, 'package.json needs dsh.manifestVersion: 1')
expect(manifest.dsh?.bundle?.patch === './cordis.patch.yml', 'package.json needs dsh.bundle.patch pointing at cordis.patch.yml')
expect(manifest.dsh?.client?.platform === 'web', 'package.json needs dsh.client.platform: "web"')
expect(existsSync(join(root, manifest.dsh?.bundle?.patch ?? 'cordis.patch.yml')), 'the dsh.bundle.patch file does not exist')
expect(manifest.exports?.['.'] !== undefined, 'package.json needs an "." export')
expect(manifest.exports?.['./client'] !== undefined, 'package.json needs a "./client" export')
expect(manifest.exports?.['./locale/*.json'] !== undefined, 'package.json needs a "./locale/*.json" export')
expect(manifest.exports?.['./icon'] !== undefined, 'package.json needs a "./icon" export')
expect(typeof manifest.engines?.dsh === 'string' && manifest.engines.dsh.length > 0, 'package.json needs engines.dsh')
expect(manifest.dependencies === undefined, 'package.json must declare no runtime dependencies (offline install)')
expect(manifest.scripts?.postinstall === undefined && manifest.scripts?.prepare === undefined,
  'package.json must not run install scripts')
for (const entry of ['lib/index.js', 'lib/client.js', 'cordis.patch.yml', 'icon.svg']) {
  expect((manifest.files ?? []).some(file => file === entry || file.startsWith(entry.replace(/\.svg$/, ''))),
    `package.json files[] must cover ${entry}`)
}

// 5. Patch ----------------------------------------------------------------------
try {
  const yaml = createRequire(import.meta.url)(join(checkout, 'node_modules', 'js-yaml'))
  const parsed = yaml.load(read('cordis.patch.yml'))
  const row = Array.isArray(parsed) ? parsed[0]?.insert?.[0] : undefined
  expect(row?.id === 'folder-organizer', 'cordis.patch.yml must insert a row with id "folder-organizer"')
  expect(row?.name === manifest.name, `cordis.patch.yml must insert the package name ${JSON.stringify(manifest.name)}`)
  expect(Array.isArray(parsed) && parsed.length === 1, 'cordis.patch.yml must contain exactly one insert entry')
} catch (error) {
  fail(`cordis.patch.yml could not be validated: ${error instanceof Error ? error.message : String(error)}`)
}

// 6. Display metadata -----------------------------------------------------------
for (const locale of ['en', 'zh']) {
  const path = `locale/${locale}.json`
  if (!existsSync(join(root, path))) {
    fail(`missing ${path}`)
    continue
  }
  const meta = readJson(path).meta ?? {}
  expect(typeof meta.title === 'string' && meta.title.length > 0, `${path} needs meta.title`)
  expect(typeof meta.description === 'string' && meta.description.length > 0, `${path} needs meta.description`)
  if (meta.detail !== undefined && !existsSync(join(root, meta.detail))) fail(`${path} names a missing detail document ${meta.detail}`)
}
if (!existsSync(join(root, 'icon.svg'))) {
  fail('missing icon.svg')
} else {
  const icon = read('icon.svg')
  const size = statSync(join(root, 'icon.svg')).size
  expect(size <= 256 * 1024, `icon.svg exceeds 256 KiB (${size} bytes)`)
  expect(icon.includes('<svg'), 'icon.svg is not an SVG document')
  expect(!/url\(|href="https?:|src="https?:/.test(icon), 'icon.svg must not reference remote resources')
}

// 7. Public type surface --------------------------------------------------------
const typesRoot = existsSync(join(root, 'lib/types/index.d.ts')) ? read('lib/types/index.d.ts') : ''
expect(typesRoot.includes("'./host/index.js'"), 'lib/types/index.d.ts must re-export the Host entry as ./host/index.js')
const typesHost = existsSync(join(root, 'lib/types/host/index.d.ts')) ? read('lib/types/host/index.d.ts') : ''
for (const name of ['OrganizerDocument', 'OrganizerState', 'FolderOrganizerService', 'ORGANIZER_CHANNEL']) {
  expect(typesHost.includes(name), `lib/types/host/index.d.ts does not export ${name}`)
}

// Result ------------------------------------------------------------------------
if (failures.length > 0) {
  console.error(`verify-build: ${failures.length} problem(s)`)
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}
console.log('verify-build: ok (artifacts, self-containment, manifest, patch, locales, icon, types)')

/**
 * Every module specifier a bundle imports or requires.
 * @param {string} source - Bundle text.
 * @returns {Set<string>} Specifiers.
 */
function specifiersOf(source) {
  const found = new Set()
  for (const pattern of [/from\s+"([^"]+)"/g, /require\("([^"]+)"\)/g, /import\("([^"]+)"\)/g]) {
    for (const match of source.matchAll(pattern)) found.add(match[1])
  }
  return found
}
