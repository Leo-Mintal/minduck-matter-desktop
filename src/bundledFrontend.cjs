const { existsSync } = require('node:fs')
const { realpath, stat } = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { normalizeMatterOrigin } = require('./matterService.cjs')

const BACKEND_PREFIXES = ['/api', '/media', '/p']

function isBackendPath(pathname) {
  return BACKEND_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'))
}

function isInside(root, filename) {
  const relative = path.relative(root, filename)
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))
}

async function bundledFile(root, pathname, navigation) {
  const decoded = decodeURIComponent(pathname)
  if (decoded.includes('\0') || decoded.includes('\\')) return null
  let filename = path.resolve(root, '.' + decoded)
  if (!isInside(root, filename)) return null
  try {
    if ((await stat(filename)).isDirectory()) filename = path.join(filename, 'index.html')
    await stat(filename)
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error
    if (!navigation || path.extname(decoded) || decoded.startsWith('/assets/')) return null
    filename = path.join(root, 'index.html')
  }
  const [realRoot, realFile] = await Promise.all([realpath(root), realpath(filename)])
  return isInside(realRoot, realFile) ? realFile : null
}

function createBundledFrontendHandler({ root, origin, fetchImpl, fetchCompanionEvents, logger = console, backendHeaders, backendRequest }) {
  const bundleRoot = path.resolve(root)
  const matterOrigin = normalizeMatterOrigin(origin)
  return async (request) => {
    const url = new URL(request.url)
    if (url.origin !== matterOrigin || isBackendPath(url.pathname)) {
      // Chromium omits Origin when a custom protocol forwards the request.
      // Restore it only for this same-origin, revoke-only endpoint and a trusted referrer.
      if (url.origin === matterOrigin && request.method === 'POST' && !url.search
        && /^\/api\/cloud-computers\/[A-Za-z0-9_-]+\/desktop\/viewer\/_revoke$/.test(url.pathname)
        && !request.headers.has('origin')) {
        try {
          if (new URL(request.referrer).origin === matterOrigin) {
            const headers = new Headers(request.headers)
            headers.set('Origin', matterOrigin)
            request = new Request(request, { headers })
          }
        } catch { /* A missing or untrusted referrer stays rejected by the backend. */ }
      }
      if (backendRequest) request = await backendRequest(request)
      // Keep POST bodies, auth headers, uploads and SSE streams unchanged.
      if (backendHeaders) {
        const headers = backendHeaders(Object.fromEntries(request.headers), request.url, request.referrer)
        request = new Request(request, { headers })
      }
      // Long-lived pet subscriptions must not consume the chat's HTTP/1 upload connections.
      if (fetchCompanionEvents && url.origin === matterOrigin && request.method === 'GET'
        && url.searchParams.get('desktop_companion') === '1' && url.searchParams.get('access_token')
        && (url.pathname === '/api/events' || /^\/api\/conversations\/[^/]+\/events$/.test(url.pathname))) {
        url.searchParams.delete('desktop_companion')
        const headers = new Headers(request.headers)
        headers.delete('cookie')
        return fetchCompanionEvents(url.href, { headers, signal: request.signal, credentials: 'omit', redirect: 'error' })
      }
      return fetchImpl(request, { bypassCustomProtocolHandlers: true })
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
    }
    try {
      const navigation = request.mode === 'navigate' || request.headers.get('accept')?.includes('text/html')
      const filename = await bundledFile(bundleRoot, url.pathname, navigation)
      if (!filename) return new Response('Not found', { status: 404 })
      const headers = new Headers()
      if (request.headers.has('range')) headers.set('range', request.headers.get('range'))
      const response = await fetchImpl(pathToFileURL(filename).href, { headers })
      const responseHeaders = new Headers(response.headers)
      responseHeaders.set('Cache-Control', 'no-store')
      responseHeaders.set('X-Minduck-Frontend', 'bundled')
      return new Response(request.method === 'HEAD' ? null : response.body, {
        status: response.status,
        headers: responseHeaders,
      })
    } catch (error) {
      if (error instanceof URIError) return new Response('Invalid path', { status: 400 })
      logger.error('Failed to load bundled Matter frontend:', error)
      return new Response('Bundled frontend unavailable', { status: 500 })
    }
  }
}

function installBundledFrontend({ app, protocol, net, session, origin, backendHeaders, backendRequest }) {
  const root = path.join(app.getAppPath(), 'web-dist')
  if (!existsSync(path.join(root, 'index.html'))) {
    throw new Error('Matter frontend is missing. Run pnpm run build:web before starting or packaging.')
  }
  const scheme = new URL(origin).protocol.slice(0, -1)
  const companionEvents = session.fromPartition('minduck-companion-events', { cache: false })
  protocol.handle(scheme, createBundledFrontendHandler({
    root, origin, fetchImpl: net.fetch.bind(net), fetchCompanionEvents: companionEvents.fetch.bind(companionEvents),
    backendHeaders, backendRequest,
  }))
  console.log('Matter frontend: bundled web-dist; backend:', origin)
}

module.exports = { bundledFile, createBundledFrontendHandler, installBundledFrontend, isBackendPath }
