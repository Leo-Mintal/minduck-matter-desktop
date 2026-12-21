import { useLayoutEffect } from "react";
import type { RefObject } from "react";

export function useTextareaAutoSize(
  ref: RefObject<HTMLTextAreaElement | null>,
  { value, minRows, maxRows, layoutKey }: {
    value: string;
    minRows: number;
    maxRows: number;
    layoutKey?: unknown;
  },
) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const composer = el.closest<HTMLElement>(".main-composer");
    const context = composer?.querySelector<HTMLElement>(".main-composer-context");
    const inline = !composer?.classList.contains("chat-composer--stacked-context");
    const syncContext = () => {
      // 引用只属于首行，长文滚动到后续行时不覆盖正文。
      if (context) context.style.visibility = inline && el.scrollTop > 0 ? "hidden" : "";
    };
    const resize = () => {
      // 用首行缩进容纳可点击引用；后续行继续使用完整输入宽度。
      if (inline && context) composer?.style.setProperty("--composer-context-width", `${context.getBoundingClientRect().width}px`);
      else composer?.style.removeProperty("--composer-context-width");
      el.style.height = "auto";
      const computed = getComputedStyle(el);
      const line = parseFloat(computed.lineHeight || "20") || 20;
      const pad = el.offsetHeight - el.clientHeight;
      const padding = parseFloat(computed.paddingTop) + parseFloat(computed.paddingBottom);
      const min = Math.ceil(line * minRows + padding + pad);
      const max = Math.round(line * maxRows) + pad;
      const oneLine = Math.ceil(
        line + (computed.boxSizing === "border-box" ? padding + pad : 0),
      );
      const next = value ? Math.max(min, Math.min(el.scrollHeight, max)) : oneLine;
      el.style.height = `${next}px`;
      el.style.overflowY = el.scrollHeight > max ? "auto" : "hidden";
      syncContext();
    };
    resize();
    if (!context || !composer) return;
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    observer?.observe(context);
    observer?.observe(composer);
    el.addEventListener("scroll", syncContext);
    return () => {
      observer?.disconnect();
      el.removeEventListener("scroll", syncContext);
    };
  }, [ref, value, minRows, maxRows, layoutKey]);
}
