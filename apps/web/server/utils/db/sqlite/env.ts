/**
 * 运行环境判定（server 单一事实来源）。
 *
 * dev / test / production 都走同一套 SQLite 存储与 SEED_SQL 播种，
 * 区别仅在库文件：production 用独立库文件，dev/test 用开发库。
 *
 * 判定优先级：`APP_ENV` > `NODE_ENV` > 'development'。
 * 显式提供 `APP_ENV` 是为了不依赖构建产物是否替我们设置 NODE_ENV：
 * 生产启动时用 `APP_ENV=production` 即可，dev/test 不设置走默认。
 *
 * 本模块无外部依赖（尤其不 import connection.ts），避免与连接单例形成环。
 */

export const PROD_DB_NAME = 'app.production.sqlite';
export const DEV_DB_NAME = 'app.sqlite';

export type AppEnv = 'development' | 'production' | 'test';

/** 当前运行环境 */
export function getAppEnv(): AppEnv {
  const raw = (
    process.env.APP_ENV ??
    process.env.NODE_ENV ??
    'development'
  ).toLowerCase();
  if (raw === 'production' || raw === 'prod') return 'production';
  if (raw === 'test') return 'test';
  return 'development';
}

export function isProduction(): boolean {
  return getAppEnv() === 'production';
}

/** 数据库文件名（不含目录）；具体路径由 connection.ts 的 resolveDbFile() 拼接 */
export function dbFileName(): string {
  return isProduction() ? PROD_DB_NAME : DEV_DB_NAME;
}
