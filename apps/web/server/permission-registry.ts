/**
 * 接口级权限注册表。
 *
 * defineRoute 在模块求值时把 { method, path, permission } 登记进来，
 * rbac 中间件在请求到达时按 method + path 反查所需权限码并统一校验。
 * 这样权限声明与业务 handler 解耦：新增接口只需在 defineRoute 上写 permission。
 *
 * 动态段（/system/user/:id）转成正则匹配，静态路径优先。
 */

export interface PermissionRoute {
  method: string;
  source: string;
  pattern: RegExp;
  permission: string[];
}

const registry: PermissionRoute[] = [];

function patternOf(path: string): RegExp {
  const escaped = path
    .split('/')
    .map((segment) => {
      if (segment.startsWith(':')) return '([^/]+)';
      return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  return new RegExp(`^${escaped}/?$`);
}

/** 注册或覆盖一条路由的权限要求 */
export function registerRoutePermission(
  method: string,
  path: string,
  permission: string[],
): void {
  const upper = method.toUpperCase();
  const existing = registry.findIndex(
    (item) => item.method === upper && item.source === path,
  );
  const entry: PermissionRoute = {
    method: upper,
    source: path,
    pattern: patternOf(path),
    permission: [...permission],
  };
  if (existing >= 0) registry[existing] = entry;
  else registry.push(entry);
}

/**
 * 查询请求所需的权限码。
 * 静态路径优先于动态段；命中多条时合并权限（任一满足即可，语义与 requirePermission 一致）。
 */
export function requiredPermissionsFor(method: string, path: string): string[] {
  const upper = method.toUpperCase();
  const clean = path.split('?')[0]!.replace(/^\/api/, '');
  const matched = registry.filter(
    (item) => item.method === upper && item.pattern.test(clean),
  );
  if (!matched.length) return [];
  // 静态声明优先级最高：source 中不含 ':'
  const staticFirst = [...matched].sort((a, b) => {
    const aDynamic = a.source.includes(':') ? 1 : 0;
    const bDynamic = b.source.includes(':') ? 1 : 0;
    return aDynamic - bDynamic;
  });
  return [...new Set(staticFirst[0]!.permission)];
}

/** 诊断用：已登记的路由权限清单 */
export function listPermissionRoutes(): ReadonlyArray<{
  method: string;
  path: string;
  permission: string[];
}> {
  return registry.map((item) => ({
    method: item.method,
    path: item.source,
    permission: [...item.permission],
  }));
}

/** 清空注册表（仅测试使用） */
export function clearPermissionRegistry(): void {
  registry.length = 0;
}
