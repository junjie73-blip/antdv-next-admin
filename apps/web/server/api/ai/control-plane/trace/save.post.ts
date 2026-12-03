import { addTrace } from '../../../../utils/db/ai-control-plane';
import { bizError, success } from '../../../../utils/response';
import { defineRoute } from '../../../../runtime';

/**
 * Copilot 工具审计上报。Trace 仍以只读审计为主，这里只开放单条追加写入：
 * 字段白名单 + 长度上限，避免把对话正文或业务参数整包写进审计表。
 * 不声明 interface 级权限码：沿用全局鉴权，不新增权限码以免改 seed。
 */
const RESULTS = new Set(['cancelled', 'error', 'success']);

function text(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max);
}

function argsText(value: unknown): string {
  try {
    const raw = typeof value === 'string' ? value : JSON.stringify(value ?? {});
    return String(raw ?? '').slice(0, 1000);
  } catch {
    return '{}';
  }
}

export default defineRoute({
  handler({ data }) {
    const traceId = text(data.traceId, 120);
    const tool = text(data.tool, 80);
    const route = text(data.route, 160) || 'unknown';
    const result = text(data.result, 20);
    if (!traceId || !tool || !RESULTS.has(result)) {
      return bizError(400, 'traceId / tool / result 不合法');
    }

    const ms = Number(data.ms ?? 0);
    const tokens = Number(data.tokens ?? 0);
    const record = addTrace({
      traceId,
      tool,
      route,
      args: argsText(data.args),
      result: result as 'cancelled' | 'error' | 'success',
      ms: Number.isFinite(ms) && ms >= 0 ? Math.min(Math.round(ms), 3_600_000) : 0,
      tokens:
        Number.isFinite(tokens) && tokens >= 0
          ? Math.min(Math.round(tokens), 1_000_000)
          : 0,
      createdAt: new Date().toISOString(),
    });
    return success({ id: record.id, traceId: record.traceId }, 'ok');
  },
  method: 'POST',
  path: '/ai/control-plane/trace/save',
});
