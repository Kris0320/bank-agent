'use client';

import { useEffect, useRef, useState } from 'react';
import { Icons } from '@/components/Console';

// 输入框：照 Google AI Studio 和 AI 小招的两层结构。
// 上层是文字区（默认两行，自动长高，最多约 6 行；Enter 发送，Shift + Enter 换行）；
// 下层是工具行：左边「示例问题」下拉和「只能查询」标签，右边剩余次数和发送按钮
export function Composer({
  value,
  onChange,
  onSend,
  busy,
  locked,
  samples,
  quota,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: (text: string) => void;
  busy: boolean;
  // 提问次数用完了
  locked: boolean;
  samples: string[];
  // 工具行右边的小字：「还能问 8 句」或「本地回放」
  quota: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // 按内容长高，最多 6 行（6 × 24px），再多就在框里滚动
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // 调试台不在当前页时是隐藏的，量出来的高度是 0；这时不写死高度，回到默认的两行
    if (!el.offsetParent) {
      el.style.height = '';
      el.style.overflowY = 'hidden';
      return;
    }
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
    // 没超过 6 行就不显示滚动条
    el.style.overflowY = el.scrollHeight > 144 ? 'auto' : 'hidden';
  }, [value]);

  // 下拉菜单：点外面或按 Esc 关掉
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [menu]);

  const canSend = !busy && !locked && value.trim().length > 0;

  return (
    <form
      className="rounded-2xl border border-ink/15 bg-white shadow-[0_2px_6px_rgba(29,29,31,0.05),0_8px_24px_rgba(29,29,31,0.06)] transition-[border-color,box-shadow] duration-200 ease-apple hover:border-ink/25 focus-within:border-[#3a6fb8]/60 focus-within:shadow-[0_2px_8px_rgba(58,111,184,0.08),0_10px_28px_rgba(29,29,31,0.08)] focus-within:ring-4 focus-within:ring-[#3a6fb8]/[0.12]"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSend) onSend(value);
      }}
    >
      <label className="sr-only" htmlFor="question">
        输入问题
      </label>
      <textarea
        id="question"
        ref={ref}
        rows={2}
        value={value}
        maxLength={300}
        disabled={locked}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          // 中文输入法选字时按的 Enter 不算发送
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            if (canSend) onSend(value);
          }
        }}
        placeholder={locked ? '这个演示的提问次数用完了' : '输入问题，例如：T1003 失败了怎么办？Shift + Enter 换行'}
        className="block w-full resize-none bg-transparent px-4 pt-3.5 text-[15px] leading-[24px] text-ink placeholder:text-ink/45 focus:outline-none disabled:cursor-not-allowed"
      />
      <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5 pt-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menu}
              disabled={busy || locked}
              onClick={() => setMenu((m) => !m)}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-ink/10 px-2.5 text-[13px] text-ink/75 transition-colors duration-200 ease-apple hover:bg-ink/[0.04] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Icons.list />
              示例问题
            </button>
            {menu && (
              <ul
                role="menu"
                className="absolute bottom-[calc(100%+8px)] left-0 z-20 w-[min(340px,80vw)] rounded-xl bg-white p-1.5 shadow-[0_0_0_1px_rgba(29,29,31,0.08),0_8px_24px_rgba(29,29,31,0.12)]"
              >
                {samples.map((q) => (
                  <li key={q} role="none">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenu(false);
                        onSend(q);
                      }}
                      className="w-full rounded-lg px-3 py-2 text-left text-[14px] leading-[1.5] text-ink/85 hover:bg-ink/[0.05] focus-visible:bg-ink/[0.05] focus-visible:outline-none"
                    >
                      {q}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {/* 一直显示：这个 Agent 的工具只能读，不能改任何东西 */}
          <span className="hidden h-8 items-center gap-1.5 rounded-lg bg-ink/[0.05] px-2.5 text-[13px] text-ink/65 sm:flex">
            <Icons.lock />
            只能查询
          </span>
        </div>
        <div className="flex flex-none items-center gap-3">
          <span className="text-[12px] tabular-nums text-ink/65">{quota}</span>
          <button
            type="submit"
            disabled={!canSend}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-ink px-3 text-[13px] font-medium text-white transition-colors duration-200 ease-apple hover:bg-ink/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a6fb8]/40 disabled:cursor-not-allowed disabled:bg-ink/[0.08] disabled:text-ink/35"
          >
            发送
            <span aria-hidden className={canSend ? 'text-white/70' : 'text-ink/30'}>
              ↵
            </span>
          </button>
        </div>
      </div>
    </form>
  );
}
