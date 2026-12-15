const assert = require('node:assert/strict')
const test = require('node:test')
const { compareVersions } = require('../src/updateCheck.cjs')

test('compares release versions without accepting malformed values', () => {
  assert.equal(compareVersions('0.1.3', '0.1.2'), 1)
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0)
  assert.equal(compareVersions('1.0.0', '1.0.1'), -1)
  for (const value of ['v1.0.0', '1.0', '01.0.0', '1.0.0-beta', '1.0.0.1']) assert.throws(() => compareVersions(value, '1.0.0'))
})
