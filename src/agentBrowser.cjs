const { session } = require('electron')

const AGENT_BROWSER_PARTITION = 'persist:minduck-agent-browser'
const LOCAL_SANDBOX_PARTITION = 'persist:minduck-local-sandbox'
const MATTER_BROWSER_EXTENSION_NAME = 'Minduck Matter 浏览器助手'

let browserSessionConfigured = false
let localSandboxSessionConfigured = false

function getExtension(name) {
  return getAgentBrowserSession().extensions.getAllExtensions().find((extension) => extension.name === name) ?? null
}

function getAgentBrowserSession() {
  const browserSession = session.fromPartition(AGENT_BROWSER_PARTITION)
  if (!browserSessionConfigured) {
    browserSession.setPermissionCheckHandler(() => false)
    browserSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false))
    browserSession.setDevicePermissionHandler?.(() => false)
    browserSession.setDisplayMediaRequestHandler?.((_request, callback) => callback({}))
    browserSession.on('will-download', (event) => event.preventDefault())
    browserSessionConfigured = true
  }
  return browserSession
}

function getLocalSandboxSession() {
  const sandboxSession = session.fromPartition(LOCAL_SANDBOX_PARTITION)
  if (!localSandboxSessionConfigured) {
    sandboxSession.setPermissionCheckHandler(() => false)
    sandboxSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false))
    sandboxSession.setDevicePermissionHandler?.(() => false)
    sandboxSession.setDisplayMediaRequestHandler?.((_request, callback) => callback({}))
    sandboxSession.on('will-download', (event) => event.preventDefault())
    localSandboxSessionConfigured = true
  }
  return sandboxSession
}

function getMatterBrowserExtension() {
  return getExtension(MATTER_BROWSER_EXTENSION_NAME)
}

module.exports = {
  AGENT_BROWSER_PARTITION,
  LOCAL_SANDBOX_PARTITION,
  MATTER_BROWSER_EXTENSION_NAME,
  getMatterBrowserExtension,
  getAgentBrowserSession,
  getLocalSandboxSession,
}
