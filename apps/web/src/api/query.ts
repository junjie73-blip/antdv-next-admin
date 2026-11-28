import type { UseRequestQueryOptions } from '@antdv/request/vue-query';

import type { MaybeRefOrGetter } from 'vue';

import type { R } from './request';

import { useRequestQuery } from '@antdv/request/vue-query';
import { http } from '~/composables';

/** 应用侧保持原有名字与形状，实现下沉到 `@antdv/request/vue-query` */
export interface ApiQueryDefinition<T>
  extends Omit<UseRequestQueryOptions<T>, 'requestFn' | 'unwrap'> {
  /** 查询串参数；ref / getter 会被追踪，变化即换 key 重查 */
  params?: MaybeRefOrGetter<Record<string, unknown> | undefined>;
  url: MaybeRefOrGetter<string>;
}

/**
 * 把增强后的 fetch（含令牌刷新、去重、重试、qs 序列化）接进 @tanstack/vue-query。
 *
 * 适配器本体已下沉到 `@antdv/request/vue-query`，这里只做两件应用相关的事：
 * - 注入应用的 `http.Get`（经 `~/composables`，保留现有拦截与测试替身入口）；
 * - 指定 `R<T>` 信封的解包器，业务拿到的直接是 `data`。
 */
export function useApiQuery<T = unknown>(
  queryKey: MaybeRefOrGetter<unknown[]>,
  definition: ApiQueryDefinition<T>,
) {
  return useRequestQuery<T>(queryKey, {
    ...definition,
    requestFn: (url, params, opts) =>
      http.Get<R<T>>(url, params as Record<string, any> | undefined, opts),
    unwrap: (payload) => (payload as R<T>).data,
  });
}
