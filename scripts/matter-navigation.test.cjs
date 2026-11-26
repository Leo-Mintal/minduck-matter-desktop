const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const test = require('node:test')
const { configureMatterNavigation, desktopViewerPrefix, isDesktopViewerURL, matterDisposition } = require('../src/matterNavigation.cjs')

const origin = 'https://matter.example'
const viewID = 'a'.repeat(64)
const legacyViewer = origin + '/api/cloud-computers/dev_123-456/desktop/viewer/'
const viewer = legacyViewer + viewID + '/'
const unavailableURL = 'file:///app/matter-unavailable.html'
const disposition = (value, options = {}) => matterDisposition(value, { origin, unavailableURL, ...options })

test('allows only the canonical exact-origin per-view root in a subframe', () => {
  assert.equal(isDesktopViewerURL(viewer, origin), true)
  assert.equal(disposition(viewer, { isMainFrame: false }), 'navigate')
  assert.equal(disposition(viewer), 'blocked')
  for (const value of [viewer.replace('matter.example', 'matter.example.evil.test'),
    viewer.replace('https:', 'http:'), viewer.replace('dev_123-456', '%2fdev'),
    viewer.replace('viewer/', 'viewer-evil/'), viewer.replace('viewer/', 'viewer'),
    viewer.replace('matter.example', 'user:secret@matter.example'), viewer.replace('matter.example', '@matter.example'), legacyViewer, legacyViewer + '_revoke',
    viewer.replace(viewID, 'A'.repeat(64)), viewer.replace(viewID, 'a'.repeat(63)), viewer.replace(viewID, 'g'.repeat(64)),
    viewer.slice(0, -1), viewer + 'vnc.html', viewer + 'app/ui.js', viewer + '?resize=scale', viewer + '#anchor', viewer + '?', viewer + '#']) {
    assert.equal(isDesktopViewerURL(value, origin), false, value)
    assert.notEqual(disposition(value, { isMainFrame: false }), 'navigate')
  }
  // Kasm updates its own history; source recognition must still retain the exact view identity.
  assert.equal(desktopViewerPrefix(viewer + '?path=viewer&resize=scale', origin), new URL(viewer).pathname)
  assert.equal(desktopViewerPrefix(viewer + 'assets/ui.js', origin), new URL(viewer).pathname)
})

test('a viewer cannot switch views, devices, legacy paths or escape its document', () => {
  for (const value of [viewer.replace(viewID, 'b'.repeat(64)), viewer.replace('dev_123-456', 'other'), legacyViewer, origin + '/api/me', origin + '/',
    'https://other.example/', 'mailto:person@example.test', 'file:///private/file']) {
    assert.equal(disposition(value, { isMainFrame: false, frameURL: viewer }), 'blocked')
  }
  assert.equal(disposition(viewer, { isMainFrame: false, frameURL: viewer + '?resize=scale' }), 'navigate')
  assert.equal(disposition(viewer, { isMainFrame: false, frameURL: legacyViewer }), 'blocked')
})

test('preserves ordinary Matter routes, downloads, external links and the local fallback', () => {
  assert.equal(disposition(origin + '/c/conversation'), 'navigate')
  assert.equal(disposition(origin + '/api/attachment'), 'download')
  assert.equal(disposition(origin + '/media/file.pdf'), 'download')
  assert.equal(disposition('https://other.example/'), 'external')
  assert.equal(disposition('mailto:person@example.test'), 'external')
  assert.equal(disposition(unavailableURL + '?origin=fixture'), 'navigate')
  for (const value of ['invalid', 'javascript:alert(1)', 'file:///private/file', 'https://user:secret@other.example']) {
    assert.equal(disposition(value), 'blocked')
  }
})

test('redirects and popups do not leak a viewer into downloads or the system browser', () => {
  const contents = new EventEmitter(), downloaded = [], external = [], loaded = []
  contents.downloadURL = value => downloaded.push(value)
  contents.loadURL = value => loaded.push(value)
  contents.setWindowOpenHandler = callback => { contents.open = callback }
  configureMatterNavigation({ webContents: contents, origin, unavailableURL, openExternal: value => external.push(value) })
  function navigate(event, url, isMainFrame, source) {
    const details = { url, isMainFrame, frame: { url: source }, prevented: false, preventDefault() { this.prevented = true } }
    contents.emit(event, details)
    return details.prevented
  }
  assert.equal(navigate('will-redirect', viewer, false), false)
  assert.equal(navigate('will-frame-navigate', viewer, false, viewer), false)
  for (const target of [viewer + 'vnc.html', viewer.replace(viewID, 'b'.repeat(64)), legacyViewer]) {
    assert.equal(navigate('will-frame-navigate', target, false, viewer), true)
    assert.equal(navigate('will-navigate', target, true), true)
    assert.deepEqual(contents.open({ url: target }), { action: 'deny' })
  }
  assert.equal(navigate('will-frame-navigate', legacyViewer, false), true)
  assert.equal(navigate('will-frame-navigate', 'https://evil.example/', false, viewer), true)
  assert.equal(navigate('will-redirect', 'https://evil.example/', false), true)
  assert.equal(navigate('will-redirect', origin + '/api/me', false), true)
  assert.equal(navigate('will-navigate', viewer, true), true)
  assert.deepEqual(contents.open({ url: viewer }), { action: 'deny' })
  assert.deepEqual(contents.open({ url: 'https://evil.example/', referrer: { url: viewer } }), { action: 'deny' })
  const escape = { url: origin + '/', isMainFrame: true, initiator: { url: viewer },
    prevented: false, preventDefault() { this.prevented = true } }
  contents.emit('will-navigate', escape)
  assert.equal(escape.prevented, true)
  assert.deepEqual(downloaded, [])
  assert.deepEqual(external, [])
  assert.deepEqual(loaded, [])
  assert.equal(navigate('will-navigate', origin + '/media/file.pdf', true), true)
  assert.equal(navigate('will-navigate', 'https://other.example/', true), true)
  assert.deepEqual(downloaded, [origin + '/media/file.pdf'])
  assert.deepEqual(external, ['https://other.example/'])
  // Initial existing attachment/artifact frames retain their established handling.
  assert.equal(navigate('will-frame-navigate', origin + '/media/file.pdf', false), false)
})
