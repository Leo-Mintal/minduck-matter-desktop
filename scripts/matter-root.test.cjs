const assert = require('node:assert/strict')
const path = require('node:path')
const test = require('node:test')
const { matterRoot } = require('./matter-root.cjs')

test('Matter packaging resolves the main checkout release directory', () => {
  const mainRoot = path.resolve(__dirname, '..')
  assert.equal(matterRoot(mainRoot), mainRoot)
  assert.equal(path.join(matterRoot(mainRoot), 'release'), path.join(mainRoot, 'release'))
})
