const test = require('node:test')
const assert = require('node:assert/strict')
const { createPermissionController, loadNativePermissions } = require('../src/computer-control/permissions.cjs')

test('permission snapshot reports unsupported platforms without loading native code', () => {
  const controller = createPermissionController({ platform: 'win32' })
  assert.deepEqual(controller.snapshot(), {
    supported: false, microphone: false, screenRecording: false, accessibility: false, inputMonitoring: false,
  })
})

test('permission snapshot checks native status again after returning from system settings', async () => {
  let granted = false
  const opened = []
  const controller = createPermissionController({
    platform: 'darwin',
    native: { snapshot: () => ({ microphone: granted, screenRecording: granted, accessibility: false, inputMonitoring: false }) },
    shell: { openExternal: async (url) => opened.push(url) },
  })
  assert.equal(controller.snapshot().screenRecording, false)
  await controller.openSettings('screenRecording')
  granted = true
  assert.equal(controller.snapshot().screenRecording, true)
  assert.match(opened[0], /Privacy_ScreenCapture/)
  assert.equal(await controller.openSettings('unknown'), false)
})

test('microphone access uses Electron systemPreferences and refreshes native permissions', async () => {
  let requested = 0
  const controller = createPermissionController({
    platform: 'darwin',
    native: { snapshot: () => ({ microphone: requested > 0, screenRecording: false, accessibility: false, inputMonitoring: false }) },
    systemPreferences: { askForMediaAccess: async (type) => { assert.equal(type, 'microphone'); requested++; return true } },
  })
  assert.equal((await controller.requestMicrophone()).microphone, true)
})

test('screen-recording authorization invokes the system request and returns refreshed permission state', async () => {
  let requested = false
  const controller = createPermissionController({
    platform: 'darwin',
    native: {
      requestScreenRecording: () => { requested = true },
      snapshot: () => ({ microphone: false, screenRecording: requested, accessibility: false, inputMonitoring: false }),
    },
  })
  assert.equal((await controller.requestScreenRecording()).screenRecording, true)
})

test('native module path is selected by packaging state', () => {
  const paths = []
  const requireModule = value => { paths.push(value); return { snapshot: () => ({}) } }
  loadNativePermissions({ platform: 'darwin', app: { isPackaged: false }, requireModule })
  loadNativePermissions({ platform: 'darwin', app: { isPackaged: true }, resourcesPath: '/app/Resources', requireModule })
  assert.match(paths[0], /build\/computer-control\/computer-control\.node$/)
  assert.match(paths[1], /native\/computer-control\.node$/)
})
