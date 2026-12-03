import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type {
  ApprovalEdge,
  ApprovalNodeDef,
  ApprovalNodeType,
  ApprovalTemplate,
} from '../server/utils/db/approval-template';

type TemplateDb = typeof import('../server/utils/db/approval-template');

let templateDb: TemplateDb;
let closeDb: () => void;
let seq = 0;

beforeAll(async () => {
  process.env.DB_FILE = ':memory:';
  const { initializeDatabase } = await import('../server/db-init');
  const connection = await import('../server/utils/db/sqlite/connection');
  closeDb = connection.closeDb;
  initializeDatabase();
  templateDb = await import('../server/utils/db/approval-template');
});

afterAll(() => {
  closeDb();
  delete process.env.DB_FILE;
});

function node(
  type: ApprovalNodeType = 'approval',
  overrides: Partial<ApprovalNodeDef> = {},
): ApprovalNodeDef {
  seq += 1;
  return {
    approverRule: 'fixed',
    assignee: `审批人${seq}`,
    dueHours: 24,
    id: `n${seq}`,
    mode: 'sequential',
    name: `节点${seq}`,
    required: true,
    type,
    ...overrides,
  };
}

function template(
  nodes: ApprovalNodeDef[],
  edges: ApprovalEdge[] = [],
): ApprovalTemplate {
  return {
    code: 'TPL-GRAPH',
    description: '',
    edges,
    id: 9700 + seq,
    mode: 'sequential',
    name: '图测试模板',
    nodes,
    owner: 'admin',
    status: 'enabled',
    updatedAt: '2026-12-02 09:00:00',
    version: 1,
  };
}

describe('validateApprovalGraph', () => {
  it('线性链有效', () => {
    const a = node();
    const b = node();
    const result = templateDb.validateApprovalGraph([a, b], [
      { source: a.id, target: b.id },
    ]);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('没有 edges 时按数组顺序兼容旧数据', () => {
    const result = templateDb.validateApprovalGraph([node(), node(), node()], []);
    expect(result.valid).toBe(true);
  });

  it('拒绝重复 id', () => {
    const a = node('approval', { id: 'same' });
    const b = node('approval', { id: 'same' });
    const result = templateDb.validateApprovalGraph([a, b], [
      { source: a.id, target: b.id },
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.includes('重复'))).toBe(true);
  });

  it('拒绝悬空端点', () => {
    const a = node();
    const result = templateDb.validateApprovalGraph([a], [
      { source: a.id, target: 'missing' },
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.includes('端点不存在'))).toBe(true);
  });

  it('拒绝自环', () => {
    const a = node();
    const result = templateDb.validateApprovalGraph([a], [
      { source: a.id, target: a.id },
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.includes('自身'))).toBe(true);
  });

  it('拒绝环，并报告无入口', () => {
    const a = node('approval', { id: 'cycle-a' });
    const b = node('approval', { id: 'cycle-b' });
    const result = templateDb.validateApprovalGraph([a, b], [
      { source: a.id, target: b.id },
      { source: b.id, target: a.id },
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.includes('环'))).toBe(true);
    expect(result.errors.some((error) => error.includes('没有入口'))).toBe(true);
  });

  it('拒绝不可达节点', () => {
    const a = node();
    const b = node();
    const orphan = node();
    const result = templateDb.validateApprovalGraph([a, b, orphan], [
      { source: a.id, target: b.id },
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.includes('不可达'))).toBe(true);
  });

  it('拒绝空节点列表', () => {
    const result = templateDb.validateApprovalGraph([], []);
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('至少需要一个节点');
  });
});

describe('normalizeTemplateGraph', () => {
  it('按拓扑序返回节点，无环时以原数组顺序稳定 tie-break', () => {
    const a = node('approval', { id: 'a' });
    const b = node('approval', { id: 'b' });
    const c = node('approval', { id: 'c' });
    const result = templateDb.normalizeTemplateGraph([c, a, b], [
      { source: 'a', target: 'b' },
      { source: 'b', target: 'c' },
    ]);
    expect(result.map((item) => item.id)).toEqual(['a', 'b', 'c']);
  });

  it('没有 edges 时保持原数组顺序', () => {
    const nodes = [node('approval', { id: 'z' }), node('approval', { id: 'a' })];
    expect(templateDb.normalizeTemplateGraph(nodes, []).map((item) => item.id)).toEqual([
      'z',
      'a',
    ]);
  });

  it('并列就绪节点按原下标优先', () => {
    const a = node('approval', { id: 'a' });
    const b = node('approval', { id: 'b' });
    const c = node('approval', { id: 'c' });
    const result = templateDb.normalizeTemplateGraph([b, a, c], [
      { source: 'a', target: 'c' },
    ]);
    expect(result.map((item) => item.id)).toEqual(['b', 'a', 'c']);
  });
});

describe('simulateTemplateExecution', () => {
  it('步骤、并行共享 step、抄送与归档排序与 resolveTemplateNodes 一致', () => {
    const first = node('approval', {
      id: 'first',
      name: '初审',
      assignee: '固定审批人',
    });
    const p1 = node('approval', { id: 'p1', name: '并行一', mode: 'parallel' });
    const p2 = node('approval', { id: 'p2', name: '并行二', mode: 'parallel' });
    const final = node('approval', { id: 'final', name: '终审' });
    const cc = node('cc', { id: 'cc', name: '抄送' });
    const archive = node('archive', { id: 'archive', name: '归档' });
    const steps = templateDb.simulateTemplateExecution(
      template([first, p1, p2, final, cc, archive]),
      { applicant: '王一', approver: '默认审批人' },
    );

    expect(steps.map((step) => step.step)).toEqual([1, 2, 2, 3, 3, 4]);
    expect(steps.map((step) => step.type)).toEqual([
      'approval',
      'approval',
      'approval',
      'approval',
      'cc',
      'archive',
    ]);
    expect(steps.map((step) => step.nodeId)).toEqual([
      'first',
      'p1',
      'p2',
      'final',
      'cc',
      'archive',
    ]);
    expect(steps[0]?.assignee).toBe('固定审批人');
  });

  it('审批人规则按样本解析，未配置归档时自动补末尾步骤', () => {
    const initiator = node('approval', {
      id: 'initiator',
      approverRule: 'initiator',
      assignee: '',
    });
    const steps = templateDb.simulateTemplateExecution(template([initiator]), {
      applicant: '李珊',
    });
    expect(steps).toHaveLength(2);
    expect(steps[0]?.assignee).toBe('李珊');
    expect(steps[1]?.type).toBe('archive');
    expect(steps[1]?.nodeId).toBe('archive');
  });

  it('按 normalizeTemplateGraph 的拓扑序推演，且不写数据库', () => {
    const before = templateDb.TEMPLATE_DB.length;
    const a = node('approval', { id: 'a', name: '先审批' });
    const b = node('approval', { id: 'b', name: '后审批' });
    const steps = templateDb.simulateTemplateExecution(
      template([b, a], [
        { source: 'a', target: 'b' },
      ]),
    );
    expect(steps.map((step) => step.name)).toEqual(['先审批', '后审批', '流程归档']);
    expect(templateDb.TEMPLATE_DB.length).toBe(before);
  });
});
