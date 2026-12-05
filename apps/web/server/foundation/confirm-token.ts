/**
 * 危险操作二次确认（底座能力）
 *
 * - HMAC 签名 token，绑定 action / subject / actor，防篡改与跨操作重放；
 * - 短期有效（默认 5 分钟），一次性消费，消费记录由可注入 store 承接；
 * - 前端 `ConfirmActionDialog` 只负责交互，服务端必须调用 `consumeConfirmToken` 才放行。
 */

import { createHmac, timingSafeEqual } from 'node:crypto';

export interface ConfirmPayload {
  action: string;
  actor: string;
  expiresAt: number;
  nonce: string;
  subject: string;
}

export interface ConfirmTokenStore {
  consume(key: string, expiresAt: number, now: number): boolean;
  issue(key: string, expiresAt: number, now: number): void;
}

export interface ConfirmTokenOptions {
  ttlMs: number;
}

export const DEFAULT_CONFIRM_OPTIONS: ConfirmTokenOptions = {
  ttlMs: 5 * 60 * 1000,
};

/** 内存版一次性令牌存储，按 key 记录签发时间；过期项在读取时惰性清理 */
export function createMemoryConfirmStore(): ConfirmTokenStore {
  const issued = new Map<string, number>();
  const consumed = new Set<string>();
  return {
    issue(key, expiresAt, now) {
      for (const [item, expiry] of issued) {
        if (expiry <= now) issued.delete(item);
      }
      issued.set(key, expiresAt);
      consumed.delete(key);
    },
    consume(key, expiresAt, now) {
      if (now > expiresAt) return false;
      if (consumed.has(key)) return false;
      if (!issued.has(key)) return false;
      consumed.add(key);
      issued.delete(key);
      return true;
    },
  };
}

function sign(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function canonical(payload: ConfirmPayload): string {
  return [
    payload.action,
    payload.subject,
    payload.actor,
    String(payload.expiresAt),
    payload.nonce,
  ].join('\n');
}

export interface IssuedConfirmToken {
  expiresAt: number;
  payload: ConfirmPayload;
  token: string;
}

/** 签发确认令牌；nonce 默认由调用方注入，便于测试确定性 */
export function issueConfirmToken(
  input: {
    action: string;
    actor: string;
    nonce: string;
    subject: string;
  },
  secret: string,
  now: number,
  store: ConfirmTokenStore,
  options: ConfirmTokenOptions = DEFAULT_CONFIRM_OPTIONS,
): IssuedConfirmToken {
  if (!secret) throw new Error('确认令牌密钥不能为空');
  const payload: ConfirmPayload = {
    action: String(input.action ?? ''),
    actor: String(input.actor ?? ''),
    expiresAt: now + options.ttlMs,
    nonce: String(input.nonce ?? ''),
    subject: String(input.subject ?? ''),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const token = `${body}.${sign(canonical(payload), secret)}`;
  store.issue(canonical(payload), payload.expiresAt, now);
  return { expiresAt: payload.expiresAt, payload, token };
}

/** 验签；不消费令牌，可用于前端轮询或预检 */
export function verifyConfirmToken(
  token: string,
  secret: string,
  now: number,
): null | ConfirmPayload {
  if (!secret || typeof token !== 'string') return null;
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;
  try {
    const payload = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8'),
    ) as ConfirmPayload;
    if (
      !payload.action ||
      !payload.subject ||
      !payload.actor ||
      !payload.nonce ||
      !Number.isFinite(payload.expiresAt)
    )
      return null;
    if (!safeEqual(sign(canonical(payload), secret), signature)) return null;
    if (now > payload.expiresAt) return null;
    return payload;
  } catch {
    return null;
  }
}

/** 验签 + 一次性消费；返回 null 表示令牌无效、过期或已使用 */
export function consumeConfirmToken(
  token: string,
  secret: string,
  now: number,
  store: ConfirmTokenStore,
): null | ConfirmPayload {
  const payload = verifyConfirmToken(token, secret, now);
  if (!payload) return null;
  const key = canonical(payload);
  return store.consume(key, payload.expiresAt, now) ? payload : null;
}
