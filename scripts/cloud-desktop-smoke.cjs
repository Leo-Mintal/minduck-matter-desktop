// Real Electron shell + same-origin authenticated desktop fixture. No live account or cloud API.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')

if (!process.versions.electron) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'minduck-cloud-desktop-smoke-'))
  const result = require('node:child_process').spawnSync(require('electron'), [__filename, temporary], { stdio: 'inherit', timeout: 60_000 })
  fs.rmSync(temporary, { recursive: true, force: true })
  if (result.error) console.error(result.error)
  process.exit(result.status ?? 1)
}

const electron = require('electron')
const { WebSocketServer } = require('../minduck-matter-coopanion/runtime/node_modules/ws')
const { app, BrowserWindow, webContents } = electron
const temporary = process.argv[2]
process.env.MINDUCK_USER_DATA_DIR = path.join(temporary, 'profile')
const desktopPath = '/api/cloud-computers/dev_fixture/desktop'
const viewID = 'a'.repeat(64)
const legacyViewerPath = desktopPath + '/viewer/'
const viewerPath = legacyViewerPath + viewID + '/'
const revokePath = legacyViewerPath + '_revoke'
const cookie = 'matter_desktop_fixture_' + viewID + '=fixture'
const sockets = new Set(), controls = [], external = [], revokeOrigins = []
let origin, access, revoked = false, viewerRequests = 0
const websocket = new WebSocketServer({ noServer: true })
websocket.on('connection', socket => {
  sockets.add(socket)
  socket.on('close', () => sockets.delete(socket))
  socket.send('fixture-frame-ready')
})
const server = http.createServer((request, response) => {
  const url = new URL(request.url, origin)
  if (url.pathname === desktopPath + '/view-grants') {
    assert.equal(request.method, 'POST')
    assert.equal(request.headers.authorization, 'Bearer fixture')
    response.writeHead(200, { 'Content-Type': 'application/json',
      'Set-Cookie': cookie + '; Path=' + viewerPath + '; HttpOnly; Secure; SameSite=Lax; Max-Age=60' })
    response.end(JSON.stringify({ data: { view_id: viewID, view_url: origin + viewerPath, expires_at: new Date(Date.now() + 60_000).toISOString() } }))
    return
  }
  if (url.pathname === revokePath) {
    revokeOrigins.push(request.headers.origin || null)
    assert.equal(request.headers.cookie, undefined, 'a per-view cookie does not reach the shared revoke-only route')
    response.writeHead(204).end()
    return
  }
  if (url.pathname.startsWith(viewerPath)) {
    viewerRequests++
    if (revoked || request.headers.cookie !== cookie) { response.writeHead(401).end(); return }
    if (url.pathname === viewerPath + 'assets/probe.json') {
      response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"scoped":true}')
      return
    }
    if (url.pathname !== viewerPath) { response.writeHead(404).end(); return }
    response.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' })
    response.end(`<!doctype html><meta charset="utf-8"><title>只读桌面测试</title>
      <canvas id="desktop" width="800" height="450"></canvas><script>
      const canvas = document.querySelector('canvas'), context = canvas.getContext('2d');
      context.fillStyle = '#16734f'; context.fillRect(0, 0, 800, 450);
      context.fillStyle = 'white'; context.font = '24px sans-serif'; context.fillText('Desktop fixture', 40, 60);
      window.nativeBridge = typeof minduckWorkspaceShell; window.nodeAPI = typeof require;
      fetch('./assets/probe.json').then(response => response.json()).then(value => window.scopedAsset = value.scoped);
      window.viewerSocket = new WebSocket(location.origin.replace('http', 'ws') + ${JSON.stringify(viewerPath + 'ws')});
      viewerSocket.onmessage = () => document.body.dataset.ready = 'true';
      viewerSocket.onclose = () => document.body.dataset.closed = 'true';
      </script>`)
    return
  }
  if ([desktopPath + '/stop', desktopPath + '/takeover', desktopPath + '/release'].includes(url.pathname)) {
    assert.equal(request.method, 'POST')
    assert.equal(request.headers.authorization, 'Bearer fixture')
    assert.equal(request.headers.cookie, undefined, 'viewer cookie is scoped away from control APIs')
    controls.push(url.pathname.split('/').pop())
    response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"data":{"ok":true}}')
    return
  }
  response.writeHead(404).end()
})
server.on('upgrade', (request, socket, head) => {
  if (request.url !== viewerPath + 'ws' || request.headers.cookie !== cookie || revoked) { socket.destroy(); return }
  websocket.handleUpgrade(request, socket, head, client => websocket.emit('connection', client, request))
})

async function waitFor(read, predicate, label) {
  const deadline = Date.now() + 8000
  while (Date.now() < deadline) {
    const value = await read()
    if (predicate(value)) return value
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  throw new Error('Timed out: ' + label)
}

async function run() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${server.address().port}`
  process.env.MINDUCK_MATTER_ORIGIN = origin
  const bundle = path.join(temporary, 'web-dist')
  fs.mkdirSync(path.join(bundle, 'desktop-shell'), { recursive: true })
  fs.writeFileSync(path.join(bundle, 'index.html'), '<!doctype html><meta charset="utf-8"><title>云桌面宿主测试</title><main id="viewer"></main>')
  fs.writeFileSync(path.join(bundle, 'desktop-shell', 'index.html'), '<!doctype html><title>本地测试界面</title>')
  app.setAppPath(temporary)
  const originalLoad = require('node:module')._load
  const fakeElectron = Object.create(electron)
  Object.defineProperty(fakeElectron, 'shell', { value: { ...electron.shell, openExternal: async url => { external.push(url) } } })
  const noop = () => {}, noopAsync = async () => {}
  require('node:module')._load = function (request, ...args) {
    if (request.endsWith('/minduck-matter-coopanion/src/index.cjs')) return { createCompanion: () => ({ start: noopAsync, stop: noopAsync,
      hide: noopAsync, show: noopAsync, setTaskOutput: noop, openSettings: noop }) }
    if (request === './desktop-access/keys.cjs') return { createKeyProvider: () => ({}) }
    if (request === './desktop-access/service.cjs') return { createService: () => ({ policy: async () => {
      if (revoked) throw Object.assign(new Error('Fixture revoked'), { code: 'device_revoked' })
      return false
    }, prepareAuth: value => value }) }
    if (request === './desktop-access/gate.cjs') return { createGate: options => {
      access = options.controller; return { show: noop, dispose: noop }
    } }
    if (request === './local-exec/controller.cjs') return { createController: () => ({ refresh: noopAsync, suspend: noop,
      dispose: noop, snapshot: () => ({ enabled: false }) }) }
    if (request === './client-runtime.cjs') return { createClientRuntime: () => ({ refresh: noopAsync, suspend: noop,
      dispose: noop, headers: value => value, snapshot: () => ({ available: false }) }) }
    if (request === './desktopUpdater.cjs') return { createDesktopUpdater: () => ({ check: noopAsync, run: noopAsync }), macUpdateRuntime: () => ({}) }
    if (request === './agentBrowser.cjs') return { ...originalLoad.call(this, request, ...args), loadBuiltInExtensions: noopAsync }
    return request === 'electron' ? fakeElectron : originalLoad.call(this, request, ...args)
  }
  try { require('../src/main.cjs') } finally { require('node:module')._load = originalLoad }
  await waitFor(() => access?.snapshot().status, value => value === 'active', 'business activation')

  async function openViewer() {
    const matter = await waitFor(() => webContents.getAllWebContents().find(item => item.getURL() === origin + '/'), Boolean, 'Matter view')
    await waitFor(() => matter.executeJavaScript('document.readyState'), value => value === 'complete', 'Matter document')
    const preferences = matter.getLastWebPreferences()
    assert.equal(preferences.nodeIntegration, false)
    assert.equal(preferences.contextIsolation, true)
    assert.equal(preferences.sandbox, true)
    assert.equal(preferences.webSecurity, true)
    assert.equal(matter.session, electron.session.defaultSession)
    // The shared Web workspace performs this UI-only handshake on mount.
    await matter.executeJavaScript('minduckWorkspaceShell.getState()')
    await matter.executeJavaScript(`(async () => {
      const grant = await (await fetch(${JSON.stringify(desktopPath + '/view-grants')}, { method: 'POST', headers: { Authorization: 'Bearer fixture' } })).json();
      const frame = document.createElement('iframe'); frame.id = 'cloud'; frame.sandbox = 'allow-scripts allow-same-origin';
      frame.src = grant.data.view_url; document.querySelector('#viewer').append(frame);
    })()`)
    await waitFor(() => matter.executeJavaScript('document.querySelector("iframe").contentDocument?.body?.dataset.ready'), value => value === 'true', 'per-view cookie and WebSocket')
    await waitFor(() => matter.executeJavaScript('document.querySelector("iframe").contentWindow.scopedAsset'), Boolean, 'same-view asset request')
    const cookies = await matter.session.cookies.get({ url: origin + viewerPath })
    assert.ok(cookies.some(item => item.path === viewerPath && item.httpOnly && item.name.endsWith(viewID)))
    assert.ok(!cookies.some(item => item.path === legacyViewerPath), 'there is no shared viewer-path cookie fallback')
    const state = await matter.executeJavaScript(`(() => {
      const frame = document.querySelector('iframe'), child = frame.contentWindow;
      return { native: child.nativeBridge, node: child.nodeAPI, cookie: child.document.cookie,
        storage: [localStorage.length, sessionStorage.length], canvas: child.document.querySelector('canvas').width };
    })()`)
    assert.deepEqual(state, { native: 'undefined', node: 'undefined', cookie: '', storage: [0, 0], canvas: 800 })
    assert.equal(sockets.size, 1)
    const host = BrowserWindow.getAllWindows()[0]
    host.show(); host.focus(); matter.focus()
    await waitFor(() => host.isVisible(), Boolean, 'native window visibility')
    await waitFor(async () => {
      try { return !(await matter.capturePage()).isEmpty() } catch (error) {
        if (error.message !== 'Current display surface not available for capture' && error.message !== 'UnknownVizError') throw error
        return false
      }
    }, Boolean, 'viewer compositor frame')
    return matter
  }

  let matter = await openViewer()
  for (const action of ['stop', 'takeover', 'release']) {
    await matter.executeJavaScript(`fetch(${JSON.stringify(desktopPath + '/' + action)}, { method: 'POST', headers: { Authorization: 'Bearer fixture' } }).then(response => { if (!response.ok) throw Error('control failed') })`)
  }
  assert.deepEqual(controls, ['stop', 'takeover', 'release'])
  const revokeStatus = await matter.executeJavaScript(`fetch(${JSON.stringify(revokePath)}, { method: 'POST', credentials: 'include', body: '{}' }).then(response => response.status)`)
  assert.equal(revokeStatus, 204)
  assert.deepEqual(revokeOrigins, [origin], 'logout-safe viewer revocation preserves the trusted page origin')
  for (const target of [legacyViewerPath, viewerPath + 'vnc.html', viewerPath.replace(viewID, 'b'.repeat(64)), viewerPath.replace('dev_fixture', 'other_device')]) {
    await matter.executeJavaScript(`document.querySelector('iframe').contentWindow.location.href = ${JSON.stringify(target)}`)
    await new Promise(resolve => setTimeout(resolve, 50))
    assert.equal(await matter.executeJavaScript('document.querySelector("iframe").contentWindow.location.pathname'), viewerPath)
  }
  await matter.executeJavaScript(`document.querySelector('iframe').contentWindow.location.href = 'https://invalid.example/'`)
  await new Promise(resolve => setTimeout(resolve, 80))
  assert.deepEqual(external, [], 'viewer navigation never opens the system browser')
  assert.equal(await matter.executeJavaScript('document.querySelector("iframe").contentWindow.location.origin'), origin)
  const owned = webContents.getAllWebContents()
  const firstWindow = BrowserWindow.getAllWindows()[0]
  firstWindow.close()
  await waitFor(() => owned.every(item => item.isDestroyed()) && sockets.size === 0, Boolean, 'window view and WebSocket teardown')
  app.emit('activate')
  matter = await openViewer()
  revoked = true
  await access.check()
  await waitFor(() => matter.isDestroyed() && sockets.size === 0, Boolean, 'activation revocation closes viewer')
  assert.equal(BrowserWindow.getAllWindows().length, 0)
  assert.ok(viewerRequests >= 4)
  console.log('PASS: real Electron Matter host, canonical per-view iframe/assets, view-scoped HttpOnly cookie, authenticated viewer WebSocket, sandbox/no native bridge, no credential storage, stop/takeover/release API routing, cross-view/device/legacy/document/external navigation refusal, shared revoke Origin, native window close and activation-revocation teardown.')
}

run().then(() => finish(0)).catch(error => { console.error(error); finish(1) })
function finish(code) {
  for (const socket of sockets) socket.terminate()
  websocket.close()
  server.closeAllConnections(); server.close()
  for (const window of BrowserWindow.getAllWindows()) window.destroy()
  app.exit(code)
}
