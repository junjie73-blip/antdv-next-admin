/**
 * 全局错误处理
 *
 * 供 `app.onError(onErrorHandler)` 使用：所有异常统一转成 `{ code, data, message }` 信封。
 * 业务错误（ApiError）默认 HTTP 200，与前端 request 层按 code 判定的契约一致；
 * 只有显式设置 httpStatus 的异常才抬升 HTTP 状态。未知异常规整为 code 500 且不泄漏细节。
 */

import type { ErrorHandler, NotFoundHandler } from 'hono';

import { ApiCode } from '../contracts/codes';
import { normalizeError } from '../contracts/errors';

export const onErrorHandler: ErrorHandler = (error, c) => {
  const apiError = normalizeError(error);

  console.error(
    JSON.stringify({
      at: new Date().toISOString(),
      code: apiError.code,
      level: 'error',
      message: apiError.message,
      traceId: c.var.traceId ?? null,
    }),
  );

  // 业务错误默认 200；网关/鉴权拦截可用 ApiError.httpStatus 显式抬升
  const status = apiError.httpStatus ?? 200;
  return c.json(apiError.toEnvelope(), status as never);
};

export const notFoundHandler: NotFoundHandler = (c) =>
  c.json(
    {
      code: ApiCode.NOT_FOUND,
      data: null,
      message: '请求的资源不存在',
    },
    404,
  );
