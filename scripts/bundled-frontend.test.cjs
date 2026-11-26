const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const { fileURLToPath } = require('node:url')
const { bundledFile, createBundledFrontendHandler, isBackendPath } = require('../src/bundledFrontend.cjs')

async function fixture(t) {
  const directory = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'minduck-frontend-test-')))
  const root = path.join(directory, 'bundle')
  await fs.mkdir(path.join(root, 'assets'), { recursive: true })
  await fs.writeFile(path.join(root, 'index.html'), '<h1>Local Matter</h1>')
  await fs.writeFile(path.join(root, 'assets', 'app.js'), 'window.bundled = true')
  await fs.writeFile(path.join(directory, 'private.txt'), 'must not be served')
  t.after(() => fs.rm(directory, { recursive: true, force: true }))
  return { root, directory }
}

test('keeps API, media and public-share prefixes on the backend, including their roots', () => {
  for (const pathname of ['/api', '/api/me', '/media/file.png', '/p/share']) {
    assert.equal(isBackendPath(pathname), true)
  }
  for (const pathname of ['/', '/apis', '/profile', '/assets/api.svg']) {
    assert.equal(isBackendPath(pathname), false)
  }
})

test('serves the bundle and history routes, but never replaces missing assets with HTML', async (t) => {
  const { root } = await fixture(t)
  assert.equal(await bundledFile(root, '/', true), path.join(root, 'index.html'))
  assert.equal(await bundledFile(root, '/settings/account', true), path.join(root, 'index.html'))
  assert.equal(await bundledFile(root, '/assets/app.js', false), path.join(root, 'assets', 'app.js'))
  assert.equal(await bundledFile(root, '/assets/missing.js', true), null)
  assert.equal(await bundledFile(root, '/unknown', false), null)
})

test('rejects encoded traversal, backslashes, NUL and symlinks outside the bundle', async (t) => {
  const { root, directory } = await fixture(t)
  await fs.symlink(path.join(directory, 'private.txt'), path.join(root, 'leak.txt'))
  for (const pathname of ['/..%2fprivate.txt', '/%2e%2e%2fprivate.txt', '/%00', '/..%5cprivate.txt', '/leak.txt']) {
    assert.equal(await bundledFile(root, pathname, true), null, pathname)
  }
})

test('forwards backend and other-origin requests without changing body, headers or query', async (t) => {
  const { root } = await fixture(t)
  const forwarded = []
  const handler = createBundledFrontendHandler({
    root,
    origin: 'https://matter.example',
    fetchImpl: async (...args) => { forwarded.push(args); return new Response('backend') },
  })
  for (const url of ['https://matter.example/api/upload?x=1', 'https://other.example/assets/page.js']) {
    const request = new Request(url, { method: 'POST', headers: { Authorization: 'Bearer test' }, body: 'payload' })
    assert.equal(await (await handler(request)).text(), 'backend')
    const [input, options] = forwarded.at(-1)
    assert.equal(input, request)
    assert.deepEqual(options, { bypassCustomProtocolHandlers: true })
    assert.equal(await input.text(), 'payload')
  }
})

test('marks local responses, supports HEAD, and does not cache obsolete bundle files', async (t) => {
  const { root } = await fixture(t)
  const handler = createBundledFrontendHandler({
    root,
    origin: 'https://matter.example',
    fetchImpl: async (url) => new Response(await fs.readFile(fileURLToPath(url))),
  })
  const response = await handler(new Request('https://matter.example/'))
  assert.equal(await response.text(), '<h1>Local Matter</h1>')
  assert.equal(response.headers.get('x-minduck-frontend'), 'bundled')
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const head = await handler(new Request('https://matter.example/', { method: 'HEAD' }))
  assert.equal(await head.text(), '')
  assert.equal((await handler(new Request('https://matter.example/', { method: 'POST' }))).status, 405)
  assert.equal((await handler(new Request('https://matter.example/%GG'))).status, 400)
  assert.equal((await handler(new Request('https://matter.example/assets/gone.js'))).status, 404)
})

test('restores only the trusted missing Origin for exact viewer revocation', async (t) => {
  const { root } = await fixture(t)
  const origin = 'https://matter.example'
  const revoke = origin + '/api/cloud-computers/dev_test/desktop/viewer/_revoke'
  const forwarded = []
  const handler = createBundledFrontendHandler({ root, origin,
    fetchImpl: async request => { forwarded.push(request); return new Response(null, { status: 204 }) },
  })
  await handler(new Request(revoke, { method: 'POST', referrer: origin + '/settings/ext', body: '{}' }))
  assert.equal(forwarded.at(-1).headers.get('origin'), origin)
  assert.equal(await forwarded.at(-1).text(), '{}')
  for (const [url, options] of [
    [revoke, { method: 'POST', referrer: 'https://other.example/' }],
    [revoke, { method: 'POST' }],
    [revoke, { referrer: origin + '/' }],
    [revoke + '?unexpected=1', { method: 'POST', referrer: origin + '/' }],
    [origin + '/api/cloud-computers/dev_test/desktop/stop', { method: 'POST', referrer: origin + '/' }],
    ['https://other.example/api/cloud-computers/dev_test/desktop/viewer/_revoke', { method: 'POST', referrer: origin + '/' }],
  ]) {
    await handler(new Request(url, options))
    assert.equal(forwarded.at(-1).headers.has('origin'), false)
  }
  await handler(new Request(revoke, { method: 'POST', referrer: origin + '/', headers: { Origin: 'https://untrusted.example' } }))
  assert.equal(forwarded.at(-1).headers.get('origin'), 'https://untrusted.example')
})

test('passes the protocol request referrer to the scoped native header policy', async (t) => {
  const { root } = await fixture(t)
  let observed
  const handler = createBundledFrontendHandler({
    root, origin: 'https://matter.example',
    backendHeaders(headers, url, referrer) { observed = { url, referrer }; return headers },
    fetchImpl: async () => new Response('ok'),
  })
  await handler(new Request('http://127.0.0.1:19473/context', { referrer: 'https://matter.example/c/test' }))
  assert.deepEqual(observed, { url: 'http://127.0.0.1:19473/context', referrer: 'https://matter.example/c/test' })
})

test('isolates only token-authenticated companion event streams after the business gate', async (t) => {
  const { root } = await fixture(t)
  const origin = 'https://matter.example'
  const marked = '?desktop_companion=1&access_token=fixture&org_id=org&from_seq=18'
  const forwarded = []
  let active = true
  const handler = createBundledFrontendHandler({
    root, origin,
    backendRequest(request) {
      if (!active) throw new Error('activation required')
      return request
    },
    fetchImpl: async () => new Response('default'),
    fetchCompanionEvents: async (url, options) => {
      forwarded.push({ url, options })
      return new Response('companion')
    },
  })
  for (const pathname of ['/api/events', '/api/conversations/chat/events']) {
    const request = new Request(origin + pathname + marked, { headers: { Cookie: 'fixture=1', 'Last-Event-ID': '18' } })
    assert.equal(await (await handler(request)).text(), 'companion')
    const { url, options } = forwarded.at(-1)
    assert.equal(url, origin + pathname + '?access_token=fixture&org_id=org&from_seq=18')
    assert.equal(options.headers.get('last-event-id'), '18')
    assert.equal(options.headers.has('cookie'), false)
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'error')
  }
  for (const [url, method = 'GET'] of [
    [origin + '/api/events?access_token=fixture'], [origin + '/api/events?desktop_companion=1'],
    [origin + '/api/attachments' + marked, 'POST'], [origin + '/api/events' + marked, 'POST'],
    ['https://other.example/api/events' + marked],
  ]) {
    assert.equal(await (await handler(new Request(url, { method }))).text(), 'default')
  }
  active = false
  await assert.rejects(handler(new Request(origin + '/api/events' + marked)), /activation required/)
  assert.equal(forwarded.length, 2)
})
