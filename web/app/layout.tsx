import type { Metadata, Viewport } from 'next';
import './globals.css';

// 字体全部用系统黑体（苹方 / 微软雅黑），中文标题加粗，不用衬线体：见 components/Console.tsx
export const metadata: Metadata = {
  title: 'Bank Agent 控制台 · 银行交易助手调试与评测',
  description: '独立项目，全部使用模拟数据。',
  applicationName: 'Bank Agent',
  // 分享链接时显示的标题和图：public/og.png，1200 × 630
  metadataBase: new URL('https://bank-agent.wuqihang.com'),
  openGraph: {
    type: 'website',
    siteName: 'Bank Agent',
    title: 'Bank Agent 控制台 · 银行交易助手调试与评测',
    description: '独立项目，全部使用模拟数据。',
    url: '/',
    locale: 'zh_CN',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Bank Agent：银行客服 Agent 原型' }],
  },
  twitter: { card: 'summary_large_image' },
  appleWebApp: {
    capable: true,
    title: 'Bank Agent',
    statusBarStyle: 'default',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#FFFFFF',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
