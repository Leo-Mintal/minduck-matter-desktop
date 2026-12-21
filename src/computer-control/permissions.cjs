const path = require('node:path')

function loadNativePermissions({ app, requireModule = require, platform = process.platform,
  resourcesPath = process.resourcesPath } = {}) {
  if (platform !== 'darwin') return undefined
  const modulePath = app.isPackaged
    ? path.join(resourcesPath, 'native', 'computer-control.node')
    : path.join(__dirname, '../../build/computer-control/computer-control.node')
  return requireModule(modulePath)
}

function createPermissionController({ native, systemPreferences, shell, platform = process.platform }) {
  const settingsURLs = {
    screenRecording: 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture',
    accessibility: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility',
    inputMonitoring: 'x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent',
  }

  function snapshot() {
    if (platform !== 'darwin' || !native) {
      return { supported: false, microphone: false, screenRecording: false, accessibility: false, inputMonitoring: false }
    }
    try {
      return { supported: true, ...native.snapshot() }
    } catch {
      return { supported: true, microphone: false, screenRecording: false, accessibility: false, inputMonitoring: false }
    }
  }

  return {
    snapshot,
    async requestMicrophone() {
      if (platform !== 'darwin' || !systemPreferences?.askForMediaAccess) return snapshot()
      await systemPreferences.askForMediaAccess('microphone')
      return snapshot()
    },
    async requestScreenRecording() {
      if (platform !== 'darwin' || !native?.requestScreenRecording) return snapshot()
      native.requestScreenRecording()
      return snapshot()
    },
    async openSettings(permission) {
      const url = settingsURLs[permission]
      if (!url || typeof shell?.openExternal !== 'function') return false
      await shell.openExternal(url)
      return true
    },
  }
}

module.exports = { createPermissionController, loadNativePermissions }
