// Copies the editor runtime (monaco-editor's prebuilt `min/vs`) from
// node_modules into public/monaco/vs, so the app serves it from its own
// origin at the version the lockfile pins. Runs before `dev` and `build`;
// skipped when the copy already matches the installed version.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = join(root, 'node_modules', 'monaco-editor')
const source = join(pkg, 'min', 'vs')
const target = join(root, 'public', 'monaco')
const marker = join(target, '.version')

if (!existsSync(join(source, 'loader.js'))) {
  console.error('copy-monaco: monaco-editor/min/vs not found; run npm install')
  process.exit(1)
}

const { version } = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8'))
const current = existsSync(marker) ? readFileSync(marker, 'utf8').trim() : null

if (current !== version) {
  rmSync(target, { recursive: true, force: true })
  mkdirSync(target, { recursive: true })
  cpSync(source, join(target, 'vs'), { recursive: true })
  writeFileSync(marker, `${version}\n`)
  console.log(`copy-monaco: editor runtime ${version} -> public/monaco/vs`)
}
