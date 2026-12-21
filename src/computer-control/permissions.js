const entries = [
  ['microphone', '麦克风', '用于实时语音输入。', '允许麦克风'],
  ['screenRecording', '屏幕录制', '屏幕画面会发送到实时会话，用于观察当前桌面。', '申请屏幕录制权限'],
  ['accessibility', '辅助功能', '用于读取可见控件并执行语义操作。', '打开系统设置'],
  ['inputMonitoring', '输入监控', '用于检测你是否接管键鼠，并及时停止真实键鼠模式。', '打开系统设置'],
]

const permissions = document.querySelector('#permissions')
const notice = document.querySelector('#notice')

async function refresh() {
  const state = await window.computerControl.getPermissions()
  permissions.replaceChildren(...entries.map(([key, title, description, action]) => {
    const row = document.createElement('div')
    row.className = 'permission'
    const heading = document.createElement('strong')
    heading.textContent = title
    const status = document.createElement('span')
    status.className = 'state'
    status.textContent = state[key] ? '已允许' : '未允许'
    const detail = document.createElement('small')
    detail.textContent = description
    const button = document.createElement('button')
    button.textContent = state[key] ? '重新检查' : action
    if (key !== 'microphone') button.className = 'secondary'
    button.addEventListener('click', async () => {
      notice.textContent = ''
      if (key === 'microphone' && !state[key]) await window.computerControl.requestMicrophone()
      else if (key === 'screenRecording' && !state[key]) await window.computerControl.requestScreenRecording()
      if (key !== 'microphone' && !state[key]) await window.computerControl.openSettings(key)
      await refresh()
    })
    row.append(heading, status, detail, button)
    return row
  }))
  if (!state.supported) notice.textContent = '电脑控制权限检查目前仅支持 macOS。'
}

void refresh()
window.addEventListener('focus', () => { void refresh() })
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void refresh()
})
