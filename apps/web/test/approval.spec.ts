import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { Account } from '../server/utils/accounts';
import type {
  ApprovalFlowNode,
  ApprovalRecord,
} from '../server/utils/db/approval';
import type { ApprovalTemplate } from '../server/utils/db/approval-template';

type Advanced = typeof import('../server/utils/approval-advanced');
type ApprovalDb = typeof import('../server/utils/db/approval');
type TemplateDb = typeof import('../server/utils/db/approval-template');
type TaskDb = typeof import('../server/utils/db/approval-task');
type NoticeDb = typeof import('../server/utils/db/notice');

let advanced: Advanced;
let approvalDb: ApprovalDb;
let templateDb: TemplateDb;
let taskDb: TaskDb;
let noticeDb: NoticeDb;
let accounts: [Account, ...Account[]];
let closeDb: () => void;

const admin = (): Account => accounts[0]!;
const staff = (): Account => accounts.find((a) => a.profile.username === 'staff')!;

let seq = 0;

function makeRecord(overrides: Partial<ApprovalRecord> = {}): ApprovalRecord {
  seq += 1;
  return {
    amount: '¥ 2,480',
    applicant: '王一',
    approver: '周珂',
    code: `AP-TEST-${seq}`,
    date: '2026-11-13 09:20',
    groupId: 1,
    id: 9100 + seq,
    reason: '',
    status: 'pending',
    title: `测试单据 ${seq}`,
    type: '费用报销',
    updatedAt: '2026-11-13 09:20:00',
    ...overrides,
  };
}

function save(record: ApprovalRecord): ApprovalRecord {
  approvalDb.APPROVAL_DB.push(record);
  return approvalDb.APPROVAL_DB.find((row) => row.id === record.id)!;
}

function flowNodes(): ApprovalFlowNode[] {
  return [
    {
      actedAt: '2026-11-13 09:20:00',
      approver: '王一',
      comment: '',
      dueAt: '',
      kind: 'submit',
      nodeId: 'submit',
      reminded: false,
      round: 1,
      status: 'approved',
      step: 1,
      title: '提交申请',
    },
    {
      actedAt: '',
      approver: '周珂',
      comment: '',
      dueAt: '',
      kind: 'approval',
      nodeId: 'p1',
      reminded: false,
      round: 1,
      status: 'current',
      step: 2,
      title: '会签-周珂',
    },
    {
      actedAt: '',
      approver: '李珊',
      comment: '',
      dueAt: '',
      kind: 'approval',
      nodeId: 'p2',
      reminded: false,
      round: 1,
      status: 'current',
      step: 2,
      title: '会签-李珊',
    },
    {
      actedAt: '',
      approver: '陈默',
      comment: '',
      dueAt: '',
      kind: 'approval',
      nodeId: 'p3',
      reminded: false,
      round: 1,
      status: 'pending',
      step: 3,
      title: '终审',
    },
    {
      actedAt: '',
      approver: '系统',
      comment: '',
      dueAt: '',
      kind: 'archive',
      nodeId: 'archive',
      reminded: false,
      round: 1,
      status: 'pending',
      step: 4,
      title: '流程归档',
    },
  ];
}

function template(overrides: Partial<ApprovalTemplate> = {}): ApprovalTemplate {
  seq += 1;
  return {
    code: `TPL-TEST-${seq}`,
    description: '',
    id: 9200 + seq,
    mode: 'sequential',
    name: `多级模板 ${seq}`,
    nodes: [],
    owner: 'admin',
    status: 'enabled',
    updatedAt: '2026-11-13 09:20:00',
    version: 1,
    ...overrides,
  };
}

beforeAll(async () => {
  // 必须先把 DB_FILE 指向内存库，再动态 import 数据层：
  // defineCollection 在模块求值时就通过 getStore() 绑定了连接。
  process.env.DB_FILE = ':memory:';
  const { initializeDatabase } = await import('../server/db-init');
  const connection = await import('../server/utils/db/sqlite/connection');
  closeDb = connection.closeDb;
  initializeDatabase();
  advanced = await import('../server/utils/approval-advanced');
  approvalDb = await import('../server/utils/db/approval');
  templateDb = await import('../server/utils/db/approval-template');
  taskDb = await import('../server/utils/db/approval-task');
  noticeDb = await import('../server/utils/db/notice');
  const accountModule = await import('../server/utils/accounts');
  accounts = accountModule.accounts;
});

afterAll(() => {
  closeDb();
  delete process.env.DB_FILE;
});

beforeEach(() => {
  taskDb.TASK_DB.length = 0;
  for (const row of [...approvalDb.APPROVAL_DB]) {
    if (row.id >= 9100) {
      const index = approvalDb.APPROVAL_DB.findIndex((item) => item.id === row.id);
      if (index >= 0) approvalDb.APPROVAL_DB.splice(index, 1);
    }
  }
  for (const row of [...templateDb.TEMPLATE_DB]) {
    if (row.id >= 9200) {
      const index = templateDb.TEMPLATE_DB.findIndex((item) => item.id === row.id);
      if (index >= 0) templateDb.TEMPLATE_DB.splice(index, 1);
    }
  }
});

describe('模板节点解析', () => {
  it('串行 step 递增、并行共用 step，leader/fixed 审批人各自解析', () => {
    const tpl = template({
      nodes: [
        {
          approverRule: 'leader',
          assignee: '',
          dueHours: 24,
          id: 'n1',
          mode: 'sequential',
          name: '直属上级审批',
          required: true,
          type: 'approval',
        },
        {
          approverRule: 'fixed',
          assignee: '周珂',
          dueHours: 12,
          id: 'n2',
          mode: 'parallel',
          name: '会签A',
          required: true,
          type: 'approval',
        },
        {
          approverRule: 'fixed',
          assignee: '李珊',
          dueHours: 12,
          id: 'n3',
          mode: 'parallel',
          name: '会签B',
          required: true,
          type: 'approval',
        },
        {
          approverRule: 'fixed',
          assignee: '陈默',
          dueHours: 48,
          id: 'n4',
          mode: 'sequential',
          name: '财务复核',
          required: true,
          type: 'approval',
        },
        {
          approverRule: 'fixed',
          assignee: '林晓',
          dueHours: 24,
          id: 'n5',
          mode: 'sequential',
          name: '抄送',
          required: false,
          type: 'cc',
        },
        {
          approverRule: 'fixed',
          assignee: '系统',
          dueHours: 24,
          id: 'n6',
          mode: 'sequential',
          name: '归档',
          required: false,
          type: 'archive',
        },
      ],
    });
    const nodes = templateDb.resolveTemplateNodes(
      tpl,
      makeRecord({ applicant: '王一' }),
    );
    const approvals = nodes.filter((node) => node.kind === 'approval');
    expect(approvals.map((node) => node.step)).toEqual([1, 2, 2, 3]);
    expect(approvals.map((node) => node.approver)).toEqual([
      '周珂',
      '周珂',
      '李珊',
      '陈默',
    ]);
    expect(nodes.filter((node) => node.status === 'current')).toHaveLength(3);
    expect(nodes.find((node) => node.kind === 'archive')?.step).toBe(4);
    expect(nodes.find((node) => node.kind === 'cc')?.kind).toBe('cc');
  });

  it('initiator 规则取发起人，未配置归档节点时自动补一个', () => {
    const tpl = template({
      nodes: [
        {
          approverRule: 'initiator',
          assignee: '',
          dueHours: 24,
          id: 'n1',
          mode: 'sequential',
          name: '发起人确认',
          required: true,
          type: 'approval',
        },
      ],
    });
    const nodes = templateDb.resolveTemplateNodes(
      tpl,
      makeRecord({ applicant: '林晓' }),
    );
    expect(nodes).toHaveLength(2);
    expect(nodes[0]!.approver).toBe('林晓');
    expect(nodes[1]!.kind).toBe('archive');
  });
});

describe('withdrawApproval', () => {
  it('发起人可撤回：节点置 skipped，单据变 withdrawn，落两条站内信', () => {
    const record = save(makeRecord());
    advanced.ensureFlow(record);
    const before = noticeDb.NOTICE_DB.length;

    const result = advanced.withdrawApproval(record.id, admin(), '测试撤回');
    expect(result.ok).toBe(true);

    const stored = approvalDb.APPROVAL_DB.find((row) => row.id === record.id)!;
    expect(stored.status).toBe('withdrawn');
    const round = stored.currentRound ?? 1;
    expect(
      stored.flowNodes!.filter(
        (node) =>
          node.round === round &&
          (node.status === 'pending' || node.status === 'current'),
      ),
    ).toHaveLength(0);
    expect(stored.flowNodes!.some((node) => node.status === 'skipped')).toBe(true);
    expect(noticeDb.NOTICE_DB.length).toBe(before + 2);
  });

  it('非发起人被拒，状态不变', () => {
    const record = save(makeRecord());
    advanced.ensureFlow(record);
    const result = advanced.withdrawApproval(record.id, staff());
    expect(result.ok).toBe(false);
    expect(result.code).toBe(403);
    expect(
      approvalDb.APPROVAL_DB.find((row) => row.id === record.id)!.status,
    ).toBe('pending');
  });

  it('非 pending 状态被拒', () => {
    const record = save(makeRecord({ status: 'approved' }));
    const result = advanced.withdrawApproval(record.id, admin());
    expect(result.ok).toBe(false);
    expect(result.code).toBe(409);
  });
});

describe('并行汇聚', () => {
  it('同一 step 必须全部通过才前进', () => {
    const record = save(makeRecord({ flowNodes: flowNodes() }));

    const first = advanced.applyApprovalAction(
      record,
      'approve',
      '同意',
      admin(),
    );
    expect(first.ok).toBe(true);
    expect(first.data?.message).toContain('等待其他审批人');
    let stored = approvalDb.APPROVAL_DB.find((row) => row.id === record.id)!;
    expect(stored.status).toBe('pending');
    expect(stored.flowNodes!.find((node) => node.nodeId === 'p3')?.status).toBe(
      'pending',
    );

    const second = advanced.applyApprovalAction(
      stored,
      'approve',
      '同意',
      staff(),
    );
    expect(second.ok).toBe(true);
    expect(second.data?.message).toContain('流转至下一审批人');
    stored = approvalDb.APPROVAL_DB.find((row) => row.id === record.id)!;
    expect(stored.status).toBe('pending');

    const third = advanced.applyApprovalAction(
      stored,
      'approve',
      '同意',
      admin(),
    );
    expect(third.ok).toBe(true);
    stored = approvalDb.APPROVAL_DB.find((row) => row.id === record.id)!;
    expect(stored.status).toBe('approved');
    expect(stored.flowNodes!.find((node) => node.kind === 'archive')?.status).toBe(
      'approved',
    );
  });

  it('同 step 一票否决：整单驳回，其余未处理节点跳过', () => {
    const record = save(makeRecord({ flowNodes: flowNodes() }));
    const result = advanced.applyApprovalAction(
      record,
      'reject',
      '不同意',
      staff(),
    );
    expect(result.ok).toBe(true);
    const stored = approvalDb.APPROVAL_DB.find((row) => row.id === record.id)!;
    expect(stored.status).toBe('rejected');
    expect(stored.flowNodes!.find((node) => node.nodeId === 'p1')?.status).toBe(
      'skipped',
    );
    expect(stored.flowNodes!.find((node) => node.nodeId === 'p3')?.status).toBe(
      'skipped',
    );
    expect(stored.flowNodes!.find((node) => node.kind === 'archive')?.status).toBe(
      'skipped',
    );
  });
});

describe('syncApprovalTasks 与待办/已办过滤', () => {
  it('生成任务行、幂等刷新，按账号分出待办与已办', () => {
    const record = save(makeRecord({ flowNodes: flowNodes() }));
    const created = taskDb.syncApprovalTasks(record);
    expect(created).toHaveLength(flowNodes().length);
    expect(created.map((task) => task.nodeId)).toEqual(
      flowNodes().map((node) => node.nodeId),
    );
    expect(created.find((task) => task.nodeId === 'p1')?.status).toBe('pending');
    expect(created.find((task) => task.nodeId === 'submit')?.status).toBe('done');
    expect(taskDb.TASK_DB.length).toBe(flowNodes().length);

    // 重复同步不产生重复行
    taskDb.syncApprovalTasks(record);
    expect(taskDb.TASK_DB.length).toBe(flowNodes().length);

    const todo = taskDb.listTodoTasks(admin());
    expect(todo.map((task) => task.nodeId)).toContain('p1');
    expect(taskDb.listTodoTasks(staff()).map((task) => task.nodeId)).toContain(
      'p2',
    );

    const result = advanced.applyApprovalAction(
      record,
      'approve',
      '同意',
      admin(),
    );
    expect(result.ok).toBe(true);
    const done = taskDb.listDoneTasks(admin());
    expect(done.find((task) => task.nodeId === 'p1')?.action).toBe('approve');
    expect(taskDb.listTodoTasks(admin()).map((task) => task.nodeId)).not.toContain(
      'p1',
    );
  });
});
