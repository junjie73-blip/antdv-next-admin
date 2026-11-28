type ProxyList = [string, string][];
interface ProxyTarget {
  target: string;
  changeOrigin: boolean;
  ws: boolean;
  rewrite: (path: string) => string;
  secure?: boolean;
}
type ProxyTargetList = Record<string, ProxyTarget>;

export function createProxy(list: ProxyList = []): ProxyTargetList {
  const ret: ProxyTargetList = {};
  for (const [prefix, target] of list) {
    // oxlint-disable-next-line unicorn/prefer-string-starts-ends-with
    const isHttps = /^https:\/\//.test(target);
    ret[prefix] = {
      target,
      changeOrigin: true,
      ws: target.startsWith('ws'),
      rewrite: (path: string) => path.replace(new RegExp(`^${prefix}`), ''),
      ...(isHttps ? { secure: false } : {}),
    };
  }
  return ret;
}

/**
 * 用户配置的代理表。
 *
 * 后端已改由应用自己的 Hono 中间层（`hono-dev-server`）在 vite dev 内同源处理，
 * 这里不再注入 `/api` 反向代理，避免出现"已接管但请求又被转走"的双路径。
 */
export function createServerProxy(
  _envConfig: Record<string, any>,
  proxyList?: ProxyList,
): ProxyTargetList {
  return createProxy(proxyList);
}
