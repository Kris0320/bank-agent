'use client';

import { useEffect, useRef, useState } from 'react';
import type { SurfaceMode } from '@/components/Chat';
import { Icons } from '@/components/Console';

type LandmarkId = 'diwang' | 'chunsun' | 'civic' | 'dazhonghua' | 'pingan' | 'kk100';

const LANDMARKS: {
  id: LandmarkId;
  name: string;
  meta: string;
  desc: string;
  // 在 920px 宽天际线坐标系里的感应区域与悬浮卡片锚点百分比
  leftPct: number;
  widthPct: number;
  topPct: number;
  heightPct: number;
  anchorPct: number;
  align: 'left' | 'center' | 'right';
}[] = [
  {
    id: 'diwang',
    name: '地王大厦（信兴广场）',
    meta: '384m · 1996',
    desc: '罗湖早期摩天地标，标志性双尖顶见证深圳速度。',
    leftPct: 12.6,
    widthPct: 3.6,
    topPct: 32,
    heightPct: 62,
    anchorPct: 14.4,
    align: 'left',
  },
  {
    id: 'chunsun',
    name: '华润大厦「春笋」',
    meta: '392m · 2018',
    desc: '深圳湾后海总部地标，流线型收尖如破土春笋。',
    leftPct: 21.0,
    widthPct: 3.8,
    topPct: 29,
    heightPct: 65,
    anchorPct: 22.8,
    align: 'center',
  },
  {
    id: 'civic',
    name: '深圳市民中心',
    meta: '85m · 大鹏展翅',
    desc: '福田中轴城市客厅，展翼屋顶毗邻深圳书城与音乐厅。',
    leftPct: 44.4,
    widthPct: 11.4,
    topPct: 63,
    heightPct: 33,
    anchorPct: 50.0,
    align: 'center',
  },
  {
    id: 'dazhonghua',
    name: '大中华国际交易广场',
    meta: '160m · 屋顶停机坪',
    desc: '福田中心宽体地标，悬停可放飞直升机跨城巡航至深圳湾与平安。',
    leftPct: 60.8,
    widthPct: 6.4,
    topPct: 38,
    heightPct: 56,
    anchorPct: 64.0,
    align: 'center',
  },
  {
    id: 'pingan',
    name: '平安金融中心',
    meta: '599m · 深圳第一高楼',
    desc: '福田金融核心地标，收分棱柱直指云端。',
    leftPct: 78.2,
    widthPct: 3.4,
    topPct: 2,
    heightPct: 90,
    anchorPct: 79.9,
    align: 'right',
  },
  {
    id: 'kk100',
    name: '京基 100（KK100）',
    meta: '442m · 2011',
    desc: '蔡屋围金融地标，修长通透的玻璃弧形穹顶。',
    leftPct: 82.4,
    widthPct: 3.0,
    topPct: 20,
    heightPct: 72,
    anchorPct: 83.7,
    align: 'right',
  },
];

// 深圳低空直升机跨建筑起降航点（大中华停机坪 → 深圳湾春笋旁楼顶 → 平安福田旁楼顶 → 返航大中华）
const HELI_STOPS: { landmark: LandmarkId; x: number; y: number; cruiseY: number }[] = [
  { landmark: 'dazhonghua', x: 595, y: 45.2, cruiseY: 16 },
  { landmark: 'chunsun', x: 226.5, y: 56.2, cruiseY: 13 },
  { landmark: 'pingan', x: 758.5, y: 52.8, cruiseY: 14 },
];

type HeliPose = { x: number; y: number; facing: 1 | -1; tilt: number; flying: boolean };

// 输入框：支持「光影版（3D 哑光陶瓷 + 深圳天空之城 + 地下微光地铁）」与「简洁版（克制白框）」双模式
export function Composer({
  value,
  onChange,
  onSend,
  busy,
  locked,
  samples,
  quota,
  surface = 'ambient',
  started = false,
  rainZones = [],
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
  surface?: SurfaceMode;
  // 已进入对话态时，天际线微退让透明度，保证阅读区绝对清爽
  started?: boolean;
  // 支持同时一朵或多朵云落雨：对应城市区各自升起局部烟雨薄雾，并汇集到岛面漫水与两侧飞瀑
  rainZones?: ('left' | 'center' | 'right')[];
}) {
  const hasRain = rainZones.length > 0;
  const primaryRain = rainZones[0] ?? null;
  const ref = useRef<HTMLTextAreaElement>(null);
  const [menu, setMenu] = useState(false);
  const [hoveredLandmark, setHoveredLandmark] = useState<LandmarkId | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const activeLandmark = !menu && hoveredLandmark ? LANDMARKS.find((l) => l.id === hoveredLandmark) ?? null : null;

  // 大中华微缩直升机跨城航线状态：单次触发后沿平滑弧线飞向下一座地标停机坪并稳稳降落，绝不原地死转
  const [heliStopIdx, setHeliStopIdx] = useState(0);
  const [heliPose, setHeliPose] = useState<HeliPose>({
    x: HELI_STOPS[0].x,
    y: HELI_STOPS[0].y,
    facing: 1,
    tilt: 0,
    flying: false,
  });
  const heliBusyRef = useRef(false);
  const heliRafRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (heliRafRef.current !== null) cancelAnimationFrame(heliRafRef.current);
    };
  }, []);

  function launchHeliHop(fromIdx: number) {
    if (heliBusyRef.current) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const nextIdx = (fromIdx + 1) % HELI_STOPS.length;
    const from = HELI_STOPS[fromIdx];
    const to = HELI_STOPS[nextIdx];
    const facing: 1 | -1 = to.x >= from.x ? 1 : -1;
    const midX = (from.x + to.x) / 2;
    const peakY = Math.min(from.y, to.y) - 34;
    const duration = Math.abs(to.x - from.x) > 300 ? 3600 : 2800;
    const start = performance.now();
    heliBusyRef.current = true;

    const tick = (now: number) => {
      const raw = Math.min(1, (now - start) / duration);
      // 平滑缓入缓出（起飞轻抬 → 巡航前倾滑行 → 缓降回正）
      const t = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;
      const inv = 1 - t;
      const x = inv * inv * from.x + 2 * inv * t * midX + t * t * to.x;
      const y = inv * inv * from.y + 2 * inv * t * peakY + t * t * to.y;
      // 前倾俯仰角：起飞与落地段接近 0°，中段巡航略微前倾 8°
      const tilt = Math.sin(raw * Math.PI) * 8;
      if (raw < 1) {
        setHeliPose({ x, y, facing, tilt, flying: true });
        heliRafRef.current = requestAnimationFrame(tick);
      } else {
        heliBusyRef.current = false;
        heliRafRef.current = null;
        setHeliStopIdx(nextIdx);
        setHeliPose({ x: to.x, y: to.y, facing, tilt: 0, flying: false });
      }
    };
    heliRafRef.current = requestAnimationFrame(tick);
  }

  function handleLandmarkEnter(id: LandmarkId) {
    setHoveredLandmark(id);
    // 鼠标移到直升机当前停靠的地标（默认大中华；飞到春笋或平安后移到对应地标也能再次起飞），放飞一趟跨城航线
    if (!heliBusyRef.current && HELI_STOPS[heliStopIdx].landmark === id) {
      launchHeliHop(heliStopIdx);
    }
  }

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

  // 简洁版：清爽克制的 B 端纯白输入框（零多余微粒、零立体厚倒角，适合高强度排障）
  if (surface === 'clean') {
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
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (canSend) onSend(value);
            }
          }}
          placeholder={locked ? '今天的提问次数用完了，明天再来' : '输入问题，例如：T1003 失败了怎么办？Shift + Enter 换行'}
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
                  className="popover-enter absolute bottom-[calc(100%+8px)] left-0 z-20 w-[min(340px,80vw)] rounded-xl bg-white p-1.5 shadow-[0_0_0_1px_rgba(29,29,31,0.08),0_8px_24px_rgba(29,29,31,0.12)]"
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
            <span className="hidden h-8 items-center gap-1.5 rounded-lg bg-ink/[0.05] px-2.5 text-[13px] text-ink/65 sm:flex">
              <Icons.lock />
              只能查询
            </span>
          </div>
          <div className="flex flex-none items-center gap-3">
            <span className="text-[12px] tabular-nums text-ink/65">{busy ? '正在调用工具…' : quota}</span>
            <button
              type="submit"
              disabled={!canSend}
              className={`flex h-8 items-center justify-center gap-1.5 rounded-lg px-3.5 text-[13px] font-medium transition-colors duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a6fb8]/40 ${
                busy
                  ? 'cursor-not-allowed bg-[#3a6fb8]/[0.10] text-[#234880]'
                  : 'bg-ink text-white hover:bg-ink/90 disabled:cursor-not-allowed disabled:bg-ink/[0.08] disabled:text-ink/35'
              }`}
            >
              {busy && <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#3a6fb8]" />}
              <span>{busy ? '思考中' : '发送'}</span>
            </button>
          </div>
        </div>
      </form>
    );
  }

  return (
    <div className="relative">
      {/* 天空之城 · 浮空岛底缘轻云衬托：极轻的柔雾云团托起 3D 陶瓷悬浮台基，强化「云端浮空堡垒」的轻盈悬浮感 */}
      <div
        aria-hidden
        className="island-cloud-l pointer-events-none absolute -bottom-2.5 -left-5 z-0 h-8 w-44 rounded-full blur-[12px]"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(255,255,255,0.88) 0%, rgba(235,245,255,0.42) 55%, transparent 100%)',
        }}
      />
      <div
        aria-hidden
        className="island-cloud-r pointer-events-none absolute -bottom-2 -right-4 z-0 h-7 w-40 rounded-full blur-[11px]"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(255,255,255,0.82) 0%, rgba(224,239,255,0.36) 58%, transparent 100%)',
        }}
      />

      {/* 天空之城 · 疏密有致的深圳微缩天际线（绝对定位浮于输入框顶缘，不占文档流高度，
          确保「光影 / 简洁」切换时上方页面元素与输入框 0px 抖动；悬停 5 座深圳地标浮现博物馆式微简介） */}
      <div
        className={`pointer-events-none absolute bottom-full inset-x-4 z-10 h-[64px] overflow-visible transition-opacity duration-500 ease-apple ${
          started ? 'opacity-65 hover:opacity-100' : 'opacity-100'
        }`}
      >
        <svg
          viewBox="0 0 920 76"
          preserveAspectRatio="xMidYMax meet"
          className="h-full w-full overflow-visible"
          style={{ filter: 'drop-shadow(0 1px 1.5px rgba(56, 92, 138, 0.16))' }}
          fill="none"
        >
          <defs>
            {/* 建筑白模主受光面（100% 实色明快陶瓷白，彻底告别灰蒙蒙） */}
            <linearGradient id="sz-lit" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="72%" stopColor="#F8FBFF" stopOpacity="1" />
              <stop offset="100%" stopColor="#EEF5FC" stopOpacity="1" />
            </linearGradient>
            {/* 建筑右侧清晰冷天蓝背光面（提高明暗对比度，立体体块干净锐利） */}
            <linearGradient id="sz-shade" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#94B9E2" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#77A1D2" stopOpacity="0.86" />
            </linearGradient>
            {/* 市民中心大鹏展翅屋顶受光渐层（清透立体） */}
            <linearGradient id="sz-civic-wing" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="52%" stopColor="#F2F7FE" stopOpacity="1" />
              <stop offset="100%" stopColor="#9BBEE6" stopOpacity="0.96" />
            </linearGradient>
            {/* 浮空城分层阶梯台座（贯通左右边缘） */}
            <linearGradient id="sz-terrace" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="2%" stopColor="#FFFFFF" stopOpacity="0.98" />
              <stop offset="50%" stopColor="#F8FBFF" stopOpacity="1" />
              <stop offset="98%" stopColor="#E4EEF9" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#E4EEF9" stopOpacity="0" />
            </linearGradient>
            {/* 建筑底脚落地微阴影 */}
            <linearGradient id="sz-ground-shadow" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#668FC0" stopOpacity="0" />
              <stop offset="4%" stopColor="#668FC0" stopOpacity="0.28" />
              <stop offset="52%" stopColor="#5882B6" stopOpacity="0.38" />
              <stop offset="96%" stopColor="#668FC0" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#668FC0" stopOpacity="0" />
            </linearGradient>
            {/* 远景清透淡蓝楼群（干净轻淡，不浑浊） */}
            <linearGradient id="sz-far" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#B8D4F2" stopOpacity="0.54" />
              <stop offset="100%" stopColor="#D4E6FA" stopOpacity="0.26" />
            </linearGradient>
            {/* 地标高光棱线 */}
            <linearGradient id="sz-rib" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.35" />
            </linearGradient>
          </defs>

          {/* ── 0. 晴天极轻台缘微光 ── */}
          <ellipse cx="460" cy="73.6" rx="140" ry="2.6" fill="#FFFFFF" fillOpacity="0.38" />

          {/* ── 1. 极疏远景淡雾轮廓（只衬托主地标，保留干净天空留白） ── */}
          <g fill="url(#sz-far)">
            <rect x="115" y="56" width="6.5" height="16" rx="0.6" />
            <rect x="215" y="55" width="7" height="17" rx="0.6" />
            <rect x="592" y="54" width="7" height="18" rx="0.6" />
            <rect x="712" y="47" width="8" height="25" rx="0.6" />
            <rect x="748" y="49" width="7.5" height="23" rx="0.6" />
            <rect x="792" y="56" width="7" height="16" rx="0.6" />
          </g>

          {/* ── 2. 最左边缘滨海起势组（向左外扩贴近台面左圆角） ── */}
          <g>
            <path d="M8 72 L13 69.5 H70 L74 72 Z" fill="url(#sz-lit)" />
            <rect x="14" y="64" width="10" height="5.5" rx="0.6" fill="url(#sz-lit)" />
            <rect x="20.5" y="64" width="3.5" height="5.5" fill="url(#sz-shade)" />
            <rect x="28" y="56" width="8" height="13.5" rx="0.6" fill="url(#sz-lit)" />
            <rect x="33.2" y="56" width="2.8" height="13.5" fill="url(#sz-shade)" />
            <path d="M40 69.5 V50 L48 48.2 V69.5 Z" fill="url(#sz-lit)" />
            <path d="M48 48.2 L51 49.6 V69.5 H48 Z" fill="url(#sz-shade)" />
            <rect x="55" y="60.5" width="9" height="9" rx="0.6" fill="url(#sz-lit)" />
            <rect x="61" y="60.5" width="3" height="9" fill="url(#sz-shade)" />
          </g>

          {/* ── 3. 左翼地标一：地王大厦完整双尖顶组团 ── */}
          <g>
            <path d="M96 72 L102 68.8 H157 L162 72 Z" fill="url(#sz-lit)" />
            <path d="M150 68.8 H157 L162 72 H152 Z" fill="url(#sz-shade)" />

            <rect x="102" y="57.5" width="8.5" height="11.3" rx="0.6" fill="url(#sz-lit)" />
            <rect x="107.5" y="57.5" width="3" height="11.3" fill="url(#sz-shade)" />

            {/* 地王大厦（信兴广场 384m 含双尖顶，屋顶 325m：真实排第 4，略低于春笋尖与京基 100） */}
            <g
              className="transition-[filter] duration-200"
              style={hoveredLandmark === 'diwang' ? { filter: 'drop-shadow(0 0 5px rgba(59,130,246,0.48))' } : undefined}
            >
              <rect x="118" y="64.2" width="16" height="4.6" rx="0.6" fill="url(#sz-lit)" />
              <rect x="129.5" y="64.2" width="4.5" height="4.6" fill="url(#sz-shade)" />
              <line x1="123.5" y1="27.5" x2="123.5" y2="35.5" stroke="#7EA4CE" strokeOpacity="0.85" strokeWidth="0.85" strokeLinecap="round" />
              <line x1="128.5" y1="27.5" x2="128.5" y2="35.5" stroke="#7EA4CE" strokeOpacity="0.78" strokeWidth="0.85" strokeLinecap="round" />
              <path d="M121.5 35.5 H130.5 V39 H132 V64.2 H120 V39 H121.5 Z" fill="url(#sz-lit)" />
              <path d="M127 35.5 H130.5 V39 H132 V64.2 H127 Z" fill="url(#sz-shade)" />
              <line x1="123" y1="37" x2="123" y2="63" stroke="url(#sz-rib)" strokeWidth="0.8" />
            </g>

            <rect x="140" y="59.5" width="9" height="9.3" rx="0.6" fill="url(#sz-lit)" />
            <rect x="146" y="59.5" width="3" height="9.3" fill="url(#sz-shade)" />
          </g>

          {/* ── 4. 左翼地标二：华润大厦「春笋」（392m：真实排第 3，清晰低于 442m 京基 100、高于 384m 地王） ── */}
          <g>
            <path d="M184 72 L191 68.8 H248 L254 72 Z" fill="url(#sz-lit)" />
            <path d="M241 68.8 H248 L254 72 H243 Z" fill="url(#sz-shade)" />

            <g
              className="transition-[filter] duration-200"
              style={hoveredLandmark === 'chunsun' ? { filter: 'drop-shadow(0 0 5px rgba(59,130,246,0.48))' } : undefined}
            >
              <path d="M193 68.8 L196 65.4 H214 L217 68.8 Z" fill="url(#sz-lit)" />
              <path d="M205 65.4 H214 L217 68.8 H205 Z" fill="url(#sz-shade)" />
              <path d="M198.5 68.8 C198.5 54 200.2 38 205 24.8 C209.8 38 211.5 54 211.5 68.8 Z" fill="url(#sz-lit)" />
              <path d="M205 24.8 C209.8 38 211.5 54 211.5 68.8 H205 Z" fill="url(#sz-shade)" />
              <path d="M202.8 66.5 C202.8 53 203.5 39 205 27.5" stroke="url(#sz-rib)" strokeWidth="0.85" strokeLinecap="round" />
            </g>

            <rect x="222" y="56.5" width="9" height="12.3" rx="0.6" fill="url(#sz-lit)" />
            <rect x="228" y="56.5" width="3" height="12.3" fill="url(#sz-shade)" />
            <rect x="236" y="61" width="8.5" height="7.8" rx="0.6" fill="url(#sz-lit)" />
            <rect x="241.5" y="61" width="3" height="7.8" fill="url(#sz-shade)" />
          </g>

          {/* ── 5. 中左过渡小低群（随后留出宽阔晴空，衬托居中市民中心） ── */}
          <g>
            <path d="M292 72 L297 69.5 H346 L350 72 Z" fill="url(#sz-lit)" />
            <rect x="299" y="60.5" width="9.5" height="9" rx="0.6" fill="url(#sz-lit)" />
            <rect x="305.5" y="60.5" width="3" height="9" fill="url(#sz-shade)" />
            <path d="M315 69.5 V56 L323 54.5 V69.5 Z" fill="url(#sz-lit)" />
            <path d="M323 54.5 L326 56 V69.5 H323 Z" fill="url(#sz-shade)" />
            <rect x="331" y="62" width="9.5" height="7.5" rx="0.6" fill="url(#sz-lit)" />
            <rect x="337.5" y="62" width="3" height="7.5" fill="url(#sz-shade)" />
          </g>

          {/* ── 6. 视觉中轴主角：放大版深圳市民中心（~85m 低矮宽阔水平地标）+ 深圳书城 / 音乐厅广场 ── */}
          <g
            className="transition-[filter] duration-200"
            style={hoveredLandmark === 'civic' ? { filter: 'drop-shadow(0 0 6px rgba(59,130,246,0.45))' } : undefined}
          >
            <path d="M406 72 L413 68.5 H517 L524 72 Z" fill="url(#sz-lit)" />
            <path d="M504 68.5 H517 L524 72 H507 Z" fill="url(#sz-shade)" />

            <rect x="414" y="60" width="14" height="8.5" rx="0.6" fill="url(#sz-lit)" />
            <rect x="424" y="60" width="4" height="8.5" fill="url(#sz-shade)" />
            <line x1="417.5" y1="61.5" x2="417.5" y2="68" stroke="#B6D1EE" strokeOpacity="0.55" strokeWidth="0.65" />
            <line x1="421" y1="61.5" x2="421" y2="68" stroke="#B6D1EE" strokeOpacity="0.55" strokeWidth="0.65" />

            <rect x="437" y="59" width="12.5" height="9.5" rx="0.6" fill="url(#sz-lit)" />
            <rect x="446" y="59" width="3.5" height="9.5" fill="url(#sz-shade)" />
            <rect x="449.5" y="61.5" width="21" height="7" fill="url(#sz-lit)" />
            <rect x="470.5" y="59" width="12.5" height="9.5" rx="0.6" fill="url(#sz-lit)" />
            <rect x="479" y="59" width="4" height="9.5" fill="url(#sz-shade)" />
            <path
              d="M429 54.8 C437.5 51.0 446.5 53.0 460 55.8 C473.5 53.0 483.5 50.0 492.5 53.8 L490.5 58.0 C482 55.4 473 57.6 460 59.6 C447 57.6 438.5 56.0 431 58.4 Z"
              fill="url(#sz-civic-wing)"
            />
            <path
              d="M429.5 54.8 C438 51.2 447 53.1 460 55.8 C473 53.1 483 50.2 492 53.8"
              stroke="#FFFFFF"
              strokeOpacity="0.96"
              strokeWidth="1"
              strokeLinecap="round"
            />
            <path
              d="M432 58.2 C439 56.2 447 57.8 460 59.6 C473 57.8 481.5 55.8 489.5 57.8"
              stroke="#8EB2DA"
              strokeOpacity="0.45"
              strokeWidth="0.7"
              strokeLinecap="round"
            />
            <line x1="454" y1="61.5" x2="454" y2="68.5" stroke="#9ABCE2" strokeOpacity="0.5" strokeWidth="0.7" />
            <line x1="458" y1="61.5" x2="458" y2="68.5" stroke="#9ABCE2" strokeOpacity="0.5" strokeWidth="0.7" />
            <line x1="462" y1="61.5" x2="462" y2="68.5" stroke="#9ABCE2" strokeOpacity="0.5" strokeWidth="0.7" />
            <line x1="466" y1="61.5" x2="466" y2="68.5" stroke="#9ABCE2" strokeOpacity="0.5" strokeWidth="0.7" />

            <rect x="492" y="63" width="21" height="5.5" rx="0.6" fill="url(#sz-lit)" />
            <rect x="507.5" y="63" width="5.5" height="5.5" fill="url(#sz-shade)" />
            <rect x="496" y="60.4" width="12.5" height="2.8" rx="0.5" fill="url(#sz-lit)" />
          </g>

          {/* ── 7. 大中华国际交易广场（~160m 宽体平顶地标 + 标志性楼顶停机坪 + 悬停微缩直升机起飞彩蛋！） ── */}
          <g
            className="transition-[filter] duration-200"
            style={hoveredLandmark === 'dazhonghua' ? { filter: 'drop-shadow(0 0 6px rgba(59,130,246,0.48))' } : undefined}
          >
            {/* 阶梯商业底座 */}
            <path d="M558 72 L564 69 H628 L634 72 Z" fill="url(#sz-lit)" />
            <path d="M618 69 H628 L634 72 H620 Z" fill="url(#sz-shade)" />
            {/* 宽阔双翼玻璃主体（略高于市民中心大屋顶，远低于超高摩天楼，符合真实 160m 比例） */}
            <rect x="566" y="48.5" width="22" height="20.5" rx="0.8" fill="url(#sz-lit)" />
            <rect x="583" y="48.5" width="5" height="20.5" fill="url(#sz-shade)" />
            {/* 中央下凹中庭与连廊 */}
            <rect x="588" y="51.5" width="14" height="17.5" fill="url(#sz-lit)" />
            <rect x="598" y="51.5" width="4" height="17.5" fill="url(#sz-shade)" />
            {/* 右翼体量 */}
            <rect x="602" y="48.5" width="22" height="20.5" rx="0.8" fill="url(#sz-lit)" />
            <rect x="617" y="48.5" width="7" height="20.5" fill="url(#sz-shade)" />
            {/* 标志性连体平顶冠层与横向玻璃幕墙线条 */}
            <rect x="565" y="46.8" width="60" height="2.2" rx="0.6" fill="#FFFFFF" fillOpacity="0.96" />
            <rect x="615" y="46.8" width="10" height="2.2" rx="0.4" fill="url(#sz-shade)" />
            <line x1="569" y1="53.5" x2="621" y2="53.5" stroke="#B4D0EE" strokeOpacity="0.45" strokeWidth="0.55" />
            <line x1="569" y1="58.5" x2="621" y2="58.5" stroke="#B4D0EE" strokeOpacity="0.45" strokeWidth="0.55" />
            <line x1="569" y1="63.5" x2="621" y2="63.5" stroke="#B4D0EE" strokeOpacity="0.45" strokeWidth="0.55" />

            {/* 楼顶停机坪微台（高出屋面 1px，带柔和冷蓝边缘） */}
            <rect x="587" y="45.6" width="16" height="1.4" rx="0.7" fill="#DCEBFB" />
          </g>

          {/* ── 8. 右侧黄金分割主峰：福田 CBD 阶梯堡垒 + 平安金融中心（599m 最高）+ 京基 100（442m 第二高） ── */}
          <g>
            <path d="M666 72 L676 68.2 H824 L834 72 Z" fill="url(#sz-lit)" />
            <path d="M812 68.2 H824 L834 72 H815 Z" fill="url(#sz-shade)" />
            <path d="M688 68.2 L696 64.8 H800 L808 68.2 Z" fill="url(#sz-lit)" />
            <path d="M790 64.8 H800 L808 68.2 H793 Z" fill="url(#sz-shade)" />

            <rect x="677" y="58.5" width="9" height="9.7" rx="0.6" fill="url(#sz-lit)" />
            <rect x="683" y="58.5" width="3" height="9.7" fill="url(#sz-shade)" />
            <path d="M694 64.8 V49 L702 47.2 V64.8 Z" fill="url(#sz-lit)" />
            <path d="M702 47.2 L705.5 48.6 V64.8 H702 Z" fill="url(#sz-shade)" />
            <rect x="710" y="51.5" width="8.5" height="13.3" rx="0.6" fill="url(#sz-lit)" />
            <rect x="715.5" y="51.5" width="3" height="13.3" fill="url(#sz-shade)" />
            <line x1="718.5" y1="58" x2="730" y2="58" stroke="#99BBE0" strokeOpacity="0.55" strokeWidth="1" />

            {/* 平安金融中心（599m · 深圳第一高楼，独一档高度） */}
            <g
              className="transition-[filter] duration-200"
              style={hoveredLandmark === 'pingan' ? { filter: 'drop-shadow(0 0 6px rgba(59,130,246,0.5))' } : undefined}
            >
              <path d="M728 64.8 L731 59.2 H749 L752 64.8 Z" fill="url(#sz-lit)" />
              <path d="M740 59.2 H749 L752 64.8 H740 Z" fill="url(#sz-shade)" />
              <line x1="740" y1="2.0" x2="740" y2="10.0" stroke="#7BA2CC" strokeOpacity="0.88" strokeWidth="0.95" strokeLinecap="round" />
              <path d="M732.5 64.8 L735.5 13.5 L738.5 9.5 H740 V64.8 Z" fill="url(#sz-lit)" />
              <path d="M740 9.5 H741.5 L744.5 13.5 L747.5 64.8 H740 Z" fill="url(#sz-shade)" />
              <line x1="737.5" y1="12" x2="735.5" y2="62.5" stroke="url(#sz-rib)" strokeWidth="0.85" />
              <line x1="740" y1="10" x2="740" y2="63.5" stroke="#FFFFFF" strokeOpacity="0.78" strokeWidth="0.7" />
              <circle cx="740" cy="2.3" r="1.35" fill="#FFFFFF" className="skyline-glint" />
            </g>

            <rect x="755" y="53" width="7.5" height="11.8" rx="0.6" fill="url(#sz-lit)" />
            <rect x="760" y="53" width="2.5" height="11.8" fill="url(#sz-shade)" />

            {/* 京基 100（442m · 深圳第二高楼，清晰低于平安、明显高于春笋与地王） */}
            <g
              className="transition-[filter] duration-200"
              style={hoveredLandmark === 'kk100' ? { filter: 'drop-shadow(0 0 5px rgba(59,130,246,0.48))' } : undefined}
            >
              <rect x="768" y="60.8" width="15" height="4" rx="0.5" fill="url(#sz-lit)" />
              <rect x="778.5" y="60.8" width="4.5" height="4" fill="url(#sz-shade)" />
              <path d="M770.2 64.8 V24 C770.2 19.2 773.3 17.5 775.5 17.5 C777.7 17.5 780.8 19.2 780.8 24 V64.8 Z" fill="url(#sz-lit)" />
              <path d="M775.5 17.5 C777.7 17.5 780.8 19.2 780.8 24 V64.8 H775.5 Z" fill="url(#sz-shade)" />
              <line x1="773.2" y1="20" x2="773.2" y2="62.5" stroke="url(#sz-rib)" strokeWidth="0.8" />
            </g>

            <path d="M790 64.8 V50.5 L798 49 V64.8 Z" fill="url(#sz-lit)" />
            <path d="M798 49 L801 50.5 V64.8 H798 Z" fill="url(#sz-shade)" />
            <rect x="808" y="59" width="10" height="9.2" rx="0.6" fill="url(#sz-lit)" />
            <rect x="814.5" y="59" width="3.5" height="9.2" fill="url(#sz-shade)" />
          </g>

          {/* ── 9. 最右边缘滨海散落尾韵（向右外扩贴近台面右圆角） ── */}
          <g>
            <path d="M858 72 L862 69.8 H908 L912 72 Z" fill="url(#sz-lit)" />
            <rect x="864" y="58.5" width="9" height="11.3" rx="0.6" fill="url(#sz-lit)" />
            <rect x="870" y="58.5" width="3" height="11.3" fill="url(#sz-shade)" />
            <rect x="879" y="62.5" width="9.5" height="7.3" rx="0.6" fill="url(#sz-lit)" />
            <rect x="885.5" y="62.5" width="3" height="7.3" fill="url(#sz-shade)" />
            <rect x="894" y="65.5" width="10" height="4.3" rx="0.5" fill="url(#sz-lit)" />
          </g>

          {/* ── 10. 贯通左右边缘的浮空城地平基座 + 底脚微接触阴影 ── */}
          <rect x="4" y="71.5" width="912" height="2.6" rx="1.3" fill="url(#sz-terrace)" />
          <rect x="12" y="73.8" width="896" height="1.6" rx="0.8" fill="url(#sz-ground-shadow)" />

          {/* ── 10b. 局部雨云正下方的克制烟雨薄雾（放在积水层之下，不把地面水色冲灰洗淡） ── */}
          <defs>
            <filter id="city-rain-mist" x="-25%" y="-40%" width="150%" height="180%">
              <feGaussianBlur stdDeviation="5.5" />
            </filter>
          </defs>
          <g
            filter="url(#city-rain-mist)"
            className={`transition-opacity duration-700 ease-apple ${hasRain ? 'opacity-100' : 'opacity-0'}`}
          >
            {rainZones.includes('left') && (
              <>
                <ellipse cx="165" cy="60" rx="92" ry="14" fill="#C4D6EA" fillOpacity="0.38" />
                <ellipse cx="155" cy="68" rx="82" ry="9" fill="#DCE7F3" fillOpacity="0.44" />
              </>
            )}
            {rainZones.includes('center') && (
              <>
                <ellipse cx="535" cy="60" rx="98" ry="14" fill="#C2D5E8" fillOpacity="0.38" />
                <ellipse cx="530" cy="68" rx="88" ry="9" fill="#DCE7F3" fillOpacity="0.44" />
              </>
            )}
            {rainZones.includes('right') && (
              <>
                <ellipse cx="748" cy="58" rx="102" ry="16" fill="#C2D5E8" fillOpacity="0.38" />
                <ellipse cx="745" cy="67" rx="92" ry="9" fill="#DCE7F3" fillOpacity="0.44" />
              </>
            )}
          </g>

          {/* ── 10a. 雨水落在天空之城平顶汇集：严格裁切在左右 22px 圆角切点之内（x: 10..910），绝不悬空探出圆角缺口；
              水面在落雨建筑群脚下自然起伏波动，向两侧平缓收薄并无缝衔接外缘溢流 ── */}
          <defs>
            <clipPath id="island-flat-top">
              <rect x="10" y="60" width="900" height="16" />
            </clipPath>
            <linearGradient id="island-puddle" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7CB4FA" stopOpacity="1" />
              <stop offset="35%" stopColor="#60A5FA" stopOpacity="1" />
              <stop offset="100%" stopColor="#60A5FA" stopOpacity="1" />
            </linearGradient>
            <linearGradient id="island-puddle-sheen" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.08" />
              <stop offset="22%" stopColor="#FFFFFF" stopOpacity="0.4" />
              <stop offset="52%" stopColor="#E0F2FE" stopOpacity="0.32" />
              <stop offset="82%" stopColor="#FFFFFF" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.08" />
            </linearGradient>
          </defs>
          {hasRain && (
            <g clipPath="url(#island-flat-top)">
              {/* 真实浅水双层起伏波面：落雨建筑脚下微涨（约 5~7px 柔和起伏），向两端圆角切点自然收薄过渡 */}
              <g
                className="water-spread"
                style={{
                  transformBox: 'fill-box',
                  transformOrigin:
                    primaryRain === 'left' ? '18% 100%' : primaryRain === 'center' ? '58% 100%' : '82% 100%',
                }}
              >
                {/* 后层轻缓起伏水波 */}
                <path
                  className="water-wave-b"
                  d={
                    rainZones.length >= 2
                      ? 'M-20 73.0 Q38 70.6 108 67.6 T245 69.8 T395 66.8 T545 69.6 T695 67.2 T828 70.0 Q880 71.2 940 73.0 V76 H-20 Z'
                      : 'M-20 73.4 Q42 71.4 118 68.8 T260 70.8 T410 68.2 T560 70.4 T710 68.6 T835 71.0 Q882 71.8 940 73.4 V76 H-20 Z'
                  }
                  fill="#60A5FA"
                  fillOpacity="0.82"
                />
                {/* 前层错峰动态涌波 */}
                <path
                  className="water-wave-a"
                  d={
                    rainZones.length >= 2
                      ? 'M-20 73.2 Q50 71.0 135 68.0 T290 70.4 T460 67.4 T630 70.2 T785 67.8 Q860 70.2 940 73.2 V76 H-20 Z'
                      : 'M-20 73.6 Q55 71.6 145 69.2 T305 71.2 T475 68.6 T640 70.8 T795 69.0 Q865 71.0 940 73.6 V76 H-20 Z'
                  }
                  fill="url(#island-puddle)"
                />
                {/* 随前波同步轻晃的柔亮水光波峰线 */}
                <path
                  className="water-wave-a"
                  d={
                    rainZones.length >= 2
                      ? 'M-14 73.0 Q50 70.9 135 68.1 T290 70.3 T460 67.5 T630 70.1 T785 67.9 Q860 70.2 934 73.0'
                      : 'M-14 73.4 Q55 71.5 145 69.3 T305 71.1 T475 68.7 T640 70.7 T795 69.1 Q865 70.9 934 73.4'
                  }
                  stroke="url(#island-puddle-sheen)"
                  strokeWidth="1.05"
                  strokeLinecap="round"
                />
              </g>
              {/* 每个正在落雨的区域水面各自荡开极细涟漪微圈 */}
              {rainZones.flatMap((z) =>
                (z === 'left' ? [118, 178, 232] : z === 'center' ? [470, 535, 598] : [698, 756, 812]).map((cx, i) => (
                  <ellipse
                    key={`${z}-${cx}`}
                    cx={cx}
                    cy={rainZones.length >= 2 ? 70.4 : 71.2}
                    rx="7.5"
                    ry="1.35"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeOpacity="0.88"
                    strokeWidth="0.9"
                    className={i === 0 ? 'water-ripple-1' : i === 1 ? 'water-ripple-2' : 'water-ripple-3'}
                  />
                )),
              )}
            </g>
          )}

          {/* ── 11. 极简几何微缩直升机（清晰冷蓝剪影 + 白亮前窗，约 19px 宽，一眼可辨，触发后沿弧线跨城起降） ── */}
          <g transform={`translate(${heliPose.x.toFixed(2)}, ${heliPose.y.toFixed(2)}) scale(${heliPose.facing}, 1) rotate(${heliPose.tilt.toFixed(2)})`}>
            {/* 极简起落架滑橇 */}
            <line x1="-4.2" y1="0" x2="4.4" y2="0" stroke="#476D9C" strokeWidth="1.05" strokeLinecap="round" />
            <line x1="-2.0" y1="-1.8" x2="-2.0" y2="0" stroke="#476D9C" strokeWidth="0.95" />
            <line x1="2.2" y1="-1.8" x2="2.2" y2="0" stroke="#476D9C" strokeWidth="0.95" />
            {/* 简洁水滴流线机身（实色冷天蓝，在浅蓝晴空与白模建筑上清晰可辨） */}
            <path
              d="M-5.4 -3.6 C-5.4 -5.8 -3.0 -6.8 0.4 -6.8 C3.6 -6.8 6.0 -5.4 6.2 -3.4 C6.0 -2.0 3.4 -1.6 -0.6 -1.6 C-3.6 -1.6 -5.4 -2.2 -5.4 -3.6 Z"
              fill="#4D74A4"
            />
            {/* 前舱清透弧形舷窗 */}
            <path d="M0.8 -6.1 C3.2 -6.1 5.0 -5.1 5.3 -3.7 H0.8 Z" fill="#E8F3FF" />
            {/* 极简尾梁与斜垂尾 */}
            <path d="M-5.0 -4.2 L-11.2 -4.8 L-12.2 -7.0 L-10.4 -7.0 L-9.4 -5.1 L-4.8 -3.3 Z" fill="#4D74A4" />
            {/* 顶部主旋翼轴与宽旋翼（起飞时高速微闪，着陆静止） */}
            <line x1="-0.2" y1="-8.8" x2="-0.2" y2="-6.6" stroke="#3D6291" strokeWidth="1.05" />
            <line
              x1="-9.0"
              y1="-8.8"
              x2="8.6"
              y2="-8.8"
              stroke="#3B6090"
              strokeWidth="1.2"
              strokeLinecap="round"
              className={heliPose.flying ? 'heli-rotor' : undefined}
            />
          </g>

          {/* 极稀疏的 4 颗晨光浮尘微粒，在天空之城上空轻柔漂浮 */}
          <g className="composer-mote-1">
            <circle cx="276" cy="34" r="1.5" fill="#FFFFFF" fillOpacity="0.92" />
          </g>
          <g className="composer-mote-2">
            <circle cx="536" cy="26" r="1.3" fill="#93C5FD" fillOpacity="0.78" />
          </g>
          <g className="composer-mote-5">
            <circle cx="648" cy="30" r="1.4" fill="#FFFFFF" fillOpacity="0.88" />
          </g>
          <g className="composer-mote-6">
            <circle cx="842" cy="34" r="1.2" fill="#7DD3FC" fillOpacity="0.68" />
          </g>
        </svg>

        {/* 6 座深圳地标隐形悬停热区（仅桌面端有效，且菜单展开时自动让位，绝不阻挡打字与滚动） */}
        {!menu && (
          <div className="hidden sm:block">
            {LANDMARKS.map((lm) => (
              <button
                key={lm.id}
                type="button"
                aria-label={`${lm.name}：${lm.desc}`}
                onMouseEnter={() => handleLandmarkEnter(lm.id)}
                onMouseLeave={() => setHoveredLandmark((cur) => (cur === lm.id ? null : cur))}
                onClick={() => {
                  if (lm.id === 'dazhonghua' || HELI_STOPS[heliStopIdx].landmark === lm.id) {
                    launchHeliHop(heliStopIdx);
                  }
                }}
                onFocus={() => setHoveredLandmark(lm.id)}
                onBlur={() => setHoveredLandmark((cur) => (cur === lm.id ? null : cur))}
                className="pointer-events-auto absolute cursor-default rounded-sm bg-transparent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#3B82F6]/45"
                style={{
                  left: `${lm.leftPct}%`,
                  width: `${lm.widthPct}%`,
                  top: `${lm.topPct}%`,
                  height: `${lm.heightPct}%`,
                }}
              />
            ))}
          </div>
        )}

        {/* 悬停地标时浮现的毛玻璃微缩铭牌（按各建筑实际屋顶高度贴近定位，外层定位、内层动效） */}
        {activeLandmark && (
          <div
            role="tooltip"
            className="pointer-events-none absolute z-30"
            style={{
              bottom: `calc(${100 - activeLandmark.topPct}% + 10px)`,
              ...(activeLandmark.align === 'left'
                ? { left: `${Math.max(0, activeLandmark.anchorPct - 6)}%` }
                : activeLandmark.align === 'right'
                  ? { right: `${Math.max(0, 100 - activeLandmark.anchorPct - 6)}%` }
                  : { left: `${activeLandmark.anchorPct}%`, transform: 'translateX(-50%)' }),
            }}
          >
            <div className="popover-enter w-max max-w-[256px] rounded-xl border-l border-t border-l-white/95 border-t-white/95 border-r border-b border-r-white/50 border-b-white/45 bg-white/[0.82] px-3 py-2 backdrop-blur-2xl backdrop-saturate-[160%] shadow-[2px_10px_28px_rgba(15,23,42,0.11),inset_1px_1px_1px_rgba(255,255,255,0.95)]">
              <div className="flex items-baseline justify-between gap-3 whitespace-nowrap">
                <span className="text-[12.5px] font-semibold leading-[1.35] text-ink">{activeLandmark.name}</span>
                <span className="flex-none text-[11px] font-medium tabular-nums text-[#3a6fb8]">{activeLandmark.meta}</span>
              </div>
              <p className="mt-1 text-[11.5px] leading-[1.5] text-ink/70">{activeLandmark.desc}</p>
            </div>
          </div>
        )}
      </div>

      {/* 积水漫到左右 22px 陶瓷外圆角后，沿外壁漫流而下：真实瀑布式溢流（边缘参差抖动、水痕冲刷、向外飞溅、尾端雾化） */}
      <WaterSpill side="l" active={hasRain} />
      <WaterSpill side="r" active={hasRain} />

      {/* 一体成型 3D 哑光陶瓷轻拟态凸起操作台（天空之城悬浮主岛）：
          三层真实右下投影（极近暗接触影 + 中距成型投影 + 远距柔和漫影），
          激活聚焦（focus-within）时物理轻抬 1.5px + 亮起清晰天蓝硬件背光与细光边 */}
      <form
        className={`group relative z-20 rounded-[22px] transition-[transform,box-shadow] duration-250 ease-apple ${
          busy
            ? 'composer-busy-shell'
            : 'shadow-[-4px_-4px_10px_rgba(255,255,255,0.86),2px_3px_4px_rgba(15,23,42,0.16),5px_9px_14px_rgba(15,23,42,0.13),12px_20px_34px_rgba(30,41,59,0.11)] focus-within:-translate-y-[1.5px] focus-within:shadow-[-4px_-4px_12px_rgba(255,255,255,0.95),0_0_0_1.5px_rgba(59,130,246,0.42),2px_4px_6px_rgba(15,23,42,0.15),6px_12px_20px_rgba(15,23,42,0.12),0_10px_30px_rgba(59,130,246,0.24)] motion-reduce:transform-none'
        }`}
        onSubmit={(e) => {
          e.preventDefault();
          if (canSend) onSend(value);
        }}
      >
        {/* 思考中：贴合整圈圆角矩形外缘 360° 丝滑绕行的天蓝柔光边 */}
        {busy && (
          <div aria-hidden className="pointer-events-none absolute -inset-[2.5px] overflow-hidden rounded-[24.5px]">
            <div className="absolute inset-0 flex items-center justify-center">
              <div
                className="composer-orbit aspect-square w-[140%] flex-none blur-[4px]"
                style={{
                  background:
                    'conic-gradient(from 0deg, transparent 0deg 215deg, rgba(147,197,253,0.4) 260deg, rgba(56,189,248,0.88) 308deg, rgba(59,130,246,0.96) 338deg, rgba(186,230,253,0.45) 352deg, transparent 360deg)',
                }}
              />
            </div>
          </div>
        )}

        {/* 唯一实体主体：155° 哑光陶瓷漫射渐层 + 右下真实厚度收边（顶边高光改由下方衰减光条实现，左上最亮、往右上自然渐淡） */}
        <div
          className="relative z-10 rounded-[22px] transition-[background,box-shadow] duration-250 ease-apple"
          style={{
            background: 'linear-gradient(155deg, #FFFFFF 0%, #FAFBFD 56%, #EDF1F7 100%)',
            boxShadow:
              'inset 1.5px 0 2px rgba(255,255,255,0.95), inset 0 -3.5px 3.5px rgba(100,116,139,0.34), inset -2px 0 2px rgba(100,116,139,0.18)',
          }}
        >
          {/* 严格贴合 22px 圆角曲线的左上衰减高光：通过 135° 渐变遮罩让圆角拐角最亮、往右上与左下平滑淡出，绝不出直角毛刺 */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[22px] border-l-[2px] border-t-[2px] border-white"
            style={{
              maskImage:
                'linear-gradient(135deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0.72) 22%, rgba(0,0,0,0.16) 54%, rgba(0,0,0,0) 78%)',
              WebkitMaskImage:
                'linear-gradient(135deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0.72) 22%, rgba(0,0,0,0.16) 54%, rgba(0,0,0,0) 78%)',
            }}
          />
          {/* 激活态轻透内边缘蓝光感应层（聚焦时柔和点亮，呼应精密硬件通电反馈） */}
          <div
            aria-hidden
            className={`pointer-events-none absolute inset-0 rounded-[22px] transition-opacity duration-250 ${
              busy ? 'opacity-100' : 'opacity-0 group-focus-within:opacity-100'
            }`}
            style={{
              boxShadow: 'inset 0 0 0 1px rgba(96,165,250,0.42), inset 0 1px 10px rgba(147,197,253,0.18)',
            }}
          />

          {/* 地下轨道交通网络微纹（顺应「地上深圳天空之城 · 地下微光地铁路网」剖面隐喻：
              左下 → 底部中央换乘枢纽（填补工具栏中段留白）→ 右上快线贯通，双向微光列车缓缓穿梭，中央打字区仍保持 100% 纯白） */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px] opacity-90 transition-opacity duration-250 group-focus-within:opacity-100"
          >
            <svg className="h-full w-full" preserveAspectRatio="none" viewBox="0 0 820 118" fill="none">
              <defs>
                <pattern id="composer-dot-grid" x="0" y="0" width="12" height="12" patternUnits="userSpaceOnUse">
                  <circle cx="2" cy="2" r="0.9" fill="#60A5FA" fillOpacity="0.32" />
                </pattern>
                <radialGradient id="composer-mask-tr" cx="93%" cy="14%" r="32%">
                  <stop offset="0%" stopColor="white" stopOpacity="1" />
                  <stop offset="68%" stopColor="white" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="white" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="composer-mask-bl" cx="6%" cy="86%" r="22%">
                  <stop offset="0%" stopColor="white" stopOpacity="0.95" />
                  <stop offset="65%" stopColor="white" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="white" stopOpacity="0" />
                </radialGradient>
                {/* 底部中央换乘站淡雅点阵基底（清晰但克制，绝不抢占上方打字区） */}
                <radialGradient id="composer-mask-bm" cx="48%" cy="95%" r="22%">
                  <stop offset="0%" stopColor="white" stopOpacity="0.68" />
                  <stop offset="62%" stopColor="white" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="white" stopOpacity="0" />
                </radialGradient>
                <mask id="composer-grid-mask">
                  <rect width="820" height="118" fill="url(#composer-mask-tr)" />
                  <rect width="820" height="118" fill="url(#composer-mask-bl)" />
                  <rect width="820" height="118" fill="url(#composer-mask-bm)" />
                </mask>
              </defs>
              <rect width="820" height="118" fill="url(#composer-dot-grid)" mask="url(#composer-grid-mask)" />

              <g strokeLinecap="round" strokeLinejoin="round">
                {/* ── 地下 1 号金融主干线（双轨平行极细线 + 3 节编组带微光车窗的流线地铁列车） ── */}
                {/* 平行复线极淡轨枕提示 */}
                <path
                  d="M44 105.2 H591.5 L633.5 63.2 H709.5"
                  stroke="#BFDBFE"
                  strokeOpacity="0.55"
                  strokeWidth="0.85"
                />
                <path
                  d="M0 84 H24 L42 102 H590 L632 60 H708 L734 34 H820"
                  stroke="#89BCFA"
                  strokeOpacity="0.58"
                  strokeWidth="1.4"
                />
                {/* 东行 3 节编组流线地铁车体（圆角胶囊车厢 + 车厢衔接间隙） */}
                <path
                  d="M0 84 H24 L42 102 H590 L632 60 H708 L734 34 H820"
                  stroke="#3B82F6"
                  strokeOpacity={busy ? 0.94 : 0.72}
                  strokeWidth={busy ? 3.7 : 3.2}
                  className={busy ? 'metro-train-main-busy' : 'metro-train-main-idle'}
                />
                {/* 车厢内部微亮车窗光带（叠在 3 节车体正中，极简却一眼像地铁编组） */}
                <path
                  d="M0 84 H24 L42 102 H590 L632 60 H708 L734 34 H820"
                  stroke="#FFFFFF"
                  strokeOpacity={busy ? 0.9 : 0.8}
                  strokeWidth="1.05"
                  className={busy ? 'metro-train-main-win-busy' : 'metro-train-main-win-idle'}
                />

                {/* ── 2 号市民中心环线（浅青蓝区分线路 + 2 节编组西行小地铁） ── */}
                <path
                  d="M254 102 L268 88 H516 L530 102"
                  stroke="#7CCCEB"
                  strokeOpacity="0.54"
                  strokeWidth="1.3"
                />
                {/* 西行 2 节编组微光列车 */}
                <path
                  d="M54 118 L72 102 H254 L268 88 H516 L530 102 H614"
                  stroke="#0EA5E9"
                  strokeOpacity={busy ? 0.92 : 0.66}
                  strokeWidth={busy ? 3.2 : 2.7}
                  className={busy ? 'metro-train-sub-busy' : 'metro-train-sub-idle'}
                />
                <path
                  d="M54 118 L72 102 H254 L268 88 H516 L530 102 H614"
                  stroke="#FFFFFF"
                  strokeOpacity={busy ? 0.88 : 0.78}
                  strokeWidth="0.95"
                  className={busy ? 'metro-train-sub-win-busy' : 'metro-train-sub-win-idle'}
                />

                {/* ── 右上快线支线群 ── */}
                <path
                  d="M652 0 V14 L668 30 H716 L732 46 H820"
                  stroke="#93C5FD"
                  strokeOpacity="0.52"
                  strokeWidth="1.15"
                />
                <path
                  d="M652 0 V14 L668 30 H716 L732 46 H820"
                  stroke="#3B82F6"
                  strokeOpacity={busy ? 0.9 : 0.52}
                  strokeWidth={busy ? 2.1 : 1.65}
                  className={busy ? 'composer-trace-busy' : 'composer-trace-idle'}
                />
                <path
                  d="M718 0 V16 L734 32 H780 L794 18 H820"
                  stroke="#BAE6FD"
                  strokeOpacity="0.78"
                  strokeWidth="1.1"
                />
                <path
                  d="M768 0 V56 L782 70 H820"
                  stroke="#BAE6FD"
                  strokeOpacity="0.64"
                  strokeWidth="1"
                />

                {/* ── 左下支线呼应 ── */}
                <path
                  d="M0 64 H18 L34 80 V106 L46 118"
                  stroke="#BAE6FD"
                  strokeOpacity="0.72"
                  strokeWidth="1.05"
                />

                {/* ── 地铁标准站点（空心白圆普通站 + 经典双线胶囊换乘枢纽站） ── */}
                <circle
                  cx="24"
                  cy="84"
                  r="2.6"
                  fill="white"
                  stroke="#3B82F6"
                  strokeOpacity={busy ? 0.92 : 0.68}
                  strokeWidth="1.35"
                  className={busy ? 'composer-node-busy' : undefined}
                />
                <circle cx="42" cy="102" r="2.2" fill="white" stroke="#60A5FA" strokeOpacity="0.68" strokeWidth="1.2" />

                {/* 底部中央换乘站群：左侧普通站 + 市民中心标准地铁胶囊双线换乘站 + 右侧普通站 */}
                <circle
                  cx="316"
                  cy="88"
                  r="2.6"
                  fill="white"
                  stroke="#0EA5E9"
                  strokeOpacity={busy ? 0.92 : 0.68}
                  strokeWidth="1.3"
                  className={busy ? 'composer-node-busy' : undefined}
                />
                {/* 市民中心标准地铁双线胶囊换乘枢纽（白底圆角胶囊 + 上青下蓝双线路圆点，刚好在地面市民中心正下方） */}
                <rect
                  x="387.5"
                  y="84.5"
                  width="9"
                  height="21"
                  rx="4.5"
                  fill="white"
                  fillOpacity="0.95"
                  stroke="#93C5FD"
                  strokeOpacity={busy ? 0.95 : 0.72}
                  strokeWidth="1.25"
                />
                <circle
                  cx="392"
                  cy="89.5"
                  r="2.1"
                  fill="#0EA5E9"
                  fillOpacity={busy ? 0.96 : 0.72}
                  className={busy ? 'composer-node-busy' : undefined}
                />
                <circle
                  cx="392"
                  cy="100.5"
                  r="2.1"
                  fill="#3B82F6"
                  fillOpacity={busy ? 0.96 : 0.76}
                  className={busy ? 'composer-node-busy' : undefined}
                />
                <circle
                  cx="468"
                  cy="102"
                  r="2.6"
                  fill="white"
                  stroke="#3B82F6"
                  strokeOpacity={busy ? 0.92 : 0.68}
                  strokeWidth="1.3"
                  className={busy ? 'composer-node-busy' : undefined}
                />
                <circle cx="516" cy="88" r="2.2" fill="white" stroke="#0EA5E9" strokeOpacity="0.65" strokeWidth="1.2" />

                {/* 右侧爬升与福田/平安快线胶囊换乘站 */}
                <circle
                  cx="632"
                  cy="60"
                  r="2.6"
                  fill="white"
                  stroke="#3B82F6"
                  strokeOpacity={busy ? 0.92 : 0.68}
                  strokeWidth="1.35"
                  className={busy ? 'composer-node-busy' : undefined}
                />
                <circle
                  cx="688"
                  cy="30"
                  r="2.5"
                  fill="white"
                  stroke="#3B82F6"
                  strokeOpacity={busy ? 0.92 : 0.65}
                  strokeWidth="1.3"
                  className={busy ? 'composer-node-busy' : undefined}
                />
                {/* 右上双点胶囊换乘站 */}
                <rect
                  x="727.5"
                  y="29.5"
                  width="15"
                  height="8.5"
                  rx="4.25"
                  fill="white"
                  fillOpacity="0.94"
                  stroke="#93C5FD"
                  strokeOpacity={busy ? 0.95 : 0.72}
                  strokeWidth="1.2"
                />
                <circle
                  cx="732"
                  cy="33.75"
                  r="1.9"
                  fill="#3B82F6"
                  fillOpacity={busy ? 0.96 : 0.74}
                  className={busy ? 'composer-node-busy' : undefined}
                />
                <circle
                  cx="738.5"
                  cy="33.75"
                  r="1.9"
                  fill="#38BDF8"
                  fillOpacity={busy ? 0.96 : 0.74}
                  className={busy ? 'composer-node-busy' : undefined}
                />
                <circle
                  cx="780"
                  cy="46"
                  r="2.3"
                  fill="white"
                  stroke="#60A5FA"
                  strokeOpacity={busy ? 0.95 : 0.68}
                  strokeWidth="1.25"
                  className={busy ? 'composer-node-busy' : undefined}
                />
              </g>
            </svg>
          </div>

          <div className="relative z-10">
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
              placeholder={locked ? '今天的提问次数用完了，明天再来' : '输入问题，例如：T1003 失败了怎么办？Shift + Enter 换行'}
              className="block w-full resize-none bg-transparent px-4 pt-3.5 text-[15px] leading-[24px] text-ink placeholder:text-ink/40 focus:outline-none disabled:cursor-not-allowed"
            />
            <div className="flex items-center justify-between gap-2 px-3 pb-3 pt-1">
              <div className="flex min-w-0 items-center gap-2.5">
                <div ref={menuRef} className="relative">
                  {/* 同款迷你立体陶瓷键（上白倒角 + 下薄厚度 + 右下轻影） */}
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={menu}
                    disabled={busy || locked}
                    onClick={() => setMenu((m) => !m)}
                    className="flex h-8 items-center gap-1.5 rounded-full bg-[linear-gradient(155deg,#FFFFFF_0%,#F2F5FA_100%)] px-3.5 text-[13px] text-ink/75 shadow-[-1.5px_-1.5px_3px_rgba(255,255,255,0.95),2px_3px_6px_rgba(30,41,59,0.09),inset_0_1px_1px_rgba(255,255,255,1),inset_0_-1.5px_1.5px_rgba(148,163,184,0.22)] transition-[background-color,box-shadow,color,transform] duration-200 ease-apple hover:text-ink active:translate-y-[0.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/30 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Icons.list />
                    示例问题
                  </button>
                  {menu && (
                    <ul
                      role="menu"
                      className="popover-enter absolute bottom-[calc(100%+12px)] left-0 z-20 w-[min(340px,80vw)] rounded-[22px] border-l border-t border-l-white/95 border-t-white/95 border-r border-b border-r-white/50 border-b-white/45 bg-white/[0.64] p-2 backdrop-blur-2xl backdrop-saturate-[160%] shadow-[4px_14px_38px_rgba(15,23,42,0.11),1px_2px_6px_rgba(15,23,42,0.05),inset_1px_1px_1px_rgba(255,255,255,0.95)]"
                    >
                      <li role="presentation" className="mb-1 border-b border-ink/[0.06] px-3.5 pb-1.5 pt-1 text-[11.5px] font-medium text-ink/45">
                        选一个示例提问
                      </li>
                      {samples.map((q) => (
                        <li key={q} role="none">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenu(false);
                              onSend(q);
                            }}
                            className="w-full rounded-xl px-3.5 py-2 text-left text-[14px] leading-[1.5] text-ink/75 transition-colors duration-150 hover:bg-ink/[0.065] hover:text-ink focus-visible:bg-ink/[0.065] focus-visible:text-ink focus-visible:outline-none"
                          >
                            {q}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <span className="hidden items-center gap-1.5 text-[12.5px] text-ink/50 sm:flex">
                  <Icons.lock />
                  只能查询
                </span>
              </div>
              <div className="flex flex-none items-center gap-3">
                <span className="text-[12px] tabular-nums text-ink/55">{busy ? '正在调用工具…' : quota}</span>
                {/* 主发送键：可发送时自带柔和硬件背光晕，空态为轻凹微哑光键，思考态为天蓝背光 */}
                <button
                  type="submit"
                  disabled={!canSend}
                  className={`flex h-8 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition-[background-color,box-shadow,color,transform] duration-200 ease-apple active:translate-y-[0.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/35 ${
                    busy
                      ? 'cursor-not-allowed bg-[linear-gradient(155deg,#EFF6FF_0%,#DBEAFE_100%)] text-[#2563EB] shadow-[0_2px_10px_rgba(59,130,246,0.22),inset_0_1px_1px_rgba(255,255,255,0.95),inset_0_-1.5px_1.5px_rgba(59,130,246,0.18)]'
                      : 'bg-ink text-white shadow-[0_3px_10px_rgba(15,23,42,0.22),0_0_16px_rgba(59,130,246,0.18),inset_0_1px_1px_rgba(255,255,255,0.22)] hover:bg-ink/90 disabled:cursor-not-allowed disabled:bg-[#E9EEF5] disabled:text-ink/35 disabled:shadow-[inset_1px_1px_2px_rgba(148,163,184,0.22),inset_-1px_-1px_1px_rgba(255,255,255,0.85)]'
                  }`}
                >
                  {busy && <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#3B82F6]" />}
                  <span>{busy ? '思考中' : '发送'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

// ── 浮空岛左右两侧的平滑起伏溢流 ──
// 与岛顶积水同一色系与语言：圆润平滑的液体起伏轮廓，配合内部水痕、飞溅水珠与尾端雾化水汽。
const SPILL_BODY =
  'M56 -1.5 L28 -1.5 A25.5 25.5 0 0 0 2.5 24 C0.8 34 -1.6 46 -1.8 60 C-2.0 74 -1.4 88 -0.8 102 C-0.5 110 0 116 0.6 121 C1.8 122 3.8 122 4.8 118 L6 108 L6 24 A22 22 0 0 1 28 2 L56 2 Z';

const SPILL_STREAKS: { x: number; y: number; h: number; w: number; dur: string; delay: string; fall: number }[] = [
  { x: -1.6, y: 12, h: 18, w: 1.1, dur: '0.78s', delay: '-0.10s', fall: 104 },
  { x: 2.8, y: 16, h: 26, w: 0.8, dur: '1.02s', delay: '-0.55s', fall: 108 },
  { x: 0.6, y: 10, h: 14, w: 1.5, dur: '0.66s', delay: '-0.32s', fall: 100 },
  { x: -2.6, y: 22, h: 22, w: 0.7, dur: '1.16s', delay: '-0.90s', fall: 110 },
  { x: 3.8, y: 14, h: 30, w: 0.9, dur: '0.92s', delay: '-0.70s', fall: 106 },
  { x: 1.2, y: 26, h: 16, w: 1.0, dur: '0.84s', delay: '-0.20s', fall: 102 },
  { x: -0.6, y: 18, h: 34, w: 0.6, dur: '1.28s', delay: '-0.42s', fall: 108 },
];

// 容器 px 坐标（卡片外缘在 x=58）：飞溅水珠从水膜外缘向外抛出，水平匀速、竖直加速（抛物线）
const SPILL_SPRAY: { x: number; y: number; s: number; dx: number; dy: number; dur: string; delay: string }[] = [
  { x: 50, y: 30, s: 2.4, dx: -14, dy: 16, dur: '0.9s', delay: '-0.10s' },
  { x: 47, y: 48, s: 1.8, dx: -19, dy: 24, dur: '1.1s', delay: '-0.60s' },
  { x: 47, y: 64, s: 2.8, dx: -12, dy: 20, dur: '0.85s', delay: '-0.35s' },
  { x: 48, y: 80, s: 1.6, dx: -21, dy: 28, dur: '1.2s', delay: '-0.90s' },
  { x: 50, y: 94, s: 2.2, dx: -14, dy: 18, dur: '0.95s', delay: '-0.20s' },
  { x: 50, y: 106, s: 1.4, dx: -17, dy: 22, dur: '1.05s', delay: '-0.75s' },
  { x: 49, y: 40, s: 1.4, dx: -11, dy: 12, dur: '0.8s', delay: '-0.45s' },
  { x: 49, y: 72, s: 1.3, dx: -16, dy: 16, dur: '1.0s', delay: '-0.50s' },
];

function WaterSpill({ side, active }: { side: 'l' | 'r'; active: boolean }) {
  const id = `spill-${side}`;
  const flip = side === 'r';
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute -top-[2px] z-30 h-[126px] w-[110px] transition-opacity duration-1000 ease-apple ${
        flip ? '-right-[58px]' : '-left-[58px]'
      } ${active ? 'opacity-100 delay-[1100ms]' : 'opacity-0 delay-0'}`}
      style={{
        transform: flip ? 'scaleX(-1)' : undefined,
        maskImage: 'linear-gradient(180deg, black 0%, black 64%, rgba(0,0,0,0.4) 86%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(180deg, black 0%, black 64%, rgba(0,0,0,0.4) 86%, transparent 100%)',
      }}
    >
      {/* viewBox 左端 x=-52；输入框外缘在 x=6，顶外缘在 y=2，22px 圆角圆心 (28,24)；右端 x=56 无缝接进城市水池 */}
      <svg viewBox="-52 0 110 126" className="h-full w-full overflow-visible" fill="none">
        <defs>
          <linearGradient id={`${id}-body`} x1="0.95" y1="0" x2="0.15" y2="0.95">
            <stop offset="0%" stopColor="#9BC5FC" stopOpacity="0.92" />
            <stop offset="14%" stopColor="#7CB4FA" stopOpacity="0.98" />
            <stop offset="30%" stopColor="#60A5FA" stopOpacity="1" />
            <stop offset="56%" stopColor="#60A5FA" stopOpacity="0.96" />
            <stop offset="80%" stopColor="#60A5FA" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#7CB4FA" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <filter id={`${id}-mist`} x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="3.4" />
          </filter>
          <clipPath id={`${id}-clip`}>
            <path d={SPILL_BODY} />
          </clipPath>
        </defs>
        {/* 水膜主体：平滑起伏的自然轮廓，与岛顶积水同色无缝衔接 */}
        <path d={SPILL_BODY} fill={`url(#${id}-body)`} />
        {/* 外缘柔和受光高光线，顺滑贴合水膜表面 */}
        <path
          d="M28 -1.2 A25.2 25.2 0 0 0 2.8 24 C1.2 34 -1.2 46 -1.4 60 C-1.6 74 -1.0 88 -0.4 102"
          stroke="#FFFFFF"
          strokeOpacity="0.62"
          strokeWidth="0.9"
          strokeLinecap="round"
        />
        {/* 水膜内部快慢不一的水痕，长短、粗细、节奏各不相同，不做规律虚线 */}
        <g clipPath={`url(#${id}-clip)`}>
          {SPILL_STREAKS.map((s, i) => (
            <rect
              key={i}
              x={s.x}
              y={s.y}
              width={s.w}
              height={s.h}
              rx={s.w / 2}
              fill={`url(#${id}-sheen)`}
              className={active ? 'spill-streak' : undefined}
              style={
                {
                  '--dur': s.dur,
                  '--delay': s.delay,
                  '--fall': `${s.fall}px`,
                } as React.CSSProperties
              }
            />
          ))}
        </g>
        {/* 尾端在空气里雾化消散的水汽 */}
        <g filter={`url(#${id}-mist)`}>
          <ellipse cx="1" cy="108" rx="7" ry="10" fill="#CFE3FC" fillOpacity="0.52" className={active ? 'spill-mist-a' : undefined} />
          <ellipse cx="-5" cy="119" rx="9" ry="6" fill="#DCEBFD" fillOpacity="0.42" className={active ? 'spill-mist-b' : undefined} />
        </g>
      </svg>
      {/* 向外飞溅的水珠：外层匀速水平外抛，内层加速下坠，合成真实抛物线 */}
      {active &&
        SPILL_SPRAY.map((d, i) => (
          <span
            key={i}
            className="spill-spray-x absolute block"
            style={
              {
                left: d.x,
                top: d.y,
                '--dx': `${d.dx}px`,
                '--dur': d.dur,
                '--delay': d.delay,
              } as React.CSSProperties
            }
          >
            <span
              className="spill-spray-y block rounded-full"
              style={
                {
                  width: d.s,
                  height: d.s,
                  background: '#E4F0FF',
                  boxShadow: '0 0 0 0.6px rgba(96,165,250,0.55)',
                  '--dy': `${d.dy}px`,
                  '--dur': d.dur,
                  '--delay': d.delay,
                } as React.CSSProperties
              }
            />
          </span>
        ))}
    </div>
  );
}
