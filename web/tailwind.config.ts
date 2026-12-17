import type { Config } from 'tailwindcss';

// 颜色、字体和缓动与作品集网站保持一致，方便以后并入
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#FFFFFF',
        ink: '#1D1D1F',
        muted: '#6E6E73',
        surface: '#F5F5F7',
        // 左侧菜单底色：冷中性灰，和对话里的蓝色强调协调；不用明显的蓝，免得和按钮抢、像银行品牌色
        canvas: '#F5F5F7',
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          'SF Pro Text',
          'Inter',
          'system-ui',
          'PingFang SC',
          'Microsoft YaHei',
          'Noto Sans SC',
          'sans-serif',
        ],
      },
      transitionTimingFunction: {
        apple: 'cubic-bezier(0.28, 0.11, 0.32, 1)',
      },
    },
  },
};

export default config;
