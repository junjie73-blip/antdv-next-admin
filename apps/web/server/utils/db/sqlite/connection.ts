/**
 * SQLite 连接单例（基于 db0 / node-sqlite）
 *
 * - 连接走 db0 抽象：`createDatabase(nodeSqliteConnector(...))`，
 *   取 `getInstance()` 的原生同步 client，承接现有 handler 的同步数组语义。
 * - 建表与内置数据灌入由 `server/db-init.ts` 在启动时执行标准 SQL
 *   （schema.sql + seed-data.sql）；这里保留一次 DDL 兜底（CREATE IF NOT EXISTS，幂等），
 *   让单测 / 运维脚本直接 import 时也能拿到可用库。
 *
 * - 单例挂在 `globalThis[Symbol.for(...)]`：dev 热重载会重新求值模块，
 *   用全局符号避免每次重载都新开句柄导致 WAL 锁库 / 连接泄漏；
 * - 库文件路径：`DB_FILE` 显式覆盖优先，否则按环境分库
 *   （dev → app.sqlite，prod → app.production.sqlite，见 env.ts）。
 */

import { createDatabase } from 'db0';
import nodeSqliteConnector from 'db0/connectors/node-sqlite';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { dbFileName } from './env';
import { ALL_DDL } from './schema';

/** 统一数据库连接接口：node:sqlite 的 DatabaseSync 满足该接口 */
export interface DbConnection {
  close(): void;
  exec(sql: string): unknown;
  prepare(sql: string): DbStatement;
}

export interface DbStatement {
  all(...params: unknown[]): unknown[];
  get(...params: unknown[]): unknown;
  run(...params: unknown[]): unknown;
}

/**
 * SQL 观察器：连接层只负责计时并抛出结构化事件，
 * 「是否记录 span / 是否算慢 SQL」由 observability 层决定（避免循环依赖）。
 */
export interface QueryObservation {
  sql: string;
  operation: 'all' | 'get' | 'run';
  durationMs: number;
  params: readonly unknown[];
  rowCount?: number;
}

type QueryObserver = (observation: QueryObservation) => void;

let queryObserver: QueryObserver | undefined;

/** 注册 SQL 观察器（幂等，后注册覆盖前者） */
export function setQueryObserver(observer: QueryObserver | undefined): void {
  queryObserver = observer;
}

/** 给原生连接套上计时层；热路径开销仅为一次 performance.now() */
function instrument(db: DbConnection): DbConnection {
  const originalPrepare = db.prepare.bind(db);

  function timed<T>(
    sql: string,
    operation: QueryObservation['operation'],
    params: unknown[],
    fn: () => T,
  ): T {
    const startedAt = performance.now();
    let result: T | undefined;
    try {
      result = fn();
      return result;
    } finally {
      const observer = queryObserver;
      if (observer) {
        try {
          observer({
            sql,
            operation,
            durationMs: performance.now() - startedAt,
            params,
            ...(Array.isArray(result) ? { rowCount: result.length } : {}),
          });
        } catch {
          // 采集失败绝不能影响业务 SQL
        }
      }
    }
  }

  return {
    close: () => db.close(),
    exec: (sql: string) => db.exec(sql),
    prepare(sql: string): DbStatement {
      const statement = originalPrepare(sql);
      return {
        all: (...params: unknown[]) =>
          timed(sql, 'all', params, () => statement.all(...params)),
        get: (...params: unknown[]) =>
          timed(sql, 'get', params, () => statement.get(...params)),
        run: (...params: unknown[]) =>
          timed(sql, 'run', params, () => statement.run(...params)),
      };
    },
  };
}

const CONNECTION_KEY = Symbol.for('antdv.server.sqlite.connection');
const DRIVER_KEY = Symbol.for('antdv.server.sqlite.driver');

type GlobalWithDb = typeof globalThis & {
  [CONNECTION_KEY]?: DbConnection;
  [DRIVER_KEY]?: string;
};

function globalRef(): GlobalWithDb {
  return globalThis as GlobalWithDb;
}

/**
 * 从当前模块向上找 `name === '@antdv/web'` 的包根。
 *
 * 不能只判断「有没有 package.json」：服务端产物自带
 * `.hono/server.mjs` 同目录的 package.json，误命中会让库文件落到 `.hono/.data/`，
 * 构建一清理数据就没了。服务代码迁入 web 后，数据库与 KV 都归 apps/web/.data。
 */
function resolvePackageRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let depth = 0; depth < 8; depth++) {
    const manifest = join(dir, 'package.json');
    if (existsSync(manifest)) {
      try {
        const pkg = JSON.parse(readFileSync(manifest, 'utf8')) as {
          name?: string;
        };
        if (pkg.name === '@antdv/web') return dir;
      } catch {
        // 损坏的 manifest 不当作包根，继续向上
      }
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return resolve(process.cwd());
}

/**
 * 数据库文件路径：DB_FILE 显式覆盖优先（测试用 :memory: / 临时文件 / 运维脚本）。
 * 否则按环境分库：dev → 演示.sqlite，prod → 演示.production.sqlite（见 env.ts）。
 */
export function resolveDbFile(): string {
  const override = process.env.DB_FILE;
  if (override) return override === ':memory:' ? override : resolve(override);
  return join(resolvePackageRoot(), '.data', dbFileName());
}

/**
 * 通过 db0 抽象创建连接，取底层同步 client。
 *
 * nodeSqliteConnector 的 getInstance() 在 node:sqlite 驱动下同步返回 DatabaseSync，
 * 其 prepare()/exec() 均为同步，与既有 handler 的数组式读写语义一致。
 */
function createConnection(file: string): DbConnection {
  const isMemory = file === ':memory:';
  // db0 的 node-sqlite 连接器：':memory:' 走 name，其余走绝对路径 path。
  const connector = isMemory
    ? nodeSqliteConnector({ name: ':memory:' })
    : nodeSqliteConnector({ path: file });
  const db = createDatabase(connector);
  // getInstance() 的运行时返回值是同步 DatabaseSync（类型声明放宽为 Promise）。
  const client = db.getInstance() as unknown as DbConnection;
  globalRef()[DRIVER_KEY] = 'node-sqlite(db0)';
  return instrument(client);
}

/**
 * 取得（并按需初始化）连接：首次打开时执行全量 DDL 兜底。
 * ALL_DDL 全是 CREATE IF NOT EXISTS，重复执行安全；启动插件已先用
 * db-init.ts 已执行 SCHEMA_SQL 建表，这里再跑一次不会重复建。
 */
export function getDb(options: { skipDdl?: boolean } = {}): DbConnection {
  const g = globalRef();
  if (g[CONNECTION_KEY]) return g[CONNECTION_KEY]!;

  const file = resolveDbFile();
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });

  const db = createConnection(file);
  // WAL：单进程多请求下写不阻塞读；busy_timeout 避免偶发锁冲突。
  // 原生 DatabaseSync 没有 pragma() 方法，统一用 exec 执行 PRAGMA 语句。
  if (file !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA busy_timeout = 5000;');
  }
  // db-init.ts 需要在建索引前读取 seed_version 并对旧结构库做 DROP 重建，
  // 因此它用 skipDdl 打开裸连接；其余场景（单测直接 import store）仍走 DDL 兜底。
  if (!options.skipDdl) {
    for (const ddl of ALL_DDL) db.exec(ddl);
  }

  g[CONNECTION_KEY] = db;
  return db;
}

/** 当前驱动名，供诊断面板/日志使用 */
export function currentDriver(): string {
  return globalRef()[DRIVER_KEY] ?? 'node-sqlite(db0)';
}

/**
 * 关闭并清除单例。仅供 `reset` 脚本、测试与进程退出使用；
 * 业务代码不要调用，否则其它 handler 会拿到已关闭句柄。
 */
export function closeDb(): void {
  const g = globalRef();
  if (!g[CONNECTION_KEY]) return;
  try {
    g[CONNECTION_KEY]!.close();
  } finally {
    delete g[CONNECTION_KEY];
    delete g[DRIVER_KEY];
  }
}

/** 测试辅助：切换数据库文件并丢弃旧连接 */
export function resetDbForTest(file: string): void {
  closeDb();
  process.env.DB_FILE = file;
}
