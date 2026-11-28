/**
 * 请求校验辅助
 *
 * validateBody / validateQuery 返回标准中间件：用 zod 解析请求数据，
 * 字段级明细写进 ApiError.items（供审计与联调定位），对外仍只回标准信封。
 * 解析结果挂到 c.var.validatedBody / c.var.validatedQuery，handler 可按 schema 断言类型。
 *
 * 校验失败抛 ApiError(400)，需配合 onErrorHandler 统一转成响应。
 */

import type { MiddlewareHandler } from 'hono';
import { z, type ZodTypeAny } from 'zod';

import { ApiCode } from '../contracts/codes';
import { ApiError, type ApiErrorItem } from '../contracts/errors';

function toItems(error: z.ZodError): ApiErrorItem[] {
  return error.issues.map((issue) => ({
    field: issue.path.map(String).join('.') || 'root',
    message: issue.message,
    code: issue.code,
  }));
}

/** 校验 JSON body；请求体不是合法 JSON 时按空对象处理，由 schema 决定报错字段 */
export function validateBody<T extends ZodTypeAny>(schema: T): MiddlewareHandler {
  return async (c, next) => {
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      raw = {};
    }

    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError(
        ApiCode.BAD_REQUEST,
        '请求参数错误',
        toItems(parsed.error),
      );
    }

    c.set('validatedBody', parsed.data);
    await next();
  };
}

/** 校验 query；单值保留字符串、同名多值保留数组（兼容 dateRange 等参数） */
export function validateQuery<T extends ZodTypeAny>(schema: T): MiddlewareHandler {
  return async (c, next) => {
    const raw: Record<string, string | string[]> = {};
    for (const [key, values] of Object.entries(c.req.queries())) {
      if (!values) continue;
      raw[key] = values.length === 1 ? (values[0] ?? '') : values;
    }

    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError(
        ApiCode.BAD_REQUEST,
        '请求参数错误',
        toItems(parsed.error),
      );
    }

    c.set('validatedQuery', parsed.data);
    await next();
  };
}
