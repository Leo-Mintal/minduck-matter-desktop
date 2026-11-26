function desktopViewerPrefix(value, origin) {
  try {
    const url = new URL(value)
    if (url.origin !== origin || url.username || url.password) return null
    // Source documents may carry Kasm's in-page settings; identity is bound to this exact view prefix.
    const match = /^\/api\/cloud-computers\/[A-Za-z0-9_-]+\/desktop\/viewer\/[0-9a-f]{64}\//.exec(url.pathname)
    return match ? match[0] : null
  } catch { return null }
}

function desktopViewerPath(value) {
  try { return /^\/api\/cloud-computers\/[^/]+\/desktop\/viewer(?:\/|$)/.test(new URL(value).pathname) }
  catch { return false }
}

function isDesktopViewerURL(value, origin) {
  const prefix = desktopViewerPrefix(value, origin)
  if (!prefix || typeof value !== 'string' || /[?#]/.test(value)
    || /^[a-z][a-z0-9+.-]*:\/\/[^/]*@/i.test(value)) return false
  return new URL(value).pathname === prefix
}

function matterDisposition(value, { origin, unavailableURL, isMainFrame = true, frameURL } = {}) {
  let target
  try { target = new URL(value) } catch { return 'blocked' }
  if (target.username || target.password) return 'blocked'
  if (isMainFrame && unavailableURL && (target.href === unavailableURL || target.href.startsWith(unavailableURL + '?'))) return 'navigate'

  const viewer = desktopViewerPrefix(value, origin)
  const currentViewer = desktopViewerPrefix(frameURL, origin)
  // The authenticated viewer belongs only inside Matter. Never download it or launch it externally.
  if (viewer) return !isMainFrame && isDesktopViewerURL(value, origin) && (!desktopViewerPath(frameURL) || currentViewer === viewer) ? 'navigate' : 'blocked'
  // Old/shared paths, malformed ids and viewer resources are never documents, downloads or external links.
  if (desktopViewerPath(value) || (!isMainFrame && desktopViewerPath(frameURL))) return 'blocked'
  if (target.origin === origin) {
    if (target.pathname.startsWith('/api/') || target.pathname.startsWith('/media/')) return 'download'
    return 'navigate'
  }
  if (isMainFrame && ['http:', 'https:', 'mailto:'].includes(target.protocol)) return 'external'
  return 'blocked'
}

function configureMatterNavigation({ webContents, origin, unavailableURL, openExternal }) {
  const disposition = (url, isMainFrame = true, frameURL) => matterDisposition(url, { origin, unavailableURL, isMainFrame, frameURL })
  const frameURL = details => {
    try { return details.frame?.url } catch { return undefined }
  }
  const guard = (details, legacyURL, _isInPlace, legacyMainFrame) => {
    const url = typeof details?.url === 'string' ? details.url : legacyURL
    const isMainFrame = details.isMainFrame ?? legacyMainFrame ?? true
    // A viewer must not replace Matter through a target=_top link.
    if (isMainFrame && desktopViewerPath(details.initiator?.url)) { details.preventDefault(); return }
    const result = disposition(url, isMainFrame, frameURL(details))
    if (result === 'navigate') return
    details.preventDefault()
    if (result === 'external') void openExternal(url)
    if (result === 'download' && isMainFrame) webContents.downloadURL(url)
  }
  webContents.on('will-navigate', guard)
  webContents.on('will-redirect', guard)
  webContents.on('will-frame-navigate', details => {
    if (details.isMainFrame) return // will-navigate owns main-frame side effects.
    const source = frameURL(details)
    // Keep existing attachment/artifact embeds; constrain the cloud viewer and its redirects.
    if (desktopViewerPath(details.url) || desktopViewerPath(source)) guard(details)
  })
  webContents.setWindowOpenHandler(({ url, referrer }) => {
    const result = disposition(url, !desktopViewerPath(referrer?.url), referrer?.url)
    if (result === 'download') webContents.downloadURL(url)
    if (result === 'external') void openExternal(url)
    if (result === 'navigate') void webContents.loadURL(url)
    return { action: 'deny' }
  })
}

module.exports = { configureMatterNavigation, desktopViewerPrefix, isDesktopViewerURL, matterDisposition }
