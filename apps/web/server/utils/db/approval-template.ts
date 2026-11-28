/**
 * 审批模板数据层：模板定义 + 模板节点 → 运行时 flowNodes。
 *
 * 模板节点是「配置」，flowNodes 是「运行实例」：
 * - 编辑模板只影响之后新发起的单据，已经跑起来的单据节点保持原样；
 * - `resolveTemplateNodes` 产出的节点形状与 `buildFlowNodes` 完全一致，
 *   所以画布、超时扫描、流转判定、任务同步都可以直接复用，不需要第二套状态机；
 * - 并行节点共用同一 step（与现有 countersign 约定一致），串行节点递增 step。
 */

import dayjs from 'dayjs';

import { resolveLeader } from '../approval-advanced';
import type {
  ApprovalFlowNode,
  ApprovalNodeStatus,
  ApprovalRecord,
} from './approval';
import { TODAY } from './approval';
import { defineCollection, nextBizId } from './sqlite';

/* -------------------------------------------------------------------------- */
/* 类型                                                                        */
/* -------------------------------------------------------------------------- */

export type ApprovalNodeType = 'approval' | 'cc' | 'archive';
export type ApprovalNodeMode = 'parallel' | 'sequential';
export type ApproverRule = 'fixed' | 'initiator' | 'leader' | 'role';
export type ApprovalTemplateStatus = 'disabled' | 'enabled';

/** 模板里的一个节点定义；id 在模板内唯一，运行时作为 task.nodeId 落库 */
export interface ApprovalNodeDef {
  /** 审批人来源：leader 取层级规则上级，initiator 取发起人，role 取角色映射 */
  approverRule: ApproverRule;
  /** 审批人姓名 / 角色标识 / 固定人员 */
  assignee: string;
  /** 处理时限（小时） */
  dueHours: number;
  /** 模板内唯一标识 */
  id: string;
  /** 并行节点共用同一 step；串行节点各自递增 */
  mode: ApprovalNodeMode;
  name: string;
  required: boolean;
  type: ApprovalNodeType;
}

export interface ApprovalTemplate {
  code: string;
  description: string;
  id: number;
  mode: ApprovalNodeMode;
  name: string;
  nodes: ApprovalNodeDef[];
  owner: string;
  status: ApprovalTemplateStatus;
  updatedAt: string;
  version: number;
}

export const TEMPLATE_DB: ApprovalTemplate[] = defineCollection<ApprovalTemplate>(
  { table: 'tb_approval_template' },
);

export function nextTemplateId(): number {
  return nextBizId('tb_approval_template');
}

/* -------------------------------------------------------------------------- */
/* 节点解析                                                                     */
/* -------------------------------------------------------------------------- */

/** 角色标识 → 实际审批人；未命中的角色原样返回，交由超管或后续规则处理 */
const ROLE_APPROVERS: Record<string, (record: ApprovalRecord) => string> = {
  直属上级: (record) => resolveLeader(record.applicant),
  发起人: (record) => record.applicant,
  部门负责人: (record) => resolveLeader(record.applicant),
  超级管理员: () => '超级管理员',
};

function resolveApprover(
  def: ApprovalNodeDef,
  record: ApprovalRecord,
): string {
  const assignee = String(def.assignee ?? '').trim();
  switch (def.approverRule ?? 'fixed') {
    case 'leader':
      return resolveLeader(record.applicant) || assignee || record.approver;
    case 'initiator':
      return record.applicant;
    case 'role':
      return ROLE_APPROVERS[assignee]?.(record) ?? assignee;
    default:
      return assignee || record.approver;
  }
}

function baseTime(record: ApprovalRecord): dayjs.Dayjs {
  const parsed = dayjs(record.date || record.updatedAt || TODAY);
  return parsed.isValid() ? parsed : dayjs(TODAY);
}

function makeNode(
  overrides: Partial<ApprovalFlowNode> &
    Pick<ApprovalFlowNode, 'kind' | 'step' | 'title'>,
): ApprovalFlowNode {
  return {
    actedAt: '',
    approver: '',
    auto: false,
    comment: '',
    dueAt: '',
    reminded: false,
    round: 1,
    status: 'pending',
    ...overrides,
  };
}

/**
 * 把模板节点解析为当前轮次的运行时节点。
 *
 * step 规则：
 * - 第一个 approval 节点 step=1，后续串行节点依次 +1；
 * - 连续的 parallel 节点共用当前 step，遇到串行节点才递增；
 * - archive/cc 不参与 step 递增，归档节点统一排在最后一个审批 step 之后。
 */
export function resolveTemplateNodes(
  template: ApprovalTemplate,
  record: ApprovalRecord,
): ApprovalFlowNode[] {
  const round = Number(record.currentRound) || 1;
  const defs = Array.isArray(template.nodes) ? template.nodes : [];
  const done = record.status !== 'pending';
  const rejected = record.status === 'rejected';
  const withdrawn = record.status === 'withdrawn';
  const nodes: ApprovalFlowNode[] = [];
  const archiveDefs: ApprovalNodeDef[] = [];
  let step = 0;
  let parallelStep: number | null = null;
  let firstApproval = true;

  for (const def of defs) {
    const type = def.type ?? 'approval';
    if (type === 'archive') {
      archiveDefs.push(def);
      continue;
    }

    const approver = resolveApprover(def, record);
    if (type === 'cc') {
      nodes.push(
        makeNode({
          approver,
          kind: 'cc',
          round,
          status: done && !rejected ? 'approved' : 'pending',
          step: Math.max(1, step),
          title: def.name,
        }),
      );
      continue;
    }

    // approval：并行共用 step，串行递增
    const mode = def.mode ?? template.mode ?? 'sequential';
    if (!(mode === 'parallel' && parallelStep !== null)) {
      step += 1;
      parallelStep = mode === 'parallel' ? step : null;
    }
    const parallelHead =
      mode === 'parallel' && parallelStep === step && !done;
    const status: ApprovalNodeStatus = rejected
      ? firstApproval
        ? 'rejected'
        : 'skipped'
      : withdrawn
        ? 'skipped'
        : done
          ? 'approved'
          : firstApproval || parallelHead
            ? 'current'
            : 'pending';
    const dueHours = Number(def.dueHours) || 24;
    nodes.push(
      makeNode({
        actedAt: done ? record.updatedAt : '',
        approver,
        auto: false,
        comment: done ? record.reason : '',
        dueAt: baseTime(record)
          .add(dueHours, 'hour')
          .format('YYYY-MM-DD HH:mm:ss'),
        kind: 'approval',
        nodeId: def.id,
        round,
        status,
        step,
        title: def.name,
      }),
    );
    firstApproval = false;
  }

  // 归档（模板没配时补一个，保持与 buildFlowNodes 形状一致）
  const archiveDefsToUse = archiveDefs.length
    ? archiveDefs
    : [
        {
          approverRule: 'fixed' as const,
          assignee: '系统',
          dueHours: 24,
          id: 'archive',
          mode: 'sequential' as const,
          name: '流程归档',
          required: false,
          type: 'archive' as const,
        },
      ];
  for (const def of archiveDefsToUse) {
    nodes.push(
      makeNode({
        actedAt: done && !rejected && !withdrawn ? record.updatedAt : '',
        approver: def.assignee || '系统',
        kind: 'archive',
        nodeId: def.id,
        round,
        status:
          rejected || withdrawn ? 'skipped' : done ? 'approved' : 'pending',
        step: step + 1,
        title: def.name,
      }),
    );
  }
  return nodes;
}
