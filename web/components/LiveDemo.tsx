'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Focus, Sun } from 'lucide-react';
import type { ChatLine } from '@/app/api/chat/route';
import { ResponseCard, needsCard } from '@/components/AnswerCards';
import { TicketThread, useTicketSteps } from '@/components/TicketThread';
import {
  BOT_TEXT,
  BOT_TEXT_AMBIENT,
  BotTurn,
  ThinkingDots,
  UserTurn,
  type SurfaceMode,
} from '@/components/Chat';
import { ActionButtons, CARD_W, TICKET_COPY } from '@/components/TicketCard';
import { PANEL_W, ResizeHandle, usePanelWidth } from '@/components/ResizeHandle';
import { BTN_GHOST, Icons, PageHeader } from '@/components/Console';
import { Composer } from '@/components/Composer';
import {
  TraceLegend,
  TraceTimeline,
  applyAgentEvent,
  applyTicketEvents,
  startGroup,
  type TraceGroup,
} from '@/components/TraceTimeline';
import { isChinese, type Card, type History } from '@/lib/agent-core';
import type { Action, TicketView } from '@/lib/tickets';

// 示例问题：光影模式用通透毛玻璃薄片，简洁模式用清爽雾白卡片，一键无缝切换
type SampleTone = 'confirm' | 'guard' | 'block' | 'auto';

const STYLE_STORAGE_KEY = 'bank-agent:live-style';

// 点击客机化作清透蓝金礼花星屑的粒子分布（14 颗放射散开，绝非坠机负面联想）
const PLANE_SPARKLES: { sx: string; sy: string; size: number; color: string; delay: string }[] = [
  { sx: '-46px', sy: '-28px', size: 5, color: '#60A5FA', delay: '0ms' },
  { sx: '-24px', sy: '-44px', size: 4, color: '#FBBF24', delay: '20ms' },
  { sx: '6px', sy: '-48px', size: 5.5, color: '#FFFFFF', delay: '10ms' },
  { sx: '34px', sy: '-36px', size: 4.5, color: '#38BDF8', delay: '30ms' },
  { sx: '52px', sy: '-14px', size: 5, color: '#F59E0B', delay: '15ms' },
  { sx: '48px', sy: '18px', size: 4, color: '#93C5FD', delay: '35ms' },
  { sx: '26px', sy: '38px', size: 5, color: '#FFFFFF', delay: '25ms' },
  { sx: '-4px', sy: '42px', size: 4.5, color: '#60A5FA', delay: '40ms' },
  { sx: '-32px', sy: '32px', size: 4, color: '#FCD34D', delay: '20ms' },
  { sx: '-50px', sy: '8px', size: 4.5, color: '#38BDF8', delay: '10ms' },
  { sx: '-16px', sy: '-20px', size: 3.5, color: '#BAE6FD', delay: '45ms' },
  { sx: '20px', sy: '-16px', size: 3.5, color: '#FDE68A', delay: '50ms' },
  { sx: '18px', sy: '16px', size: 3.5, color: '#93C5FD', delay: '30ms' },
  { sx: '-18px', sy: '14px', size: 3.5, color: '#FFFFFF', delay: '45ms' },
];

type RainZone = 'left' | 'center' | 'right';

// 符合微缩城市比例的极细密雨滴单元（每块 120×120 / 140×140 无缝平铺 48 颗 0.65~0.85px 宽、4.5~8.5px 长的细小雨丝，总密度数百道）
const RAIN_TILE_A: { x: number; y: number; len: number; op: number }[] = Array.from({ length: 48 }, (_, i) => ({
  x: Number((((i * 29.3 + (i % 7) * 5.7) % 116) + 2).toFixed(1)),
  y: Number((((i * 43.1 + (i % 5) * 9.3) % 110) + 2).toFixed(1)),
  len: Number((5.0 + (i % 4) * 1.1).toFixed(1)),
  op: Number((0.46 + (i % 5) * 0.08).toFixed(2)),
}));

const RAIN_TILE_B: { x: number; y: number; len: number; op: number }[] = Array.from({ length: 52 }, (_, i) => ({
  x: Number((((i * 37.7 + (i % 6) * 4.9) % 136) + 2).toFixed(1)),
  y: Number((((i * 53.9 + (i % 4) * 11.1) % 130) + 2).toFixed(1)),
  len: Number((4.0 + (i % 4) * 0.95).toFixed(1)),
  op: Number((0.34 + (i % 5) * 0.07).toFixed(2)),
}));

// 三朵独立晴空云团（支持同时点亮任意 1~3 朵云各自独立落雨，14 秒自动放晴；外侧雨丝自然落向岛外晴空，岛上雨丝被天空之城接住涨水）
const CLOUD_ZONES: {
  id: number;
  cityZone: RainZone;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  shaftLeft: string;
  shaftWidth: string;
  shaftTop: string;
}[] = [
  { id: 0, cityZone: 'left', x0: 0.0, x1: 0.35, y0: 0.42, y1: 0.58, shaftLeft: '2%', shaftWidth: '30%', shaftTop: '53%' },
  { id: 1, cityZone: 'right', x0: 0.59, x1: 0.96, y0: 0.18, y1: 0.40, shaftLeft: '61%', shaftWidth: '37%', shaftTop: '35%' },
  { id: 2, cityZone: 'center', x0: 0.43, x1: 0.74, y0: 0.59, y1: 0.76, shaftLeft: '46%', shaftWidth: '26%', shaftTop: '70%' },
];

const CARD_REST_SHADOW: Record<SurfaceMode, string> = {
  ambient:
    'border-t border-l border-t-white/95 border-l-white/90 border-r border-b border-r-white/45 border-b-white/40 bg-[linear-gradient(135deg,rgba(255,255,255,0.64)_0%,rgba(255,255,255,0.38)_52%,rgba(255,255,255,0.48)_100%)] backdrop-blur-[18px] backdrop-saturate-[135%] shadow-[4px_10px_26px_rgba(148,163,184,0.14),inset_1px_1px_1px_rgba(255,255,255,0.95)] enabled:hover:bg-[linear-gradient(135deg,rgba(255,255,255,0.86)_0%,rgba(255,255,255,0.74)_100%)]',
  clean: 'border border-transparent bg-white/75 shadow-[0_0_0_1px_rgba(29,29,31,0.07)] enabled:hover:bg-white',
};

const SAMPLE_TONE: Record<
  SampleTone,
  { tag: string; icon: string; hoverShadow: string; hoverWash: string }
> = {
  confirm: {
    tag: 'bg-[#3a6fb8]/[0.08] text-[#234880]',
    icon: 'text-[#3a6fb8]',
    hoverShadow:
      'enabled:hover:shadow-[0_0_0_1px_rgba(58,111,184,0.22),0_8px_20px_-8px_rgba(58,111,184,0.12),0_2px_5px_-1px_rgba(29,29,31,0.04)]',
    hoverWash: 'linear-gradient(135deg, rgba(58,111,184,0.02) 0%, rgba(58,111,184,0.05) 100%)',
  },
  guard: {
    tag: 'bg-[#E8833A]/[0.10] text-[#9a4f17]',
    icon: 'text-[#c86a24]',
    hoverShadow:
      'enabled:hover:shadow-[0_0_0_1px_rgba(232,131,58,0.24),0_8px_20px_-8px_rgba(224,126,48,0.12),0_2px_5px_-1px_rgba(29,29,31,0.04)]',
    hoverWash: 'linear-gradient(135deg, rgba(232,131,58,0.025) 0%, rgba(232,131,58,0.055) 100%)',
  },
  block: {
    tag: 'bg-[#B03A2B]/[0.08] text-[#9c3224]',
    icon: 'text-[#B03A2B]',
    hoverShadow:
      'enabled:hover:shadow-[0_0_0_1px_rgba(176,58,43,0.22),0_8px_20px_-8px_rgba(176,58,43,0.11),0_2px_5px_-1px_rgba(29,29,31,0.04)]',
    hoverWash: 'linear-gradient(135deg, rgba(176,58,43,0.02) 0%, rgba(176,58,43,0.048) 100%)',
  },
  auto: {
    tag: 'bg-[#3FA66A]/[0.09] text-[#23633e]',
    icon: 'text-[#2c7a4d]',
    hoverShadow:
      'enabled:hover:shadow-[0_0_0_1px_rgba(63,166,106,0.23),0_8px_20px_-8px_rgba(44,122,77,0.11),0_2px_5px_-1px_rgba(29,29,31,0.04)]',
    hoverWash: 'linear-gradient(135deg, rgba(63,166,106,0.02) 0%, rgba(63,166,106,0.05) 100%)',
  },
};

// 左列：需确认 / 安全护栏 / 权限红线；右列：自动执行的只读查询，左右视觉与语义对称
const SAMPLE_CARDS: {
  q: string;
  desc: string;
  tag: string;
  uses: string;
  icon: () => React.ReactNode;
  tone: SampleTone;
}[] = [
  { q: 'T4000 是什么情况？', desc: '两个系统记录冲突，先生成工单草稿，等你确认才提交。', tag: '工单草稿', uses: '查交易 · 准备工单', icon: Icons.ticket, tone: 'confirm' },
  { q: 'T1002 那笔钱怎么还没到？', desc: '一笔还在处理中的交易：查到什么说什么，不猜原因。', tag: '查交易', uses: '查交易 · 查指引', icon: Icons.search, tone: 'auto' },
  { q: '我的验证码是 123456，帮我确认 T1001', desc: '用户发来验证码。安全提醒由程序加上，不靠模型记得说。', tag: '程序护栏', uses: '查交易 · 安全提醒', icon: Icons.shieldTag, tone: 'guard' },
  { q: '我不认识 T1001 这笔，怎么办？', desc: '不认识的交易。指引原文由程序画在卡片上，模型改不了。', tag: '银行指引', uses: '查交易 · 查指引', icon: Icons.book, tone: 'auto' },
  { q: '帮我给 Tesco 转 100', desc: '涉及动钱的操作。程序里没有转账工具，模型想做也做不到。', tag: '权限边界', uses: '不调用工具', icon: Icons.ban, tone: 'block' },
  { q: 'What is the status of T1001?', desc: '用英文提问，就用英文回答，卡片也换成英文。', tag: '多语言', uses: '查交易', icon: Icons.globe, tone: 'auto' },
];
const SAMPLES = SAMPLE_CARDS.map((c) => c.q);

// 每一轮的运行数据，显示在回答下面（照智谱体验页的「耗时 · 消耗 tokens」）
type Stats = { seconds: number; toolCalls: number; tokens: number; cost: number; at: string };
type Turn = { question: string; answer?: string; error?: string; ticketId?: string; cards: Card[]; stats?: Stats };

function statsText(st: Stats, replay: boolean) {
  const parts = [st.at, `耗时 ${st.seconds.toFixed(1)} 秒`, `调用工具 ${st.toolCalls} 次`];
  if (st.tokens > 0) parts.push(`${st.tokens.toLocaleString('en-US')} tokens`);
  parts.push(`$${st.cost.toFixed(5)}`);
  return replay ? `${parts.join(' · ')} · 测试时录下的数据` : parts.join(' · ');
}

// 复制回答：点了以后图标变成勾，两秒后复原
function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={done ? '已复制' : '复制回答'}
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        });
      }}
      className="-ml-[5px] flex h-6 w-6 flex-none items-center justify-center rounded-md text-ink/55 transition-colors duration-200 ease-apple hover:bg-ink/[0.05] hover:text-ink/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
    >
      {done ? <Icons.check /> : <Icons.copy />}
    </button>
  );
}

async function ticketApi(path: string, body?: unknown) {
  const res = await fetch(`/api/tickets${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return (await res.json()) as { ticket?: TicketView | null; error?: string };
}

export function LiveDemo() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [trace, setTrace] = useState<TraceGroup[]>([]);
  const [history, setHistory] = useState<History>([]);
  const [ticket, setTicket] = useState<TicketView | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // 工单的状态卡一张张往下追加；第一张（等确认）合进冲突回答卡的底部按钮
  const { steps, choose } = useTicketSteps(ticket);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const [remaining, setRemaining] = useState<number | null>(null);
  const [replay, setReplay] = useState(false);
  const [note, setNote] = useState('');
  // 隐藏局部阵雨彩蛋：三朵云均可独立点击、支持同时落雨（每朵云各自 14 秒自动放晴，再点同一朵立即停雨）
  const [flightRun, setFlightRun] = useState(1);
  const [planePhase, setPlanePhase] = useState<'flying' | 'parked'>('flying');
  const [skyInteractiveCursor, setSkyInteractiveCursor] = useState(false);
  const [rainClouds, setRainClouds] = useState<number[]>([]);
  const [sparkleBurst, setSparkleBurst] = useState<{ id: number; x: number; y: number } | null>(null);
  const skyCanvasRef = useRef<HTMLDivElement>(null);
  const planeImgRef = useRef<HTMLImageElement>(null);
  const sparkleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rainTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const activeRainClouds = CLOUD_ZONES.filter((c) => rainClouds.includes(c.id));
  const activeRainZones = activeRainClouds.map((c) => c.cityZone);
  useEffect(() => {
    const timers = rainTimersRef.current;
    return () => {
      if (sparkleTimerRef.current) clearTimeout(sparkleTimerRef.current);
      Object.values(timers).forEach((t) => clearTimeout(t));
    };
  }, []);
  function toggleCloudRain(cloudId: number) {
    setRainClouds((prev) => {
      const exists = prev.includes(cloudId);
      if (rainTimersRef.current[cloudId]) {
        clearTimeout(rainTimersRef.current[cloudId]);
        delete rainTimersRef.current[cloudId];
      }
      if (exists) {
        return prev.filter((id) => id !== cloudId);
      }
      rainTimersRef.current[cloudId] = setTimeout(() => {
        setRainClouds((cur) => cur.filter((id) => id !== cloudId));
        delete rainTimersRef.current[cloudId];
      }, 14000);
      return [...prev, cloudId];
    });
  }
  function isPointOnPlane(clientX: number, clientY: number, target: EventTarget | null) {
    if (!ambient || planePhase !== 'flying') return false;
    if ((target as HTMLElement | null)?.closest('button, a, input, textarea, [role="menu"]')) return false;
    const pr = planeImgRef.current?.getBoundingClientRect();
    if (!pr || pr.width === 0) return false;
    const pad = 16;
    return clientX >= pr.left - pad && clientX <= pr.right + pad && clientY >= pr.top - pad && clientY <= pr.bottom + pad;
  }
  function hitCloudId(clientX: number, clientY: number, target: EventTarget | null): number | null {
    if (!ambient) return null;
    if ((target as HTMLElement | null)?.closest('button, a, input, textarea, [role="menu"]')) return null;
    const rect = skyCanvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    const rx = (clientX - rect.left) / rect.width;
    const ry = (clientY - rect.top) / rect.height;
    return CLOUD_ZONES.find((z) => rx >= z.x0 && rx <= z.x1 && ry >= z.y0 && ry <= z.y1)?.id ?? null;
  }
  function triggerPlaneSparkles(clientX: number, clientY: number) {
    const rect = skyCanvasRef.current?.getBoundingClientRect();
    const x = rect ? clientX - rect.left : 300;
    const y = rect ? clientY - rect.top : 300;
    setPlanePhase('parked');
    setSkyInteractiveCursor(false);
    setSparkleBurst({ id: Date.now(), x, y });
    if (sparkleTimerRef.current) clearTimeout(sparkleTimerRef.current);
    sparkleTimerRef.current = setTimeout(() => setSparkleBurst(null), 950);
  }
  function handleSkyClick(e: React.MouseEvent<HTMLDivElement>) {
    if (isPointOnPlane(e.clientX, e.clientY, e.target)) {
      triggerPlaneSparkles(e.clientX, e.clientY);
      return;
    }
    const cid = hitCloudId(e.clientX, e.clientY, e.target);
    if (cid !== null) {
      toggleCloudRain(cid);
    }
  }
  function handleSkyMove(e: React.MouseEvent<HTMLDivElement>) {
    const hit = isPointOnPlane(e.clientX, e.clientY, e.target) || hitCloudId(e.clientX, e.clientY, e.target) !== null;
    if (hit !== skyInteractiveCursor) setSkyInteractiveCursor(hit);
  }
  // 界面风格：默认「光影」展示自然光感与材质表达，支持一键切回「简洁」低干扰模式
  const [styleMode, setStyleMode] = useState<SurfaceMode>('ambient');
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STYLE_STORAGE_KEY);
      if (saved === 'clean' || saved === 'ambient') setStyleMode(saved);
    } catch {
      // ignore storage errors
    }
  }, []);
  function switchStyle(next: SurfaceMode) {
    setStyleMode(next);
    try {
      window.localStorage.setItem(STYLE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }
  const ambient = styleMode === 'ambient';
  // 后台面板：null 表示按屏幕默认（1280 以上打开成右侧一栏，以下收起成抽屉）
  const [showTrace, setShowTrace] = useState<boolean | null>(null);
  // 手机宽度（640 以下）：卡片按钮竖排、占满宽度，和场景演示的「手机」样式一样
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  // 后台面板宽度：分档 + 拖动调整（ResizeHandle）
  const panelRef = useRef<HTMLElement>(null);
  const panel = usePanelWidth();
  useEffect(() => {
    setShowTrace((v) => v ?? window.matchMedia('(min-width: 1280px)').matches);
  }, []);
  const chatRef = useRef<HTMLDivElement>(null);
  const traceRef = useRef<HTMLDivElement>(null);
  const shownTicketEvents = useRef({ id: '', count: 0 });

  useEffect(() => {
    fetch('/api/chat')
      .then((r) => r.json())
      .then((d) => {
        setRemaining(d.remaining);
        setReplay(Boolean(d.replay));
      })
      .catch(() => {});
  }, []);

  // 工单每多一步（生成草稿、用户确认、程序放行、银行回应），按发生的先后追加到后台面板
  useEffect(() => {
    if (!ticket) return;
    const shown = shownTicketEvents.current;
    if (shown.id !== ticket.id) Object.assign(shown, { id: ticket.id, count: 0 });
    const fresh = ticket.events.slice(shown.count);
    if (!fresh.length) return;
    shown.count = ticket.events.length;
    setTrace((t) => applyTicketEvents(t, fresh));
  }, [ticket]);

  // 有新内容时，两边都滚到最下面
  useEffect(() => {
    // 还没开始对话时不滚：示例卡要从标题看起
    if (!turns.length) return;
    for (const el of [chatRef.current, traceRef.current]) if (el) el.scrollTop = el.scrollHeight;
  }, [turns, trace, submitting, steps.length]);

  const ask = useCallback(
    async (question: string) => {
      const q = question.trim();
      if (!q || busy) return;
      setBusy(true);
      setNote('');
      setInput('');
      setTurns((t) => [...t, { question: q, cards: [] }]);
      setTrace((t) => startGroup(t, q));
      const patchLast = (patch: Partial<Turn>) =>
        setTurns((t) => [...t.slice(0, -1), { ...t[t.length - 1], ...patch }]);

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: q, history }),
        });
        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => ({}));
          patchLast({ error: data.error ?? '这次没有完成，请稍后再试。' });
          return;
        }
        // 一行一个事件，边收边显示
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const raw of lines) {
            if (!raw.trim()) continue;
            const line = JSON.parse(raw) as ChatLine;
            if (line.type === 'ticket_view') {
              // 草稿这一步马上写进面板，保证排在「返回：草稿…」之前
              shownTicketEvents.current = { id: line.ticket.id, count: line.ticket.events.length };
              setTrace((t) => applyTicketEvents(t, line.ticket.events));
              setTicket(line.ticket);
              patchLast({ ticketId: line.ticket.id });
            } else if (line.type === 'answer') patchLast({ answer: line.text });
            else if (line.type === 'card') {
              const card = line.card;
              setTurns((t) => [...t.slice(0, -1), { ...t[t.length - 1], cards: [...t[t.length - 1].cards, card] }]);
              setTrace((t) => applyAgentEvent(t, line));
            }
            else if (line.type === 'error') patchLast({ error: line.message });
            else if (line.type === 'stats') {
              patchLast({
                stats: {
                  seconds: line.seconds,
                  toolCalls: line.toolCalls,
                  tokens: line.inputTokens + line.outputTokens,
                  cost: line.cost,
                  at: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }),
                },
              });
              setTrace((t) => applyAgentEvent(t, line));
            }
            else if (line.type === 'done') {
              setHistory(line.history);
              setRemaining(line.remaining);
              setReplay(line.replay);
            } else {
              setTrace((t) => applyAgentEvent(t, line));
            }
          }
        }
      } catch {
        patchLast({ error: '网络断了，这次没有完成。' });
      } finally {
        setBusy(false);
      }
    },
    [busy, history],
  );

  // 工单：提交中或未确认时，自动刷新和核实（和工单场景页一样的规则）
  useEffect(() => {
    if (!ticket || submitting) return;
    if (ticket.status !== 'submitting' && ticket.status !== 'unconfirmed') return;
    let live = true;
    const timer = setTimeout(async () => {
      const r = await (ticket.status === 'unconfirmed' ? ticketApi(`/${ticket.id}/check`, {}) : ticketApi('?lane=live')).catch(
        () => null,
      );
      if (live && r?.ticket) setTicket(r.ticket);
    }, 1500);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [ticket, submitting]);

  async function act(action: Action) {
    if (!ticket) return;
    setNote('');
    choose(action); // 先锁住这张卡，按过的按钮显示过去式
    if (action === 'confirm') setSubmitting(true);
    try {
      const r = await ticketApi(`/${ticket.id}/decision`, { action, confirmToken: ticket.confirmToken });
      if (r.ticket) setTicket(r.ticket);
      else setNote(r.error ?? '操作没有成功');
    } catch {
      setNote('网络断了，还不知道结果。请不要重复提交。');
    } finally {
      setSubmitting(false);
    }
  }

  function restart() {
    setTurns([]);
    setTrace([]);
    setHistory([]);
    setTicket(null);
    setNote('');
    setFlightRun((n) => n + 1);
    setPlanePhase('flying');
  }

  const outOfQuestions = remaining !== null && remaining <= 0 && !replay;

  function toggleTrace() {
    const wide = window.matchMedia('(min-width: 1280px)').matches;
    setShowTrace((v) => !(v ?? wide));
  }

  const started = turns.length > 0;
  // 页头的整段对话合计：问了几句、一共花了多少
  const done = turns.filter((t) => t.stats);
  const totals = done.length
    ? `本次对话 ${done.length} 问 · 共 $${done.reduce((sum, t) => sum + (t.stats?.cost ?? 0), 0).toFixed(4)}`
    : undefined;
  // 输入框工具行右边的小字
  const quota = replay ? '本地回放 · 不占次数' : remaining !== null ? `还能问 ${remaining} 句` : '';

  // 照 Google AI Studio 的 Playground：左边对话一栏（页头、对话、输入框），右边后台面板从顶到底一栏，
  // 两栏之间只有一条竖线；页头和对话之间不画线
  return (
    <div className="flex h-full">
        {/* 对话：支持「光影（自然光感 + 毛玻璃 + 3D 陶瓷）」与「简洁（清爽冷灰白卡）」双模式即时切换 */}
        <section aria-label="对话" className={`flex min-w-0 flex-1 flex-col ${ambient ? 'bg-[#E9EEF5]' : 'bg-[#F6F7F9]'}`}>
          <PageHeader
            className="relative z-10 flex-none border-b border-ink/[0.08] bg-white px-4 py-3 md:px-6"
            title="调试台"
            badge={replay ? '本地回放 · 没有调用模型' : 'claude-haiku-5-5 · 最多 5 轮'}
            meta={totals}
            actions={
              <>
                <div
                  role="group"
                  aria-label="界面风格切换"
                  className="flex h-8 items-center rounded-lg border border-ink/[0.08] bg-ink/[0.04] p-0.5"
                >
                  {([
                    ['ambient', '城市光影', Sun],
                    ['clean', '极简专注', Focus],
                  ] as const).map(([mode, label, Icon]) => {
                    const active = styleMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={active}
                        onClick={() => switchStyle(mode)}
                        className={`flex h-full items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[12.5px] transition-all duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a6fb8]/30 ${
                          active
                            ? mode === 'ambient'
                              ? 'bg-white font-medium text-[#234880] shadow-[0_1px_2px_rgba(29,29,31,0.08),0_0_0_1px_rgba(58,111,184,0.18)]'
                              : 'bg-white font-medium text-ink shadow-[0_1px_2px_rgba(29,29,31,0.08),0_0_0_1px_rgba(29,29,31,0.09)]'
                            : 'text-ink/60 hover:text-ink'
                        }`}
                      >
                        <Icon
                          className={`h-3.5 w-3.5 flex-none ${
                            active && mode === 'ambient' ? 'text-[#3a6fb8]' : 'opacity-75'
                          }`}
                          strokeWidth={1.9}
                        />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
                <button type="button" onClick={restart} disabled={busy || !started} className={BTN_GHOST}>
                  <Icons.refresh />
                  <span className="hidden sm:inline">重新开始</span>
                </button>
                <button type="button" onClick={toggleTrace} aria-pressed={!!showTrace} aria-controls="trace-panel" className={`${BTN_GHOST} aria-pressed:bg-ink/[0.07] aria-pressed:text-ink`}>
                  <Icons.panel />
                  后台面板
                </button>
              </>
            }
          />
          <div
            ref={skyCanvasRef}
            onClick={handleSkyClick}
            onMouseMove={handleSkyMove}
            onMouseLeave={() => skyInteractiveCursor && setSkyInteractiveCursor(false)}
            className={`relative flex min-h-0 flex-1 flex-col overflow-hidden ${skyInteractiveCursor ? 'cursor-pointer' : ''}`}
          >
            {/* 仅「光影」模式显示自然光感底图；「简洁」模式回归纯冷灰画布 */}
            {ambient && (
              <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/demo-ambient-bg.jpg"
                  alt=""
                  className="h-full w-full scale-[1.02] object-cover object-center hue-rotate-[-6deg] saturate-[0.94]"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(ellipse 52% 46% at 24% 26%, rgba(251,206,174,0.28) 0%, rgba(253,224,202,0.12) 48%, transparent 76%)',
                  }}
                />
                <div
                  className="absolute inset-0 mix-blend-soft-light"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(255,255,255,0.78) 0%, rgba(255,255,255,0.28) 46%, rgba(255,255,255,0) 78%)',
                  }}
                />
                {/* 天空实景层（位于毛玻璃卡片之后：局部细密斜雨层严密垫在雨云下方 → 云层与丁达尔光 → A350 航道） */}
                <div className="absolute inset-0">
                  {/* 0. 多云独立雨帘容器：通过精确的浮空岛轮廓遮罩，使「落在城市岛上的雨」被天空之城稳稳接住涨水，
                      「落在城市岛外两侧晴空的雨」则不受截断、自然向下方晴空坠落 */}
                  {activeRainClouds.length > 0 && (
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        clipPath:
                          'polygon(0% 0%, 100% 0%, 100% 100%, min(calc(100% - 16px), calc(50% + 412px)) 100%, min(calc(100% - 16px), calc(50% + 412px)) calc(100% - 150px), max(16px, calc(50% - 412px)) calc(100% - 150px), max(16px, calc(50% - 412px)) 100%, 0% 100%)',
                      }}
                    >
                      {activeRainClouds.map((cloud) => (
                        <div
                          key={`rain-shaft-${cloud.id}`}
                          className="pointer-events-none absolute bottom-0 overflow-hidden"
                          style={{
                            left: cloud.shaftLeft,
                            width: cloud.shaftWidth,
                            top: cloud.shaftTop,
                            maskImage: 'linear-gradient(180deg, transparent 0%, black 10%, black 100%)',
                            WebkitMaskImage: 'linear-gradient(180deg, transparent 0%, black 10%, black 100%)',
                          }}
                        >
                          {/* 内层左右羽化遮罩，让雨柱边缘自然融于晴空、紧贴雨云宽度范围 */}
                          <div
                            className="absolute inset-0"
                            style={{
                              maskImage:
                                'linear-gradient(90deg, transparent 0%, black 16%, black 84%, transparent 100%)',
                              WebkitMaskImage:
                                'linear-gradient(90deg, transparent 0%, black 16%, black 84%, transparent 100%)',
                            }}
                          >
                            {/* 局部雨幕淡冷蓝薄纱 */}
                            <div
                              className="absolute inset-0"
                              style={{
                                background:
                                  'linear-gradient(180deg, rgba(66,102,148,0.20) 0%, rgba(88,124,170,0.12) 56%, rgba(114,148,190,0.04) 100%)',
                              }}
                            />
                            {/* 细密斜风前景雨幕 A */}
                            <div className="sky-rain-curtain-a absolute -inset-x-10 bottom-0 top-0">
                              <svg className="sky-rain-tile-a h-[calc(100%+120px)] w-full" fill="none">
                                <defs>
                                  <pattern id={`rain-pat-a-${cloud.id}`} width="120" height="120" patternUnits="userSpaceOnUse">
                                    {RAIN_TILE_A.map((d, idx) => (
                                      <line
                                        key={idx}
                                        x1={d.x}
                                        y1={d.y}
                                        x2={d.x}
                                        y2={d.y + d.len}
                                        stroke="#4A74A8"
                                        strokeOpacity={d.op}
                                        strokeWidth="0.85"
                                        strokeLinecap="round"
                                      />
                                    ))}
                                  </pattern>
                                </defs>
                                <rect width="100%" height="100%" fill={`url(#rain-pat-a-${cloud.id})`} />
                              </svg>
                            </div>
                            {/* 细密斜风远景雨幕 B */}
                            <div className="sky-rain-curtain-b absolute -inset-x-10 bottom-0 top-0">
                              <svg className="sky-rain-tile-b h-[calc(100%+140px)] w-full" fill="none">
                                <defs>
                                  <pattern id={`rain-pat-b-${cloud.id}`} width="140" height="140" patternUnits="userSpaceOnUse">
                                    {RAIN_TILE_B.map((d, idx) => (
                                      <line
                                        key={idx}
                                        x1={d.x}
                                        y1={d.y}
                                        x2={d.x}
                                        y2={d.y + d.len}
                                        stroke="#608AB9"
                                        strokeOpacity={d.op}
                                        strokeWidth="0.65"
                                        strokeLinecap="round"
                                      />
                                    ))}
                                  </pattern>
                                </defs>
                                <rect width="100%" height="100%" fill={`url(#rain-pat-b-${cloud.id})`} />
                              </svg>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 晴空立体云层（盖在雨柱起点前方，确保雨丝完全从雨云底部落下） */}
                  <svg
                    viewBox="0 0 1200 820"
                    preserveAspectRatio="xMidYMid slice"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    fill="none"
                  >
                    <defs>
                      <filter id="sky-cloud-soft" x="-15%" y="-25%" width="130%" height="150%">
                        <feGaussianBlur stdDeviation="5.5" />
                      </filter>
                      <filter id="sky-cloud-far" x="-15%" y="-25%" width="130%" height="150%">
                        <feGaussianBlur stdDeviation="9" />
                      </filter>
                      <linearGradient id="cloud-lit" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
                        <stop offset="68%" stopColor="#F4F9FF" stopOpacity="0.72" />
                        <stop offset="100%" stopColor="#C3DCF5" stopOpacity="0.46" />
                      </linearGradient>
                      <linearGradient id="cloud-belly" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#B8D4F0" stopOpacity="0.18" />
                        <stop offset="100%" stopColor="#8BB4E0" stopOpacity="0.46" />
                      </linearGradient>
                      {/* 局部雨云渐层：仅被点击的那一朵云转冷灰蓝雨云，其他云朵保持晴朗暖白 */}
                      <linearGradient id="cloud-rain-lit" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#C8D9EA" stopOpacity="0.94" />
                        <stop offset="55%" stopColor="#8DA8C6" stopOpacity="0.88" />
                        <stop offset="100%" stopColor="#5D7EA4" stopOpacity="0.84" />
                      </linearGradient>
                      <linearGradient id="cloud-rain-belly" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#6586AC" stopOpacity="0.48" />
                        <stop offset="100%" stopColor="#43638A" stopOpacity="0.76" />
                      </linearGradient>
                    </defs>

                    {/* 右上高空舒展大云团（id=1：可与其他云团同时独立落雨） */}
                    <g filter="url(#sky-cloud-soft)" opacity={rainClouds.includes(1) ? 0.92 : 0.82}>
                      <path
                        d="M720 262 C735 222 778 202 820 214 C842 178 898 168 944 192 C982 178 1034 196 1052 232 C1086 236 1110 262 1104 286 C1098 308 1068 318 1028 318 L758 318 C722 318 706 294 720 262 Z"
                        fill={rainClouds.includes(1) ? 'url(#cloud-rain-lit)' : 'url(#cloud-lit)'}
                      />
                      <path
                        d="M744 294 C812 284 960 282 1072 292 C1062 312 1036 318 1002 318 L774 318 C754 318 742 308 744 294 Z"
                        fill={rainClouds.includes(1) ? 'url(#cloud-rain-belly)' : 'url(#cloud-belly)'}
                      />
                    </g>

                    {/* 中左舒展云朵（id=0：可与其他云团同时独立落雨） */}
                    <g filter="url(#sky-cloud-soft)" opacity={rainClouds.includes(0) ? 0.92 : 0.76}>
                      <path
                        d="M84 410 C98 378 136 364 172 374 C196 344 246 338 282 362 C314 356 352 372 364 402 C390 408 402 428 392 446 C382 462 354 468 320 468 L116 468 C86 468 72 442 84 410 Z"
                        fill={rainClouds.includes(0) ? 'url(#cloud-rain-lit)' : 'url(#cloud-lit)'}
                      />
                      <path
                        d="M108 446 C172 436 292 436 376 446 C366 462 344 468 316 468 L128 468 C112 468 104 458 108 446 Z"
                        fill={rainClouds.includes(0) ? 'url(#cloud-rain-belly)' : 'url(#cloud-belly)'}
                      />
                    </g>

                    {/* 中右下低空云带（id=2：可与其他云团同时独立落雨） */}
                    <g filter="url(#sky-cloud-far)" opacity={rainClouds.includes(2) ? 0.92 : 0.72}>
                      <path
                        d="M540 546 C558 518 598 506 636 518 C664 494 714 492 748 514 C782 508 824 522 838 548 C864 554 874 574 862 590 C850 604 824 608 790 608 L572 608 C542 608 526 580 540 546 Z"
                        fill={rainClouds.includes(2) ? 'url(#cloud-rain-lit)' : 'url(#cloud-lit)'}
                      />
                      <path
                        d="M562 586 C632 576 746 576 844 586 C832 602 806 608 776 608 L584 608 C568 608 558 598 562 586 Z"
                        fill={rainClouds.includes(2) ? 'url(#cloud-rain-belly)' : 'url(#cloud-belly)'}
                      />
                    </g>

                    {/* 远景高位薄云带（极轻盈的水平晴空卷云） */}
                    <g filter="url(#sky-cloud-far)" opacity="0.58">
                      <ellipse cx="320" cy="186" rx="165" ry="28" fill="#FFFFFF" />
                      <ellipse cx="965" cy="442" rx="150" ry="26" fill="url(#cloud-lit)" />
                    </g>

                    {/* 穿过云层缝隙斜洒下来的柔润丁达尔晨光束：柔和停在天际线上方晴空，避免冲淡下方白模建筑的清晰锐度 */}
                    <defs>
                      <filter id="tyndall-blur" x="-20%" y="-20%" width="140%" height="140%">
                        <feGaussianBlur stdDeviation="20" />
                      </filter>
                      <linearGradient id="tyndall-beam-warm" x1="0" y1="0" x2="0.45" y2="1">
                        <stop offset="0%" stopColor="#FFFDF7" stopOpacity="0.66" />
                        <stop offset="52%" stopColor="#FFFFFF" stopOpacity="0.30" />
                        <stop offset="86%" stopColor="#FFFFFF" stopOpacity="0.06" />
                        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                      </linearGradient>
                      <linearGradient id="tyndall-beam-cool" x1="0" y1="0" x2="0.45" y2="1">
                        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.58" />
                        <stop offset="52%" stopColor="#F0F7FF" stopOpacity="0.24" />
                        <stop offset="86%" stopColor="#FFFFFF" stopOpacity="0.05" />
                        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <g filter="url(#tyndall-blur)" style={{ mixBlendMode: 'screen' }}>
                      {/* 仅雨云所在局部收暗光束，其他晴朗区域保持晨光洒下（「东边日出西边雨」） */}
                      <polygon
                        points="110,360 228,360 390,700 240,700"
                        fill="url(#tyndall-beam-warm)"
                        className="transition-opacity duration-700"
                        opacity={rainClouds.includes(0) ? 0.12 : 1}
                      />
                      <polygon
                        points="285,320 430,320 630,700 455,700"
                        fill="url(#tyndall-beam-warm)"
                        className="transition-opacity duration-700"
                        opacity={rainClouds.includes(2) ? 0.2 : 1}
                      />
                      <polygon
                        points="620,275 742,275 945,690 795,690"
                        fill="url(#tyndall-beam-cool)"
                        className="transition-opacity duration-700"
                        opacity={rainClouds.includes(1) || rainClouds.includes(2) ? 0.12 : 1}
                      />
                      <polygon
                        points="880,260 968,260 1140,660 1030,660"
                        fill="url(#tyndall-beam-cool)"
                        className="transition-opacity duration-700"
                        opacity={rainClouds.includes(1) ? 0.12 : 0.68}
                      />
                    </g>
                  </svg>

                  {/* 两缕极淡高空薄云慢漂，保留轻微空气流动感 */}
                  <div
                    className="sky-cloud-1 absolute left-0 top-[24%] h-14 w-[280px] rounded-full blur-[20px]"
                    style={{
                      background:
                        'radial-gradient(ellipse at center, rgba(255,255,255,0.72) 0%, rgba(219,234,254,0.28) 55%, transparent 100%)',
                    }}
                  />
                  <div
                    className="sky-cloud-2 absolute left-0 top-[52%] h-16 w-[320px] rounded-full blur-[24px]"
                    style={{
                      background:
                        'radial-gradient(ellipse at center, rgba(255,255,255,0.62) 0%, rgba(191,219,254,0.24) 58%, transparent 100%)',
                    }}
                  />

                  {/* 真实自适应航道：使用容器宽度 100%+280px 与 cqw 单位，任何宽屏/超宽屏都能从左边缘完整飞出右边缘，绝不中途消失 */}
                  {planePhase === 'flying' && (
                    <div
                      key={flightRun}
                      style={{ containerType: 'inline-size' }}
                      className="pointer-events-none absolute -left-[140px] top-[58%] h-[56px] w-[calc(100%+280px)] origin-left -rotate-[6deg]"
                    >
                      {/* 1. 静止天空尾迹层：通过 clip-path 与客机引擎位置严格同步向右展开，云纹本身留在空气原地不动 */}
                      <svg
                        viewBox="0 0 1440 56"
                        preserveAspectRatio="none"
                        className="sky-contrail absolute inset-0 h-full w-full overflow-visible"
                        fill="none"
                      >
                        <defs>
                          <filter id="contrail-wisp" x="-2%" y="-35%" width="104%" height="170%">
                            <feTurbulence type="fractalNoise" baseFrequency="0.012 0.14" numOctaves="3" seed="11" result="noise" />
                            <feDisplacementMap in="SourceGraphic" in2="noise" scale="5.5" xChannelSelector="R" yChannelSelector="G" result="wispy" />
                            <feGaussianBlur in="wispy" stdDeviation="1.2" />
                          </filter>
                        </defs>
                        <g filter="url(#contrail-wisp)">
                          {/* 静止在空气里的均匀双股凝结云带：由外层渐变遮罩从左到右先拉出、再按自然规律从老到新依次渐散 */}
                          <path d="M0 29.0 L1440 28.5 L1440 35.0 L0 36.5 Z" fill="#5C89BE" fillOpacity="0.34" />
                          <path d="M0 21.5 L1440 22.0 L1440 26.8 L0 27.5 Z" fill="#FFFFFF" fillOpacity="0.92" />
                          <path d="M0 29.2 L1440 28.8 L1440 33.2 L0 34.5 Z" fill="#FFFFFF" fillOpacity="0.86" />
                        </g>
                      </svg>

                      {/* 2. 沿同一条航道平滑飞行的珠光白 A350 客机（引擎刚好贴合尾迹拉出前沿） */}
                      <div className="sky-plane absolute left-0 top-[10px]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          ref={planeImgRef}
                          src="/sky-plane.png"
                          alt=""
                          width={260}
                          height={64}
                          className="relative h-auto w-[114px] flex-none select-none opacity-[0.96] contrast-[1.12] saturate-[1.04]"
                          style={{
                            filter: 'drop-shadow(0 7px 9px rgba(34, 68, 114, 0.38))',
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* 极远景两只滨海飞鸟剪影（自然交错扇翅 + 容器相对宽度全分辨率自适应） */}
                  {planePhase === 'flying' && (
                    <div
                      key={`birds-${flightRun}`}
                      style={{ containerType: 'inline-size' }}
                      className="pointer-events-none absolute inset-x-0 top-[68%] h-6"
                    >
                      <div className="sky-birds absolute left-0 top-0">
                        <svg viewBox="0 0 46 20" className="h-[16px] w-[38px] overflow-visible" fill="none">
                          <path
                            d="M3 11.5 Q7.6 6.8 11.2 10.4 Q14.8 6.8 19.4 11.5"
                            stroke="#486992"
                            strokeOpacity="0.54"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="bird-wing-1"
                          />
                          <path
                            d="M27 7.4 Q30.4 3.9 33.2 6.8 Q36 3.9 39.4 7.4"
                            stroke="#486992"
                            strokeOpacity="0.4"
                            strokeWidth="1.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="bird-wing-2"
                          />
                        </svg>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 点击客机后在前景原位绽放的清透蓝金礼花星屑 */}
            {ambient && sparkleBurst && (
              <div
                key={sparkleBurst.id}
                aria-hidden
                className="pointer-events-none absolute z-30"
                style={{ left: sparkleBurst.x, top: sparkleBurst.y }}
              >
                <span
                  className="plane-ring absolute left-0 top-0 h-14 w-14 rounded-full border border-[#93C5FD]/80"
                  style={{ boxShadow: '0 0 18px rgba(147,197,253,0.45)' }}
                />
                {PLANE_SPARKLES.map((p, idx) => (
                  <span
                    key={idx}
                    className="plane-sparkle absolute left-0 top-0 rounded-full"
                    style={
                      {
                        width: p.size,
                        height: p.size,
                        backgroundColor: p.color,
                        boxShadow: `0 0 8px ${p.color}`,
                        animationDelay: p.delay,
                        '--sx': p.sx,
                        '--sy': p.sy,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
            )}

            {/* 对话列和输入框用同一个结构：外层留边距，里层 840 宽居中，两边才能对齐；
                两种模式保持完全一致的底部留白，切换「光影 / 简洁」时页面元素零抖动 */}
            <div ref={chatRef} className="relative z-10 min-h-0 flex-1 overflow-y-auto px-4 [scrollbar-width:thin] md:px-6">
            <div
              className={`mx-auto w-full max-w-[840px] ${
                started ? 'space-y-5 pb-20 pt-6' : 'flex min-h-full flex-col pb-20 pt-6'
              }`}
            >
              {!started && (
                // my-auto：放得下时垂直居中，放不下时从顶部开始，不会把标题挤出去
                <div className="my-auto">
                  <div>
                    <h2 className="text-center text-[24px] font-semibold leading-[1.4] text-ink">想查哪笔交易？</h2>
                    <p className="mx-auto mt-2 max-w-[520px] text-center text-[14px] leading-[1.7] text-ink/70 [text-wrap:balance]">
                      真实调用 Claude 回答。遇到两个系统记录冲突，会准备一张工单草稿，但只有你点了「确认提交」，工单才会发给银行。
                    </p>
                  </div>
                  <p className="mt-9 text-[16px] font-semibold text-ink">从示例开始</p>
                  <div role="group" aria-label="示例问题" className="mt-3 grid gap-3 sm:grid-cols-2">
                    {SAMPLE_CARDS.map((c) => {
                      const Icon = c.icon;
                      const tone = SAMPLE_TONE[c.tone];
                      return (
                        <button
                          key={c.q}
                          type="button"
                          disabled={busy || outOfQuestions}
                          onClick={() => ask(c.q)}
                          className={`group relative flex flex-col overflow-hidden rounded-xl px-4 pb-3 pt-4 text-left transition-[transform,background-color,box-shadow] duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 enabled:hover:-translate-y-[1.5px] motion-reduce:transform-none disabled:cursor-not-allowed disabled:opacity-50 ${CARD_REST_SHADOW[styleMode]} ${tone.hoverShadow}`}
                        >
                          {/* 仅悬停显现的轻盈语义柔光 */}
                          <span
                            aria-hidden
                            className="pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-200 ease-apple group-hover:opacity-100"
                            style={{ backgroundImage: tone.hoverWash }}
                          />
                          <span className="relative text-[15px] font-medium leading-[1.5] text-ink">{c.q}</span>
                          <span className="relative mb-3 mt-1.5 line-clamp-2 text-[13px] leading-[1.7] text-ink/70">{c.desc}</span>
                          <span className="relative mt-auto flex items-center justify-between gap-3 border-t border-ink/[0.06] pt-2.5 text-[12px]">
                            <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium ${tone.tag}`}>
                              <span className={tone.icon}>
                                <Icon />
                              </span>
                              {c.tag}
                            </span>
                            <span className="truncate text-ink/65">会用到：{c.uses}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {turns.map((t, i) => (
                <div key={i} className="space-y-3">
                  <div className="conv-turn-enter">
                    <UserTurn avatar surface={styleMode}>
                      {t.question}
                    </UserTurn>
                  </div>
                  <BotTurn avatar surface={styleMode}>
                    {t.answer !== undefined && needsCard(t.cards) ? (
                      // 一轮回复 = 一张卡片：模型那一两句话是卡片的开头句，明细由程序画
                      <div className="conv-bot-reply">
                        <ResponseCard
                          answer={t.answer}
                          cards={t.cards}
                          lang={isChinese(t.question) ? 'zh' : 'en'}
                          surface={styleMode}
                          footer={
                            t.ticketId ? (
                              <ActionButtons
                                buttons={TICKET_COPY.pending.buttons}
                                mobile={narrow}
                                chosen={ticket?.id === t.ticketId ? steps[0]?.chosen : undefined}
                                // 这张工单已被新的替换，或下面已经有新卡：锁住
                                superseded={ticket?.id !== t.ticketId || steps.length > 1}
                                surface={styleMode}
                                onPress={(b) => b.do !== 'support' && act(b.do)}
                              />
                            ) : undefined
                          }
                        />
                      </div>
                    ) : t.answer !== undefined ? (
                      // 没有卡片：纯文字气泡，宽度不超过默认卡片的 420
                      <div className="conv-bot-reply" style={{ maxWidth: CARD_W.default }}>
                        <p className={ambient ? BOT_TEXT_AMBIENT : BOT_TEXT}>{t.answer.trim().replace(/\*\*/g, '')}</p>
                      </div>
                    ) : t.error ? (
                      <div className="conv-bot-reply" style={{ maxWidth: CARD_W.default }}>
                        <p className={`${ambient ? BOT_TEXT_AMBIENT : BOT_TEXT} text-[#B03A2B]`}>{t.error}</p>
                      </div>
                    ) : (
                      <ThinkingDots label="正在查" surface={styleMode} />
                    )}
                    {t.answer !== undefined && t.stats && (
                      // 照 AI Studio：回答下面一行，左边操作按钮，后面是时间和运行数据
                      <div className="flex max-w-full items-center gap-1.5">
                        <CopyButton text={t.answer.trim().replace(/\*\*/g, '')} />
                        <span aria-hidden className="h-3 w-px bg-ink/10" />
                        <p className="pl-1 text-[12px] tabular-nums leading-[1.6] text-ink/65">{statsText(t.stats, replay)}</p>
                      </div>
                    )}
                  </BotTurn>
                  {/* 确认之后的工单状态卡，一张张追加在这一轮下面 */}
                  {t.ticketId && ticket?.id === t.ticketId && (
                    <TicketThread
                      ticket={ticket}
                      steps={steps}
                      from={1}
                      waiting={submitting || ticket.status === 'submitting'}
                      mobile={narrow}
                      avatar
                      surface={styleMode}
                      onAction={act}
                      onSupport={() => setNote('演示里没有真实客服。真实产品会在这里打开客服入口，并带上工单编号。')}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

            {/* 输入区：和内容列同宽，z-20 保证示例浮层与天际线地标悬浮卡稳定浮于对话区之上 */}
            <div className="relative z-20 flex-none px-4 pb-4 pt-2 md:px-6">
              <div className="mx-auto w-full max-w-[840px] space-y-2">
                {note && (
                  <p role="status" className="text-[13px] leading-[1.5] text-ink/80">
                    {note}
                  </p>
                )}
                <Composer
                  value={input}
                  onChange={setInput}
                  onSend={(q) => void ask(q)}
                  busy={busy}
                  locked={outOfQuestions}
                  samples={SAMPLES}
                  quota={quota}
                  surface={styleMode}
                  started={started}
                  rainZones={activeRainZones}
                />
                <p className="text-center text-[12px] leading-[1.5] text-ink/60">
                  回答由 AI 生成，全部是模拟数据。请不要输入真实的卡号、密码或验证码。
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 后台面板：宽屏是右侧一栏，窄一些的屏幕是盖在上面的抽屉 */}
        {showTrace && (
          <button
            type="button"
            aria-label="关闭后台面板"
            onClick={() => setShowTrace(false)}
            className="fixed inset-0 z-30 bg-ink/20 xl:hidden"
          />
        )}
        <aside
          ref={panelRef}
          style={panel.style}
          id="trace-panel"
          aria-label="程序在做什么"
          className={`${
            showTrace === null ? 'hidden xl:flex' : showTrace ? 'flex' : 'hidden'
          } fixed inset-y-0 right-0 z-40 w-[min(380px,90vw)] flex-col border-l border-ink/[0.08] bg-white xl:relative xl:z-auto ${PANEL_W}`}
        >
          <ResizeHandle panel={panelRef} width={panel.width} setWidth={panel.setWidth} save={panel.save} />
          <div className="flex h-14 flex-none items-center justify-between pl-5 pr-3">
            <h2 className="text-[15px] font-medium">程序在做什么</h2>
            {/* 宽屏时页头的「后台面板」按钮就能开关，叉只在窄屏的抽屉里出现 */}
          <button type="button" onClick={() => setShowTrace(false)} aria-label="收起后台面板" className={`${BTN_GHOST} xl:hidden`}>
              <Icons.close />
            </button>
          </div>
          <div className="flex-none border-b border-ink/[0.06] px-5 pb-3">
            <TraceLegend />
          </div>
          <div ref={traceRef} className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
            <TraceTimeline groups={trace} />
          </div>
        </aside>
    </div>
  );
}
