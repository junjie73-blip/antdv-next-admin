import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createApp, defineComponent, h, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  unwrapEnvelope,
  useRequestMutation,
  useRequestQuery,
} from '../src/vue-query';

/**
 * 在真实组件作用域里跑查询适配器：vue-query 必须挂插件，composable 才能拿到
 * QueryClient。每个用例新建实例，避免全局单例串扰。
 */
function withQueryClient(composable: () => unknown) {
  let result!: unknown;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = defineComponent({
    setup() {
      result = composable();
      return () => h('div');
    },
  });
  const root = document.createElement('div');
  document.body.append(root);
  const app = createApp(Wrapper);
  app.use(VueQueryPlugin, { queryClient: client });
  app.mount(root);
  return {
    get result() {
      return result as any;
    },
    client,
    unmount: () => {
      app.unmount();
      root.remove();
    },
  };
}

describe('unwrapEnvelope', () => {
  it('拆标准信封的 data，非信封响应原样返回', () => {
    expect(unwrapEnvelope({ code: 200, data: { id: 1 }, message: '' })).toEqual({
      id: 1,
    });
    expect(unwrapEnvelope('raw')).toBe('raw');
    expect(unwrapEnvelope({ data: 'no-code' })).toEqual({ data: 'no-code' });
  });
});

describe('useRequestQuery', () => {
  const requestFn = vi.fn();

  beforeEach(() => {
    requestFn.mockReset();
    requestFn.mockResolvedValue({ code: 200, data: { list: [1, 2] } });
  });

  it('解包信封、透传 signal，并把 url/params 纳入 query key', async () => {
    const mounted = withQueryClient(() =>
      useRequestQuery(['demo'], {
        url: '/demo/list',
        params: { pageNum: 1 },
        requestFn,
      }),
    );

    await vi.waitFor(() => expect(mounted.result.isSuccess.value).toBe(true));
    expect(requestFn).toHaveBeenCalledWith(
      '/demo/list',
      { pageNum: 1 },
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(mounted.result.data.value).toEqual({ list: [1, 2] });
    const key = mounted.client.getQueryCache().getAll()[0]?.queryKey as unknown[];
    expect(key).toContain('demo');
    expect(key).toContain('/demo/list');
    expect(key).toContainEqual({ pageNum: 1 });
    mounted.unmount();
  });

  it('params 是 getter 时变化会换 key 重查', async () => {
    const keyword = ref('a');
    const mounted = withQueryClient(() =>
      useRequestQuery(['search'], {
        url: '/system/user',
        params: () => ({ keyword: keyword.value }),
        requestFn,
      }),
    );

    await vi.waitFor(() => expect(mounted.result.isSuccess.value).toBe(true));
    expect(requestFn).toHaveBeenLastCalledWith(
      '/system/user',
      { keyword: 'a' },
      expect.anything(),
    );

    keyword.value = 'b';
    await vi.waitFor(() =>
      expect(requestFn).toHaveBeenLastCalledWith(
        '/system/user',
        { keyword: 'b' },
        expect.anything(),
      ),
    );
    mounted.unmount();
  });
});

describe('useRequestMutation', () => {
  it('走注入的 mutationFn、解包信封，并失效指定 query key', async () => {
    const mutationFnOverride = vi
      .fn()
      .mockResolvedValue({ code: 200, data: { id: 9 } });
    const invalidated: unknown[][] = [];

    const mounted = withQueryClient(() =>
      useRequestMutation({
        method: 'POST',
        url: '/system/user',
        mutationFnOverride,
        invalidateKeys: [['system', 'user']],
      }),
    );

    mounted.client.setQueryData(['system', 'user'], []);
    await mounted.result.mutateAsync({ name: 'x' });

    expect(mutationFnOverride).toHaveBeenCalledWith(
      'POST',
      '/system/user',
      { name: 'x' },
    );
    expect(mounted.result.data.value).toEqual({ id: 9 });
    for (const q of mounted.client.getQueryCache().getAll()) {
      if (JSON.stringify(q.queryKey) === JSON.stringify(['system', 'user'])) {
        invalidated.push(q.queryKey as unknown[]);
      }
    }
    expect(invalidated.length).toBeGreaterThan(0);
    mounted.unmount();
  });
});
