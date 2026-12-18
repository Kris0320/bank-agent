// 标志：斜体 B。左边一根直角竖条，右边上小下大两个 D（外侧是半圆），整体从左下往右上斜 10°，放在黑色圆角方块里。
// 硬（竖条）和圆（D）对比；斜度照智谱、Google AI Studio 的标志，像书法的笔势。
// 浏览器标签页图标 app/icon.svg 用的是同一组路径，改这里时一起改
export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="flex-none">
      <rect width="24" height="24" rx="5.5" fill="#1D1D1F" />
      <g transform="translate(4.2 4.2) scale(0.65)" fill="#fff">
        <g transform="translate(13.1 12) skewX(-10) translate(-12 -12)">
          <path d="M2 2H6.6V22H2Z" />
          <path d="M8.6 2H13.5A4.5 4.5 0 0 1 13.5 11H8.6Z" />
          <path d="M8.6 12.6H15A4.7 4.7 0 0 1 15 22H8.6Z" />
        </g>
      </g>
    </svg>
  );
}
