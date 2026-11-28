/**
 * 认证中间件
 *
 * 从 Authorization 解析 token 并复用 resolveAccount 得到账号，挂到 c.var.actor。
 * 默认沿用项目「免登录可浏览」语义；AUTH_ENFORCE=1 时才对非公开路径强制鉴权。
 * 公开路径覆盖登录、菜单/用户信息、上传与文档端点，避免升级后误伤现有接口。
 */

import type { MiddlewareHandler } from 'hono';

import { ApiCode } from '../contracts/codes';
import { accountOfHeaders, resolveAccount } from '../utils/accounts';
import { pathMatches } from '../utils/security/guard';

/** 公开路径：前缀匹配，/upload/* 用 /upload 前缀表达 */
export const PUBLIC_PATHS: readonly string[] = [
  '/',
  '/auth/login',
  '/auth/user-info',
  '/auth/logout',
  '/menus',
  '/upload',
  '/openapi',
  '/docs',
  '/health',
  '/favicon.ico',
  '/manifest.webmanifest',
  '/sw.js',
  '/assets',
];

export const authMiddleware: MiddlewareHandler = async (c, next) => {
  const headers: Record<string, string> = {};
  c.req.raw.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  // 无论是否强制鉴权都解析账号，下游 requirePermissionHono / 审计可直接取用
  c.set('actor', resolveAccount(headers));

  const enforce = process.env.AUTH_ENFORCE === '1';
  if (
    enforce &&
    !pathMatches(c.req.path, PUBLIC_PATHS) &&
    accountOfHeaders(headers) === undefined
  ) {
    // 业务错误：HTTP 200 + code 401
    return c.json({
      code: ApiCode.UNAUTHORIZED,
      data: null,
      message: '未登录或登录已过期',
    });
  }

  await next();
};
