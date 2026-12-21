const assert = require('node:assert/strict')
const { test } = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

test('the Matter shell delegates the desktop pet window to Coopanion', () => {
  const main = fs.readFileSync(path.join(__dirname, '../src/main.cjs'), 'utf8')
  assert.doesNotMatch(main, /pet:drag|PET_WINDOW_SIZE|function createPetWindow/)
})
