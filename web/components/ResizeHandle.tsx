'use client';

// 后台面板的宽度：默认按屏幕分档（1280 起 340，1536 起 380），拖动面板左边缘可以在 300–520 之间调整。
// 照 Claude Console Workbench、VS Code 的侧栏：拖过以后记住宽度（调试台和场景演示共用），双击边缘恢复默认。
// 宽度写成 CSS 变量 --panel-w，只在 xl 以上生效；更窄时面板是抽屉，不受影响
import { useCallback, useEffect, useRef, useState } from 'react';

const KEY = 'bank-agent:panel-w-v2';
const MIN = 300;
const MAX = 520;
const clamp = (n: number) => Math.min(MAX, Math.max(MIN, Math.round(n)));

// 面板 className 里用：没拖过时按分档，拖过以后用记住的宽度
export const PANEL_W = 'xl:w-[var(--panel-w,340px)] 2xl:w-[var(--panel-w,380px)]';

export function usePanelWidth() {
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    // 调试台和场景演示同时挂在页面上：一边保存了，另一边跟着变
    const read = () => {
      const saved = Number(localStorage.getItem(KEY));
      setWidth(saved ? clamp(saved) : null);
    };
    read();
    window.addEventListener(KEY, read);
    return () => window.removeEventListener(KEY, read);
  }, []);
  const save = useCallback((w: number | null) => {
    setWidth(w);
    if (w === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(w));
    window.dispatchEvent(new Event(KEY));
  }, []);
  const style = (width ? { '--panel-w': `${width}px` } : {}) as React.CSSProperties;
  return { width, setWidth, save, style };
}

export function ResizeHandle({
  panel,
  width,
  setWidth,
  save,
}: {
  panel: React.RefObject<HTMLElement | null>;
  width: number | null;
  setWidth: (w: number | null) => void;
  save: (w: number | null) => void;
}) {
  const start = useRef<{ x: number; w: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const current = () => width ?? panel.current?.getBoundingClientRect().width ?? 340;

  const endDrag = useCallback(
    (commit: boolean) => {
      if (!start.current) return;
      start.current = null;
      setDragging(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      if (commit) save(width === null ? null : clamp(width));
    },
    [save, width],
  );

  useEffect(() => {
    return () => {
      if (!start.current) return;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, []);

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="调整后台面板宽度"
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      aria-valuenow={Math.round(current())}
      tabIndex={0}
      title="拖动调整宽度，双击恢复默认"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, w: current() };
        setDragging(true);
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        // 面板在右边：往左拖变宽
        setWidth(clamp(start.current.w + start.current.x - e.clientX));
      }}
      onPointerUp={() => endDrag(true)}
      onPointerCancel={() => endDrag(false)}
      onDoubleClick={() => save(null)}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        save(clamp(current() + (e.key === 'ArrowLeft' ? 16 : -16)));
      }}
      className="group absolute inset-y-0 -left-1 z-10 hidden w-2 cursor-col-resize touch-none focus-visible:outline-none xl:block"
    >
      <span
        aria-hidden
        className={`absolute inset-y-0 left-[3px] w-[2px] transition-opacity duration-200 ease-apple group-hover:opacity-100 group-focus-visible:opacity-100 ${
          dragging ? 'opacity-100' : 'opacity-0'
        } bg-ink/25`}
      />
    </div>
  );
}
