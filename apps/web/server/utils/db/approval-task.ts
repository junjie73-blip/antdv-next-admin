/**
 * 审批任务数据层：把单据的 flowNodes 投影成「待办 / 已办」任务行。
 *
 * 单据是流程真源，task 表只是当前账号视角的查询索引：
 * - `syncApprovalTasks` 按 recordId + round + nodeId 幂等生成 / 刷新任务行，
 *   流转后重复调用不会产生重复行，被撤回的旧节点会被清掉；
 * - 任务 status 直接来自节点状态：approved/rejected → done，skipped → skipped，
 *   pending/current → pending；action 保存具体结论，供已办列表展示。
 */

import dayjs from 'dayjs';

import type { Account } from '../accounts';
import { approverPerson, ensureFlow } from '../approval-advanced';
import type { ApprovalFlowNode, ApprovalRecord } from './approval';
import { APPROVAL_DB } from './approval';
import { defineCollection, nextBizId } from './sqlite';

/* -------------------------------------------------------------------------- */
/* 类型与仓储                                                                   */
/* -------------------------------------------------------------------------- */

export type ApprovalTaskStatus = 'done' | 'pending' | 'skipped';

export interface ApprovalTask {
  /** 节点处理结论：approve / reject / withdraw / skip，未处理为空串 */
  action: string;
  assignee: string;
  actedAt: string;
  comment: string;
  dueAt: string;
  id: number;
  /** 审批实例 id，与 recordId 一致（同一单据的一次流转） */
  instanceId: number;
  nodeId: string;
  recordId: number;
  round: number;
  status: ApprovalTaskStatus;
  step: number;
  title: string;
  updatedAt: string;
}

export const TASK_DB: ApprovalTask[] = defineCollection<ApprovalTask>({
  table: 'tb_approval_task',
});

export function nextTaskId(): number {
  return nextBizId('tb_approval_task');
}

function now(): string {
  return dayjs().format('YYYY-MM-DD HH:mm:ss');
}

/** 已办口径：人工结论 + 跳过 / 撤回都算处理过 */
const DONE_ACTIONS = new Set([
  'approve',
  'approved',
  'reject',
  'rejected',
  'skip',
  'skipped',
  'withdraw',
  'withdrawn',
]);

function isUnfinished(node: ApprovalFlowNode): boolean {
  return (
    node.kind === 'approval' &&
    (node.status === 'current' || node.status === 'pending')
  );
}

/** 模板节点有 nodeId；旧节点用 round+step+title 兜底，保证幂等键稳定 */
function nodeKey(node: ApprovalFlowNode, index: number): string {
  return node.nodeId || `${node.round}-${node.step}-${index}-${node.title}`;
}

/* -------------------------------------------------------------------------- */
/* 任务同步                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * 按当前 round 生成 / 刷新任务行。
 * 返回本轮任务，调用方（handler / 单测）可据此断言，不影响单据本身状态。
 */
export function syncApprovalTasks(record: ApprovalRecord): ApprovalTask[] {
  if (!Array.isArray(record.flowNodes)) return [];
  const round = Number(record.currentRound) || 1;
  const nodes = record.flowNodes.filter((node) => node.round === round);
  const stored = TASK_DB.filter(
    (task) => task.recordId === record.id && task.round === round,
  );
  const kept = new Set<string>();
  const result: ApprovalTask[] = [];

  nodes.forEach((node, index) => {
    const nodeId = nodeKey(node, index);
    kept.add(nodeId);
    const status: ApprovalTaskStatus = isUnfinished(node)
      ? 'pending'
      : node.status === 'skipped'
        ? 'skipped'
        : 'done';
    const action =
      node.status === 'approved'
        ? 'approve'
        : node.status === 'rejected'
          ? 'reject'
          : node.status === 'skipped'
            ? 'skip'
            : '';
    const existing = stored.find((task) => task.nodeId === nodeId);
    const task: ApprovalTask = {
      action,
      assignee: node.approver,
      actedAt: node.actedAt || existing?.actedAt || '',
      comment: node.comment || existing?.comment || '',
      dueAt: node.dueAt || '',
      id: existing?.id ?? nextTaskId(),
      instanceId: Number(record.id),
      nodeId,
      recordId: Number(record.id),
      round,
      status,
      step: node.step,
      title: node.title,
      updatedAt: now(),
    };
    if (existing) {
      const pos = TASK_DB.findIndex((item) => item.id === existing.id);
      if (pos >= 0) TASK_DB[pos] = task;
    } else {
      TASK_DB.push(task);
    }
    result.push(task);
  });

  // 节点被撤回 / 改模板后不再存在，对应任务行也要清掉，避免待办残留
  for (const task of stored) {
    if (kept.has(task.nodeId)) continue;
    const pos = TASK_DB.findIndex((item) => item.id === task.id);
    if (pos >= 0) TASK_DB.splice(pos, 1);
  }
  return result;
}

/** 列表接口入口：把库内处理中单据的节点补齐并同步任务行 */
export function syncAllApprovalTasks(): void {
  for (const record of APPROVAL_DB) {
    if (record.status !== 'pending') continue;
    syncApprovalTasks(ensureFlow(record));
  }
}

/* -------------------------------------------------------------------------- */
/* 查询                                                                        */
/* -------------------------------------------------------------------------- */

/** 待我审批：当前账号对应人员 + pending（含 current 节点投影） */
export function listTodoTasks(account: Account): ApprovalTask[] {
  const person = approverPerson(account);
  return TASK_DB.filter(
    (task) => task.assignee === person && task.status === 'pending',
  ).sort((a, b) => a.step - b.step || a.id - b.id);
}

/** 我已处理：approve / reject / skip / withdraw 与 done/skipped 状态都算已办 */
export function listDoneTasks(account: Account): ApprovalTask[] {
  const person = approverPerson(account);
  return TASK_DB.filter(
    (task) =>
      task.assignee === person &&
      (task.status === 'done' ||
        task.status === 'skipped' ||
        DONE_ACTIONS.has(task.action)),
  ).sort((a, b) => b.id - a.id);
}
