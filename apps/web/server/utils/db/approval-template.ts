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
import { z } from 'zod';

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

/** 编排画布里的坐标；旧模板没有该字段时按数组顺序自动布局 */
export interface ApprovalNodePosition {
  x: number;
  y: number;
}

/** 显式连线；旧模板没有该字段时按数组顺序视作一条隐式链 */
export interface ApprovalEdge {
  source: string;
  target: string;
}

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
  /** 可选：编辑器保存的画布坐标 */
  position?: ApprovalNodePosition;
  required: boolean;
  type: ApprovalNodeType;
}

export interface ApprovalTemplate {
  code: string;
  description: string;
  /** 可选：编辑器保存的显式连线 */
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

/* -------------------------------------------------------------------------- */
/* 共享 zod schema（POST / PUT / simulate 统一引用，避免两份副本漂移）           */
/* -------------------------------------------------------------------------- */

export const approvalNodeSchema = z.object({
  approverRule: z
    .enum(['fixed', 'initiator', 'leader', 'role'])
    .optional()
    .default('fixed'),
  assignee: z.string().trim().min(1, '节点审批人不能为空').max(64),
  dueHours: z.coerce
    .number()
    .min(1, '处理时限至少 1 小时')
    .max(720, '处理时限不能超过 720 小时')
    .optional()
    .default(24),
  id: z.string().trim().min(1, '节点ID不能为空').max(64),
  mode: z.enum(['parallel', 'sequential']).optional().default('sequential'),
  name: z.string().trim().min(1, '节点名称不能为空').max(64),
  /** 新增字段：老模板没有 position 时不需要传，编辑器保存后带回 */
  position: z
    .object({
      x: z.coerce.number().finite('节点横坐标必须是有限数字'),
      y: z.coerce.number().finite('节点纵坐标必须是有限数字'),
    })
    .optional(),
  required: z.boolean().optional().default(true),
  type: z.enum(['approval', 'archive', 'cc']),
});

export const approvalEdgeSchema = z.object({
  source: z.string().trim().min(1, '连线起点不能为空').max(64),
  target: z.string().trim().min(1, '连线终点不能为空').max(64),
});

/** 模板入参的基础对象；position / edges 均为可选，旧数据完全兼容 */
export const approvalTemplateBaseSchema = z.object({
  code: z.string().trim().max(64).optional(),
  description: z.string().max(500).optional().default(''),
  edges: z.array(approvalEdgeSchema).optional().default([]),
  mode: z.enum(['parallel', 'sequential']).optional().default('sequential'),
  name: z.string().trim().min(1, '模板名称不能为空').max(64),
  nodes: z.array(approvalNodeSchema).min(1, '至少配置一个流程节点'),
  owner: z.string().trim().max(64).optional(),
  status: z.enum(['disabled', 'enabled']).optional().default('enabled'),
});

/** 落库用 schema：至少包含一个审批节点 */
export const approvalTemplateSchema = approvalTemplateBaseSchema.refine(
  (data) => data.nodes.some((node) => node.type === 'approval'),
  {
    message: '至少需要一个审批节点',
    path: ['nodes'],
  },
);

/** 模拟样本只影响审批人解析与展示，不落库 */
export const simulationSampleSchema = z.object({
  amount: z.string().optional(),
  applicant: z.string().optional(),
  approver: z.string().optional(),
  code: z.string().optional(),
  currentRound: z.coerce.number().int().min(1).optional(),
  date: z.string().optional(),
  reason: z.string().optional(),
  status: z.enum(['approved', 'pending', 'rejected']).optional(),
  title: z.string().optional(),
});

export type ApprovalSimulationSample = z.infer<typeof simulationSampleSchema>;

/* -------------------------------------------------------------------------- */
/* 纯图工具：不碰数据库，编辑页与模拟接口共用                                     */
/* -------------------------------------------------------------------------- */

export interface ApprovalGraphValidation {
  errors: string[];
  valid: boolean;
}

/** 模拟执行步骤：字段与 resolveTemplateNodes 的运行时节点一一对应 */
export interface ApprovalSimulationStep {
  step: number;
  nodeId: string;
  name: string;
  type: ApprovalNodeType;
  approverRule: ApproverRule;
  assignee: string;
  mode: ApprovalNodeMode;
  dueHours: number;
}

function idOf(node: ApprovalNodeDef | undefined): string {
  return String(node?.id ?? '').trim();
}

/**
 * 老模板没有 edges：按数组顺序补一条隐式链，保证「无图数据」时行为与旧引擎一致。
 * 有显式 edges 时完全以 edges 为准，未连线的节点会被判为不可达。
 */
function effectiveEdges(
  nodes: ApprovalNodeDef[],
  edges: ApprovalEdge[],
): ApprovalEdge[] {
  if (edges.length) return edges;
  return nodes
    .slice(0, -1)
    .map((node, index) => ({ source: idOf(node), target: idOf(nodes[index + 1]) }));
}

/** 建立 id → 原始下标的映射；重复 id 只认第一次出现，重复本身由校验器报错 */
function indexById(nodes: ApprovalNodeDef[]): Map<string, number> {
  const result = new Map<string, number>();
  nodes.forEach((node, index) => {
    const id = idOf(node);
    if (id && !result.has(id)) result.set(id, index);
  });
  return result;
}

/** 邻接表 + 入度；显式 edges 中重复的同向边只算一次，避免拓扑排序重复扣减 */
function adjacencyOf(
  nodes: ApprovalNodeDef[],
  edges: ApprovalEdge[],
): { indegree: number[]; outgoing: number[][] } {
  const index = indexById(nodes);
  const indegree = new Array<number>(nodes.length).fill(0);
  const outgoing = Array.from({ length: nodes.length }, () => [] as number[]);
  const seen = new Set<string>();
  for (const edge of edges) {
    const from = index.get(edge.source);
    const to = index.get(edge.target);
    if (from === undefined || to === undefined || from === to) continue;
    const key = `${from}->${to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    outgoing[from]!.push(to);
    indegree[to]! += 1;
  }
  return { indegree, outgoing };
}

/**
 * 图校验：重复 id、悬空端点、自环、无入口、环、不可达节点。
 * nodes 为空直接判错；edges 为空时退化为数组顺序的隐式链。
 */
export function validateApprovalGraph(
  nodes: ApprovalNodeDef[],
  edges: ApprovalEdge[] = [],
): ApprovalGraphValidation {
  const list = Array.isArray(nodes) ? nodes : [];
  const errorList: string[] = [];
  if (!list.length) {
    return { errors: ['流程至少需要一个节点'], valid: false };
  }

  const seenIds = new Set<string>();
  const duplicatedIds = new Set<string>();
  for (const node of list) {
    const id = idOf(node);
    if (!id) {
      errorList.push('存在没有 ID 的节点');
      continue;
    }
    if (seenIds.has(id)) duplicatedIds.add(id);
    seenIds.add(id);
  }
  for (const id of duplicatedIds) errorList.push(`节点 ID 重复：${id}`);

  const declaredEdges = Array.isArray(edges) ? edges : [];
  const usableEdges: ApprovalEdge[] = [];
  for (const edge of declaredEdges) {
    const source = String(edge?.source ?? '').trim();
    const target = String(edge?.target ?? '').trim();
    if (!seenIds.has(source) || !seenIds.has(target)) {
      errorList.push(`连线端点不存在：${source || '(空)'} → ${target || '(空)'}`);
      continue;
    }
    if (source === target) {
      errorList.push(`节点不能连接到自身：${source}`);
      continue;
    }
    usableEdges.push({ source, target });
  }

  const graph = adjacencyOf(list, effectiveEdges(list, usableEdges));
  const entries = list
    .map((_, index) => index)
    .filter((index) => graph.indegree[index] === 0);
  if (!entries.length) errorList.push('流程没有入口节点');

  // Kahn 拓扑遍历：遍历不到全部节点即为有环（自环已在上面单独报出）
  const indegree = [...graph.indegree];
  const queue = [...entries];
  const visited = new Array<boolean>(list.length).fill(false);
  let visitedCount = 0;
  while (queue.length) {
    const current = queue.shift()!;
    if (visited[current]) continue;
    visited[current] = true;
    visitedCount += 1;
    for (const next of graph.outgoing[current]!) {
      indegree[next]! -= 1;
      if (indegree[next] === 0) queue.push(next);
    }
  }
  const hasCycle = visitedCount < list.length;
  if (hasCycle) {
    const cycleIds = list
      .filter((_, index) => !visited[index])
      .map((node) => idOf(node))
      .slice(0, 5);
    errorList.push(`流程存在环：${cycleIds.join('、')}`);
  } else {
    // 入口取「原始顺序里第一个入度为 0 的节点」：模板的数组顺序就是执行声明顺序，
    // 其它没有前驱的节点不属于这条链，按不可达处理（并行语义由 mode 字段表达）。
    const reachable = new Array<boolean>(list.length).fill(false);
    const stack = [entries[0]!];
    while (stack.length) {
      const current = stack.pop()!;
      if (reachable[current]) continue;
      reachable[current] = true;
      for (const next of graph.outgoing[current]!) stack.push(next);
    }
    const unreachable = list.filter((_, index) => !reachable[index]);
    if (unreachable.length)
      errorList.push(`存在不可达节点：${unreachable.map((node) => idOf(node)).join('、')}`);
  }

  return { errors: errorList, valid: errorList.length === 0 };
}

/**
 * 拓扑排序；无环时以「原始数组下标」作为稳定 tie-break，
 * 因此 edges 为空时返回值与原数组完全一致，旧数据无需迁移。
 * 有环时不会丢节点：剩余节点按原顺序追加，交由 validateApprovalGraph 报错。
 */
export function normalizeTemplateGraph(
  nodes: ApprovalNodeDef[],
  edges: ApprovalEdge[] = [],
): ApprovalNodeDef[] {
  const list = Array.isArray(nodes) ? [...nodes] : [];
  if (list.length < 2) return list;
  const graph = adjacencyOf(list, effectiveEdges(list, Array.isArray(edges) ? edges : []));
  const used = new Array<boolean>(list.length).fill(false);
  const result: ApprovalNodeDef[] = [];

  for (let picked = 0; picked < list.length; picked += 1) {
    let choice = -1;
    for (let index = 0; index < list.length; index += 1) {
      if (!used[index] && graph.indegree[index] === 0) {
        choice = index;
        break;
      }
    }
    if (choice === -1) break;
    used[choice] = true;
    result.push(list[choice]!);
    for (const next of graph.outgoing[choice]!) graph.indegree[next]! -= 1;
  }

  list.forEach((node, index) => {
    if (!used[index]) result.push(node);
  });
  return result;
}

/**
 * 模拟一条模板的执行步骤（纯函数、不写库）。
 * step 规则与 resolveTemplateNodes 完全对齐：首个审批 step=1，连续 parallel 共用 step，
 * cc 不递增，archive 统一排在最后；审批人同样经 resolveApprover 解析。
 */
export function simulateTemplateExecution(
  template: ApprovalTemplate,
  sample: ApprovalSimulationSample = {},
): ApprovalSimulationStep[] {
  const ordered = normalizeTemplateGraph(template?.nodes ?? [], template?.edges ?? []);
  const record: ApprovalRecord = {
    amount: sample.amount ?? '',
    applicant: sample.applicant ?? '',
    approver: sample.approver ?? '',
    code: sample.code ?? 'SIM',
    currentRound: sample.currentRound ?? 1,
    date: sample.date ?? TODAY,
    groupId: 0,
    id: 0,
    reason: sample.reason ?? '',
    status: sample.status ?? 'pending',
    title: sample.title ?? '模拟流程',
    type: 'simulation',
    updatedAt: sample.date ?? TODAY,
  };

  const steps: ApprovalSimulationStep[] = [];
  const archives: ApprovalNodeDef[] = [];
  let step = 0;
  let parallelStep: number | null = null;

  const push = (
    def: ApprovalNodeDef,
    type: ApprovalNodeType,
    nodeStep: number,
    assignee: string,
    mode: ApprovalNodeMode,
  ): void => {
    steps.push({
      approverRule: def.approverRule ?? 'fixed',
      assignee,
      dueHours: Number(def.dueHours) || 24,
      mode,
      name: def.name,
      nodeId: idOf(def) || type,
      step: nodeStep,
      type,
    });
  };

  for (const def of ordered) {
    const type = def.type ?? 'approval';
    if (type === 'archive') {
      archives.push(def);
      continue;
    }
    const assignee = resolveApprover(def, record);
    if (type === 'cc') {
      push(def, 'cc', Math.max(1, step), assignee, def.mode ?? template.mode ?? 'sequential');
      continue;
    }
    const mode = def.mode ?? template.mode ?? 'sequential';
    if (!(mode === 'parallel' && parallelStep !== null)) {
      step += 1;
      parallelStep = mode === 'parallel' ? step : null;
    }
    push(def, 'approval', step, assignee, mode);
  }

  const archiveDefs = archives.length
    ? archives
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
  for (const def of archiveDefs) {
    push(def, 'archive', step + 1, def.assignee || '系统', def.mode ?? 'sequential');
  }

  return steps;
}
