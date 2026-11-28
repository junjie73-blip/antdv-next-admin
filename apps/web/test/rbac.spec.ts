/**
 * RBAC 模块单元测试：权限注册反查、hasPermission、关联表差集同步、数据范围过滤。
 *
 * 刻意不 import routes.generated.ts：路由权限在 defineRoute 求值时登记，
 * 这里直接 import 涉及的 handler 即可，避免依赖团队最后统一生成的路由清单。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { hasPermission, PermissionCode } from '../server/contracts/permissions';
import { filterByDataScope } from '../server/middleware/data-scope';
import {
  clearPermissionRegistry,
  requiredPermissionsFor,
} from '../server/permission-registry';
import { accounts } from '../server/utils/accounts';

// 必须早于任何动态 import：运行时依赖（security-advanced 等）在模块求值时就会打开 DB
process.env.DB_FILE = ':memory:';

type PermissionModule = typeof import('../server/utils/db/permission');
type DataStore = import('../server/utils/db/sqlite/store').DataStore;

let perm: PermissionModule;
let getStore: () => DataStore;
let closeDb: () => void;
let resetStoreForTest: () => void;

beforeAll(async () => {
  const connection = await import('../server/utils/db/sqlite/connection');
  const runtime = await import('../server/utils/db/sqlite/runtime');
  closeDb = connection.closeDb;
  getStore = runtime.getStore;
  resetStoreForTest = runtime.resetStoreForTest;

  resetStoreForTest();
  const { initializeDatabase } = await import('../server/db-init');
  initializeDatabase();

  perm = await import('../server/utils/db/permission');

  clearPermissionRegistry();
  await import('../server/api/system/permission/index.get');
  await import('../server/api/system/user/[id]/roles.get');
  await import('../server/api/system/role/[id]/permissions.put');
});

afterAll(() => {
  closeDb();
  resetStoreForTest();
  delete process.env.DB_FILE;
});

describe('权限注册与反查', () => {
  it('静态路径命中声明的权限码', () => {
    expect(requiredPermissionsFor('GET', '/system/permission')).toEqual([
      PermissionCode.PERMISSION_LIST,
    ]);
    expect(requiredPermissionsFor('PUT', '/system/role/3/permissions')).toEqual([
      PermissionCode.PERMISSION_ASSIGN,
    ]);
  });

  it('动态路径 /system/user/9/roles 命中 /system/user/:id/roles', () => {
    expect(requiredPermissionsFor('GET', '/system/user/9/roles')).toEqual([
      PermissionCode.ROLE_ASSIGN,
    ]);
    expect(requiredPermissionsFor('GET', '/system/user/abc/roles')).toEqual([
      PermissionCode.ROLE_ASSIGN,
    ]);
  });
});

describe('hasPermission', () => {
  it('admin 的通配码命中任意权限', () => {
    expect(hasPermission(accounts[0], 'system:permission:list')).toBe(true);
    expect(hasPermission(accounts[0], 'any:custom:code')).toBe(true);
  });

  it('非通配账号只命中精确权限码', () => {
    expect(hasPermission(accounts[1], 'system:role:list')).toBe(true);
    expect(hasPermission(accounts[1], 'system:permission:list')).toBe(false);
  });
});

describe('syncRolePermissionLinks', () => {
  it('按差集增删关联，重复 id 只落一条', () => {
    const store = getStore();
    store.insert('tb_role', {
      id: 9001,
      code: 'rbac_test_role',
      name: 'RBAC 测试角色',
      description: '',
      sort: 0,
      status: 1,
      menuIds: [],
      createdAt: '2026-01-01 00:00:00',
    });
    for (const id of [9101, 9102, 9103]) {
      store.insert('tb_permission', {
        id,
        code: `rbac:test:${id}`,
        name: `测试权限${id}`,
        module: 'rbac',
        type: 'api',
        resource: 'test',
        action: 'list',
        description: '',
        scope: 'all',
        status: '1',
        sortOrder: id,
        updatedAt: '2026-01-01 00:00:00',
      });
    }

    expect(perm.rolePermissionIds(9001)).toEqual([]);

    perm.syncRolePermissionLinks(9001, [9101, 9102, 9102]);
    expect(perm.rolePermissionIds(9001).sort((a, b) => a - b)).toEqual([
      9101, 9102,
    ]);
    expect(perm.userPermissionCodes([9001]).sort()).toEqual([
      'rbac:test:9101',
      'rbac:test:9102',
    ]);

    // 去掉 9101、新增 9103：只改差集，不重建整张关联
    perm.syncRolePermissionLinks(9001, [9102, 9103]);
    expect(perm.rolePermissionIds(9001).sort((a, b) => a - b)).toEqual([
      9102, 9103,
    ]);

    perm.syncRolePermissionLinks(9001, []);
    expect(perm.rolePermissionIds(9001)).toEqual([]);
  });
});

describe('filterByDataScope', () => {
  const actor = accounts[0];
  const items = [
    { id: 1, owner: 'admin', deptId: 2 },
    { id: 2, owner: 'custom', deptId: 2 },
    { id: 3, owner: 'staff', deptId: 3 },
  ];

  it('all 返回全量', () => {
    expect(filterByDataScope(items, 'all', { actor, deptIds: [2] })).toEqual(
      items,
    );
  });

  it('self 只留归属人是当前操作者的行', () => {
    expect(filterByDataScope(items, 'self', { actor, deptIds: [2] })).toEqual([
      items[0],
    ]);
  });

  it('dept 只留部门命中的行', () => {
    expect(filterByDataScope(items, 'dept', { actor, deptIds: [2] })).toEqual([
      items[0],
      items[1],
    ]);
  });

  it('custom = 本人或可见部门', () => {
    expect(filterByDataScope(items, 'custom', { actor, deptIds: [2] })).toEqual([
      items[0],
      items[1],
    ]);
  });

  it('支持自定义归属人 / 部门字段名', () => {
    const renamed = [
      { creator: 'admin', orgId: 5 },
      { creator: 'other', orgId: 5 },
    ];
    expect(
      filterByDataScope(renamed, 'self', {
        actor,
        ownerField: 'creator',
        deptField: 'orgId',
      }),
    ).toEqual([renamed[0]]);
    expect(
      filterByDataScope(renamed, 'dept', {
        actor,
        deptIds: [5],
        ownerField: 'creator',
        deptField: 'orgId',
      }),
    ).toEqual(renamed);
  });
});
