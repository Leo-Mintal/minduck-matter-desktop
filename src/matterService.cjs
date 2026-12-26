const { isIPv4 } = require('node:net')

const DEFAULT_MATTER_ORIGIN = 'https://matter.minduck.com'

function allowsLocalHTTP(hostname) {
  if (['localhost', '127.0.0.1', '[::1]'].includes(hostname)) return true
  // Check the parsed IP itself. Hostnames must use HTTPS even if they resolve to a private network.
  if (!isIPv4(hostname)) return false
  const [first, second] = hostname.split('.').map(Number)
  return first === 10 || (first === 172 && second >= 16 && second <= 31)
    || (first === 192 && second === 168)
}

function normalizeMatterOrigin(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 2_048) {
    throw new Error('请输入完整的 Matter 服务地址')
  }

  let url
  try {
    url = new URL(value.trim())
  } catch {
    throw new Error('请输入有效的 HTTP 或 HTTPS 服务根地址')
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.href !== url.origin + '/') {
    throw new Error('请填写 HTTP 或 HTTPS 服务根地址，去掉账号、密码、路径、查询参数和片段')
  }
  if (url.protocol === 'http:' && !allowsLocalHTTP(url.hostname)) {
    throw new Error('HTTP 仅限本机和内网 IPv4 地址，公网地址和其他域名请使用 HTTPS')
  }
  return url.origin
}

function resolveMatterOrigin(settingsOrigin, environmentOrigin) {
  return normalizeMatterOrigin(environmentOrigin || settingsOrigin || DEFAULT_MATTER_ORIGIN)
}

function isMatterWebURL(value, origin) {
  try {
    return new URL(value).origin === origin
  } catch {
    return false
  }
}

function isMatterConversationURL(value, origin) {
  if (!isMatterWebURL(value, origin)) return false
  const { pathname } = new URL(value)
  return ['/', '/new-chat', '/new-team'].includes(pathname) || /^\/c\/[^/]+\/?$/.test(pathname)
}

module.exports = {
  DEFAULT_MATTER_ORIGIN,
  isMatterConversationURL,
  isMatterWebURL,
  normalizeMatterOrigin,
  resolveMatterOrigin,
}
