import type { NextConfig } from 'next';

const config: NextConfig = {
  // 仓库根目录还有一份 package-lock.json（终端版用的），这里写明网页版的根目录是 web/
  turbopack: { root: __dirname },
};

export default config;
