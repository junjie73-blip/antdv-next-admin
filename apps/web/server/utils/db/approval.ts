/**
 * 审批流数据层 —— 「我的审批 / 流程分组 / 流程监控」三页共用同一份 SQLite 数据。
 *
 * 设计口径与 project.ts 一致：
 * - 三张表（tb_approval / tb_approval_group / tb_approval_instance）由 defineCollection
 *   声明，业务 id 为 number，_pk 交给 defineCollection 内部管理；
 * - 内置数据由 SQL 种子在启动时灌入，运行期只做真实查询与状态流转；
 * - 所有状态流转与字段白名单都收敛在这里，handler 只负责把失败结果转成 bizError。
 *
 * 关联关系：approval.groupId → group.id；instance.groupName → group.name。
 * 这样「单据属于哪个分组」「实例属于哪个分组」是真实可校验的，而不是三个互不相干的列表。
 */

import dayjs from 'dayjs';

import { defineCollection, nextBizId } from './sqlite';

/* -------------------------------------------------------------------------- */
/* 类型与常量                                                                   */
/* -------------------------------------------------------------------------- */

export type ApprovalStatus = 'approved' | 'pending' | 'rejected' | 'withdrawn';
export type ApprovalGroupStatus = 'disabled' | 'enabled';
export type ApprovalInstanceStatus = 'done' | 'error' | 'running';

/**
 * 审批节点的流转状态。
 * - `current`：当前待处理节点；`approved/rejected`：已处理；`skipped`：被驳回后跳过的后续节点。
 */
export type ApprovalNodeStatus =
  | 'approved'
  | 'current'
  | 'pending'
  | 'rejected'
  | 'skipped';

/** 审批节点：进度可视化的最小单元（列表与 vue-flow 画布共用） */
export interface ApprovalFlowNode {
  actedAt: string;
  approver: string;
  /** 超时自动流转的节点打标记，前端画布显示「自动」角标 */
  auto?: boolean;
  comment: string;
  dueAt: string;
  /** 提交 / 审批 / 抄送 / 归档：只有审批节点参与权限与流转判定 */
  kind: 'approval' | 'archive' | 'cc' | 'submit';
  /** 模板节点定义 id；旧节点没有此字段，任务同步时按 round+step+title 兜底 */
  nodeId?: string;
  /** 所属轮次：驳回重提时追加新一轮，历史轮次原样保留 */
  round: number;
  /** 会签组内多个节点共用一个 step；顺序审批各自递增 */
  step: number;
  status: ApprovalNodeStatus;
  title: string;
  reminded: boolean;
}

export interface ApprovalRecord {
  /** 金额 / 天数，展示串 */
  amount: string;
  applicant: string;
  approver: string;
  code: string;
  /** 提交时间 */
  date: string;
  groupId: number;
  id: number;
  reason: string;
  status: ApprovalStatus;
  title: string;
  type: string;
  updatedAt: string;

  /* ---- 以下字段由 approval-advanced.ts 在首次读/写时补齐，旧数据兼容 ---- */
  /** 抄送对象 */
  ccPersons?: string[];
  /** 当前步骤序号（1 起） */
  currentStep?: number;
  /** 当前审批轮次（1 起），驳回重提只递增不回退 */
  currentRound?: number;
  /** 当前节点截止时间 */
  dueAt?: string;
  /** 审批节点明细 */
  flowNodes?: ApprovalFlowNode[];
  /** 绑定的审批模板 id；有值时 ensureFlow 优先按模板解析节点 */
  templateId?: number;
  /** 追加审批人的组织方式 */
  signMode?: 'countersign' | 'sequential';
}

export interface ApprovalGroupRecord {
  code: string;
  description: string;
  id: number;
  name: string;
  owner: number | string;
  processCount: number;
  status: ApprovalGroupStatus;
  updatedAt: string;
}

export interface ApprovalInstanceRecord {
  code: string;
  duration: string;
  /** 完成后置为种子业务日，供「今日完结」统计 */
  finishedAt: string;
  groupName: string;
  id: number;
  name: string;
  node: string;
  owner: string;
  startTime: string;
  status: ApprovalInstanceStatus;
  updatedAt: string;
}

export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = {
  approved: '已通过',
  pending: '待审批',
  rejected: '已驳回',
  withdrawn: '已撤回',
};

export const APPROVAL_GROUP_STATUS_LABELS: Record<ApprovalGroupStatus, string> =
  {
    disabled: '停用',
    enabled: '启用',
  };

export const APPROVAL_INSTANCE_STATUS_LABELS: Record<
  ApprovalInstanceStatus,
  string
> = {
  done: '已完结',
  error: '异常',
  running: '处理中',
};

export const APPROVAL_TYPES = ['费用报销', '请假', '采购', '权限申请'] as const;

/** 演示 固定业务日：种子与「今日完结」统计都以此为基准，保证零随机、可复现 */
export const TODAY = '2026-11-13';

/**
 * 「我的」视角把账号映射成固定人员，与 project.ts 的 MINE_OWNER_MAP 同思路：
 * 两个账号看到的「我发起的 / 待我审批」集合不同，可用于验证两条过滤分支。
 */
export const APPROVAL_ACCOUNT_PERSONS: Record<
  string,
  { applicant: string; approver: string }
> = {
  admin: { applicant: '王一', approver: '周珂' },
  // custom 演示「部门负责人周珂」：能审批下属王一/林晓的单据，但越级审批会被挡住
  custom: { applicant: '林晓', approver: '周珂' },
  staff: { applicant: '李珊', approver: '李珊' },
};

export function accountPersons(username: string): {
  applicant: string;
  approver: string;
} {
  return APPROVAL_ACCOUNT_PERSONS[username] ?? APPROVAL_ACCOUNT_PERSONS.admin!;
}

function now(): string {
  return dayjs().format('YYYY-MM-DD HH:mm:ss');
}

/* -------------------------------------------------------------------------- */
/* 结果封装：db 层明确返回成败，接口层统一转 success / bizError                   */
/* -------------------------------------------------------------------------- */

export interface DbResult<T> {
  code: number;
  data?: T;
  message: string;
  ok: boolean;
}

function ok<T>(data: T, message: string): DbResult<T> {
  return { code: 200, data, message, ok: true };
}

function fail<T>(code: number, message: string): DbResult<T> {
  return { code, message, ok: false };
}

export const APPROVAL_DB: ApprovalRecord[] = defineCollection<ApprovalRecord>({
  table: 'tb_approval',
});
export const APPROVAL_GROUP_DB: ApprovalGroupRecord[] =
  defineCollection<ApprovalGroupRecord>({
    table: 'tb_approval_group',
  });
export const APPROVAL_INSTANCE_DB: ApprovalInstanceRecord[] =
  defineCollection<ApprovalInstanceRecord>({
    table: 'tb_approval_instance',
  });

/* -------------------------------------------------------------------------- */
/* 查询 / 统计                                                                 */
/* -------------------------------------------------------------------------- */

export function findApproval(id: number): ApprovalRecord | undefined {
  return APPROVAL_DB.find((item) => item.id === id);
}

export function findGroup(id: number): ApprovalGroupRecord | undefined {
  return APPROVAL_GROUP_DB.find((item) => item.id === id);
}

export interface ApprovalStats {
  approved: number;
  mineInitiated: number;
  minePending: number;
  pending: number;
  rejected: number;
  total: number;
}

/** 按账号汇总「待我审批 / 我发起的」；不传账号时按默认 admin 口径 */
export function summarizeApprovals(username = 'admin'): ApprovalStats {
  const rows = APPROVAL_DB;
  const persons = accountPersons(username);
  return {
    approved: rows.filter((row) => row.status === 'approved').length,
    mineInitiated: rows.filter((row) => row.applicant === persons.applicant)
      .length,
    minePending: rows.filter(
      (row) => row.status === 'pending' && row.approver === persons.approver,
    ).length,
    pending: rows.filter((row) => row.status === 'pending').length,
    rejected: rows.filter((row) => row.status === 'rejected').length,
    total: rows.length,
  };
}

export interface GroupStats {
  disabled: number;
  enabled: number;
  processCount: number;
  total: number;
}

export function summarizeGroups(): GroupStats {
  const rows = APPROVAL_GROUP_DB;
  return {
    disabled: rows.filter((row) => row.status === 'disabled').length,
    enabled: rows.filter((row) => row.status === 'enabled').length,
    processCount: rows.reduce(
      (sum, row) => sum + Number(row.processCount || 0),
      0,
    ),
    total: rows.length,
  };
}

export interface InstanceSummary {
  avgDurationHours: number;
  done: number;
  doneToday: number;
  error: number;
  running: number;
  total: number;
}

function hoursOf(duration: unknown): number {
  const value = Number.parseFloat(String(duration ?? ''));
  return Number.isFinite(value) ? value : 0;
}

/** 监控统计：状态计数 + 今日完结（种子业务日）+ 平均耗时（保留一位小数） */
export function summarizeInstances(): InstanceSummary {
  const rows = APPROVAL_INSTANCE_DB;
  const done = rows.filter((row) => row.status === 'done');
  const avg =
    rows.length > 0
      ? rows.reduce((sum, row) => sum + hoursOf(row.duration), 0) / rows.length
      : 0;
  return {
    avgDurationHours: Math.round(avg * 10) / 10,
    done: done.length,
    doneToday: done.filter((row) => row.finishedAt === TODAY).length,
    error: rows.filter((row) => row.status === 'error').length,
    running: rows.filter((row) => row.status === 'running').length,
    total: rows.length,
  };
}

/* -------------------------------------------------------------------------- */
/* 审批单据：字段白名单 + 状态流转                                               */
/* -------------------------------------------------------------------------- */

function pickApprovalFields(
  data: Record<string, unknown>,
): Partial<ApprovalRecord> {
  const picked: Partial<ApprovalRecord> = {};
  if (data.title !== undefined) picked.title = String(data.title).trim();
  if (data.type !== undefined) picked.type = String(data.type).trim();
  if (data.applicant !== undefined)
    picked.applicant = String(data.applicant).trim();
  if (data.approver !== undefined)
    picked.approver = String(data.approver).trim();
  if (data.amount !== undefined) picked.amount = String(data.amount);
  if (data.date !== undefined) picked.date = String(data.date);
  if (data.groupId !== undefined) picked.groupId = Number(data.groupId);
  return picked;
}

function validApproval(row: ApprovalRecord): string {
  if (!row.title) return '请输入审批标题';
  if (!row.type) return '请选择流程类型';
  if (!row.applicant) return '请输入申请人';
  return '';
}

/** 新建或编辑单据：编辑时只更新白名单字段，必填项按合并后的结果校验 */
export function saveApproval(
  data: Record<string, unknown>,
): DbResult<ApprovalRecord> {
  const rawId = data.id;
  const editing = rawId !== undefined && rawId !== null && rawId !== '';
  const id = Number(rawId);

  if (editing) {
    if (!Number.isFinite(id) || id <= 0) return fail(400, '无效的审批单据ID');
    const index = APPROVAL_DB.findIndex((item) => item.id === id);
    if (index === -1) return fail(404, '审批单据不存在或已被删除');
    const merged: ApprovalRecord = {
      ...APPROVAL_DB[index]!,
      ...pickApprovalFields(data),
      updatedAt: now(),
    };
    const invalid = validApproval(merged);
    if (invalid) return fail(400, invalid);
    APPROVAL_DB[index] = merged;
    return ok(merged, '审批单据已保存');
  }

  const created: ApprovalRecord = {
    amount: '—',
    applicant: '',
    approver: '',
    code: `AP-${String(8800 + nextBizId('tb_approval'))}`,
    date: dayjs().format('YYYY-MM-DD HH:mm'),
    groupId: 0,
    id: nextBizId('tb_approval'),
    reason: '',
    status: 'pending',
    title: '',
    type: '',
    updatedAt: now(),
    ...pickApprovalFields(data),
  };
  const invalid = validApproval(created);
  if (invalid) return fail(400, invalid);
  APPROVAL_DB.push(created);
  return ok(created, '审批单据已创建');
}

/** 审批流转：只有 pending 可审批；approve → approved，reject → rejected（意见必填） */
export function transitionApproval(
  id: number,
  action: unknown,
  reason: unknown,
): DbResult<ApprovalRecord> {
  const index = APPROVAL_DB.findIndex((item) => item.id === id);
  if (index === -1) return fail(404, '审批单据不存在或已被删除');

  const current = APPROVAL_DB[index]!;
  if (current.status !== 'pending') {
    return fail(
      409,
      current.status === 'approved'
        ? '该单据已通过审批，不能再次审批'
        : current.status === 'withdrawn'
          ? '该单据已撤回，不能再次审批'
          : '该单据已驳回，不能再次审批',
    );
  }
  if (action !== 'approve' && action !== 'reject')
    return fail(400, '不支持的审批操作');
  const text = String(reason ?? '').trim();
  if (!text) return fail(400, '请填写审批意见');

  const updated: ApprovalRecord = {
    ...current,
    reason: text,
    status: action === 'approve' ? 'approved' : 'rejected',
    updatedAt: now(),
  };
  APPROVAL_DB[index] = updated;
  return ok(updated, action === 'approve' ? '已通过审批' : '已驳回审批');
}

export function deleteApproval(id: number): DbResult<{ id: number }> {
  const index = APPROVAL_DB.findIndex((item) => item.id === id);
  if (index === -1) return fail(404, '审批单据不存在或已被删除');
  APPROVAL_DB.splice(index, 1);
  return ok({ id }, '审批单据已删除');
}

/* -------------------------------------------------------------------------- */
/* 分组：CRUD + 启停（status 走同一份 save，便于列表内快捷切换）                   */
/* -------------------------------------------------------------------------- */

function pickGroupFields(
  data: Record<string, unknown>,
): Partial<ApprovalGroupRecord> {
  const picked: Partial<ApprovalGroupRecord> = {};
  if (data.code !== undefined) picked.code = String(data.code).trim();
  if (data.name !== undefined) picked.name = String(data.name).trim();
  if (data.owner !== undefined) picked.owner = String(data.owner).trim();
  if (data.description !== undefined)
    picked.description = String(data.description);
  if (data.processCount !== undefined)
    picked.processCount = Number(data.processCount) || 0;
  if (data.status !== undefined)
    picked.status = data.status as ApprovalGroupStatus;
  return picked;
}

function validGroup(row: ApprovalGroupRecord): string {
  if (!row.name) return '请输入分组名称';
  if (!String(row.owner ?? '').trim()) return '请输入维护人';
  if (row.status !== 'enabled' && row.status !== 'disabled')
    return '分组状态不合法';
  return '';
}

export function saveGroup(
  data: Record<string, unknown>,
): DbResult<ApprovalGroupRecord> {
  const rawId = data.id;
  const editing = rawId !== undefined && rawId !== null && rawId !== '';
  const id = Number(rawId);

  if (editing) {
    if (!Number.isFinite(id) || id <= 0) return fail(400, '无效的分组ID');
    const index = APPROVAL_GROUP_DB.findIndex((item) => item.id === id);
    if (index === -1) return fail(404, '分组不存在或已被删除');
    const merged: ApprovalGroupRecord = {
      ...APPROVAL_GROUP_DB[index]!,
      ...pickGroupFields(data),
      updatedAt: now(),
    };
    const invalid = validGroup(merged);
    if (invalid) return fail(400, invalid);
    APPROVAL_GROUP_DB[index] = merged;
    return ok(merged, '分组已保存');
  }

  const nextId = nextBizId('tb_approval_group');
  const created: ApprovalGroupRecord = {
    code: `GR-${String(nextId).padStart(2, '0')}`,
    description: '',
    id: nextId,
    name: '',
    owner: '',
    processCount: 0,
    status: 'enabled',
    updatedAt: now(),
    ...pickGroupFields(data),
  };
  const invalid = validGroup(created);
  if (invalid) return fail(400, invalid);
  APPROVAL_GROUP_DB.push(created);
  return ok(created, '分组已创建');
}

export function deleteGroup(id: number): DbResult<{ id: number }> {
  const index = APPROVAL_GROUP_DB.findIndex((item) => item.id === id);
  if (index === -1) return fail(404, '分组不存在或已被删除');
  APPROVAL_GROUP_DB.splice(index, 1);
  return ok({ id }, '分组已删除');
}
