const assert = require('node:assert/strict')
const test = require('node:test')
const { applyPilotBrand, PILOT_BRAND_ACCESSIBILITY_SCRIPT, PILOT_BRAND_CSS, PILOT_PRODUCT_NAME } = require('../src/pilotBrand.cjs')

test('only the Pilot product gets the left brand wordmark override', async () => {
  const calls = []
  const contents = {
    isDestroyed: () => false,
    insertCSS: async css => calls.push(['css', css]),
    executeJavaScript: async script => calls.push(['script', script]),
  }

  assert.equal(applyPilotBrand(contents, 'Minduck Matter'), false)
  assert.deepEqual(calls, [])
  assert.equal(applyPilotBrand(contents, PILOT_PRODUCT_NAME), true)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(calls.length, 2)
  assert.equal(calls[0][1], PILOT_BRAND_CSS)
  assert.match(calls[0][1], /content: "Minduck Pilot"/)
  assert.equal(calls[1][1], PILOT_BRAND_ACCESSIBILITY_SCRIPT)
  assert.match(calls[1][1], /aria-label', 'Minduck Pilot'/)
})

test('Pilot brand injection skips destroyed Matter pages', () => {
  const contents = { isDestroyed: () => true, insertCSS() { assert.fail('must not inject into a destroyed page') } }
  assert.equal(applyPilotBrand(contents, PILOT_PRODUCT_NAME), false)
})
