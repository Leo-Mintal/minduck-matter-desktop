const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const { readUpdateManifest, refreshUpdateManifest, verifyUpdateArtifacts } = require('./macos-update-artifacts.cjs')

test('final manifest covers final stapled DMG bytes and the unchanged update ZIP', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'minduck-update-manifest-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const version = '0.1.8', zip = `MinduckMatter-${version}-arm64.zip`, dmg = zip.replace('.zip', '.dmg')
  fs.writeFileSync(path.join(root, zip), 'signed notarized zip')
  fs.writeFileSync(path.join(root, dmg), 'final stapled dmg')
  const manifest = path.join(root, 'latest-mac.yml')
  fs.writeFileSync(manifest, JSON.stringify({ version, files: [], releaseDate: '2026-11-12T00:00:00Z' }))
  const notes = '- 新增：更新说明。\n- 修复：桌宠点击抖动。'
  refreshUpdateManifest(root, version, notes)
  const info = readUpdateManifest(manifest)
  assert.equal(info.path, zip)
  assert.equal(info.releaseDate, '2026-11-12T00:00:00Z')
  assert.equal(info.releaseNotes, notes)
  refreshUpdateManifest(root, version)
  assert.equal(readUpdateManifest(manifest).releaseNotes, notes, 'refreshing hashes preserves the frozen version notes')
  for (const entry of info.files) {
    const bytes = fs.readFileSync(path.join(root, entry.url))
    assert.equal(entry.sha512, crypto.createHash('sha512').update(bytes).digest('base64'))
    assert.equal(entry.size, bytes.length)
  }
  assert.throws(() => refreshUpdateManifest(root, '0.1.9'), /不符/)
  assert.equal(verifyUpdateArtifacts(root, manifest, version).version, version)
  fs.appendFileSync(path.join(root, zip), 'corrupted')
  assert.throws(() => verifyUpdateArtifacts(root, manifest, version), /校验失败/)
})

test('builds and verifies Intel update artifacts independently', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'minduck-update-x64-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const version = '0.1.8'
  for (const extension of ['zip', 'dmg']) {
    fs.writeFileSync(path.join(root, `MinduckMatter-${version}-x64.${extension}`), `intel ${extension}`)
  }
  const manifest = path.join(root, 'latest-mac.yml')
  fs.writeFileSync(manifest, JSON.stringify({ version, files: [] }))
  refreshUpdateManifest(root, version, undefined, 'x64')
  assert.equal(verifyUpdateArtifacts(root, manifest, version, 'x64').files[0].url,
    `MinduckMatter-${version}-x64.zip`)
  assert.throws(() => verifyUpdateArtifacts(root, manifest, version, 'arm64'), /当前架构/)
})

test('Matter refuses another product even when a caller supplies its prefix', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'minduck-other-product-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const manifest = path.join(root, 'latest-mac.yml')
  const version = '0.1.20'
  const file = { url: 'OtherApp-0.1.20-arm64.zip', size: 3,
    sha512: crypto.createHash('sha512').update('zip').digest('base64') }
  fs.writeFileSync(manifest, JSON.stringify({ version, files: [file] }))
  assert.throws(() => readUpdateManifest(manifest, 'OtherApp'), /地址无效/)
})
