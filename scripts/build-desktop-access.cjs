const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

function targetArchitecture(value = process.env.MINDUCK_MACOS_ARCH || 'arm64') {
  if (value === 'arm64' || value === 'x64') return value
  throw new Error('MINDUCK_MACOS_ARCH must be arm64 or x64')
}

function build({ root = path.join(__dirname, '..'), output = path.join(root, 'build', 'desktop-access'),
  include = process.env.MINDUCK_NODE_HEADERS || '/opt/homebrew/include/node',
  arch = targetArchitecture() } = {}) {
  if (process.platform !== 'darwin') throw new Error('The activation key module requires macOS')
  if (!fs.existsSync(path.join(include, 'node_api.h'))) throw new Error('Set MINDUCK_NODE_HEADERS to the Node N-API include directory')
  const target = targetArchitecture(arch)
  fs.mkdirSync(output, { recursive: true })
  const outputFile = path.join(output, 'desktop-access.node')
  execFileSync('xcrun', ['clang++', '-std=c++17', '-fobjc-arc', '-bundle', '-undefined', 'dynamic_lookup',
    '-arch', target === 'x64' ? 'x86_64' : 'arm64', '-mmacosx-version-min=12.0', '-framework', 'Foundation', '-framework', 'Security', '-framework', 'AppKit', '-I', include,
    path.join(root, 'native', 'desktop-access.mm'), '-o', outputFile], { stdio: 'inherit' })
  return outputFile
}
if (require.main === module) console.log(build())
module.exports = { build, targetArchitecture }
