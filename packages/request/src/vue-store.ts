import { useSelector } from '@tanstack/vue-store';
import { createStore } from '@tanstack/vue-store';

import { getRequestRuntime } from './runtime';

/**
 * 基于 `@tanstack/vue-store` 的请求健康状态。
 *
 * 定位：给**不接 pinia** 的页面/组件一个轻量的全局请求状态副本（失败计数、
 * 最近一次错误与接口健康标记）。它与应用侧 `useApiHealthStore`（pinia）是两套
 * 并存的可选出口，由调用方按需接入，包本身不强制。
 *
 * 刻意走独立子路径 `@antdv/request/vue-store`：Vue store 不是所有页面都要，
 * 不进根 barrel，避免 `import { http }` 顺带把 store 拉进模块图。
 */
export interface RequestState {
  /** 累计错误次数（业务码失败、HTTP 错误、网络异常、会话失效都计入） */
  errorCount: number;
  /** 最近一次错误码；没有则为 null */
  lastError: null | number;
  /** 最近一次错误文案；没有则为 null */
  lastMessage: null | string;
  /** 接口整体健康标记：有错误即为 false */
  healthy: boolean;
}

export const initialRequestState: RequestState = {
  errorCount: 0,
  lastError: null,
  lastMessage: null,
  healthy: true,
};

/**
 * 进程内唯一的请求状态 Store。
 * 用 `createStore` 而非已废弃的 `createAtom`，读取端统一用 `useSelector`。
 */
export const requestStateStore = createStore<RequestState>(initialRequestState);

/** 把一条错误写进请求状态（供 `configureRequest({ onError })` 桥接调用） */
export function markRequestError(error: Error & { code?: number }): void {
  const code = (typeof error.code === 'number'
    ? error.code
    : null) as null | number;
  requestStateStore.setState((prev) => ({
    errorCount: prev.errorCount + 1,
    lastError: code,
    lastMessage: error.message,
    healthy: false,
  }));
}

/** 清空请求状态；登录成功或手动重试时可调用 */
export function resetRequestState(): void {
  requestStateStore.setState(() => ({ ...initialRequestState }));
}

/**
 * 把请求状态桥接到运行时 `onError`。
 *
 * 应用若已有自己的 `onError`（例如写进 pinia 的 api-health store），这里会
 * **保留并先调用它**，再写 vue-store，二者不互相覆盖。
 */
export function bridgeRequestStateToRuntime(): void {
  const runtime = getRequestRuntime();
  const previous = runtime.onError;
  runtime.onError = (error) => {
    previous?.(error);
    markRequestError(error);
  };
}

/**
 * 组件内读取请求状态。`useSelector` 是 `@tanstack/vue-store` 0.11.x 推荐 API，
 * 旧的 `useStore` 已标记 deprecated。
 */
export function useRequestState<TSelected = RequestState>(
  selector?: (state: RequestState) => TSelected,
) {
  return selector
    ? useSelector(requestStateStore, selector)
    : useSelector(requestStateStore);
}
