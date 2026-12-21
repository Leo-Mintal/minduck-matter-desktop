export type KeyboardPlatform = 'mac' | 'windows' | 'other'
type PlatformSource = { userAgentData?: { platform?: string }; platform?: string; userAgent?: string }

export type KeyboardShortcut = { key: string; mod?: boolean; shift?: boolean; alt?: boolean }
type ShortcutEvent = Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'> & {
  defaultPrevented?: boolean
  isComposing?: boolean
}

/** Prefer the browser's platform hint; fall back to older browsers and SSR. */
export function getKeyboardPlatform(source: PlatformSource | undefined = typeof navigator === 'undefined' ? undefined : navigator): KeyboardPlatform {
  const platform = source?.userAgentData?.platform || source?.platform || source?.userAgent || ''
  if (/mac|iphone|ipad|ipod/i.test(platform)) return 'mac'
  if (/win/i.test(platform)) return 'windows'
  return 'other'
}

const normalizeKey = (key: string) => key === 'Space' ? ' ' : key.toLowerCase()

/** Mod is Command on Apple platforms and Control elsewhere. Modifiers match exactly. */
export function matchesShortcut(event: ShortcutEvent, shortcut: KeyboardShortcut, platform = getKeyboardPlatform()): boolean {
  if (event.defaultPrevented || event.isComposing) return false
  const mac = platform === 'mac'
  return event.metaKey === Boolean(shortcut.mod && mac)
    && event.ctrlKey === Boolean(shortcut.mod && !mac)
    && event.shiftKey === Boolean(shortcut.shift)
    && event.altKey === Boolean(shortcut.alt)
    && normalizeKey(event.key) === normalizeKey(shortcut.key)
}

export function formatShortcut(shortcut: KeyboardShortcut, platform = getKeyboardPlatform()): string {
  const mac = platform === 'mac'
  const labels: Record<string, string> = {
    ' ': 'Space', escape: 'Esc', enter: mac ? '↵' : 'Enter',
    backspace: mac ? '⌫' : 'Backspace', delete: mac ? '⌦' : 'Del',
    arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→',
  }
  const key = labels[normalizeKey(shortcut.key)] ?? (shortcut.key.length === 1 ? shortcut.key.toUpperCase() : shortcut.key)
  return [shortcut.mod && (mac ? '⌘' : 'Ctrl'), shortcut.alt && (mac ? '⌥' : 'Alt'), shortcut.shift && (mac ? '⇧' : 'Shift'), key]
    .filter(Boolean).join(mac ? '' : '+')
}

/** aria-keyshortcuts uses key names rather than the visual modifier symbols. */
export function shortcutAriaLabel(shortcut: KeyboardShortcut, platform = getKeyboardPlatform()): string {
  return [shortcut.mod && (platform === 'mac' ? 'Meta' : 'Control'), shortcut.alt && 'Alt', shortcut.shift && 'Shift',
    shortcut.key === ' ' ? 'Space' : shortcut.key].filter(Boolean).join('+')
}

export function isEditableTarget(target: EventTarget | null): boolean {
  return typeof Element !== 'undefined' && target instanceof Element
    && Boolean(target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'))
}
