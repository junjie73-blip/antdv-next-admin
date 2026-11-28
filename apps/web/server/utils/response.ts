/**
 * 统一响应信封
 *
 * 与后端 R<T> 契约保持一致（`@antdv/types` 的 ApiEnvelope），
 * 前端 request.ts 依据 `code` 字段判定业务成败，因此所有响应都必须走这里。
 *
 * 固定三字段 `code / data / message` 是契约的一部分：链路号、耗时等可观测信息
 * 通过 HTTP 响应头下发（`x-request-id` / `x-response-time`），不塞进业务信封，
 * 前端解析逻辑因此与具体部署方式解耦。
 */

import type { ApiEnvelope } from '@antdv/types';

import { ApiCode } from '../contracts/codes';

export function envelope<T>(
  code: number,
  data: T,
  message: string,
): ApiEnvelope<T> {
  return { code, data, message };
}

/** 业务成功（HTTP 200 + code 200） */
export function success<T>(data: T, message = 'ok'): ApiEnvelope<T> {
  return envelope(ApiCode.OK, data, message);
}

/**
 * 业务失败：HTTP 状态仍是 200，仅信封 code 非 200，
 * 与 legacy 系统的行为一致（如登录密码错误返回 code 400）。
 */
export function bizError(code: number, message: string): ApiEnvelope<null> {
  return envelope(code, null, message);
}

/** 网关层拦截（白名单 / 黑名单 / 限流）产生的错误：HTTP 状态码与 code 同值 */
export function httpError(status: number, message: string): ApiEnvelope<null> {
  return envelope(status, null, message);
}
