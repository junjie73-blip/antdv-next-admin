import { describe, expect, it, vi } from 'vitest';

import {
  configureRequest,
  getRequestRuntime,
  resetRequestRuntime,
} from '../src/runtime';
import {
  bridgeRequestStateToRuntime,
  initialRequestState,
  markRequestError,
  requestStateStore,
  resetRequestState,
  useRequestState,
} from '../src/vue-store';
import { withSetup } from './helpers/setup';

describe('请求状态 Store', () => {
  it('markRequestError 累计错误并翻转健康标记', () => {
    resetRequestState();
    markRequestError(Object.assign(new Error('boom'), { code: 500 }));

    const state = requestStateStore.state;
    expect(state.errorCount).toBe(1);
    expect(state.lastError).toBe(500);
    expect(state.lastMessage).toBe('boom');
    expect(state.healthy).toBe(false);

    markRequestError(new Error('again'));
    expect(requestStateStore.state.errorCount).toBe(2);
    expect(requestStateStore.state.lastError).toBe(null);
  });

  it('resetRequestState 回到初始态', () => {
    markRequestError(new Error('x'));
    resetRequestState();
    expect(requestStateStore.state).toEqual(initialRequestState);
  });

  it('useRequestState 用 useSelector 订阅状态', () => {
    resetRequestState();
    const mounted = withSetup(() => ({
      all: useRequestState(),
      count: useRequestState((s) => s.errorCount),
    }));

    expect(mounted.result.all.value).toEqual(initialRequestState);
    expect(mounted.result.count.value).toBe(0);

    markRequestError(new Error('change'));
    expect(mounted.result.count.value).toBe(1);
    mounted.unmount();
  });

  it('桥接运行时 onError 时保留并先调用原有回调', () => {
    const original = vi.fn();
    configureRequest({
      baseUrl: '/api',
      tokens: {
        access: () => null,
        setAccess: vi.fn(),
        refresh: () => null,
        setRefresh: vi.fn(),
      },
      onLogout: vi.fn(),
      onError: original,
    });
    resetRequestState();

    bridgeRequestStateToRuntime();
    const error = Object.assign(new Error('http fail'), { code: 503 });
    // 直接走已装配的运行时回调，不触发真实网络
    getRequestRuntime().onError?.(error);

    expect(original).toHaveBeenCalledWith(error);
    expect(requestStateStore.state.errorCount).toBe(1);
    expect(requestStateStore.state.lastError).toBe(503);

    resetRequestRuntime();
    resetRequestState();
  });
});
