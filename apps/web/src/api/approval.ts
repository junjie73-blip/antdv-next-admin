import { del, get, post, put } from './request';

/**
 * 审批流接口层（对应 后端服务 的 `server/api/approval/**`）。
 *
 * 三页共用一份 SQLite 数据：单据状态流转、分组启停都在后端完成，
 * 前端只负责发请求与 reload，不在本地改数字或状态。
 */

export type ApprovalStatus = 'approved' | 'pending' | 'rejected';
export type ApprovalGroupStatus = 'disabled' | 'enabled';
export type ApprovalInstanceStatus = 'done' | 'error' | 'running';
export type ApprovalAction = 'approve' | 'reject';
export type ApprovalNodeStatus =
  | 'approved'
  | 'current'
  | 'pending'
  | 'rejected'
  | 'skipped';
export type ApprovalSignMode = 'countersign' | 'sequential';

/** 审批节点：列表进度与详情时间线共用 */
export interface ApprovalFlowNode {
  actedAt: string;
  approver: string;
  /** 超时规则自动流转的节点 */
  auto?: boolean;
  comment: string;
  dueAt: string;
  kind: 'approval' | 'archive' | 'submit';
  /** 所属轮次；驳回重提后历史轮次原样保留 */
  round: number;
  step: number;
  status: ApprovalNodeStatus;
  title: string;
  reminded: boolean;
}

export interface ApprovalRecord {
  amount: string;
  applicant: string;
  approver: string;
  /** 派生字段：当前用户能否处理该单据 */
  canApprove?: boolean;
  /** 派生字段：只有发起人可编辑/删除 */
  canEdit?: boolean;
  /** 派生字段：被驳回且由本人发起时可重新发起 */
  canResubmit?: boolean;
  ccPersons?: string[];
  code: string;
  currentNode?: string;
  currentRound?: number;
  currentStep?: number;
  date: string;
  dueAt?: string;
  flowNodes?: ApprovalFlowNode[];
  groupId: number;
  id: number;
  overdue?: boolean;
  reason: string;
  signMode?: ApprovalSignMode;
  status: ApprovalStatus;
  title: string;
  type: string;
  updatedAt: string;
}

export interface ApprovalGroup {
  code: string;
  description: string;
  id: number;
  name: string;
  owner: number | string;
  processCount: number;
  status: ApprovalGroupStatus;
  updatedAt: string;
}

export interface ApprovalInstance {
  code: string;
  duration: string;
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

export interface ApprovalStats {
  approved: number;
  mineInitiated: number;
  minePending: number;
  pending: number;
  rejected: number;
  total: number;
}

/** 当前账号的审批身份，用于表单默认值与按钮显示 */
export interface ApprovalContext {
  applicant: string;
  approver: string;
  isSuperAdmin: boolean;
}

export interface ApprovalGroupStats {
  disabled: number;
  enabled: number;
  processCount: number;
  total: number;
}

export interface ApprovalInstanceSummary {
  avgDurationHours: number;
  done: number;
  doneToday: number;
  error: number;
  running: number;
  total: number;
}

export interface ApprovalLevelRule {
  /** 超时后的默认结论；内容命中红线时强制驳回 */
  autoAction: 'approve' | 'reject';
  /** 自动通过金额上限（元），0 表示不限 */
  autoMaxAmount: number;
  employee: string;
  enabled: 'disabled' | 'enabled';
  id: number;
  level: number;
  leader: string;
  timeoutHours: number;
  updatedAt: string;
}

type ListResult<T> = {
  list: T[];
  total: number;
};
type Params = Record<string, unknown>;

/* ------------------------------- 我的审批 ------------------------------- */

export function getApprovalMineList(params?: Params) {
  return get<
    ListResult<ApprovalRecord> & {
      context: ApprovalContext;
      stats: ApprovalStats;
    }
  >('/approval/mine', params);
}
export function getApprovalDetail(id: number) {
  return get<ApprovalRecord>(`/approval/mine/${id}`);
}
export function saveApprovalRecord(data: Params) {
  return post<ApprovalRecord>('/approval/mine', data);
}
export function deleteApprovalRecord(id: number) {
  return del<null>(`/approval/mine/${id}`);
}
/** 驳回重提：基于原材料在原单据后追加新一轮完整流程 */
export function resubmitApproval(data: { id: number; reason?: string }) {
  return post<{
    approval: ApprovalRecord;
    stats: ApprovalStats;
  }>('/approval/mine/resubmit', data);
}
export function submitApprovalAction(data: {
  action: ApprovalAction;
  id: number;
  reason: string;
}) {
  return post<{
    approval: ApprovalRecord;
    stats: ApprovalStats;
  }>('/approval/mine/action', data);
}
export function extendApprovalNodes(data: {
  additionalApprovers?: string[];
  ccPersons?: string[];
  id: number;
  signMode?: ApprovalSignMode;
}) {
  return post<ApprovalRecord>('/approval/mine/extend', data);
}

/* ------------------------------ 超时自动审批 ------------------------------ */

export function scanApprovalTimeouts() {
  return post<{
    count: number;
    reminders: Array<{
      action: 'approve' | 'reject';
      code: string;
      id: number;
      node: string;
      notified: string;
      reason: string;
    }>;
  }>('/approval/timeout/scan', {});
}

/* ------------------------------- 层级规则 ------------------------------- */

export function getApprovalLevelList(params?: Params) {
  return get<ListResult<ApprovalLevelRule>>('/approval/level', params);
}
export function saveApprovalLevel(data: Params) {
  return post<ApprovalLevelRule>('/approval/level', data);
}
export function deleteApprovalLevel(id: number) {
  return del<null>(`/approval/level/${id}`);
}

/* ------------------------------- 流程分组 ------------------------------- */

export function getApprovalGroupList(params?: Params) {
  return get<
    ListResult<ApprovalGroup> & {
      stats: ApprovalGroupStats;
    }
  >('/approval/group', params);
}
export function saveApprovalGroup(data: Params) {
  return post<ApprovalGroup>('/approval/group', data);
}
export function deleteApprovalGroup(id: number) {
  return del<null>(`/approval/group/${id}`);
}

/* ------------------------------- 流程监控 ------------------------------- */

export function getApprovalInstanceList(params?: Params) {
  return get<ListResult<ApprovalInstance>>('/approval/monitor', params);
}
export function getApprovalMonitorSummary() {
  return get<ApprovalInstanceSummary>('/approval/monitor/summary');
}

/* ------------------------------ 审批流程模板编排 ------------------------------ */

export type ApprovalNodeType = 'approval' | 'cc' | 'archive';
export type ApprovalNodeMode = 'parallel' | 'sequential';
export type ApproverRule = 'fixed' | 'initiator' | 'leader' | 'role';
export type ApprovalTemplateStatus = 'disabled' | 'enabled';

export interface ApprovalNodePosition {
  x: number;
  y: number;
}

export interface ApprovalEdge {
  source: string;
  target: string;
}

/** 模板节点定义；position 可选，旧模板按数组顺序自动布局 */
export interface ApprovalNodeDef {
  approverRule: ApproverRule;
  assignee: string;
  dueHours: number;
  id: string;
  mode: ApprovalNodeMode;
  name: string;
  position?: ApprovalNodePosition;
  required: boolean;
  type: ApprovalNodeType;
}

export interface ApprovalTemplate {
  code: string;
  description: string;
  edges?: ApprovalEdge[];
  id: number;
  mode: ApprovalNodeMode;
  name: string;
  nodes: ApprovalNodeDef[];
  owner: string;
  status: ApprovalTemplateStatus;
  updatedAt: string;
  version: number;
}

/** 模拟样本：只影响审批人解析，不落库 */
export interface ApprovalSimulationSample {
  amount?: string;
  applicant?: string;
  approver?: string;
  code?: string;
  currentRound?: number;
  date?: string;
  reason?: string;
  status?: ApprovalStatus;
  title?: string;
}

export interface ApprovalSimulationStep {
  approverRule: ApproverRule;
  assignee: string;
  dueHours: number;
  mode: ApprovalNodeMode;
  name: string;
  nodeId: string;
  step: number;
  type: ApprovalNodeType;
}

export interface ApprovalSimulationResult {
  errors: string[];
  steps: ApprovalSimulationStep[];
  valid: boolean;
}

export function getApprovalTemplateList(params?: Params) {
  return get<ListResult<ApprovalTemplate>>('/approval/template', params);
}
export function getApprovalTemplate(id: number) {
  return get<ApprovalTemplate>(`/approval/template/${id}`);
}
/** 新增走 POST，编辑走 PUT；payload 必须带完整 nodes/edges */
export function saveApprovalTemplate(data: Params) {
  return data.id
    ? put<ApprovalTemplate>(`/approval/template/${data.id}`, data)
    : post<ApprovalTemplate>('/approval/template', data);
}
export function deleteApprovalTemplate(id: number) {
  return del<null>(`/approval/template/${id}`);
}
export function simulateApprovalTemplate(data: Params) {
  return post<ApprovalSimulationResult>('/approval/template/simulate', data);
}
