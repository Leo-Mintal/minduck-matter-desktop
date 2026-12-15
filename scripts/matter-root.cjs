const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

function matterRoot(checkout = path.resolve(__dirname, '..')) {
  if (!fs.existsSync(path.join(checkout, '.git'))) return checkout
  // Git lists the main checkout first. Resolving through Git keeps a release
  // invoked from another Matter worktree from writing into that worktree.
  const listing = execFileSync('git', ['worktree', 'list', '--porcelain', '-z'], {
    cwd: checkout, encoding: 'utf8',
  })
  const first = listing.split('\0', 1)[0]
  if (!first.startsWith('worktree ')) throw new Error('无法确定 Matter 主仓路径')
  const root = first.slice('worktree '.length)
  if (!path.isAbsolute(root)) throw new Error('Matter 主仓路径无效')
  return root
}

if (require.main === module) console.log(matterRoot(process.argv[2]))
module.exports = { matterRoot }
