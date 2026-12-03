/**
 * 可观测性装配入口：与日志钩子一样，启动时显式调用一次。
 *
 * 连接层不 import 采集层（避免循环依赖），由这里把 SQL 观察器接上；
 * 单测若不安装观察器，SQL 执行没有任何额外开销。
 */

import { setQueryObserver } from '../utils/db/sqlite/connection';

import { recordQuerySpan } from './tracing';

let installed = false;

export function installObservability(): void {
  if (installed) return;
  installed = true;
  setQueryObserver(recordQuerySpan);
}

export function uninstallObservability(): void {
  installed = false;
  setQueryObserver(undefined);
}
