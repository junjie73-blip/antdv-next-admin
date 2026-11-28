/**
 * Hono 路由注册器
 *
 * 读取 handler 上的 __route 元信息（method + path），注册到 Hono app。
 * path 形如 '/system/user/list'（业务路径，不含 /api 前缀），app 统一挂载在 /api。
 */

import type { Hono } from 'hono';

import type { RegisteredHandler, RouteMeta } from './runtime';

const METHOD_MAP = {
  DELETE: 'delete',
  GET: 'get',
  HEAD: 'head',
  OPTIONS: 'options',
  PATCH: 'patch',
  POST: 'post',
  PUT: 'put',
} as const;

/** 路径优先级分数：静态段越多、越靠前，分数越高（Hono 按注册顺序匹配） */
export function routePriority(path: string): number {
  const segments = path.split('/').filter(Boolean);
  // 每段：静态=2，动态(:id/[id])=0，通配符=0；位置越靠前权重越高
  let score = 0;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    const isDynamic = seg.startsWith(':') || /^\[.+\]$/.test(seg) || seg.includes(':');
    score += (isDynamic ? 0 : 2) * Math.pow(10, segments.length - i);
  }
  // 路径越短越具体（同为静态时）
  score -= segments.length * 0.01;
  return score;
}

function registerOne(app: Hono, handler: RegisteredHandler): void {
  const route: RouteMeta | undefined = (handler as RegisteredHandler).__route;
  if (!route) {
    throw new Error('[hono] handler 缺少 __route 元信息（未用 defineRoute 定义？）');
  }
  const method = METHOD_MAP[route.method];
  if (!method) {
    throw new Error(`[hono] 不支持的 HTTP 方法: ${route.method}`);
  }
  (app as unknown as Record<string, (path: string, h: RegisteredHandler) => Hono>)[
    method
  ](route.path, handler);
}

/** 注册全部 handler，按 specificity 排序：静态路径优先于 /:id 动态段 */
export function registerAll(app: Hono, handlers: RegisteredHandler[]): void {
  const sorted = [...handlers].sort(
    (a, b) =>
      routePriority(b.__route.path) - routePriority(a.__route.path),
  );
  for (const handler of sorted) registerOne(app, handler);
}

/** 单个注册（保留兼容，但不保证顺序；批量请用 registerAll） */
export const register = registerOne;
