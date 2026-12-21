import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { formatShortcut, shortcutAriaLabel, type KeyboardShortcut } from "../../lib/keyboardShortcuts";

/** 按钮 — 唯一一套(08 §1)。禁止 .btn/.btn.primary 等旧写法。 */
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: Ref<HTMLButtonElement>;
  /** primary(主题实心) | secondary(主题描边) | tertiary/ghost(灰色描边) | soft(中性实心) | contrast(高对比实心) | danger(错误色实心) | link(链接式操作) */
  variant?: "primary" | "secondary" | "tertiary" | "soft" | "contrast" | "ghost" | "danger" | "link";
  /** text 适用于文字按钮；pill 适用于带文字的胶囊按钮；square、round 适用于带背景的图标/数字按钮；icon 是无边框纯图标按钮。 */
  shape?: "text" | "pill" | "square" | "round" | "icon";
  /** 控件尺度；sm 保留为旧调用的兼容写法。 */
  size?: "sm" | "md" | "lg";
  /** 宽度铺满父容器。 */
  block?: boolean;
  /** 使用更紧凑的横向内边距，适用于图标加短文字的固定规格按钮。 */
  compact?: boolean;
  /** 在按钮内容后显示平台对应的快捷键；调用方负责绑定相同快捷键。 */
  shortcut?: KeyboardShortcut;
  /** @deprecated 请使用 size="sm"。 */
  sm?: boolean;
  className?: string;
  children?: ReactNode;
}

/** 共享按钮：统一颜色层级、文字/图标形态、尺度与块级布局。 */
export function Button({
  variant = "primary",
  shape = "text",
  size = "md",
  block = false,
  compact = false,
  shortcut,
  sm = false,
  className = "",
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  const resolvedSize = sm ? "sm" : size;
  const cls = [
    "b",
    "b-" + variant,
    "b-" + shape,
    "b-" + resolvedSize,
    block ? "b-block" : "",
    compact ? "b-compact" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button type={type} className={cls} aria-keyshortcuts={shortcut ? shortcutAriaLabel(shortcut) : undefined} {...rest}>
      {children}
      {shortcut && <kbd className="b-shortcut" aria-hidden="true">{formatShortcut(shortcut)}</kbd>}
    </button>
  );
}
