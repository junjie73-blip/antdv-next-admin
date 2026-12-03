/**
 * 应用数据SQLite化守卫：
 * - tb_app_data 统一承载报表 / 图表 / 监控快照 / 配置面板 / 详情元数据 / 字段标签；
 * - utils/db 不再内嵌任何记录型数据字面量；
 * - 派生选项（部门 / 角色 / 上传人 / 内置权限码）来自 SQL 真源。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { expect, it } from 'vitest';

const root = resolve(process.cwd());

it('tb_app_data 包含全部内置数据集且结构正确', async () => {
  const { getDb } = await import('../server/utils/db/sqlite/connection');
  const db = getDb();

  const keys = (
    db.prepare('SELECT id FROM tb_app_data ORDER BY id').all() as Array<{ id: string }>
  ).map((r) => r.id);
  expect(keys).toEqual([
    'builtin_permission_codes',
    'chart_widgets',
    'config_defaults',
    'config_panels',
    'field_labels',
    'monitor_snapshot',
    'record_modules',
    'report_datasets',
  ]);

  const { readAppData } = await import('../server/utils/db/sqlite/app-data');
  expect(readAppData<unknown[]>('report_datasets')).toHaveLength(4);
  expect(readAppData<unknown[]>('chart_widgets')).toHaveLength(7);
  expect(readAppData<unknown[]>('config_panels')).toHaveLength(7);
  expect(readAppData<string[]>('builtin_permission_codes')).toHaveLength(55);
  expect(readAppData<{ healthScore: number }>('monitor_snapshot').healthScore).toBeGreaterThan(0);
});

it('utils/db 仓储不再内嵌记录型数据字面量', () => {
  const files = [
    'server/utils/db/enterprise.ts',
    'server/utils/db/user.ts',
    'server/utils/db/permission.ts',
    'server/utils/db/monitor.ts',
    'server/utils/db/file.ts',
    'server/utils/db/post.ts',
  ];
  const banned = [
    'REPORT_DATASETS',
    'CHART_WIDGETS',
    'DEPT_LIST',
    'ROLE_OPTIONS',
    'BUILTIN_PERMISSIONS',
    'BUILTIN_PERMISSION_CODES',
    'MONITOR_SNAPSHOT',
    'CONFIG_PANELS',
    'CONFIG_DEFAULTS',
    'RECORD_MODULES',
    'FIELD_LABELS',
    'UPLOADERS',
    'DEPT_MAP',
  ];
  for (const file of files) {
    const src = readFileSync(resolve(root, file), 'utf8');
    for (const symbol of banned) {
      expect(src, `${file} 不应再声明 ${symbol}`).not.toContain(`export const ${symbol}`);
    }
  }
});

it('派生选项来自 SQLite 真源（部门 / 角色 / 上传人 / 内置权限码）', async () => {
  const { getDeptOptions, getRoleOptions } = await import('../server/utils/db/user');
  const { getDeptName } = await import('../server/utils/db/post');
  const { getDefaultUploader } = await import('../server/utils/db/file');
  const { getBuiltinPermissionCodes } = await import('../server/utils/db/permission');

  const depts = getDeptOptions();
  expect(depts.length).toBeGreaterThanOrEqual(18);
  expect(depts.every((d) => d.name)).toBe(true);
  expect(getDeptName(1)).toBe('总公司');

  const roles = getRoleOptions();
  expect(roles.length).toBeGreaterThanOrEqual(6);
  expect(roles.some((r) => r.label === '超级管理员')).toBe(true);

  expect(getDefaultUploader().name).toBeTruthy();
  expect(getBuiltinPermissionCodes().has('system:user:list')).toBe(true);
});
