// 工单状态图：7 种状态和它们之间怎么走，当前状态高亮。
// 照 Stripe 文档的支付状态图 + AWS Step Functions 运行时高亮当前步骤的做法。
// 状态和走法都照 lib/tickets.ts：decide()、submitSupportTicket()、checkTicket()、giveUp()
import type { Status } from '@/lib/tickets';

const W = 84; // 节点宽
const H = 28; // 节点高

// 节点位置（左上角）。第一行：待批准、已拒绝；第二行：正在提交；第三行三种结果；第四行：转人工
const NODES: Record<Status, { x: number; y: number; label: string; tone?: 'good' | 'bad' }> = {
  pending: { x: 118, y: 6, label: '待批准' },
  rejected: { x: 236, y: 6, label: '已拒绝' },
  submitting: { x: 118, y: 80, label: '正在提交' },
  submitted: { x: 2, y: 154, label: '已提交', tone: 'good' },
  failed: { x: 118, y: 154, label: '错误', tone: 'bad' },
  unconfirmed: { x: 236, y: 154, label: '未确认' },
  needs_support: { x: 236, y: 228, label: '需要转人工', tone: 'bad' },
};

const CURRENT_FILL = { good: '#2c7a4d', bad: '#B03A2B', none: '#1D1D1F' };

// 箭头：路径 + 文字位置
const EDGES: { d: string; label: string; lx: number; ly: number; anchor?: 'start' | 'middle' | 'end' }[] = [
  { d: 'M152 34 V78', label: '用户确认', lx: 146, ly: 60, anchor: 'end' },
  { d: 'M202 15 H234', label: '不提交', lx: 218, ly: 10 },
  { d: 'M236 26 H204', label: '重新查看', lx: 220, ly: 44 },
  { d: 'M130 108 L46 152', label: '收到', lx: 80, ly: 126, anchor: 'end' },
  { d: 'M152 108 V152', label: '拒绝', lx: 146, ly: 134, anchor: 'end' },
  { d: 'M172 152 V110', label: '重新提交', lx: 178, ly: 134, anchor: 'start' },
  { d: 'M190 108 L270 152', label: '没回应', lx: 240, ly: 126, anchor: 'start' },
  { d: 'M300 154 V94 H204', label: '核实：没收到，重提一次', lx: 262, ly: 89 },
  { d: 'M250 182 V200 H44 V184', label: '核实：收到了', lx: 140, ly: 214 },
  { d: 'M278 182 V226', label: '查不到', lx: 284, ly: 208, anchor: 'start' },
];

export function TicketStateMap({ status }: { status?: Status }) {
  return (
    <svg viewBox="0 0 322 260" className="block h-auto w-full" role="img" aria-label={`工单状态图${status ? `，现在是「${NODES[status].label}」` : ''}`}>
      <defs>
        <marker id="tsm-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M1 1 7 4 1 7" fill="none" stroke="rgba(29,29,31,0.4)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
      </defs>
      {EDGES.map((e) => (
        <g key={e.d}>
          <path d={e.d} fill="none" stroke="rgba(29,29,31,0.28)" strokeWidth="1.2" markerEnd="url(#tsm-arrow)" />
          <text x={e.lx} y={e.ly} textAnchor={e.anchor ?? 'middle'} fontSize="10.5" fill="rgba(29,29,31,0.65)">
            {e.label}
          </text>
        </g>
      ))}
      {(Object.keys(NODES) as Status[]).map((k) => {
        const n = NODES[k];
        const on = k === status;
        const fill = on ? CURRENT_FILL[n.tone ?? 'none'] : '#fff';
        return (
          <g key={k}>
            <rect x={n.x} y={n.y} width={W} height={H} rx="7" fill={fill} stroke={on ? fill : 'rgba(29,29,31,0.18)'} strokeWidth="1" />
            <text
              x={n.x + W / 2}
              y={n.y + H / 2 + 4.5}
              textAnchor="middle"
              fontSize="12.5"
              fontWeight={on ? 600 : 400}
              fill={on ? '#fff' : 'rgba(29,29,31,0.85)'}
            >
              {n.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
