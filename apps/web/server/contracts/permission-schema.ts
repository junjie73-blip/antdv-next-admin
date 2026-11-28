/**
 * RBAC 权限管理模块的入参 schema。
 *
 * 单独成文件而不是塞进 models.ts：权限点 CRUD 与 role/user 分配接口共用
 * 同一套 id / 状态 / 关联 id 数组口径，避免各 handler 手写重复校验。
 * 本文件不放任何 .ts 到 server/api 下，因此不会被路由生成器误当成 handler。
 */

import { z } from 'zod';

import { optionalString, requiredString } from './validation';

/** 状态兼容字符串 '0'/'1' 与数字 0/1，对外统一转成字符串（与 tb_permission.status 一致） */
export const permissionStatusSchema = z
  .union([
    z.enum(['0', '1']),
    z.coerce
      .number()
      .refine((value) => value === 0 || value === 1, '状态只能是 0（停用）或 1（启用）'),
  ])
  .transform((value) => String(value));

/** GET /system/permission 的筛选参数（分页字段透传给 paginateList） */
export const permissionQuerySchema = z
  .object({
    keyword: optionalString('关键字', 128),
    module: optionalString('模块', 64),
    type: optionalString('类型', 32),
    status: permissionStatusSchema.optional(),
  })
  .passthrough();

/** 新增 / 编辑权限点的公共字段 */
export const permissionSaveSchema = z.object({
  code: requiredString('权限码', 128),
  name: requiredString('权限名称', 64),
  module: requiredString('所属模块', 64),
  type: optionalString('权限类型', 32).default('api'),
  resource: optionalString('资源标识', 64).default(''),
  action: optionalString('动作标识', 32).default(''),
  description: optionalString('说明', 256).default(''),
  scope: z
    .enum(['all', 'custom', 'dept', 'self'])
    .default('all'),
  status: permissionStatusSchema.default('1'),
  sortOrder: z.coerce.number().int('排序值必须是整数').min(0).default(0),
});

export type PermissionSaveDto = z.output<typeof permissionSaveSchema>;

/** 编辑权限点：所有字段可选，只更新传入的字段 */
export const permissionUpdateSchema = permissionSaveSchema.partial();

/** 路由参数 :id */
export const idParamSchema = z.object({
  id: z.coerce
    .number({ invalid_type_error: 'id 必须是数字' })
    .int('id 必须是整数')
    .positive('id 必须大于 0'),
});

/** PUT /system/user/:id/roles */
export const roleIdsSchema = z.object({
  roleIds: z
    .array(
      z.coerce
        .number({ invalid_type_error: 'roleIds 必须是数字数组' })
        .int('roleId 必须是整数')
        .positive('roleId 必须大于 0'),
    )
    .default([]),
});

/** PUT /system/role/:id/permissions */
export const permissionIdsSchema = z.object({
  permissionIds: z
    .array(
      z.coerce
        .number({ invalid_type_error: 'permissionIds 必须是数字数组' })
        .int('permissionId 必须是整数')
        .positive('permissionId 必须大于 0'),
    )
    .default([]),
});
