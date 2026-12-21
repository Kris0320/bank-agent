'use client';

// 工单的状态卡一张张往下追加（AI 小招规则：Append, never replace）。
// 每次状态变化追加一张新卡；旧卡锁住，按过的按钮显示过去式。
// 两个页签共用：「和 agent 对话」里第一张（等确认）合进了冲突回答卡，从第二张开始画；
// 「银行系统出故障时」从第一张开始画。
import { useCallback, useEffect, useRef, useState } from 'react';
import { BotTurn, ThinkingDots, type SurfaceMode } from '@/components/Chat';
import { TicketCard } from '@/components/TicketCard';
import type { Action, Status, TicketView } from '@/lib/tickets';

export type Step = { status: Status; chosen?: Action };

export function useTicketSteps(ticket: TicketView | null) {
  const [steps, setSteps] = useState<Step[]>([]);
  const ticketId = useRef('');

  useEffect(() => {
    if (!ticket) {
      ticketId.current = '';
      setSteps([]);
      return;
    }
    // 换了一张工单：从头开始
    if (ticket.id !== ticketId.current) {
      ticketId.current = ticket.id;
      setSteps(ticket.status === 'submitting' ? [] : [{ status: ticket.status }]);
      return;
    }
    // 提交中不出卡片，只显示跳动的点
    if (ticket.status === 'submitting') return;
    setSteps((s) => {
      const last = s[s.length - 1];
      // 状态没变，最后一张也没按过按钮：不追加（比如核实了一次还是没结果）
      if (last && last.status === ticket.status && !last.chosen) return s;
      return [...s, { status: ticket.status }];
    });
  }, [ticket]);

  // 用户在最后一张卡上按了按钮：先锁住这张卡
  const choose = useCallback(
    (action: Action) =>
      setSteps((s) => s.map((step, i) => (i === s.length - 1 ? { ...step, chosen: action } : step))),
    [],
  );

  return { steps, choose };
}

export function TicketThread({
  ticket,
  steps,
  from = 0,
  to,
  waiting,
  mobile,
  avatar,
  surface = 'clean',
  onAction,
  onSupport,
}: {
  ticket: TicketView;
  steps: Step[];
  from?: number;
  to?: number; // 只画到第几张（不含）；中间要插别的对话时用
  waiting: boolean; // 正在等服务端（提交中、核实中）：最后显示跳动的点
  mobile: boolean;
  avatar: boolean;
  surface?: SurfaceMode;
  onAction: (action: Action) => void;
  onSupport: () => void;
}) {
  return (
    <>
      {steps.slice(from, to).map((step, i) => (
        // key 带上位置：新追加的卡才播放淡入，旧卡不动（规则：只动新内容）
        <div key={from + i} className="conv-bot-reply">
          <BotTurn avatar={avatar} surface={surface}>
            <TicketCard
              ticket={ticket}
              status={step.status}
              chosen={step.chosen}
              superseded={from + i < steps.length - 1 || waiting}
              mobile={mobile}
              surface={surface}
              onAction={onAction}
              onSupport={onSupport}
            />
          </BotTurn>
        </div>
      ))}
      {waiting && to === undefined && (
        <BotTurn avatar={avatar} surface={surface}>
          <ThinkingDots label="正在等银行回应" surface={surface} />
        </BotTurn>
      )}
    </>
  );
}
