const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

function build({ root = path.join(__dirname, '..'), output = path.join(root, 'build', 'computer-control'),
  include = process.env.MINDUCK_NODE_HEADERS || '/opt/homebrew/include/node',
  arch = process.env.MINDUCK_MACOS_ARCH || 'arm64' } = {}) {
  if (process.platform !== 'darwin') throw new Error('Computer-control permissions require macOS')
  if (!['arm64', 'x64'].includes(arch)) throw new Error('MINDUCK_MACOS_ARCH must be arm64 or x64')
  if (!fs.existsSync(path.join(include, 'node_api.h'))) throw new Error('Set MINDUCK_NODE_HEADERS to the Node N-API include directory')
  fs.mkdirSync(output, { recursive: true })
  const outputFile = path.join(output, 'computer-control.node')
  execFileSync('xcrun', ['clang++', '-std=c++17', '-fobjc-arc', '-bundle', '-undefined', 'dynamic_lookup',
    '-DNODE_GYP_MODULE_NAME=computer_control',
    '-arch', arch === 'x64' ? 'x86_64' : 'arm64', '-mmacosx-version-min=12.0', '-framework', 'Foundation',
    '-framework', 'AppKit', '-framework', 'ApplicationServices', '-framework', 'AVFoundation', '-I', include,
    path.join(root, 'native', 'computer-control.mm'), '-o', outputFile], { stdio: 'inherit' })
  return outputFile
}

if (require.main === module) console.log(build())
module.exports = { build }
