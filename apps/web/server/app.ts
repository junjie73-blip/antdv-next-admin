/**
 * Hono 应用主入口
 *
 * 组装 13 个生产级中间件 + 全部业务路由 + 静态文件服务。
 * 业务路由挂在 /api 前缀下；前端静态产物由 public/ 提供（与接口同源）。
 */

import { Hono } from 'hono';

import { registerRoutes } from './routes.generated';
import { notFoundHandler, onErrorHandler } from './middleware/error-handler';
import { auditMiddleware } from './middleware/audit';
import { authMiddleware } from './middleware/auth';
import { dataScopeMiddleware } from './middleware/data-scope';
import { ddosMiddleware } from './middleware/ddos';
import { ipRuleMiddleware } from './middleware/ip-rule';
import { rateLimitMiddleware } from './middleware/rate-limit';
import { rbacMiddleware } from './middleware/rbac';
import { requireMfaMiddleware } from './middleware/require-mfa';
import { tenantResolverMiddleware } from './middleware/tenant-resolver';
import { timingMiddleware } from './middleware/timing';
import { traceMiddleware } from './middleware/trace';
import { spanMiddleware } from './observability/tracing';
import type { AppVariables } from './types';

export function createApp(): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();

  // ---- 全局中间件（顺序即执行顺序）----
  app.use('*', traceMiddleware);
  // trace 先建立 ALS 上下文，之后每个中间件都是父 span 的子节点；
  // Hono 的 next() 天然形成嵌套，瀑布图可直接还原真实执行层级。
  app.use('*', spanMiddleware('middleware.timing', timingMiddleware));
  app.use('*', spanMiddleware('middleware.ipRule', ipRuleMiddleware));
  app.use('*', spanMiddleware('middleware.ddos', ddosMiddleware));
  app.use('*', spanMiddleware('middleware.rateLimit', rateLimitMiddleware));
  app.use('*', spanMiddleware('middleware.tenant', tenantResolverMiddleware));
  app.use('*', spanMiddleware('middleware.auth', authMiddleware));
  app.use('*', spanMiddleware('middleware.rbac', rbacMiddleware));
  app.use('*', spanMiddleware('middleware.mfa', requireMfaMiddleware));
  app.use('*', spanMiddleware('middleware.dataScope', dataScopeMiddleware));
  app.use('*', spanMiddleware('middleware.audit', auditMiddleware));

  // ---- 健康检查 ----
  app.get('/health', (c) => c.json({ status: 'ok' }));

  // ---- OpenAPI 规范与交互式文档（同源，不进 /api 前缀）----
  app.get('/openapi', async (c) => {
    const { OPENAPI_SPEC } = await import('./utils/openapi-spec');
    return c.json(OPENAPI_SPEC);
  });
  // 自包含交互式文档：按 tag 分组的接口清单 + 参数/响应/错误码表 + 在线调试，
  // 不依赖外网 CDN（原 CDN Scalar 版本在无网环境会白屏）。
  app.get('/docs', async (c) => {
    const { DOCS_HTML } = await import('./utils/openapi-spec');
    return c.html(DOCS_HTML);
  });

  // ---- 业务接口：统一挂 /api 前缀 ----
  // 子 app 不带 Variables 泛型：handler 通过 defineRoute 自解析请求，不依赖 c.var；
  // 用类型断言消除两层 Hono Env 差异（运行时行为一致）。
  const api = new Hono();
  registerRoutes(api as Hono);
  app.route('/api', api as unknown as Hono<{ Variables: AppVariables }>);

  // ---- 错误处理 ----
  app.onError(onErrorHandler);
  app.notFound(notFoundHandler);

  return app;
}

export type AppType = ReturnType<typeof createApp>;
