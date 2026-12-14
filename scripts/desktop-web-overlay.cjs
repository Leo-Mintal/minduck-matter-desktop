const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

function applyDesktopWebOverlay(source) {
  const patch = path.resolve(__dirname, '../assets/desktop-web.patch')
  const apply = (...args) => spawnSync('git', ['apply', ...args, patch], { cwd: source, encoding: 'utf8' })
  const check = apply('--check')
  if (check.status !== 0) {
    if (apply('--reverse', '--check').status === 0) return
    throw new Error(`Desktop Web overlay does not match this dev revision. Resolve it before packaging.\n${check.stderr}`)
  }
  const result = apply()
  if (result.status !== 0) throw new Error(result.stderr || 'Desktop Web overlay failed')
  console.log('Applied the shared desktop navigation and browser chrome overlay.')
}

function verifyDesktopWeb(dist) {
  const content = fs.readdirSync(path.join(dist, 'assets')).filter(name => name.endsWith('.js'))
    .map(name => fs.readFileSync(path.join(dist, 'assets', name), 'utf8')).join('\n')
  for (const marker of ['desktop-workspace-navigation', 'desktop-workspace-rail']) {
    if (!content.includes(marker)) throw new Error(`Desktop Web build is missing ${marker}; refusing to package the old navigation.`)
  }
}

if (require.main === module) {
  try {
    if (process.argv[2] === '--verify') verifyDesktopWeb(process.argv[3])
    else applyDesktopWebOverlay(process.argv[2])
  } catch (error) { console.error(error.message); process.exitCode = 1 }
}

module.exports = { applyDesktopWebOverlay, verifyDesktopWeb }
