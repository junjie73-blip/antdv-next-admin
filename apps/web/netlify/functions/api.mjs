/**
 * Netlify Function：把现有 Hono 应用挂到 Netlify Functions v2。
 *
 * - 只处理被 netlify.toml 重写过来的 /api/**、/health、/openapi、/docs
 * - 不启动独立 HTTP server，也不启动定时任务调度器（serverless 没有常驻进程）
 * - SQLite 落到 /tmp：Netlify 函数目录只读，只有 /tmp 可写
 */

process.env.DB_FILE ||= '/tmp/antdv-admin.sqlite';
process.env.APP_ENV ||= 'production';

let appPromise;

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const { initializeDatabase } = await import('../../server/db-init.ts');
      initializeDatabase();

      const { installLogHooks } = await import('../../server/logging-setup.ts');
      installLogHooks();

      const { installObservability } = await import('../../server/observability/install.ts');
      installObservability();

      const { createApp } = await import('../../server/app.ts');
      return createApp();
    })().catch((error) => {
      // 冷启动失败不要永久缓存 rejected promise，下一次调用再试一次。
      appPromise = undefined;
      throw error;
    });
  }
  return appPromise;
}

export default async function handler(request, context) {
  const app = await getApp();

  // Hono 的 ipRuleMiddleware 从 env.incoming.socket.remoteAddress 取真实 IP；
  // Netlify 把它放在 context.ip，这里补一层形状兼容。
  const env = {
    context,
    incoming: { socket: { remoteAddress: context?.ip } },
  };

  return app.fetch(request, env);
}
