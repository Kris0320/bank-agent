import type { Metadata } from 'next';
import './globals.css';

// 字体全部用系统黑体（苹方 / 微软雅黑），中文标题加粗，不用衬线体：见 components/Console.tsx
export const metadata: Metadata = {
  title: 'Bank Agent 控制台 · 银行交易助手调试与评测',
  description: '独立项目，全部使用模拟数据。',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
