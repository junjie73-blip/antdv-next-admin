import type {
  QueryClientConfig,
  UseQueryOptions,
} from '@tanstack/vue-query';

import type { MaybeRefOrGetter } from 'vue';

import type { HttpMethod } from './types';

import { toValue } from 'vue';

import {
  QueryClient,
  useMutation,
  useQuery,
  VueQueryPlugin,
} from '@tanstack/vue-query';

/**
 * vue-query 的默认策略。
 *
 * 传输层重试已由 executor（`withRetry` + 401 重放）负责，vue-query 不再重试，
 * 避免两层重试叠加放大请求量。这一条与 `./executor` 是一对约定，所以放在同一个包里。
 */
export const queryClientConfig: QueryClientConfig = {
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: false,
      staleTime: 30_000,
    },
  },
};

/**
 * 进程内唯一的 QueryClient：`setupVueQuery` 挂的就是它，页面侧不要再 `new QueryClient()`。
 */
export const queryClient = new QueryClient(queryClientConfig);

/**
 * 安装 vue-query 插件并挂上包里的 `queryClient`。
 *
 * 刻意不进根 barrel（`@antdv/request`）：根入口是给只要 `requestClient` 的页面用的，
 * 不该顺带把整套 vue-query 拉进模块图，口径与 `./sse`、`./websocket` 一致。
 */
export function setupVueQuery(
  app: Parameters<typeof VueQueryPlugin.install>[0],
) {
  app.use(VueQueryPlugin, { queryClient });
}

/** 请求函数的公共形状：`signal` 由 vue-query 传入，透传给 executor 才能真 abort */
export type RequestFetcher<TResult = unknown> = (
  url: string,
  params: Record<string, unknown> | undefined,
  opts: { signal?: AbortSignal },
) => Promise<TResult>;

/** 把 `{ code, data, message }` 标准信封拆成业务数据；非信封响应原样返回 */
export function unwrapEnvelope<T>(payload: unknown): T {
  if (
    payload &&
    typeof payload === 'object' &&
    'code' in payload &&
    'data' in payload
  ) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

export interface UseRequestQueryOptions<T>
  extends Omit<UseQueryOptions<T>, 'queryFn' | 'queryKey'> {
  /** 接口地址；ref / getter 会被追踪 */
  url: MaybeRefOrGetter<string>;
  /** 查询串参数；ref / getter 会被追踪，变化即换 key 重查 */
  params?: MaybeRefOrGetter<Record<string, unknown> | undefined>;
  /** 自定义信封解包器，默认取 `{ code, data }` 的 `data` */
  unwrap?: (payload: unknown) => T;
  /**
   * 注入请求函数。默认走包内 `request.get`；应用侧若已有自己的拦截层，
   * 可以把它传进来复用，避免两套请求栈并存。
   */
  requestFn?: RequestFetcher;
}

/**
 * 把增强后的 fetch（令牌刷新、去重、重试、qs 序列化）接进 `@tanstack/vue-query`。
 *
 * 以前这段适配器写在应用侧 `apps/web/src/api/query.ts`，现在下沉到包里：
 * `queryFn` 统一解包标准信封，`signal` 透传给 executor，query key 追踪 url 与 params。
 * 传输层重试仍在 executor，`queryClient` 默认 `retry: false`，两层不叠加。
 */
export function useRequestQuery<T = unknown>(
  queryKey: MaybeRefOrGetter<unknown[]>,
  definition: UseRequestQueryOptions<T>,
) {
  const { url, params, unwrap = unwrapEnvelope, requestFn, ...options } =
    definition;

  // 动态 import 避免根入口把 fetcher / popup-ui 那套模块图拉进来：
  // 只有真正没有注入 requestFn、要走包内默认请求栈时才按需加载。
  const fetcher: RequestFetcher =
    requestFn ??
    ((u, p, opts) =>
      import('./http').then(({ request }) =>
        request.get(u, p as Record<string, any> | undefined, opts),
      ));

  return useQuery<T>({
    ...options,
    queryKey: () => [...toValue(queryKey), toValue(url), toValue(params) ?? null],
    queryFn: ({ signal }) =>
      fetcher(toValue(url), toValue(params), { signal }).then((payload) =>
        unwrap(payload),
      ),
  } as UseQueryOptions<T>);
}

/**
 * 变更适配器的入参。
 *
 * `UseMutationOptions` 是 `对象 | () => 对象` 的联合类型，`Omit` 会把键收敛成
 * never，所以这里只显式声明要透传的常用回调，其余选项通过 `useMutation` 的
 * 类型在调用处校验；这样也不会把 vue-query 的内部类型绑死在包上。
 */
export interface UseRequestMutationOptions<TVariables, TData> {
  /** 写接口方法；GET / HEAD 不用于变更 */
  method: Exclude<HttpMethod, 'GET' | 'HEAD'>;
  /** 接口地址；ref / getter 会被追踪 */
  url: MaybeRefOrGetter<string>;
  /** 自定义信封解包器 */
  unwrap?: (payload: unknown) => TData;
  /** 成功后要失效的 query key 列表；失活后 vue-query 会按需重查 */
  invalidateKeys?: MaybeRefOrGetter<unknown[][]>;
  /**
   * 注入请求函数。默认走包内 executor 的对应方法；签名与 query 侧不同
   * （写请求带 body），因此单独定义。
   */
  mutationFnOverride?: (
    method: Exclude<HttpMethod, 'GET' | 'HEAD'>,
    url: string,
    variables: TVariables,
  ) => Promise<unknown>;
  /** 成功回调；在缓存失效之前调用 */
  onSuccess?: (
    data: TData,
    variables: TVariables,
    context: unknown,
  ) => unknown | Promise<unknown>;
  /** 失败回调 */
  onError?: (
    error: Error,
    variables: TVariables,
    context: unknown,
  ) => unknown;
  /** 无论成败都调用 */
  onSettled?: (
    data: TData | undefined,
    error: Error | null,
    variables: TVariables,
    context: unknown,
  ) => unknown;
}

/**
 * 写请求（POST/PUT/PATCH/DELETE）的 vue-query 适配器。
 *
 * `mutationFn` 走包内 executor，保留令牌刷新与错误收口；`onSuccess` 里按顺序
 * 先调用调用方传入的钩子，再失效 `invalidateKeys` 指向的查询缓存，使写后读保持一致。
 */
export function useRequestMutation<TVariables = unknown, TData = unknown>(
  definition: UseRequestMutationOptions<TVariables, TData>,
) {
  const {
    method,
    url,
    unwrap = unwrapEnvelope,
    invalidateKeys,
    mutationFnOverride,
    onSuccess,
    ...options
  } = definition;

  return useMutation<TData, Error, TVariables>({
    ...options,
    mutationFn: (variables) => {
      const payload = mutationFnOverride
        ? mutationFnOverride(method, toValue(url), variables)
        : import('./http').then(({ request }) =>
            request[method.toLowerCase() as 'post' | 'put' | 'patch' | 'delete'](
              toValue(url),
              variables,
            ),
          );
      return Promise.resolve(payload).then((value) => unwrap(value));
    },
    onSuccess: (data, variables, context) => {
      const invalidation = onSuccess?.(data, variables, context);
      const keys = toValue(invalidateKeys) ?? [];
      const invalidations = keys.map((key) =>
        queryClient.invalidateQueries({ queryKey: key }),
      );
      return Promise.all([invalidation, ...invalidations]).then(() =>
        context,
      );
    },
  });
}
