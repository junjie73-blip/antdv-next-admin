import { defineApplicationConfig } from '@antdv/vite-config';
import type { Plugin } from 'vite';

/**
 * 开发期把 Hono 后端挂到 Vite dev server（同端口），无需独立进程。
 * /api/** 与 /health 交给 Hono 处理，其余交给 Vite 提供前端页面与 HMR。
 *
 * 使用动态 import 是为了避免 vite 配置阶段就触发后端模块副作用（DB 初始化等），
 * 只在第一个请求到达时懒加载 app。
 */
function honoDevServer(): Plugin {
  type FetchApp = { fetch: (req: Request) => Promise<Response> };
  let cachedApp: FetchApp | null = null;

  async function resolveApp(): Promise<FetchApp> {
    if (!cachedApp) {
      // 与生产入口 server/index.ts 保持同一套初始化：先建库播种，再建 app。
      // 必须串行：app 的 handler 在模块求值时就会 defineCollection → getDb()，
      // 若与 db-init 并发 import，旧结构库会先建新索引而报 no such column。
      const dbInit = await import('./server/db-init');
      dbInit.initializeDatabase();
      // 与生产入口一致的底座初始化：日志钩子 + 定时任务调度器 + SQL 观察器。
      // 观察器必须在 app 之前安装：app 的模块求值会立刻 getDb() 并套上连接装饰器。
      const [loggingSetup, jobBootstrap, observability] = await Promise.all([
        import('./server/logging-setup'),
        import('./server/job-bootstrap'),
        import('./server/observability/install'),
      ]);
      loggingSetup.installLogHooks();
      jobBootstrap.startJobScheduler();
      observability.installObservability();
      const mod = await import('./server/app');
      cachedApp = mod.createApp() as unknown as FetchApp;
    }
    return cachedApp;
  }

  return {
    name: 'hono-dev-server',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url ?? '/';
        if (!url.startsWith('/api/') && url !== '/health' && !url.startsWith('/_ws')) {
          return next();
        }
        try {
          const app = await resolveApp();
          const host = req.headers.host ?? 'localhost';
          const request = new Request(`http://${host}${url}`, {
            method: req.method,
            headers: Object.entries(req.headers).flatMap(([k, v]) =>
              v === undefined
                ? []
                : [[k, Array.isArray(v) ? v.join(', ') : v] as [string, string]],
            ),
            body: (['GET', 'HEAD'].includes(req.method ?? '')
              ? undefined
              : await new Promise<Uint8Array>((resolve, reject) => {
                  const chunks: Buffer[] = [];
                  req.on('data', (c: Buffer) => chunks.push(c));
                  req.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
                  req.on('error', reject);
                })) as BodyInit | undefined,
          });
          const response = await app.fetch(request);
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          const body = Buffer.from(await response.arrayBuffer());
          res.end(body);
        } catch (error) {
          next(error as Error);
        }
      });
    },
  };
}

export default defineApplicationConfig({
  base: './',
  plugins: [honoDevServer()],
});
