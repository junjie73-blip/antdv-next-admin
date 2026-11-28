/**
 * 定时任务启动挂载点。
 *
 * 刻意放在独立文件：整合方只需在 server 启动入口（index.ts / vite dev 插件）
 * 调一次 `startJobScheduler()`，调度模块自身不侵入这些公共文件。
 * 重复调用是安全的（内置 handler 覆盖注册、调度器启动幂等）。
 */

import { registerBuiltinHandlers } from './utils/scheduler/registry';
import { startScheduler } from './utils/scheduler/scheduler';

export function startJobScheduler(options: { tickMs?: number } = {}): void {
  registerBuiltinHandlers();
  startScheduler(options);
}

export default startJobScheduler;
