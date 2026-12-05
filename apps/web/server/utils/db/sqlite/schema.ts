/**
 * SQLite 表结构单一真源（DDL 常量）。
 *
 * 设计范式对标生产级 ORM（Prisma）：强类型列 + 显式外键关联 + tenant_id 租户隔离。
 * - 物理主键 `_pk TEXT PRIMARY KEY`（cuid2），业务 id 存 `biz_id TEXT UNIQUE`；
 * - 业务字段按类型落成真实列（TEXT / REAL / INTEGER / JSON），可索引、可 SQL 查询；
 * - `data` 列保留完整 JSON 作为兜底：承载未登记的扩展字段，保证旧 handler 零回归；
 * - 所有实体表 / 关联表带 `tenant_id` 与软删除列 `deleted` / `deleted_at`；
 * - 关联表以 FOREIGN KEY ... REFERENCES biz_id 表达显式关系（对标 Prisma @relation）。
 *
 * ⚠️ 本文件必须保持「零 import」：DDL 生成与启动初始化都直接 import 这些常量，
 * 不能出现无后缀相对导入，否则 node 原生 type-strip 与服务端构建会解析失败。
 */

/** 播种版本戳：DDL 或种子规则变更后 +1，服务启动检测不匹配会自动重建 */
export const SEED_VERSION = 14;

/** 元数据表：存放 seed_version 等 */
export const META_TABLE = '__meta';

/** 默认租户（当前为单租户部署；多租户时由 tenant-resolver 注入） */
export const DEFAULT_TENANT_ID = 'default';

/** 可变实体表清单 */
export const ENTITY_TABLES = [
  'tb_user',
  'tb_dept',
  'tb_role',
  'tb_post',
  'tb_dict_type',
  'tb_dict_item',
  'tb_notice',
  'tb_file',
  'tb_online',
  'tb_oper_log',
  'tb_login_log',
  'tb_client_log',
  'tb_captcha_log',
  'tb_settings',
  'tb_config',
  'tb_task',
  'tb_approval',
  'tb_approval_group',
  'tb_approval_instance',
  'tb_approval_level',
  'tb_ai_agent',
  'tb_ai_provider',
  'tb_ai_model',
  'tb_ai_knowledge',
  'tb_ai_flow',
  'tb_table_demo',
  'tb_security_event',
  'tb_security_alert',
  'tb_security_audit',
  'tb_security_mask_policy',
  'tb_security_ai_policy',
  'tb_security_ai_call',
  'tb_ai_cp_provider',
  'tb_ai_cp_prompt',
  'tb_ai_cp_context',
  'tb_ai_cp_trace',
  // RBAC：权限点（接口级 / 数据级），三级关联 user→role→permission
  'tb_permission',
  // 审批：自定义流程模板、审批任务（待办/已办）
  'tb_approval_template',
  'tb_approval_task',
  // 定时任务：任务定义与执行日志
  'tb_job',
  'tb_job_run',
  // 文件：分片上传会话
  'tb_upload_session',
  // 统一日志：全链路请求日志、错误异常日志
  'tb_request_log',
  'tb_error_log',
  // 可观测性：链路 span 树与慢 SQL 明细
  'tb_trace_span',
  'tb_slow_sql',
  // 应用数据：报表数据集 / 图表组件 / 监控快照 / 配置面板与默认值 / 详情元数据 / 字段标签
  // 统一以 JSON 落到 key → data，源码侧不再内嵌任何记录型数据
  'tb_app_data',
] as const;

export type EntityTable = (typeof ENTITY_TABLES)[number];

/**
 * 关联表定义：left / right 为业务列名，带 FOREIGN KEY 引用目标实体的 biz_id。
 * references 指向被关联实体表，onDelete 用 NO ACTION（业务删除是软删除，不触发级联）。
 */
export const LINK_TABLES = [
  { table: 'tb_user_dept', left: 'user_id', right: 'dept_id', leftRef: 'tb_user', rightRef: 'tb_dept' },
  { table: 'tb_user_role', left: 'user_id', right: 'role_id', leftRef: 'tb_user', rightRef: 'tb_role' },
  { table: 'tb_user_post', left: 'user_id', right: 'post_id', leftRef: 'tb_user', rightRef: 'tb_post' },
  { table: 'tb_role_menu', left: 'role_id', right: 'menu_id', leftRef: 'tb_role', rightRef: null },
  // RBAC 三级关联：role → permission（接口级权限点）
  { table: 'tb_role_permission', left: 'role_id', right: 'permission_id', leftRef: 'tb_role', rightRef: 'tb_permission' },
] as const;

export type LinkTable = (typeof LINK_TABLES)[number]['table'];

/** 通用系统列（所有实体表一致，对外只暴露 data 反序列化后的业务字段） */
export const ENTITY_COLUMNS = [
  '_pk', 'biz_id', 'tenant_id', 'data', 'deleted', 'deleted_at', 'created_at', 'updated_at',
] as const;

/**
 * 实体表强类型字段定义（单一真源，由 .data/app.sqlite 全量字段提取生成）。
 * kind: text→TEXT, real→REAL, integer→INTEGER, json→TEXT(JSON 编解码)。
 * 列名与业务对象字段名一致（camelCase），保证 data JSON 与强类型列一一映射。
 */
export interface FieldDef { name: string; kind: 'text' | 'real' | 'integer' | 'json'; }

export const ENTITY_FIELDS: Record<string, FieldDef[]> = {
  'tb_ai_agent': [
    { name: 'code', kind: 'text' },
    { name: 'description', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'name', kind: 'text' },
    { name: 'owner', kind: 'text' },
    { name: 'status', kind: 'text' },
    { name: 'tags', kind: 'json' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_ai_cp_context': [
    { name: 'id', kind: 'real' },
    { name: 'maskPii', kind: 'integer' },
    { name: 'maxHistory', kind: 'real' },
    { name: 'maxTokens', kind: 'real' },
    { name: 'name', kind: 'text' },
    { name: 'strategy', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_ai_cp_prompt': [
    { name: 'enabled', kind: 'integer' },
    { name: 'id', kind: 'real' },
    { name: 'name', kind: 'text' },
    { name: 'route', kind: 'text' },
    { name: 'system', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
    { name: 'variables', kind: 'json' },
    { name: 'version', kind: 'real' },
  ],
  'tb_ai_cp_provider': [
    { name: 'enabled', kind: 'integer' },
    { name: 'endpoint', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'keyRef', kind: 'text' },
    { name: 'keyTail', kind: 'text' },
    { name: 'models', kind: 'json' },
    { name: 'name', kind: 'text' },
    { name: 'protocol', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_ai_cp_trace': [
    { name: 'args', kind: 'text' },
    { name: 'createdAt', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'ms', kind: 'real' },
    { name: 'result', kind: 'text' },
    { name: 'route', kind: 'text' },
    { name: 'tokens', kind: 'real' },
    { name: 'tool', kind: 'text' },
    { name: 'traceId', kind: 'text' },
  ],
  'tb_ai_flow': [
    { name: 'code', kind: 'text' },
    { name: 'description', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'name', kind: 'text' },
    { name: 'nodeCount', kind: 'real' },
    { name: 'status', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
    { name: 'version', kind: 'real' },
  ],
  'tb_ai_knowledge': [
    { name: 'chunks', kind: 'real' },
    { name: 'code', kind: 'text' },
    { name: 'docs', kind: 'real' },
    { name: 'id', kind: 'real' },
    { name: 'name', kind: 'text' },
    { name: 'scope', kind: 'text' },
    { name: 'status', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
    { name: 'vectorModel', kind: 'text' },
    { name: 'vectors', kind: 'real' },
  ],
  'tb_ai_model': [
    { name: 'callsToday', kind: 'real' },
    { name: 'code', kind: 'text' },
    { name: 'context', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'name', kind: 'text' },
    { name: 'protocol', kind: 'text' },
    { name: 'providerId', kind: 'real' },
    { name: 'providerName', kind: 'text' },
    { name: 'status', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_ai_provider': [
    { name: 'code', kind: 'text' },
    { name: 'description', kind: 'text' },
    { name: 'endpoint', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'keyMasked', kind: 'text' },
    { name: 'keyStatus', kind: 'text' },
    { name: 'name', kind: 'text' },
    { name: 'protocol', kind: 'text' },
    { name: 'status', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_approval': [
    { name: 'amount', kind: 'text' },
    { name: 'applicant', kind: 'text' },
    { name: 'approver', kind: 'text' },
    { name: 'code', kind: 'text' },
    { name: 'date', kind: 'text' },
    { name: 'groupId', kind: 'real' },
    { name: 'id', kind: 'real' },
    { name: 'reason', kind: 'text' },
    { name: 'status', kind: 'text' },
    { name: 'title', kind: 'text' },
    { name: 'type', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_approval_group': [
    { name: 'code', kind: 'text' },
    { name: 'description', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'name', kind: 'text' },
    { name: 'owner', kind: 'text' },
    { name: 'processCount', kind: 'real' },
    { name: 'status', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_approval_instance': [
    { name: 'code', kind: 'text' },
    { name: 'duration', kind: 'text' },
    { name: 'finishedAt', kind: 'text' },
    { name: 'groupName', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'name', kind: 'text' },
    { name: 'node', kind: 'text' },
    { name: 'owner', kind: 'text' },
    { name: 'startTime', kind: 'text' },
    { name: 'status', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_approval_level': [
  ],
  'tb_captcha_log': [
    { name: 'code', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'ip', kind: 'text' },
    { name: 'location', kind: 'text' },
    { name: 'receiver', kind: 'text' },
    { name: 'result', kind: 'text' },
    { name: 'scene', kind: 'text' },
    { name: 'time', kind: 'text' },
    { name: 'type', kind: 'text' },
  ],
  'tb_client_log': [
    { name: 'id', kind: 'real' },
    { name: 'level', kind: 'text' },
    { name: 'message', kind: 'text' },
    { name: 'page', kind: 'text' },
    { name: 'source', kind: 'text' },
    { name: 'time', kind: 'text' },
    { name: 'traceId', kind: 'text' },
    { name: 'username', kind: 'text' },
  ],
  'tb_config': [
    { name: 'id', kind: 'text' },
    { name: 'values', kind: 'json' },
  ],
  'tb_dept': [
    { name: 'code', kind: 'text' },
    { name: 'createdAt', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'leader', kind: 'text' },
    { name: 'name', kind: 'text' },
    { name: 'parentId', kind: 'real' },
    { name: 'phone', kind: 'text' },
    { name: 'remark', kind: 'text' },
    { name: 'sortOrder', kind: 'real' },
    { name: 'status', kind: 'real' },
    { name: 'userCount', kind: 'real' },
  ],
  'tb_dict_item': [
  ],
  'tb_dict_type': [
    { name: 'id', kind: 'real' },
    { name: 'items', kind: 'json' },
    { name: 'remark', kind: 'text' },
    { name: 'status', kind: 'real' },
    { name: 'typeCode', kind: 'text' },
    { name: 'typeName', kind: 'text' },
  ],
  'tb_file': [
    { name: 'createdAt', kind: 'text' },
    { name: 'extension', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'isFolder', kind: 'integer' },
    { name: 'mimeType', kind: 'text' },
    { name: 'name', kind: 'text' },
    { name: 'parentId', kind: 'json' },
    { name: 'path', kind: 'text' },
    { name: 'size', kind: 'real' },
    { name: 'sizeDisplay', kind: 'text' },
    { name: 'type', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
    { name: 'uploader', kind: 'text' },
    { name: 'uploaderId', kind: 'real' },
  ],
  'tb_login_log': [
    { name: 'browser', kind: 'text' },
    { name: 'duration', kind: 'real' },
    { name: 'id', kind: 'real' },
    { name: 'ip', kind: 'text' },
    { name: 'location', kind: 'text' },
    { name: 'loginAccount', kind: 'text' },
    { name: 'loginTime', kind: 'text' },
    { name: 'message', kind: 'text' },
    { name: 'os', kind: 'text' },
    { name: 'status', kind: 'text' },
    { name: 'userAgent', kind: 'text' },
    { name: 'username', kind: 'text' },
  ],
  'tb_notice': [
    { name: 'content', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'priority', kind: 'real' },
    { name: 'readTime', kind: 'text' },
    { name: 'sender', kind: 'text' },
    { name: 'sendTime', kind: 'text' },
    { name: 'status', kind: 'real' },
    { name: 'title', kind: 'text' },
    { name: 'type', kind: 'real' },
  ],
  'tb_online': [
    { name: 'browser', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'ip', kind: 'text' },
    { name: 'location', kind: 'text' },
    { name: 'loginTime', kind: 'text' },
    { name: 'nickname', kind: 'text' },
    { name: 'os', kind: 'text' },
    { name: 'sessionId', kind: 'text' },
    { name: 'status', kind: 'real' },
    { name: 'tokenId', kind: 'text' },
    { name: 'username', kind: 'text' },
  ],
  'tb_oper_log': [
    { name: 'costTime', kind: 'real' },
    { name: 'errorMsg', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'jsonResult', kind: 'text' },
    { name: 'method', kind: 'text' },
    { name: 'operatorType', kind: 'real' },
    { name: 'operIp', kind: 'text' },
    { name: 'operLocation', kind: 'text' },
    { name: 'operName', kind: 'text' },
    { name: 'operParam', kind: 'text' },
    { name: 'operTime', kind: 'text' },
    { name: 'operType', kind: 'text' },
    { name: 'operUrl', kind: 'text' },
    { name: 'requestMethod', kind: 'text' },
    { name: 'status', kind: 'real' },
    { name: 'title', kind: 'text' },
  ],
  'tb_post': [
    { name: 'code', kind: 'text' },
    { name: 'createdAt', kind: 'text' },
    { name: 'deptId', kind: 'real' },
    { name: 'deptName', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'name', kind: 'text' },
    { name: 'remark', kind: 'text' },
    { name: 'sortOrder', kind: 'real' },
    { name: 'status', kind: 'real' },
    { name: 'userCount', kind: 'real' },
    { name: 'userIds', kind: 'json' },
  ],
  'tb_role': [
    { name: 'code', kind: 'text' },
    { name: 'createdAt', kind: 'text' },
    { name: 'description', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'menuIds', kind: 'json' },
    { name: 'name', kind: 'text' },
    { name: 'sort', kind: 'real' },
    { name: 'status', kind: 'real' },
  ],
  'tb_security_ai_call': [
    { name: 'action', kind: 'text' },
    { name: 'actor', kind: 'text' },
    { name: 'categories', kind: 'json' },
    { name: 'createdAt', kind: 'text' },
    { name: 'id', kind: 'text' },
    { name: 'level', kind: 'text' },
    { name: 'prompt', kind: 'text' },
    { name: 'traceId', kind: 'text' },
  ],
  'tb_security_ai_policy': [
    { name: 'action', kind: 'text' },
    { name: 'description', kind: 'text' },
    { name: 'enabled', kind: 'integer' },
    { name: 'id', kind: 'real' },
    { name: 'key', kind: 'text' },
    { name: 'name', kind: 'text' },
    { name: 'threshold', kind: 'real' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_security_alert': [
    { name: 'actions', kind: 'json' },
    { name: 'id', kind: 'text' },
    { name: 'level', kind: 'text' },
    { name: 'message', kind: 'text' },
    { name: 'source', kind: 'text' },
    { name: 'timestamp', kind: 'text' },
  ],
  'tb_security_audit': [
    { name: 'action', kind: 'text' },
    { name: 'actor', kind: 'text' },
    { name: 'createdAt', kind: 'text' },
    { name: 'detail', kind: 'text' },
    { name: 'id', kind: 'text' },
    { name: 'ip', kind: 'text' },
    { name: 'method', kind: 'text' },
    { name: 'path', kind: 'text' },
    { name: 'result', kind: 'text' },
    { name: 'risk', kind: 'text' },
    { name: 'traceId', kind: 'text' },
  ],
  'tb_security_event': [
    { name: 'createdAt', kind: 'text' },
    { name: 'description', kind: 'text' },
    { name: 'id', kind: 'text' },
    { name: 'level', kind: 'text' },
    { name: 'location', kind: 'text' },
    { name: 'sourceIp', kind: 'text' },
    { name: 'status', kind: 'text' },
    { name: 'title', kind: 'text' },
    { name: 'type', kind: 'text' },
  ],
  'tb_security_mask_policy': [
    { name: 'enabled', kind: 'integer' },
    { name: 'field', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'keepEnd', kind: 'real' },
    { name: 'keepStart', kind: 'real' },
    { name: 'scope', kind: 'text' },
    { name: 'type', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_settings': [
    { name: 'createdAt', kind: 'text' },
    { name: 'description', kind: 'text' },
    { name: 'enabled', kind: 'integer' },
    { name: 'group', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'key', kind: 'text' },
    { name: 'name', kind: 'text' },
    { name: 'type', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
    { name: 'value', kind: 'json' },
  ],
  'tb_table_demo': [
    { name: 'address', kind: 'text' },
    { name: 'age', kind: 'real' },
    { name: 'createdAt', kind: 'text' },
    { name: 'email', kind: 'text' },
    { name: 'id', kind: 'text' },
    { name: 'name', kind: 'text' },
    { name: 'phone', kind: 'text' },
    { name: 'status', kind: 'text' },
  ],
  'tb_task': [
    { name: 'createdAt', kind: 'text' },
    { name: 'dueDate', kind: 'text' },
    { name: 'id', kind: 'real' },
    { name: 'owner', kind: 'text' },
    { name: 'priority', kind: 'text' },
    { name: 'progress', kind: 'real' },
    { name: 'remark', kind: 'text' },
    { name: 'status', kind: 'text' },
    { name: 'title', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_user': [
    { name: 'avatar', kind: 'text' },
    { name: 'createdAt', kind: 'text' },
    { name: 'deptId', kind: 'real' },
    { name: 'deptName', kind: 'text' },
    { name: 'email', kind: 'text' },
    { name: 'gender', kind: 'real' },
    { name: 'id', kind: 'real' },
    { name: 'nickname', kind: 'text' },
    { name: 'phone', kind: 'text' },
    { name: 'remark', kind: 'text' },
    { name: 'roles', kind: 'json' },
    { name: 'status', kind: 'real' },
    { name: 'updatedAt', kind: 'text' },
    { name: 'username', kind: 'text' },
  ],

  // ---- RBAC：权限点 ----
  'tb_permission': [
    { name: 'id', kind: 'real' },
    { name: 'code', kind: 'text' },
    { name: 'name', kind: 'text' },
    { name: 'module', kind: 'text' },
    { name: 'type', kind: 'text' },
    { name: 'resource', kind: 'text' },
    { name: 'action', kind: 'text' },
    { name: 'description', kind: 'text' },
    { name: 'scope', kind: 'text' },
    { name: 'status', kind: 'text' },
    { name: 'sortOrder', kind: 'real' },
    { name: 'updatedAt', kind: 'text' },
  ],
  // ---- 审批：流程模板 / 审批任务 ----
  'tb_approval_template': [
    { name: 'id', kind: 'real' },
    { name: 'name', kind: 'text' },
    { name: 'code', kind: 'text' },
    { name: 'description', kind: 'text' },
    { name: 'status', kind: 'text' },
    { name: 'mode', kind: 'text' },
    { name: 'nodes', kind: 'json' },
    { name: 'owner', kind: 'text' },
    { name: 'version', kind: 'real' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_approval_task': [
    { name: 'id', kind: 'real' },
    { name: 'recordId', kind: 'real' },
    { name: 'instanceId', kind: 'real' },
    { name: 'nodeId', kind: 'text' },
    { name: 'title', kind: 'text' },
    { name: 'assignee', kind: 'text' },
    { name: 'status', kind: 'text' },
    { name: 'action', kind: 'text' },
    { name: 'comment', kind: 'text' },
    { name: 'actedAt', kind: 'text' },
    { name: 'dueAt', kind: 'text' },
    { name: 'round', kind: 'real' },
    { name: 'step', kind: 'real' },
    { name: 'updatedAt', kind: 'text' },
  ],
  // ---- 定时任务 ----
  'tb_job': [
    { name: 'id', kind: 'real' },
    { name: 'name', kind: 'text' },
    { name: 'code', kind: 'text' },
    { name: 'handler', kind: 'text' },
    { name: 'cron', kind: 'text' },
    { name: 'params', kind: 'json' },
    { name: 'enabled', kind: 'text' },
    { name: 'status', kind: 'text' },
    { name: 'overlap', kind: 'text' },
    { name: 'timeoutMs', kind: 'real' },
    { name: 'lastRunAt', kind: 'text' },
    { name: 'nextRunAt', kind: 'text' },
    { name: 'runCount', kind: 'real' },
    { name: 'failCount', kind: 'real' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_job_run': [
    { name: 'id', kind: 'real' },
    { name: 'jobId', kind: 'real' },
    { name: 'trigger', kind: 'text' },
    { name: 'status', kind: 'text' },
    { name: 'startedAt', kind: 'text' },
    { name: 'finishedAt', kind: 'text' },
    { name: 'durationMs', kind: 'real' },
    { name: 'result', kind: 'text' },
    { name: 'error', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
  ],
  // ---- 文件：分片上传会话 ----
  'tb_upload_session': [
    { name: 'id', kind: 'real' },
    { name: 'uploadId', kind: 'text' },
    { name: 'name', kind: 'text' },
    { name: 'mimeType', kind: 'text' },
    { name: 'size', kind: 'real' },
    { name: 'chunkSize', kind: 'real' },
    { name: 'totalChunks', kind: 'real' },
    { name: 'uploadedChunks', kind: 'json' },
    { name: 'storageKey', kind: 'text' },
    { name: 'path', kind: 'text' },
    { name: 'status', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
  ],
  // ---- 统一日志 ----
  'tb_request_log': [
    { name: 'id', kind: 'real' },
    { name: 'traceId', kind: 'text' },
    { name: 'method', kind: 'text' },
    { name: 'path', kind: 'text' },
    { name: 'status', kind: 'real' },
    { name: 'code', kind: 'real' },
    { name: 'level', kind: 'text' },
    { name: 'durationMs', kind: 'real' },
    { name: 'actor', kind: 'text' },
    { name: 'tenantId', kind: 'text' },
    { name: 'ip', kind: 'text' },
    { name: 'requestBody', kind: 'text' },
    { name: 'responseBody', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_error_log': [
    { name: 'id', kind: 'real' },
    { name: 'traceId', kind: 'text' },
    { name: 'level', kind: 'text' },
    { name: 'code', kind: 'real' },
    { name: 'message', kind: 'text' },
    { name: 'stack', kind: 'text' },
    { name: 'method', kind: 'text' },
    { name: 'path', kind: 'text' },
    { name: 'actor', kind: 'text' },
    { name: 'source', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_trace_span': [
    { name: 'id', kind: 'real' },
    { name: 'traceId', kind: 'text' },
    { name: 'spanId', kind: 'text' },
    { name: 'parentSpanId', kind: 'text' },
    { name: 'name', kind: 'text' },
    { name: 'kind', kind: 'text' },
    { name: 'startTime', kind: 'text' },
    { name: 'durationMs', kind: 'real' },
    { name: 'status', kind: 'real' },
    { name: 'level', kind: 'text' },
    { name: 'method', kind: 'text' },
    { name: 'path', kind: 'text' },
    { name: 'actor', kind: 'text' },
    { name: 'attributes', kind: 'text' },
    { name: 'updatedAt', kind: 'text' },
  ],
  'tb_slow_sql': [
    { name: 'id', kind: 'real' },
    { name: 'traceId', kind: 'text' },
    { name: 'spanId', kind: 'text' },
    { name: 'sql', kind: 'text' },
    { name: 'operation', kind: 'text' },
    { name: 'tableName', kind: 'text' },
    { name: 'params', kind: 'text' },
    { name: 'durationMs', kind: 'real' },
    { name: 'rowCount', kind: 'real' },
    { name: 'method', kind: 'text' },
    { name: 'path', kind: 'text' },
    { name: 'actor', kind: 'text' },
    { name: 'thresholdMs', kind: 'real' },
    { name: 'updatedAt', kind: 'text' },
  ],
  // 应用数据：key 存 biz_id，完整业务对象存 data JSON；value 不单独建列
  'tb_app_data': [
    { name: 'id', kind: 'text' },
  ],
};

const SQL_TYPE: Record<FieldDef['kind'], string> = {
  text: 'TEXT', real: 'REAL', integer: 'INTEGER', json: 'TEXT',
};

/** 把一张表的强类型字段转成 DDL 列声明（跳过与系统列同名的字段） */
function fieldColumns(table: string): string[] {
  const reserved = new Set<string>(ENTITY_COLUMNS);
  return (ENTITY_FIELDS[table] ?? [])
    .filter((d) => !reserved.has(d.name))
    // 字段名统一用双引号：规避 group/values/key/type 等 SQL 保留字
    .map((d) => `  "${d.name}"${' '.repeat(Math.max(1, 18 - d.name.length))}${SQL_TYPE[d.kind]},`);
}

/** 字段索引：高频过滤列（id 由 biz_id 唯一索引覆盖）单独建索引 */
function fieldIndexes(table: string): string[] {
  const indexed = new Set([
    'status', 'deptId', 'type', 'username', 'roleId', 'userId', 'applicantId', 'assigneeId',
    // 新增模块高频过滤列
    'code', 'traceId', 'jobId', 'recordId', 'assignee', 'parentId', 'level', 'action',
    // 可观测性高频过滤列
    'spanId', 'kind', 'tableName', 'operation',
  ]);
  return (ENTITY_FIELDS[table] ?? [])
    .filter((d) => indexed.has(d.name))
    .map((d) => `CREATE INDEX IF NOT EXISTS idx_${table}_${d.name.toLowerCase()} ON ${table}("${d.name}");`);
}

function entityDdl(table: string): string {
  return [
    `CREATE TABLE IF NOT EXISTS ${table} (`,
    '  _pk        TEXT PRIMARY KEY,',
    '  biz_id     TEXT UNIQUE,',
    `  tenant_id  TEXT NOT NULL DEFAULT '${DEFAULT_TENANT_ID}',`,
    ...fieldColumns(table),
    '  data       TEXT NOT NULL,',
    '  deleted    INTEGER NOT NULL DEFAULT 0,',
    '  deleted_at TEXT,',
    '  created_at TEXT NOT NULL,',
    '  updated_at TEXT NOT NULL',
    ');',
    `CREATE INDEX IF NOT EXISTS idx_${table}_deleted ON ${table}(deleted);`,
    `CREATE INDEX IF NOT EXISTS idx_${table}_biz ON ${table}(biz_id);`,
    `CREATE INDEX IF NOT EXISTS idx_${table}_created ON ${table}(created_at);`,
    `CREATE INDEX IF NOT EXISTS idx_${table}_tenant ON ${table}(tenant_id);`,
    ...fieldIndexes(table),
  ].join('\n');
}

function linkDdl(def: (typeof LINK_TABLES)[number]): string {
  const { table, left, right, leftRef, rightRef } = def;
  // SQLite 语法：表级约束（FOREIGN KEY）必须排在全部列定义之后，
  // 否则会报 near "<后续列名>": syntax error。
  const cols = [
    `CREATE TABLE IF NOT EXISTS ${table} (`,
    '  _pk        TEXT PRIMARY KEY,',
    `  tenant_id  TEXT NOT NULL DEFAULT '${DEFAULT_TENANT_ID}',`,
    `  "${left}"   TEXT NOT NULL,`,
    `  "${right}"  TEXT NOT NULL,`,
    '  payload    TEXT,',
    '  deleted    INTEGER NOT NULL DEFAULT 0,',
    '  deleted_at TEXT,',
    '  created_at TEXT NOT NULL',
  ];
  const constraints: string[] = [];
  if (leftRef) constraints.push(`  FOREIGN KEY ("${left}") REFERENCES ${leftRef}(biz_id) ON DELETE NO ACTION`);
  if (rightRef) constraints.push(`  FOREIGN KEY ("${right}") REFERENCES ${rightRef}(biz_id) ON DELETE NO ACTION`);
  if (constraints.length) {
    // created_at 原本是最后一列（无尾逗号），追加表约束前需补逗号
    cols[cols.length - 1] = '  created_at TEXT NOT NULL,';
    constraints.forEach((line, i) => {
      cols.push(line + (i < constraints.length - 1 ? ',' : ''));
    });
  }
  cols.push(
    ');',
    `CREATE INDEX IF NOT EXISTS idx_${table}_left ON ${table}("${left}");`,
    `CREATE INDEX IF NOT EXISTS idx_${table}_right ON ${table}("${right}");`,
    `CREATE INDEX IF NOT EXISTS idx_${table}_deleted ON ${table}(deleted);`,
    `CREATE INDEX IF NOT EXISTS idx_${table}_tenant ON ${table}(tenant_id);`,
  );
  return cols.join('\n');
}

/** 全量 DDL，CREATE IF NOT EXISTS 可重复执行 */
export const ALL_DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS ${META_TABLE} (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);`,
  ...ENTITY_TABLES.map(entityDdl),
  ...LINK_TABLES.map(linkDdl),
];

const TABLE_NAME_RE = /^tb_[a-z0-9_]+$/;

/** 表名白名单：防止把外部输入拼进 SQL（DDL/CRUD 都走这里校验） */
export function assertTableName(table: string): void {
  if (!TABLE_NAME_RE.test(table)) {
    throw new Error(`[sqlite] 非法表名: ${table}`);
  }
}

/** 关联表元数据查表 */
export function linkDef(
  table: string,
): (typeof LINK_TABLES)[number] | undefined {
  return LINK_TABLES.find((item) => item.table === table);
}

/** 某表是否登记了强类型字段（KV 表 tb_config 走 data 兜底） */
export function typedFields(table: string): FieldDef[] {
  return ENTITY_FIELDS[table] ?? [];
}
