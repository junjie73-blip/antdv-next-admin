import type { PluginOption } from 'vite';

import { compression, defineAlgorithm } from 'vite-plugin-compression2';

export function createCompressPlugin(): PluginOption {
  const plugin = compression({
    algorithms: ['gzip', 'brotliCompress', defineAlgorithm('gzip')],
    threshold: 10_240,
  }) as { applyToEnvironment?: (env: unknown) => boolean; [key: string]: unknown };

  // 前端产物在 dist/，生产时由 Hono 同源服务提供；压缩只针对浏览器产物。
  // 若在服务端构建环境里跑，会对尚未复制完成的静态资源做 stat 并抛 ENOENT。
  // 只在面向浏览器的 client 环境压缩，dev 与服务端环境都不参与。
  plugin.applyToEnvironment = (env: unknown) =>
    (env as { config?: { consumer?: string } }).config?.consumer === 'client';

  return plugin as PluginOption;
}
