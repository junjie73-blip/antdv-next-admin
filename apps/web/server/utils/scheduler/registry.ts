/**
 * 任务处理器注册中心。
 *
 * JobHandler 与 HTTP 层完全解耦：只拿到参数、任务 id、触发来源以及用于超时中断的
 * AbortSignal，不依赖 Hono Context。内置 demo handler 在模块加载时自动注册，
 * 业务侧可在自己的启动代码里用 `registerJobHandler` 追加自定义处理器。
 */

export interface JobHandlerContext {
  jobId: number;
  trigger: string;
  signal: AbortSignal;
}

export type JobHandler = (
  params: Record<string, unknown>,
  ctx: JobHandlerContext,
) => Promise<unknown> | unknown;

const registry = new Map<string, JobHandler>();
const descriptions = new Map<string, string>();

/** 注册（同名覆盖，便于测试与热重载时替换实现） */
export function registerJobHandler(
  code: string,
  handler: JobHandler,
  description = '',
): void {
  const normalized = code.trim();
  if (!normalized) throw new Error('处理器编码不能为空');
  registry.set(normalized, handler);
  if (description) descriptions.set(normalized, description);
}

export function getJobHandler(code: string): JobHandler | undefined {
  return registry.get(code.trim());
}

export function hasJobHandler(code: string): boolean {
  return registry.has(code.trim());
}

export function listJobHandlerCodes(): string[] {
  return [...registry.keys()].sort();
}

export function getJobHandlerDescription(code: string): string {
  return descriptions.get(code.trim()) ?? '';
}

/** 列出带说明的处理器，供 GET /job/handlers 直接返回 */
export function listJobHandlers(): Array<{ code: string; description: string }> {
  return listJobHandlerCodes().map((code) => ({
    code,
    description: getJobHandlerDescription(code),
  }));
}

/** 内置演示处理器：心跳 / 清理 / 刷新 */
export function registerBuiltinHandlers(): void {
  registerJobHandler(
    'demo:heartbeat',
    () => ({ ok: true, timestamp: Date.now() }),
    '心跳探测：返回当前时间戳',
  );
  registerJobHandler(
    'demo:cleanup',
    () => ({ ok: true, cleaned: 0 }),
    '模拟清理：返回清理条数（演示恒为 0）',
  );
  registerJobHandler(
    'demo:refresh',
    () => ({ ok: true, refreshed: true, at: Date.now() }),
    '模拟刷新：返回刷新状态',
  );
}

// import 本模块即完成内置处理器注册；bootstrap 里再显式调用一次是幂等的。
registerBuiltinHandlers();
