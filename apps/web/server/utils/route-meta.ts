/**
 * 路由元信息纯函数
 *
 * 提供接口方法、分组、接口标识等无副作用的工具函数，供运行时层与审计使用。
 * 不依赖 HTTP 框架运行时，便于单元测试直接覆盖。
 */

/** 标准 HTTP 方法集合，与 HTTP 方法保持一致 */
export const HTTP_METHODS = [
  'DELETE',
  'GET',
  'HEAD',
  'OPTIONS',
  'PATCH',
  'POST',
  'PUT',
] as const;

export type HttpMethod = (typeof HTTP_METHODS)[number];

/** getQuery / router params 的值可能是数组（同名多值），归一为字符串 */
export function normalizeValues(
  record: Record<string, string | string[] | undefined>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(record).map(([name, value]) => [
      name,
      Array.isArray(value) ? value.join(',') : (value ?? ''),
    ]),
  );
}

/** 接口标识，如 `[GET]/system/user/list` */
export function keyOf(method: string, url: string): string {
  return `[${method.toUpperCase()}]${url}`;
}

/** 分组取路径前两段：/system/user/list → system/user */
export function moduleOf(path: string): string {
  const segments = path.split('/').filter(Boolean);
  return segments.length > 0 ? segments.slice(0, 2).join('/') : 'root';
}

/** 校验并归一化方法名（默认 GET） */
export function methodOf(method?: string): HttpMethod {
  const upper = (method ?? 'GET').toString().toUpperCase();
  return (HTTP_METHODS as readonly string[]).includes(upper)
    ? (upper as HttpMethod)
    : 'GET';
}
