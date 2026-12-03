/**
 * 可观测性写入重入保护。
 *
 * span / 慢 SQL 自身也要写 SQLite，而所有 SQL 都被连接层观察器拦截；
 * 若不在写入期间挂起采集，就会「记录一次记录」无限递归。
 * 这里刻意零 import：连接层与采集层都要用它，不能形成循环依赖。
 */

let depth = 0;

/** 采集写入期间挂起观察器（同步执行，JS 单线程下计数器即可） */
export function whileSuppressed<T>(fn: () => T): T {
  depth += 1;
  try {
    return fn();
  } finally {
    depth -= 1;
  }
}

/** 当前是否处于采集写入阶段 */
export function isSuppressed(): boolean {
  return depth > 0;
}
