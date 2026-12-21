import { useEffect, useRef } from 'react'
import type { CSSProperties, KeyboardEvent, RefCallback } from 'react'
import { useTextareaAutoSize } from '../../motion/composer/useTextareaAutoSize'

/** ChatInput — 聊天输入统一基元(FB-05/07/26 修复):
    - 自增高 textarea:随内容换行长高,至多 maxRows 行后内部滚动(长文本不再单行横滚)。
    - IME 安全回车:输入法合成中的回车是「选词上屏」,不触发发送(isComposing +
      composition 事件双保险,含 Safari 旧版 keyCode 229 兜底)。
    - Shift+Enter 换行;Enter 发送。
    - 绝不擅自清空:清空由父组件在「真正派发」后通过受控 value 完成——
      避免「消息没发出去字先没了 / IME 残字回填」两类丢字。 */
export function ChatInput({
  value,
  onChange,
  onSubmit,
  placeholder,
  autoFocus,
  preventAutoFocusScroll = false,
  className,
  style,
  minRows = 1,
  maxRows = 8,
  disabled = false,
  layoutKey,
  inputRef,
}: {
  value: string
  onChange: (v: string) => void
  onSubmit: () => void
  placeholder?: string
  autoFocus?: boolean
  /** 聚焦输入框但不改变外层滚动位置。 */
  preventAutoFocusScroll?: boolean
  className?: string
  style?: CSSProperties
  minRows?: number
  maxRows?: number
  disabled?: boolean
  /** 外层布局变化时重新计算 textarea 高度。 */
  layoutKey?: unknown
  /** textarea 挂载或卸载时通知调用方。 */
  inputRef?: RefCallback<HTMLTextAreaElement>
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null)
  const composing = useRef(false)

  useEffect(() => {
    if (!autoFocus) return
    ref.current?.focus(
      preventAutoFocusScroll ? { preventScroll: true } : undefined,
    )
  }, [autoFocus, preventAutoFocusScroll])

  useTextareaAutoSize(ref, { value, minRows, maxRows, layoutKey })

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (disabled || e.key !== 'Enter' || e.shiftKey) return
    if (composing.current || e.nativeEvent.isComposing || e.keyCode === 229) return
    e.preventDefault()
    onSubmit()
  }

  return (
    <textarea
      ref={(element) => {
        ref.current = element
        inputRef?.(element)
      }}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      onCompositionStart={() => {
        composing.current = true
      }}
      onCompositionEnd={() => {
        composing.current = false
      }}
      placeholder={placeholder}
      disabled={disabled}
      className={className}
      style={{ resize: 'none', overflowY: 'hidden', lineHeight: 1.55, ...style }}
    />
  )
}
