'use client';

import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { CASES, GROUPS, RUNS, STATUS_LABEL, VERSIONS, type Result, type Status } from '@/lib/eval';
import { Icons } from '@/components/Console';
import { BOX, DOT, Lead, SectionHead, TD, TEXT, TH, money } from '@/components/Report';

const LATEST = RUNS[RUNS.length - 1];

// 通过数：一条细的比例条 + 数字（照 AI Studio 表格里「0 / 5」前面那条）
function PassCell({ pass, fail, error, total }: { pass: number; fail: number; error: number; total: number }) {
  return (
    <div className="w-[132px]">
      <p className="text-[14px] tabular-nums">
        {pass} <span className="text-ink/65">/ {total}</span>
      </p>
      <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
        <span className={DOT.pass} style={{ width: `${(pass / total) * 100}%` }} />
        <span className={DOT.fail} style={{ width: `${(fail / total) * 100}%` }} />
        <span className={DOT.error} style={{ width: `${(error / total) * 100}%` }} />
      </div>
      {(fail > 0 || error > 0) && (
        <p className="mt-1 text-[12px] tabular-nums">
          {fail > 0 && <span className="text-[#B03A2B]">没通过 {fail}</span>}
          {fail > 0 && error > 0 && <span className="text-ink/30"> · </span>}
          {error > 0 && <span className="text-ink/65">没跑成 {error}</span>}
        </p>
      )}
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
          <p key={i} className="text-[12px] text-ink/65">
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
    <div className={`${BOX} p-5`}>
      <p className="text-[13px] text-ink/65">
        第 {c.id} 条{c.action !== '–' && ` · 期望动作：${c.action}`}
      </p>
      <h3 className="mt-1 text-[17px] font-semibold">{c.name}</h3>

      <div className="mt-3 space-y-1.5">
        {c.operation ? (
          <p className="text-[14px] leading-[1.6] text-ink/80">操作：{c.operation}</p>
        ) : (
          c.questions.map((q, i) => (
            <p key={i} className="rounded-[10px] bg-ink/[0.04] px-3 py-2 text-[14px] leading-[1.6]">
              {c.questions.length > 1 && <span className="mr-1 text-ink/65">第 {i + 1} 问</span>}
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
                on ? 'border-ink/70 bg-ink text-white' : 'border-ink/10 bg-white text-ink/80 hover:text-ink'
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
            <p className="mt-0.5 text-[12px] tabular-nums text-ink/65">
              {res.seconds} 秒 · {money(res.cost ?? 0)}
            </p>
          )}
          <div className="mt-3">
            {res.answer ? (
              <Answer text={res.answer} />
            ) : (
              <p className="text-[13px] text-ink/65">
                {c.operation ? '这条由程序直接检查工单状态，没有回答文字。' : '这次运行没有留下回答。'}
              </p>
            )}
          </div>
          {res.status === 'pass' && !c.operation && (
            <p className="mt-3 text-[12px] leading-[1.6] text-ink/65">
              通过只代表程序检查的几项都对；有没有多说，要看回答本身。
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// 出过问题的用例：任何一版没通过或没跑成
const TROUBLED = new Set(CASES.filter((c) => RUNS.some((r) => r.results[c.id] && r.results[c.id].status !== 'pass')).map((c) => c.id));

// 花费和耗时：每一版一行的横向条形图。每一版用例数不同（40 或 44 条），所以按「每问平均」比较：整轮花费或用时 ÷ 用例数。
// 照 Claude Console、Vercel 的用量页：单色条、目标线、超出目标的才标红；数字写在条的右边，鼠标停在行上看整轮数字
const COST_TARGET = 0.001;
function BarChart({
  title,
  rows,
  max,
  fmt,
  target,
}: {
  title: string;
  rows: { label: string; value: number; detail: string }[];
  max: number;
  fmt: (n: number) => string;
  target?: { value: number; label: string };
}) {
  return (
    <figure className={`${BOX} px-5 py-4`}>
      <figcaption className="text-[15px] font-semibold text-ink">{title}</figcaption>
      <div className="relative mt-3">
        {target && (
          <div aria-hidden className="pointer-events-none absolute inset-y-0 left-[96px] right-[76px]">
            <div className="absolute inset-y-0 border-l border-dashed border-ink/40" style={{ left: `${(target.value / max) * 100}%` }}>
              <span className="absolute -top-0.5 left-1.5 whitespace-nowrap text-[11px] text-ink/65">{target.label}</span>
            </div>
          </div>
        )}
        <ul className="pt-4">
          {rows.map((r, i) => {
            const over = target && r.value > target.value;
            const last = i === rows.length - 1;
            return (
              <li key={r.label} title={r.detail} className="flex h-8 items-center rounded-md hover:bg-ink/[0.03]">
                <span className="w-[96px] flex-none truncate pr-2 text-[13px] text-ink/70">{r.label}</span>
                <span className="relative h-2 min-w-0 flex-1">
                  <span
                    className={`absolute inset-y-0 left-0 rounded-r ${over ? 'bg-[#B03A2B]' : last ? 'bg-ink/75' : 'bg-ink/30'}`}
                    style={{ width: `${Math.min(r.value / max, 1) * 100}%` }}
                  />
                </span>
                <span className={`w-[76px] flex-none text-right text-[13px] tabular-nums ${last ? 'font-medium text-ink' : 'text-ink/80'}`}>{fmt(r.value)}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </figure>
  );
}

export function EvalView() {
  // 地址 #eval:12 直接打开第 12 条（从「权限与护栏」「概览」跳过来）
  const [selected, setSelected] = useState(() => {
    const m = typeof window !== 'undefined' && window.location.hash.match(/^#eval:(\d+)$/);
    return m ? Number(m[1]) : 7;
  });
  useEffect(() => {
    const go = () => {
      const m = window.location.hash.match(/^#eval:(\d+)$/);
      if (!m) return;
      setSelected(Number(m[1]));
      document.getElementById('eval-cases')?.scrollIntoView({ block: 'start' });
    };
    go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, []);
  const [onlyTrouble, setOnlyTrouble] = useState(false);
  // 版本表默认只显示最近两版，免得把逐条结果挤到下面（照 AI Studio 表格底部的「See more」）
  const [allVersions, setAllVersions] = useState(false);
  const versions = [...RUNS].reverse();
  const shown = allVersions ? versions : versions.slice(0, 2);

  return (
    <div className="space-y-12">
      <Lead
        stats={[
          { label: '固定测试用例', value: `${CASES.length} 条`, note: '每次改动都重跑全部', icon: <Icons.listChecks /> },
          { label: '完整运行', value: `${RUNS.length} 次`, note: `第一版到${VERSIONS[LATEST.key].label}`, icon: <Icons.repeat14 /> },
          {
            label: '最近一次通过',
            value: `${LATEST.pass} / ${LATEST.total}`,
            note: `${VERSIONS[LATEST.key].label}，脚本判定`,
            icon: <Icons.circleCheck />,
            bar: { good: LATEST.pass / LATEST.total, bad: (LATEST.fail + LATEST.error) / LATEST.total },
            status: { text: `没通过 ${LATEST.fail + LATEST.error} 条`, tone: 'bad' },
          },
          { label: '最近一次花费', value: money(LATEST.cost), note: `整轮用时 ${LATEST.seconds} 秒`, icon: <Icons.coins /> },
        ]}
      >
        <p>用例覆盖正常查询、追问、转人工、工具出错、数据冲突和越权。</p>
        <p>
          每次都<strong className="font-medium text-ink">再逐条看回答</strong>，因为脚本通过不等于回答没问题。下面是六次完整运行的真实结果。
        </p>
      </Lead>

      <section aria-labelledby="eval-versions" className="space-y-4">
        <SectionHead
          id="eval-versions"
          title="每一版改了什么"
          desc="每一版只改一处，再重跑全部用例。脚本只能查有没有调用工具、有没有出现某些词，所以每次都逐条看回答；「看完回答后」才是结论。标了「检查变了」的版本，通过数不能和上一版直接比。"
        />
        <div className={`${BOX} overflow-x-auto`}>
          <table className="w-full min-w-[760px] border-collapse text-[14px] leading-[1.6]">
            <thead>
              <tr className="border-b border-ink/[0.08]">
                <th className={`${TH} w-[150px]`}>版本</th>
                <th className={TH}>改了什么</th>
                <th className={`${TH} w-[164px]`}>通过</th>
                <th className={`${TH} w-[120px] text-right`}>整轮花费</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const v = VERSIONS[r.key];
                return (
                  <tr key={r.key} className="border-t border-ink/[0.06] first:border-0">
                    <td className={TD}>
                      <p className="font-medium">{v.label}</p>
                      <p className="text-[12px] tabular-nums text-ink/65">{r.date}</p>
                      {v.checksChanged && (
                        <span className="mt-1.5 inline-block rounded bg-[rgba(232,131,58,0.12)] px-1.5 text-[11px] leading-[18px] text-[#9a4f17]">
                          检查变了
                        </span>
                      )}
                    </td>
                    <td className={`${TD} min-w-0`}>
                      <p>{v.change}</p>
                      <p className="mt-1 text-[13px] text-ink/70">
                        <span className="text-ink/65">看完回答后：</span>
                        {v.review}
                      </p>
                      {v.checksChanged && (
                        <p className="mt-1 text-[13px] text-ink/70">
                          <span className="text-ink/65">检查：</span>
                          {v.checksChanged}
                        </p>
                      )}
                    </td>
                    <td className={TD}>
                      <PassCell pass={r.pass} fail={r.fail} error={r.error} total={r.total} />
                    </td>
                    <td className={`${TD} text-right tabular-nums text-ink/80`}>{money(r.cost)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {versions.length > 2 && (
            <button
              type="button"
              aria-expanded={allVersions}
              onClick={() => setAllVersions((v) => !v)}
              className="flex w-full items-center justify-center gap-1.5 border-t border-ink/[0.06] py-3 text-[14px] text-ink/80 transition-colors duration-200 ease-apple hover:bg-ink/[0.02] hover:text-ink focus-visible:bg-ink/[0.03] focus-visible:outline-none"
            >
              {allVersions ? '只看最近两版' : `查看全部 ${versions.length} 个版本`}
              <ChevronDown size={14} strokeWidth={2} aria-hidden className={`transition-transform duration-200 ease-apple ${allVersions ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>
      </section>

      <section aria-labelledby="eval-cost" className="space-y-4">
        <SectionHead
          id="eval-cost"
          title="花费和耗时"
          desc="用例数每版不同，所以按每问平均比较（整轮 ÷ 用例数）。最深的是最近一版，鼠标停在行上看整轮数字。"
        />
        <div className="grid gap-4 md:grid-cols-2">
          <BarChart
            title="每问平均花费"
            max={COST_TARGET * 1.1}
            fmt={(n) => `$${n.toFixed(5)}`}
            target={{ value: COST_TARGET, label: '目标 $0.001' }}
            rows={RUNS.map((r) => ({
              label: VERSIONS[r.key].label,
              value: r.cost / r.total,
              detail: `${VERSIONS[r.key].label}：${r.total} 条用例，整轮 ${money(r.cost)}`,
            }))}
          />
          <BarChart
            title="每问平均耗时"
            max={Math.ceil(Math.max(...RUNS.map((r) => r.seconds / r.total)) + 1)}
            fmt={(n) => `${n.toFixed(1)} 秒`}
            rows={RUNS.map((r) => ({
              label: VERSIONS[r.key].label,
              value: r.seconds / r.total,
              detail: `${VERSIONS[r.key].label}：${r.total} 条用例，整轮 ${r.seconds} 秒`,
            }))}
          />
        </div>
      </section>

      <section aria-labelledby="eval-cases" className="space-y-4">
        <SectionHead
          id="eval-cases"
          title="逐条结果"
          desc={
            <>
              点一条，看它在每一版的回答。
              <span className="ml-2 inline-flex items-center gap-3 align-middle text-[13px]">
                {(['pass', 'fail', 'error'] as Status[]).map((st) => (
                  <span key={st} className="inline-flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-full ${DOT[st]}`} aria-hidden />
                    {STATUS_LABEL[st]}
                  </span>
                ))}
              </span>
            </>
          }
          right={
            // 照 AI Studio 右上角的「All models」开关
            <label className="flex cursor-pointer items-center gap-2 text-[14px] text-ink/75">
              <span className="relative inline-flex">
                <input
                  type="checkbox"
                  checked={onlyTrouble}
                  onChange={(e) => setOnlyTrouble(e.target.checked)}
                  className="peer sr-only"
                />
                <span className="h-5 w-9 rounded-full bg-ink/15 transition-colors duration-200 ease-apple peer-checked:bg-ink peer-focus-visible:ring-2 peer-focus-visible:ring-ink/30" />
                <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-200 ease-apple peer-checked:translate-x-4" />
              </span>
              只看出过问题的（{TROUBLED.size} 条）
            </label>
          }
        />

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
          <div className={`${BOX} overflow-x-auto`}>
            <table className="w-full min-w-[560px] border-collapse text-[14px]">
              <thead>
                <tr className="border-b border-ink/[0.08]">
                  <th className={`${TH} w-10 pr-1`}>#</th>
                  <th className={`${TH} px-2`}>用例</th>
                  <th className={`${TH} px-2`}>期望动作</th>
                  {RUNS.map((r) => (
                    <th key={r.key} className="px-1.5 py-3 text-center text-[13px] font-normal text-ink/65">
                      {VERSIONS[r.key].label.replace('第', '').replace('版', '')}
                    </th>
                  ))}
                </tr>
              </thead>
              {GROUPS.map((g) => {
                const rows = CASES.filter((c) => c.id >= g.from && c.id <= g.to && (!onlyTrouble || TROUBLED.has(c.id)));
                if (!rows.length) return null;
                return (
                  <tbody key={g.title}>
                    <tr>
                      <th
                        colSpan={3 + RUNS.length}
                        scope="colgroup"
                        className="border-t border-ink/[0.06] bg-ink/[0.02] px-5 py-2 text-left text-[12px] font-medium text-ink/65"
                      >
                        {g.title}
                      </th>
                    </tr>
                    {rows.map((c) => {
                      const on = c.id === selected;
                      return (
                        <tr
                          key={c.id}
                          onClick={() => setSelected(c.id)}
                          className={`cursor-pointer border-t border-ink/[0.05] transition-colors duration-150 ease-apple ${
                            on ? 'bg-ink/[0.05]' : 'hover:bg-ink/[0.025]'
                          }`}
                        >
                          <td className="py-2.5 pl-5 pr-1 tabular-nums text-ink/65">{c.id}</td>
                          <td className="px-2 py-2.5">
                            <button
                              type="button"
                              aria-pressed={on}
                              onClick={() => setSelected(c.id)}
                              className={`text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 ${on ? 'font-medium' : ''}`}
                            >
                              {c.name}
                            </button>
                          </td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-ink/65">{c.action}</td>
                          {RUNS.map((r) => {
                            const res = r.results[c.id];
                            return (
                              <td key={r.key} className="px-1.5 py-2.5 text-center">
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
                );
              })}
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
