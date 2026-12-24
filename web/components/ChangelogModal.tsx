'use client';

// 界面改版历史弹层：按时间倒序记录网页端从 V1 到 V4 的主要演进阶段。
import { useEffect, useRef } from 'react';
import { BTN_GHOST, Icons } from '@/components/Console';
import { Figure } from '@/components/Report';

type Shot = { src: string; alt: string; caption: string; width: number; height: number };

type Release = {
  version: string;
  date: string;
  commit?: string;
  current?: boolean;
  title: string;
  summary: string;
  highlights: string[];
  shots: Shot[];
};

const REPO_COMMIT = 'https://github.com/Kris0320/bank-agent/commit';

export const RELEASES: Release[] = [
  {
    version: 'V4.1',
    date: '2026-12-21',
    current: true,
    title: '天空之城光影交互与双模式调试台',
    summary: '调试台新增「城市光影 / 极简专注」双模式一键切换；在保持「极简专注」与场景演示干净克制的前提下，用深圳微缩天际线、地铁动效、晴雨天气与物理玻璃材质表达视觉细节。',
    highlights: [
      '「城市光影」模式下，输入框化为 3D 陶瓷悬浮「天空之城」，顶缘铺开按真实高度比例校准的深圳微缩地标群（平安金融中心、京基 100、华润春笋、地王大厦、大中华、市民中心），悬停地标弹出博物馆式微简介。',
      '内置地下双线地铁与胶囊换乘站动画、大中华楼顶微缩直升机跨城起降彩蛋、客机拉烟循环与点击烟花彩蛋、双鸟振翅与丁达尔阳光穿过云层的自然光感。',
      '支持同时点开 3 朵独立积雨云：雨幕严格落在云腹下方并被浮空岛接住，形成同色系平滑起伏积水与两侧瀑布溢流；晴天保持建筑清透锐利。',
      '统一全站 6 页顶栏基线（0px 抖动切换），概览页「项目背景」收入顶栏弹窗，场景演示提示条改为可关闭标准 Info Alert；回复卡片与工单信息区升级为玻璃卡片 + 凹陷信息槽与 5 列横向冲突表。',
    ],
    shots: [],
  },
  {
    version: 'V4',
    date: '2026-12-21',
    title: 'Bank Agent 控制台架构重构版',
    summary: '把单页长文档式演示重构为完整的 AI Agent 调试与评测控制台：浅灰底板白卡层级、吸顶子页签、连体指标页签、零跳动可收起侧栏与高保真状态机画布。',
    highlights: [
      '品牌升级为「Bank Agent 控制台」，全站统一浅灰画布（#F6F7F9）+ 纯白模块卡与 22 / 18 / 14 字号阶梯，4 张独立大数字 KPI 看板贯通全部报表页。',
      '四个报表页拆分为任务型三级子页签；测试评估「逐条用例」升级为 5 格连体指标页签 + 表头齐平的左表右详联动检视器。',
      '权限矩阵用图标胶囊解耦动作档位与红绿测试圆点；调试台与场景演示换用浅灰对话画布、70% 雾白示例卡与 React Flow 风格高保真工单状态图。',
      '新增零跳动可收起左侧纯图标栏，以及完整的 V1–V4 改版历史弹层与大图 Lightbox 预览。',
    ],
    shots: [
      {
        src: '/changelog/v4-overview.png',
        alt: 'V4 概览页：验收门禁与 4 卡大数字看板、已知问题结论与单列关键决定',
        caption: 'V4 项目概览（验收门禁 + 大数字 KPI + 子页签）',
        width: 1440,
        height: 900,
      },
      {
        src: '/changelog/v4-live.png',
        alt: 'V4 调试台：浅灰对话画布、6 张雾白示例卡、纯白悬浮输入框与右侧实时面板',
        caption: 'V4 调试台（浅灰画布 + 雾白示例卡 + 悬浮输入框）',
        width: 1440,
        height: 900,
      },
      {
        src: '/changelog/v4-scenarios.png',
        alt: 'V4 场景演示：浅灰画布白底工单卡与右侧高保真点阵工单状态图',
        caption: 'V4 场景演示（高保真圆角平滑状态机画布）',
        width: 1440,
        height: 900,
      },
      {
        src: '/changelog/v4-eval.png',
        alt: 'V4 测试评估：5 格连体指标页签与左表右详对齐检视器',
        caption: 'V4 逐条用例（5 格连体指标页签 + 左表右详）',
        width: 1440,
        height: 900,
      },
    ],
  },
  {
    version: 'V3',
    date: '2026-12-18',
    commit: '2badc18',
    title: '六页控制台上线版',
    summary: '参照 Google AI Studio 重构整站信息架构，从演示页升级为完整的六页评测与调试控制台。',
    highlights: [
      '去掉顶栏，改为左侧冷灰菜单 + 右侧整块白底工作区；拆出概览、调试台、场景演示、权限与护栏、测试评估、Dify 对比六页。',
      '后台面板支持分档宽度与左边缘拖拽调宽（跨页记住宽度）；场景演示加入工单状态机路径动画。',
      '全站手画图标统一替换为 Lucide，新增斜体 B 标志，收敛全站三级文字对比度规范。',
    ],
    shots: [
      {
        src: '/changelog/v3-overview-live.png',
        alt: 'V3 概览页：左侧菜单、两栏背景说明、四格统计条与问题列表',
        caption: 'V3 概览页（纯白长页 + 顶部两栏说明）',
        width: 1440,
        height: 900,
      },
      {
        src: '/changelog/v3-live.png',
        alt: 'V3 调试台：纯白画布上的 5 张示例卡、输入框与右侧后台面板',
        caption: 'V3 调试台（白底 5 张示例卡 + 右侧面板）',
        width: 1440,
        height: 900,
      },
      {
        src: '/changelog/v3-scenarios.png',
        alt: 'V3 场景演示：顶部五种故障页签、白底对话与右侧工单状态机',
        caption: 'V3 场景演示（白底对话 + 工单状态机）',
        width: 1440,
        height: 900,
      },
      {
        src: '/changelog/v3-guardrails.png',
        alt: 'V3 权限与护栏：顶部原则段落、合并四格统计与动作权限矩阵',
        caption: 'V3 权限与护栏（合并统计条 + 圆点档位）',
        width: 1440,
        height: 900,
      },
      {
        src: '/changelog/v3-eval.png',
        alt: 'V3 测试评估：四格统计条、版本变更记录表与花费耗时图',
        caption: 'V3 测试评估（单页垂直平铺）',
        width: 1440,
        height: 900,
      },
      {
        src: '/changelog/v3-dify.png',
        alt: 'V3 Dify 对比：顶部两栏说明、四格统计条与流程对比表',
        caption: 'V3 Dify 对比（未分子页签的长页版）',
        width: 1440,
        height: 900,
      },
    ],
  },
  {
    version: 'V2',
    date: '2026-12-17',
    commit: '4e9f594',
    title: '真实对话卡片版',
    summary: '接入 Claude Haiku 实时对话与服务端会话隔离，确立「一轮回复 = 一张卡片」的交互规范。',
    highlights: [
      '网页调试台与终端版共用同一份 Agent 核心（agent-core），每一步工具调用实时推送到右侧面板。',
      '交易明细、银行指引和安全提醒全部改由程序绘制成结构化卡片，指引原文不再交给模型转述。',
      '界面仍采用居中容器 + 顶部双页签（「和 agent 对话」/「银行系统出故障时」），尚未拆分多页导航。',
    ],
    shots: [
      {
        src: '/changelog/v2-chat.png',
        alt: 'V2 界面（和 agent 对话）：居中容器、顶部双页签、左侧对话与示例问题、底部输入框及右侧纯文字日志',
        caption: 'V2「和 agent 对话」全貌（2026-12-17）',
        width: 1024,
        height: 999,
      },
      {
        src: '/changelog/v2-scenarios.png',
        alt: 'V2 界面（银行系统出故障时）：顶部双页签切换至五种银行故障模拟、工单确认卡片与右侧步骤记录',
        caption: 'V2「银行系统出故障时」页签全貌',
        width: 1024,
        height: 999,
      },
    ],
  },
  {
    version: 'V1',
    date: '2026-12-14',
    commit: '7ca8a3c',
    title: '工单确认单页原型',
    summary: '最初的网页原型，只做银行系统冲突后的工单确认与故障处理，先验证最关键的人机边界。',
    highlights: [
      '聚焦 T4000 数据冲突场景，验证「模型只能起草、必须用户点确认按钮才提交」的交互与服务端校验。',
      '实现一次性确认码防绕过、防重复提交，内置 5 种银行故障模拟与「网页 / 手机」双端预览切换。',
      '右侧以纯文本列表呈现程序、Agent 与银行之间的交互记录。',
    ],
    shots: [
      {
        src: '/changelog/v1-ticket.png',
        alt: 'V1 界面全貌：工单确认页头、五种故障页签、网页手机切换、工单确认卡片、底部测试按钮与右侧步骤记录',
        caption: 'V1 工单确认单页原型全貌（2026-12-14）',
        width: 1024,
        height: 999,
      },
    ],
  },
];

export function ChangelogModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      // 如果大图预览弹层正打开，优先只关闭大图预览，不关改版历史弹层
      if (e.key === 'Escape' && !document.querySelector('[data-lightbox="true"]')) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="界面改版历史"
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center bg-ink/30 p-3 backdrop-blur-[1px] sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-[860px] flex-col overflow-hidden rounded-2xl border border-ink/10 bg-white shadow-[0_24px_64px_rgba(29,29,31,0.18)]"
      >
        <div className="flex flex-none items-start justify-between gap-4 border-b border-ink/[0.08] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold text-ink">界面改版历史</h2>
            <p className="mt-0.5 text-[13px] leading-[1.6] text-ink/65">
              记录网页端从工单原型到六页控制台的历次主要改版；点击截图可放大查看。
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭弹窗" className={`${BTN_GHOST} -mr-1.5 flex-none`}>
            <Icons.close />
          </button>
        </div>

        <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-6 [scrollbar-width:thin] sm:px-6">
            <ol className="relative space-y-10 before:absolute before:bottom-3 before:left-[9px] before:top-2 before:w-px before:bg-ink/10">
              {RELEASES.map((r) => (
                <li key={r.version} className="relative pl-7">
                  <span
                    aria-hidden
                    className="absolute left-[5px] top-[7px] h-[9px] w-[9px] rounded-full border-2 border-white bg-ink/75 ring-1 ring-ink/15"
                  />
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="rounded-md bg-ink px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                      {r.version}
                    </span>
                    <h3 className="text-[16px] font-semibold text-ink">{r.title}</h3>
                    <span className="text-[12.5px] tabular-nums text-ink/55">{r.date}</span>
                    {r.current && (
                      <span className="rounded bg-[#3FA66A]/[0.12] px-1.5 py-0.5 text-[11px] font-medium text-[#2c7a4d]">
                        当前版本
                      </span>
                    )}
                    {r.commit && (
                      <a
                        href={`${REPO_COMMIT}/${r.commit}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-[12px] text-ink/50 transition-colors hover:text-ink"
                      >
                        {r.commit} ↗
                      </a>
                    )}
                  </div>

                  <p className="mt-2 text-[14px] leading-[1.7] text-ink/80">{r.summary}</p>

                  <ul className="mt-2.5 space-y-1.5 text-[13.5px] leading-[1.65] text-ink/75">
                    {r.highlights.map((h) => (
                      <li key={h} className="flex gap-2">
                        <span aria-hidden className="mt-[9px] h-1 w-1 flex-none rounded-full bg-ink/35" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>

                  <div className={`mt-4 grid gap-4 ${r.shots.length > 1 ? 'sm:grid-cols-2' : ''}`}>
                    {r.shots.map((shot) => (
                      <Figure key={shot.src} {...shot} narrow={r.shots.length === 1} />
                    ))}
                  </div>
                </li>
              ))}
            </ol>
        </div>
      </div>
    </div>
  );
}
