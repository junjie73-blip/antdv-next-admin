/**
 * Hono 服务启动入口
 *
 * 用 @hono/node-server 启动，同源提供：
 * - /api/** 业务接口
 * - /health 健康检查
 * - 静态前端产物（public/，来自 vite build 的 dist）
 */

import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { serve } from '@hono/node-server';
import { getMimeType } from 'hono/utils/mime';

import { createApp } from './app';
import { initializeDatabase } from './db-init';
import { startJobScheduler } from './job-bootstrap';
import { installLogHooks } from './logging-setup';
import { installObservability } from './observability/install';
import { attachWebSocket } from './ws';

// 启动前初始化数据库（建表 + 按版本灌入内置数据）
initializeDatabase();
// 统一日志钩子（请求日志 + 错误日志落库）
installLogHooks();
// SQL 观察器（链路 span + 慢 SQL 采集）
installObservability();
// 定时任务调度器（内置 handler 注册 + 轮询启动）
startJobScheduler();

const PORT = Number(process.env.PORT ?? process.env.NITRO_PORT ?? 6080);
const HOST = process.env.HOST ?? '0.0.0.0';
/**
 * 静态产物目录：优先环境变量，缺省为 apps/web/dist。
 * 用 import.meta.url 定位，避免从仓库根目录启动时把 cwd/dist 误当产物目录。
 */
const PUBLIC_DIR = process.env.PUBLIC_DIR ?? fileURLToPath(new URL('../dist', import.meta.url));

const app = createApp();

// 静态文件兜底：只服务 GET，且只允许 public 目录下的文件（防目录穿越）
app.get('*', async (c) => {
  const path = decodeURIComponent(c.req.path).replace(/^\/+/, '');
  // 目录穿越一律拒绝
  if (path.includes('..')) return c.notFound();
  // 根路径或找不到文件时回退到 index.html（SPA）
  const fallback = () => {
    const index = join(PUBLIC_DIR, 'index.html');
    return existsSync(index)
      ? c.html(readFileSync(index, 'utf8'))
      : c.notFound();
  };
  if (!path) return fallback();
  const file = join(PUBLIC_DIR, path);
  if (!existsSync(file) || !isFile(file)) {
    // SPA 回退：无扩展名的路由交给 index.html
    if (!path.includes('.')) return fallback();
    return c.notFound();
  }
  const data = readFileSync(file);
  const mime = getMimeType(file) ?? 'application/octet-stream';
  return new Response(data, { headers: { 'content-type': mime } });
});

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

const server = serve(
  { fetch: app.fetch, port: PORT, hostname: HOST },
  (info) => {
    console.log(`[hono] server listening on http://${HOST}:${info.port}`);
  },
);

// 实时通道：复用同一 HTTP server 的 upgrade 事件
attachWebSocket(server);
