const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('computerControl', Object.freeze({
  getPermissions: () => ipcRenderer.invoke('computer-control:permissions'),
  requestMicrophone: () => ipcRenderer.invoke('computer-control:request-microphone'),
  requestScreenRecording: () => ipcRenderer.invoke('computer-control:request-screen-recording'),
  openSettings: (permission) => ipcRenderer.invoke('computer-control:open-settings', permission),
}))
