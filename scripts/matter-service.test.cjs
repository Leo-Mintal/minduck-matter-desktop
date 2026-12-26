const assert = require('node:assert/strict')
const test = require('node:test')
const {
  DEFAULT_MATTER_ORIGIN,
  isMatterWebURL,
  isMatterConversationURL,
  normalizeMatterOrigin,
  resolveMatterOrigin,
} = require('../src/matterService.cjs')

test('uses the packaged production origin unless an override is configured', () => {
  assert.equal(DEFAULT_MATTER_ORIGIN, 'https://matter.minduck.com')
  assert.equal(resolveMatterOrigin(null, null), DEFAULT_MATTER_ORIGIN)
  assert.equal(resolveMatterOrigin('https://custom.example.com', null), 'https://custom.example.com')
  assert.equal(resolveMatterOrigin('https://custom.example.com', 'http://localhost:3001'), 'http://localhost:3001')
})

test('accepts HTTPS and local or private IPv4 HTTP origins on custom ports', () => {
  assert.equal(normalizeMatterOrigin(' https://matter.example.com/ '), 'https://matter.example.com')
  for (const host of [
    '10.8.0.70:8080', '10.8.0.70:3001', '10.0.0.0', '10.255.255.255:65535',
    '172.16.0.0:9000', '172.31.255.255', '192.168.0.0', '192.168.255.255',
    '192.168.11.70:8081', '192.168.11.70:8080', '192.168.11.70:3001', '192.168.11.71:8080',
    'localhost:8081', '127.0.0.1:3001', '[::1]:8080',
  ]) {
    const origin = 'http://' + host
    assert.equal(normalizeMatterOrigin(' ' + origin + '/ '), origin)
    assert.equal(resolveMatterOrigin(origin, null), origin)
    assert.equal(resolveMatterOrigin(null, origin), origin)
  }
})

test('requires HTTPS for public addresses and hostnames and rejects non-root URLs', () => {
  for (const value of [
    'http://example.com', 'http://test.internal:8080', 'http://192.168.11.70.evil.test:8080',
    'http://10.8.0.70.example.com', 'http://124.70.149.30:8080', 'http://[2001:db8::1]',
    'http://9.255.255.255', 'http://11.0.0.0', 'http://172.15.255.255', 'http://172.32.0.0',
    'http://192.167.255.255', 'http://192.169.0.0', 'http://169.254.169.254', 'http://100.64.0.1',
    'http://192.168.11.70:8080/api', 'http://192.168.11.70:8080/?x=1', 'http://192.168.11.70:8080/#login',
    'http://user:pass@192.168.11.70:8080', 'ftp://192.168.11.70', 'file:///tmp/page.html',
    'https://user:pass@example.com', 'https://example.com/path', 'https://example.com/?x=1',
  ]) {
    assert.throws(() => normalizeMatterOrigin(value), value)
  }
})

test('matches exact Matter origin, including its port', () => {
  assert.equal(isMatterWebURL('https://matter.example.com/team', 'https://matter.example.com'), true)
  assert.equal(isMatterWebURL('https://matter.example.com.evil.test/', 'https://matter.example.com'), false)
  assert.equal(isMatterWebURL('https://matter.example.com:8443/', 'https://matter.example.com'), false)
})

test('shows the browser only in Matter conversation workspaces', () => {
  const origin = 'https://matter.example.com'
  for (const route of ['/', '/?team=team_1', '/new-chat', '/new-team', '/c/conv_1', '/c/conv_1?team=team_1']) {
    assert.equal(isMatterConversationURL(origin + route, origin), true, route)
  }
  for (const route of ['/library', '/settings/acct', '/settings/ext', '/settings/org', '/settings/apis',
    '/knowledge-results', '/operations/overview', '/components', '/c/', '/c/id/other', '/new-chat/other']) {
    assert.equal(isMatterConversationURL(origin + route, origin), false, route)
  }
  for (const url of ['invalid', 'file:///tmp/index.html', 'https://matter.example.com.evil.test/c/conv_1',
    'https://matter.example.com:8443/c/conv_1']) {
    assert.equal(isMatterConversationURL(url, origin), false, url)
  }
})
