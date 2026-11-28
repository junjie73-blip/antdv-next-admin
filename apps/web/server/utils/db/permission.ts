/**
 * 权限点数据层（基于 SQLite 的真实数据层）
 *
 * - `PERMISSION_DB` 由 `defineCollection` 提供透明代理：push / 索引赋值 /
 *   属性赋值都落库，handler 按普通数组读写即可；
 * - `tb_permission` 由 db-init 统一建表，内置权限点由 `BUILTIN_PERMISSIONS`
 *   提供种子（seed 生成由启动侧统一处理，本模块只导出常量，不自己播种）；
 * - `tb_role_permission` 是 role ↔ permission 的唯一真源，写入差集同步，
 *   与 `utils/db/role.ts::syncRoleMenuLinks` 保持同一套语义（软删除、无重复）。
 */

import { permissionOf, PermissionCode } from '../../contracts/permissions';

import { defineCollection, getStore, nextBizId } from './sqlite';

/** 接口级 / 数据级权限点（字段与 schema.ts 的 tb_permission 一一对应） */
export interface PermissionItem {
  /** 业务 id */
  id: number;
  /** 权限码 `模块:资源:动作`，与 contracts/permissions.ts 共用 */
  code: string;
  /** 展示名称 */
  name: string;
  /** 一级模块：system / job / approval / demo ... */
  module: string;
  /** 权限类型：api（接口）/ menu（菜单）/ button（按钮） */
  type: string;
  /** 资源标识，如 user / role / dept */
  resource: string;
  /** 动作标识，如 list / add / edit / remove / assign */
  action: string;
  /** 说明 */
  description: string;
  /** 数据范围：all / custom / dept / self */
  scope: string;
  /** 1 启用 / 0 停用（库内为文本列，对外保持字符串口径） */
  status: string;
  /** 展示排序 */
  sortOrder: number;
  /** 更新时间 */
  updatedAt: string;
}

export const PERMISSION_DB: PermissionItem[] = defineCollection<PermissionItem>({
  table: 'tb_permission',
});

/** 新增权限点 id：取库内 max+1，无模块级自增状态，重启不撞号 */
export function nextPermissionId(): number {
  return nextBizId('tb_permission');
}

/* ------------------------------------------------------------------ */
/* 内置权限点种子                                                        */
/* ------------------------------------------------------------------ */

interface BuiltinPermissionSpec {
  /** 权限码：优先直接取 PermissionCode，缺失组合用 permissionOf 派生 */
  code: string;
  /** 中文展示名 */
  name: string;
  /** 可选：按钮 / 菜单类权限点，默认 api */
  type?: string;
  /** 可选：数据范围，默认 all */
  scope?: string;
}

/** 从权限码拆出 module / resource / action，保证三字段与 code 始终一致 */
function splitCode(code: string): Pick<
  PermissionItem,
  'module' | 'resource' | 'action'
> {
  const parts = code.split(':');
  const module = parts[0] ?? 'system';
  const resource = parts.length >= 3 ? (parts[1] ?? module) : module;
  const action = parts[parts.length - 1] ?? '';
  return { module, resource, action };
}

/** 固定更新时间：内置种子与 DB_FILE 无关，便于快照比对 */
const BUILTIN_UPDATED_AT = '2026-01-01 00:00:00';

/**
 * 内置权限点定义。
 *
 * 覆盖 user / role / permission / dept / post / file / approval / job / log
 * 各模块的 list / add / edit / remove / assign（部分资源如文件、审批使用
 * 语义等价的 upload / save / action / withdraw 码，并补齐 assign 组合）。
 * `PermissionCode` 未定义的组合统一走 `permissionOf` 派生，避免手写字符串。
 */
const BUILTIN_SPECS: readonly BuiltinPermissionSpec[] = [
  // 用户管理
  { code: PermissionCode.USER_LIST, name: '用户列表' },
  { code: PermissionCode.USER_QUERY, name: '用户查询' },
  { code: PermissionCode.USER_ADD, name: '新增用户' },
  { code: PermissionCode.USER_EDIT, name: '编辑用户' },
  { code: PermissionCode.USER_REMOVE, name: '删除用户' },
  { code: permissionOf('system:user', 'assign'), name: '分配用户角色' },
  // 角色管理
  { code: PermissionCode.ROLE_LIST, name: '角色列表' },
  { code: PermissionCode.ROLE_QUERY, name: '角色查询' },
  { code: PermissionCode.ROLE_ADD, name: '新增角色' },
  { code: PermissionCode.ROLE_EDIT, name: '编辑角色' },
  { code: PermissionCode.ROLE_REMOVE, name: '删除角色' },
  { code: PermissionCode.ROLE_ASSIGN, name: '分配角色' },
  // 权限点管理
  { code: PermissionCode.PERMISSION_LIST, name: '权限点列表' },
  { code: PermissionCode.PERMISSION_ASSIGN, name: '分配权限' },
  // 部门管理
  { code: PermissionCode.DEPT_LIST, name: '部门列表' },
  { code: PermissionCode.DEPT_ADD, name: '新增部门' },
  { code: PermissionCode.DEPT_EDIT, name: '编辑部门' },
  { code: PermissionCode.DEPT_REMOVE, name: '删除部门' },
  { code: permissionOf('system:dept', 'assign'), name: '分配部门' },
  // 岗位管理
  { code: PermissionCode.POST_LIST, name: '岗位列表' },
  { code: PermissionCode.POST_ADD, name: '新增岗位' },
  { code: PermissionCode.POST_EDIT, name: '编辑岗位' },
  { code: PermissionCode.POST_REMOVE, name: '删除岗位' },
  { code: permissionOf('system:post', 'assign'), name: '分配岗位' },
  // 文件管理（upload 等价于 add，download / edit 为细粒度补充）
  { code: PermissionCode.FILE_LIST, name: '文件列表' },
  { code: PermissionCode.FILE_UPLOAD, name: '上传文件' },
  { code: PermissionCode.FILE_DOWNLOAD, name: '下载文件' },
  { code: permissionOf('system:file', 'add'), name: '新增文件' },
  { code: permissionOf('system:file', 'edit'), name: '编辑文件' },
  { code: PermissionCode.FILE_REMOVE, name: '删除文件' },
  { code: permissionOf('system:file', 'assign'), name: '分配文件' },
  // 审批管理（save 等价于 add，action / withdraw 对应 edit / remove）
  { code: PermissionCode.APPROVAL_LIST, name: '我的审批列表' },
  { code: PermissionCode.APPROVAL_SAVE, name: '发起审批' },
  { code: PermissionCode.APPROVAL_ACTION, name: '审批处理' },
  { code: PermissionCode.APPROVAL_WITHDRAW, name: '撤回审批' },
  { code: permissionOf('approval:mine', 'add'), name: '新增审批' },
  { code: permissionOf('approval:mine', 'edit'), name: '编辑审批' },
  { code: permissionOf('approval:mine', 'remove'), name: '删除审批' },
  { code: permissionOf('approval:mine', 'assign'), name: '分配审批' },
  { code: PermissionCode.APPROVAL_TEMPLATE_LIST, name: '审批模板列表' },
  { code: PermissionCode.APPROVAL_TEMPLATE_SAVE, name: '保存审批模板' },
  { code: PermissionCode.APPROVAL_TEMPLATE_REMOVE, name: '删除审批模板' },
  // 定时任务
  { code: PermissionCode.JOB_LIST, name: '任务列表' },
  { code: PermissionCode.JOB_ADD, name: '新增任务' },
  { code: PermissionCode.JOB_EDIT, name: '编辑任务' },
  { code: PermissionCode.JOB_REMOVE, name: '删除任务' },
  { code: permissionOf('job', 'assign'), name: '分配任务' },
  { code: PermissionCode.JOB_RUN, name: '执行任务' },
  // 日志管理（只读资源，仍补齐完整动作码供自定义角色配置）
  { code: PermissionCode.LOG_LIST, name: '日志列表' },
  { code: permissionOf('system:log', 'add'), name: '新增日志' },
  { code: permissionOf('system:log', 'edit'), name: '编辑日志' },
  { code: permissionOf('system:log', 'remove'), name: '删除日志' },
  { code: permissionOf('system:log', 'assign'), name: '分配日志' },
];

/** 默认权限点种子：id 按定义顺序递增，供启动侧生成 SEED_SQL 使用 */
export const BUILTIN_PERMISSIONS: readonly PermissionItem[] = BUILTIN_SPECS.map(
  (spec, index) => ({
    id: index + 1,
    code: spec.code,
    name: spec.name,
    ...splitCode(spec.code),
    type: spec.type ?? 'api',
    description: `${spec.name}（${spec.code}）`,
    scope: spec.scope ?? 'all',
    status: '1',
    sortOrder: (index + 1) * 10,
    updatedAt: BUILTIN_UPDATED_AT,
  }),
);

/** 内置权限点 code 集合：删除接口用它保护种子权限点 */
export const BUILTIN_PERMISSION_CODES: ReadonlySet<string> = new Set(
  BUILTIN_PERMISSIONS.map((item) => item.code),
);

/* ------------------------------------------------------------------ */
/* 角色 ↔ 权限关联表                                                     */
/* ------------------------------------------------------------------ */

/** 取角色已关联的权限 id（未带 includeDeleted，软删关联不会返回） */
export function rolePermissionIds(roleId: number): number[] {
  return getStore()
    .links('tb_role_permission', roleId)
    .map((link) => Number(link.permission_id))
    .filter((id) => Number.isFinite(id));
}

/**
 * 角色 ↔ 权限关系写入中间表（差集增删，语义同 `syncRoleMenuLinks`）。
 * 业务行不冗余 permissionIds：关联表是唯一真源，避免双写不一致。
 */
export function syncRolePermissionLinks(
  roleId: number,
  permissionIds: number[],
): void {
  const store = getStore();
  const active = rolePermissionIds(roleId).map(String);
  const wanted = [...new Set(permissionIds)].map(String);
  for (const id of active) {
    if (!wanted.includes(id)) store.unlink('tb_role_permission', roleId, id);
  }
  for (const id of wanted) {
    if (!active.includes(id)) store.link('tb_role_permission', roleId, id);
  }
}

/**
 * 按角色 id 汇总其可用权限码（仅启用中的权限点）。
 * 用户信息仍以 `resolveAccount` 为准，本函数供角色配置回显 / 服务端二次校验使用。
 */
export function userPermissionCodes(roleIds: number[]): string[] {
  const permissionIds = new Set<number>();
  for (const roleId of roleIds) {
    for (const id of rolePermissionIds(roleId)) permissionIds.add(id);
  }
  const codes: string[] = [];
  for (const item of PERMISSION_DB) {
    if (permissionIds.has(item.id) && item.status === '1') codes.push(item.code);
  }
  return codes;
}
