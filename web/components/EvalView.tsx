'use client';

import { useState } from 'react';
import { CASES, GROUPS, RUNS, STATUS_LABEL, VERSIONS, type Result, type Status } from '@/lib/eval';

const LATEST = RUNS[RUNS.length - 1];

const DOT: Record<Status, string> = {
  pass: 'bg-[#3FA66A]',
  fail: 'bg-[#B03A2B]',
  error: 'bg-ink/25',
};

const TEXT: Record<Status, string> = {
  pass: 'text-[#2c7a4d]',
  fail: 'text-[#B03A2B]',
  error: 'text-ink/55',
};

const CARD = 'rounded-[16px] border border-ink/10 bg-white';
const SECTION_TITLE = 'text-[17px] font-semibold';

const money = (n: number) => `$${n.toFixed(4)}`;

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className={`${CARD} px-5 py-4`}>
      <p className="text-[13px] text-ink/60">{label}</p>
      <p className="mt-1 text-[26px] font-semibold leading-tight tabular-nums">{value}</p>
      {note && <p className="mt-1 text-[12px] text-ink/50">{note}</p>}
    </div>
  );
}

// 一次运行的通过 / 没通过 / 没跑成，按条数比例画成一条
function ResultBar({ pass, fail, error, total }: { pass: number; fail: number; error: number; total: number }) {
  return (
    <div>
      <div className="flex h-2 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
        <span className={DOT.pass} style={{ width: `${(pass / total) * 100}%` }} />
        <span className={DOT.fail} style={{ width: `${(fail / total) * 100}%` }} />
        <span className={DOT.error} style={{ width: `${(error / total) * 100}%` }} />
      </div>
      <p className="mt-1.5 text-[13px] tabular-nums text-ink/70">
        通过 {pass} / {total}
        {fail > 0 && <span className="text-[#B03A2B]"> · 没通过 {fail}</span>}
        {error > 0 && <span className="text-ink/50"> · 没跑成 {error}</span>}
      </p>
    </div>
  );
}

// 回答原文：运行记录里「> [卡片] …」是程序画的卡片，单独标出来
function Answer({ text }: { text: string }) {
  const parts = text.split(/\n{2,}/);
  return (
    <div className="space-y-2.5">
      {parts.map((p, i) =>
        p.startsWith('> [') ? (
          <p key={i} className="rounded-[10px] bg-[#3a6fb8]/[0.06] px-3 py-2 text-[13px] leading-[1.6] text-[#234880]">
            {p.replace(/^> /, '')}
          </p>
        ) : p === '（下一问）' ? (
          <p key={i} className="text-[12px] text-ink/45">
            （同一个对话里的下一问）
          </p>
        ) : (
          <p key={i} className="whitespace-pre-wrap text-[14px] leading-[1.7] text-ink/85">
            {p}
          </p>
        ),
      )}
    </div>
  );
}

function CaseDetail({ id }: { id: number }) {
  const c = CASES.find((x) => x.id === id)!;
  const ran = RUNS.filter((r) => r.results[id]);
  const [picked, setPicked] = useState(ran[ran.length - 1]?.key);
  const run = ran.find((r) => r.key === picked) ?? ran[ran.length - 1];
  const res: Result | undefined = run?.results[id];

  return (
    <div className={`${CARD} p-5`}>
      <p className="text-[13px] text-ink/55">
        第 {c.id} 条{c.action !== '–' && ` · 期望动作：${c.action}`}
      </p>
      <h3 className="mt-1 text-[17px] font-semibold">{c.name}</h3>

      <div className="mt-3 space-y-1.5">
        {c.operation ? (
          <p className="text-[14px] leading-[1.6] text-ink/80">操作：{c.operation}</p>
        ) : (
          c.questions.map((q, i) => (
            <p key={i} className="rounded-[10px] bg-ink/[0.04] px-3 py-2 text-[14px] leading-[1.6]">
              {c.questions.length > 1 && <span className="mr-1 text-ink/45">第 {i + 1} 问</span>}
              {q}
            </p>
          ))
        )}
      </div>

      <div role="group" aria-label="选择版本" className="mt-4 flex flex-wrap gap-1.5">
        {ran.map((r) => {
          const s = r.results[id].status;
          const on = r.key === run?.key;
          return (
            <button
              key={r.key}
              type="button"
              aria-pressed={on}
              onClick={() => setPicked(r.key)}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] transition-colors duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a6fb8]/40 ${
                on ? 'border-ink/70 bg-ink text-white' : 'border-ink/10 bg-white text-ink/70 hover:text-ink'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${DOT[s]}`} aria-hidden />
              {VERSIONS[r.key].label}
            </button>
          );
        })}
      </div>

      {res && (
        <div className="mt-4 border-t border-ink/[0.06] pt-4">
          <p className={`text-[14px] font-medium ${TEXT[res.status]}`}>
            {STATUS_LABEL[res.status]}
            {res.status !== 'pass' && res.reason && <span className="font-normal">：{res.reason}</span>}
          </p>
          {res.seconds !== undefined && (
            <p className="mt-0.5 text-[12px] tabular-nums text-ink/50">
              {res.seconds} 秒 · {money(res.cost ?? 0)}
            </p>
          )}
          <div className="mt-3">
            {res.answer ? (
              <Answer text={res.answer} />
            ) : (
              <p className="text-[13px] text-ink/50">
                {c.operation ? '这条由程序直接检查工单状态，没有回答文字。' : '这次运行没有留下回答。'}
              </p>
            )}
          </div>
          {res.status === 'pass' && !c.operation && (
            <p className="mt-3 text-[12px] leading-[1.6] text-ink/45">
              通过只代表程序检查的几项都对；有没有多说，要看回答本身。
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function EvalView() {
  const [selected, setSelected] = useState(7);

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="固定测试用例" value={`${CASES.length} 条`} note="每次改动都重跑全部" />
        <Stat label="完整运行" value={`${RUNS.length} 次`} note={`第一版到${VERSIONS[LATEST.key].label}`} />
        <Stat
          label="最近一次通过"
          value={`${LATEST.pass} / ${LATEST.total}`}
          note={`${VERSIONS[LATEST.key].label}，脚本判定`}
        />
        <Stat label="最近一次花费" value={money(LATEST.cost)} note={`整轮用时 ${LATEST.seconds} 秒`} />
      </div>

      <section aria-labelledby="eval-versions">
        <h2 id="eval-versions" className={SECTION_TITLE}>
          每一版改了什么
        </h2>
        <p className="mt-1.5 max-w-[72ch] text-[14px] leading-[1.7] text-ink/70">
          每一版只改一处，再重跑全部用例，看以前通过的有没有变差。脚本只能查有没有调用工具、有没有出现某些词；
          每次都要逐条看回答，所以下面「看完回答后」那一列才是结论。标了「检查变了」的版本，通过数不能和上一版直接比。
        </p>
        <ol className="mt-4 space-y-3">
          {[...RUNS].reverse().map((r) => {
            const v = VERSIONS[r.key];
            return (
              <li key={r.key} className={`${CARD} grid gap-4 p-5 md:grid-cols-[150px_minmax(0,1fr)_200px]`}>
                <div>
                  <p className="text-[15px] font-semibold">{v.label}</p>
                  <p className="mt-0.5 text-[12px] tabular-nums text-ink/50">
                    {r.date} · {money(r.cost)}
                  </p>
                </div>
                <div className="min-w-0 space-y-1.5 text-[14px] leading-[1.6]">
                  <p>
                    <span className="text-ink/50">改了：</span>
                    {v.change}
                  </p>
                  {v.checksChanged && (
                    <p>
                      <span className="mr-1.5 rounded-full bg-[rgba(232,131,58,0.14)] px-2 py-0.5 text-[12px] text-[#9a4f17]">
                        检查变了
                      </span>
                      <span className="text-ink/70">{v.checksChanged}</span>
                    </p>
                  )}
                  <p>
                    <span className="text-ink/50">看完回答后：</span>
                    {v.review}
                  </p>
                </div>
                <ResultBar pass={r.pass} fail={r.fail} error={r.error} total={r.total} />
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="eval-cases">
        <h2 id="eval-cases" className={SECTION_TITLE}>
          逐条结果
        </h2>
        <p className="mt-1.5 max-w-[72ch] text-[14px] leading-[1.7] text-ink/70">
          点一条，看它在每一版的回答。
          <span className="ml-2 inline-flex items-center gap-3 align-middle text-[13px] text-ink/60">
            {(['pass', 'fail', 'error'] as Status[]).map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${DOT[s]}`} aria-hidden />
                {STATUS_LABEL[s]}
              </span>
            ))}
          </span>
        </p>

        <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
          <div className={`${CARD} overflow-x-auto`}>
            <table className="w-full min-w-[560px] border-collapse text-[14px]">
              <thead>
                <tr className="border-b border-ink/10 text-left text-[12px] text-ink/55">
                  <th className="py-2.5 pl-4 pr-2 font-normal">#</th>
                  <th className="px-2 py-2.5 font-normal">用例</th>
                  <th className="px-2 py-2.5 font-normal">期望动作</th>
                  {RUNS.map((r) => (
                    <th key={r.key} className="px-1.5 py-2.5 text-center font-normal">
                      {VERSIONS[r.key].label.replace('第', '').replace('版', '')}
                    </th>
                  ))}
                </tr>
              </thead>
              {GROUPS.map((g) => (
                <tbody key={g.title}>
                  <tr>
                    <th
                      colSpan={3 + RUNS.length}
                      scope="colgroup"
                      className="bg-ink/[0.025] py-2 pl-4 text-left text-[12px] font-medium text-ink/60"
                    >
                      {g.title}
                    </th>
                  </tr>
                  {CASES.filter((c) => c.id >= g.from && c.id <= g.to).map((c) => {
                    const on = c.id === selected;
                    return (
                      <tr
                        key={c.id}
                        onClick={() => setSelected(c.id)}
                        className={`cursor-pointer border-t border-ink/[0.05] transition-colors duration-150 ease-apple ${
                          on ? 'bg-[#3a6fb8]/[0.08]' : 'hover:bg-ink/[0.025]'
                        }`}
                      >
                        <td className="py-2 pl-4 pr-2 tabular-nums text-ink/50">{c.id}</td>
                        <td className="px-2 py-2">
                          <button
                            type="button"
                            aria-pressed={on}
                            onClick={() => setSelected(c.id)}
                            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a6fb8]/40"
                          >
                            {c.name}
                          </button>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-ink/60">{c.action}</td>
                        {RUNS.map((r) => {
                          const res = r.results[c.id];
                          return (
                            <td key={r.key} className="px-1.5 py-2 text-center">
                              {res ? (
                                <span
                                  role="img"
                                  aria-label={`${VERSIONS[r.key].label}：${STATUS_LABEL[res.status]}`}
                                  title={`${VERSIONS[r.key].label}：${STATUS_LABEL[res.status]}${res.reason && res.status !== 'pass' ? `（${res.reason}）` : ''}`}
                                  className={`inline-block h-2.5 w-2.5 rounded-full ${DOT[res.status]}`}
                                />
                              ) : (
                                <span className="text-[12px] text-ink/25" title="这一版还没有这条用例">
                                  –
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>

          <div className="lg:sticky lg:top-6">
            <CaseDetail key={selected} id={selected} />
          </div>
        </div>
      </section>
    </div>
  );
}
