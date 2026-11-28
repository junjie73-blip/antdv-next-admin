import { copyFileSync, existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, expect, it } from 'vitest';

const root = resolve(process.cwd());
const tempDb = resolve(root, '.data/__migration_verify.sqlite');
const oldDb = resolve(root, '.data/app.sqlite');

afterAll(() => {
  for (const suffix of ['', '-shm', '-wal']) {
    if (existsSync(tempDb + suffix)) rmSync(tempDb + suffix, { force: true });
  }
});

it('启动后强类型结构就绪且内置数据完整（旧结构库会自动重建）', async () => {
  copyFileSync(oldDb, tempDb);
  process.env.DB_FILE = tempDb;
  const { initializeDatabase } = await import('../server/db-init');
  const { getDb, closeDb } = await import('../server/utils/db/sqlite/connection');
  initializeDatabase();
  const db = getDb();

  const cols = db.prepare('PRAGMA table_info(tb_user)').all() as Array<{ name: string }>;
  const names = cols.map((c) => c.name);
  expect(names).toContain('tenant_id');
  expect(names).toContain('username');
  expect(names).toContain('deptId');

  const count = (t: string) => Number((db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n);
  expect(count('tb_user')).toBe(51);
  expect(count('tb_role')).toBe(6);
  expect(count('tb_approval_level')).toBe(6);
  expect(count('tb_user_dept')).toBe(50);
  expect(count('tb_user_role')).toBe(36);
  expect(count('tb_role_menu')).toBe(25);

  const fk = db.prepare('PRAGMA foreign_key_list(tb_user_role)').all() as Array<{ from: string; table: string }>;
  expect(fk.map((f) => `${f.from}->${f.table}`)).toContain('role_id->tb_role');

  const admin = db.prepare('SELECT username, tenant_id FROM tb_user WHERE id = 1').get() as {
    username: string;
    tenant_id: string;
  };
  expect(admin.username).toBe('admin');
  expect(admin.tenant_id).toBe('default');

  closeDb();
  delete process.env.DB_FILE;
});

it('insert/update 同步刷新强类型列，data JSON 仍为业务真源', async () => {
  process.env.DB_FILE = ':memory:';
  const { initializeDatabase } = await import('../server/db-init');
  const { getDb, closeDb } = await import('../server/utils/db/sqlite/connection');
  const { getStore } = await import('../server/utils/db/sqlite/runtime');
  initializeDatabase();
  const db = getDb();
  const store = getStore();

  const pk = store.insert('tb_user', {
    id: 90001,
    username: 'typed_probe',
    nickName: '探针',
    deptId: 2,
    roles: ['普通用户'],
    status: 1,
  });
  let row = db.prepare('SELECT username, "deptId", roles, data FROM tb_user WHERE _pk = ?').get(pk) as {
    username: string;
    deptId: number;
    roles: string;
    data: string;
  };
  expect(row.username).toBe('typed_probe');
  expect(row.deptId).toBe(2);
  expect(JSON.parse(row.roles)).toEqual(['普通用户']);
  expect(JSON.parse(row.data).username).toBe('typed_probe');

  expect(store.update('tb_user', 90001, { username: 'typed_updated' })).toBe(true);
  row = db.prepare('SELECT username, data FROM tb_user WHERE _pk = ?').get(pk) as {
    username: string;
    data: string;
  };
  expect(row.username).toBe('typed_updated');
  expect(JSON.parse(row.data).username).toBe('typed_updated');

  closeDb();
  delete process.env.DB_FILE;
});
