import type { TraceEvent } from '@/lib/tickets';

export function TracePanel({ events }: { events: TraceEvent[] }) {
  return (
    <ol className="mt-2 space-y-2">
      {events.map((e, i) => (
        <li key={i} className="grid grid-cols-[56px_1fr] gap-2 text-[13px] leading-[1.6]">
          <span className="text-ink/65">{e.who}</span>
          <span className="min-w-0 break-words text-ink/80">
            {e.blocked && <strong className="font-medium text-[#B03A2B]">拦下：</strong>}
            {e.text}
          </span>
        </li>
      ))}
    </ol>
  );
}
