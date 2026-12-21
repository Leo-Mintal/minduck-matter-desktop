const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { assertRuntime } = require('../src/runtime.cjs')

const root = path.resolve(__dirname, '..')
assertRuntime(path.join(root, 'runtime'))
for (const file of [
  'node_modules/@koromix/koffi-darwin-arm64/darwin_arm64/koffi.node',
  'node_modules/@koromix/koffi-darwin-x64/darwin_x64/koffi.node',
  'node_modules/sherpa-onnx-darwin-arm64/sherpa-onnx.node',
  'node_modules/sherpa-onnx-darwin-x64/sherpa-onnx.node',
]) {
  if (!fs.existsSync(path.join(root, 'runtime', file))) throw new Error(`Missing macOS companion architecture binary: ${file}`)
}
const upstream = JSON.parse(fs.readFileSync(path.join(root, 'UPSTREAM.json'), 'utf8'))
if (upstream.version !== '0.2.16') throw new Error('Unexpected Coopanion version')
// A file may have several documented patches; verify its final hash.
const finalChanges = new Map(upstream.changes.map((change) => [change.file, change]))
for (const change of finalChanges.values()) {
  const digest = createHash('sha256').update(fs.readFileSync(path.join(root, 'runtime', change.file))).digest('hex')
  if (digest !== change.integratedSha256) throw new Error(`Undocumented runtime change: ${change.file}`)
}
for (const id of ['minduck-duck', 'minduck-suit-duck']) {
  const figureRoot = path.resolve(__dirname, '../figures', id)
  const manifest = JSON.parse(fs.readFileSync(path.join(figureRoot, 'figure.json'), 'utf8'))
  if (manifest.api !== 2 || manifest.id !== id) throw new Error(`Invalid figure manifest: ${id}`)
  for (const file of [manifest.entry, manifest.thumb, 'artwork.js', 'flow-player.js', 'flow-state.js', 'LICENSE-Coopanion.txt',
    'flow-artwork.js', ...['word-neutral', 'word-walk', 'task-work', 'task-ask', 'task-success', 'task-error',
      ...(id === 'minduck-suit-duck' ? ['word-write'] : [])].map(action => `previews/${action}.png`)]) {
    if (!fs.existsSync(path.join(figureRoot, file))) throw new Error(`Missing figure asset: ${id}/${file}`)
  }
}
console.log(`Coopanion ${upstream.version}: runtime, patch hashes and default/Suit Duck API 2 assets verified`)
