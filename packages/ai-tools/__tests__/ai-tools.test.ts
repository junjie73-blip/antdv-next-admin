import type { AiContextSnapshot, ToolRuntime } from '../src/index';

import { describe, expect, it } from 'vitest';

import {
  createAiTools,
  dedupeFilters,
  inferFormSchema,
  inferFormValues,
  matchNavigation,
  parseTableQuery,
  resolveSelection,
} from '../src/index';

const fields = [
  {
    key: 'status',
    label: '执行状态',
    options: [
      { label: '失败', value: 'failed' },
      { label: '成功', value: 'success' },
    ],
  },
  { key: 'duration', label: '耗时', type: 'number' as const },
  { key: 'name', label: '实例名称' },
];

const baseContext: AiContextSnapshot = {
  route: 'ApprovalMine',
  title: '我的审批',
  entity: 'approval',
  fields,
  tools: ['search_table', 'generate_form', 'fill_form_fields', 'navigate_to'],
  links: [{ name: '我的审批', intent: '我的审批', routeName: 'ApprovalMine' }],
  selectedRows: [{ id: 'AP-1', name: '采购申请' }],
};

function mockRuntime(overrides: Partial<ToolRuntime> = {}): ToolRuntime & {
  applied: unknown[];
  navigated: unknown[];
  opened: unknown[];
  filled: unknown[];
  audits: unknown[];
} {
  const state = {
    applied: [] as unknown[],
    navigated: [] as unknown[],
    opened: [] as unknown[],
    filled: [] as unknown[],
    audits: [] as unknown[],
  };
  return {
    ...state,
    context: () => baseContext,
    table: () => ({
      id: 'instances',
      applyQuery: (query: unknown) => {
        state.applied.push(query);
      },
    }),
    form: () => ({
      id: 'editor',
      open: (schema: unknown) => {
        state.opened.push(schema);
      },
      fill: (values: unknown) => {
        state.filled.push(values);
      },
    }),
    navigate: async (intent) => {
      state.navigated.push(intent);
      return { ok: true, message: '已跳转', traceId: 'nav_1' };
    },
    audit: (event) => {
      state.audits.push(event);
    },
    ...overrides,
  };
}

describe('parseTableQuery', () => {
  it('把中文状态词映射到字段字典里声明的枚举值', () => {
    const query = parseTableQuery('有哪些失败的实例', fields);
    expect(query.filters).toEqual([
      { field: 'status', op: 'eq', value: 'failed' },
    ]);
  });

  it('识别耗时最长与前 N 个', () => {
    const query = parseTableQuery('列出耗时最长的 3 个实例', fields);
    expect(query.sorts).toEqual([{ field: 'duration', order: 'desc' }]);
    expect(query.limit).toBe(3);
  });

  it('没有字段字典时不推断任何字段', () => {
    expect(parseTableQuery('失败的前 5 个', [])).toEqual({
      filters: [],
      sorts: [],
      limit: 5,
    });
  });

  it('字典外字段不会被生成', () => {
    const query = parseTableQuery('按金额排序且部门=财务', fields);
    expect(query.filters).toEqual([]);
    expect(query.sorts).toEqual([]);
  });
});

describe('schema 与 Smart Fill', () => {
  it('生成的 Schema 只包含声明字段且带组件名', () => {
    const schema = inferFormSchema('新建实例，名称与状态', fields);
    expect(Object.keys(schema.properties)).toEqual(['status', 'name']);
    expect(schema.properties.status?.component).toBe('Select');
    expect(schema.properties.name?.component).toBe('Input');
  });

  it('选中行优先，低置信度字段留空', () => {
    const result = inferFormValues({
      fields,
      selectedRows: [{ name: '合同审批' }],
      description: '耗时: 1200',
      minConfidence: 0.7,
    });
    expect(result.values.name).toBe('合同审批');
    expect(result.values.duration).toBeUndefined();
    expect(result.skipped).toContain('duration');
  });

  it('重复筛选按字段去重，保留最后值', () => {
    expect(
      dedupeFilters([
        { field: 'status', op: 'eq', value: 'failed' },
        { field: 'status', op: 'eq', value: 'success' },
      ]),
    ).toEqual([{ field: 'status', op: 'eq', value: 'success' }]);
  });
});

describe('路由与指代', () => {
  it('只在受控链接里匹配路由', () => {
    expect(matchNavigation('打开我的审批', baseContext.links!)).toMatchObject({
      routeName: 'ApprovalMine',
    });
    expect(
      matchNavigation('打开不存在的页面', baseContext.links!),
    ).toBeUndefined();
  });

  it('有指代时才注入选中行', () => {
    expect(resolveSelection('处理这些单据', baseContext)).toEqual(
      baseContext.selectedRows,
    );
    expect(resolveSelection('查看所有单据', baseContext)).toEqual([]);
  });
});

describe('createAiTools', () => {
  it('search_table 应用筛选并写审计', async () => {
    const runtime = mockRuntime();
    const tools = createAiTools(runtime);
    const result = (await tools.searchTable.execute?.(
      { utterance: '有哪些失败的实例' },
      { signal: new AbortController().signal, toolCallId: 'c1' },
    )) as { ok: boolean; traceId: string };
    expect(result.ok).toBe(true);
    expect(runtime.applied).toEqual([
      {
        filters: [{ field: 'status', op: 'eq', value: 'failed' }],
        sorts: [],
        limit: undefined,
      },
    ]);
    expect(runtime.audits).toHaveLength(1);
  });

  it('confirm_action 只返回确认卡片，不执行写操作', async () => {
    const runtime = mockRuntime();
    const tools = createAiTools(runtime);
    const result = (await tools.confirmAction.execute?.(
      { title: '批量通过审批', impact: '3 张单据将被标记为通过' },
      { signal: new AbortController().signal, toolCallId: 'c2' },
    )) as { confirmation?: { defaultAction: string }; ok: boolean };
    expect(result.ok).toBe(false);
    expect(result.confirmation?.defaultAction).toBe('cancel');
    expect(runtime.navigated).toHaveLength(0);
  });

  it('navigate_to 走受控跳转', async () => {
    const runtime = mockRuntime();
    const tools = createAiTools(runtime);
    await tools.navigateTo.execute?.(
      { utterance: '去我的审批' },
      { signal: new AbortController().signal, toolCallId: 'c3' },
    );
    expect(runtime.navigated).toMatchObject([{ routeName: 'ApprovalMine' }]);
  });
});

describe('权限感知业务工具', () => {
  function businessRuntime(can: (code: string) => boolean = () => true) {
    const calls = {
      queryApprovals: [] as unknown[],
      queryStats: [] as unknown[],
      submitApprovalAction: [] as unknown[],
    };
    const pendingActions = new Map<string, { args: Record<string, unknown> }>();
    const runtime = mockRuntime({
      can,
      business: {
        queryApprovals: async (args) => {
          calls.queryApprovals.push(args);
          return { list: [], total: 0 };
        },
        queryStats: async (args) => {
          calls.queryStats.push(args);
          return { healthScore: 90 };
        },
        submitApprovalAction: async (args) => {
          calls.submitApprovalAction.push(args);
          return { ok: true };
        },
      },
      pendingActions: pendingActions as never,
    });
    return { calls, pendingActions, runtime };
  }

  function call(
    execute: ((args: any, context: any) => unknown) | undefined,
    args: unknown,
  ) {
    return execute?.(args, {
      signal: new AbortController().signal,
      toolCallId: 'biz_1',
    }) as Promise<{
      ok: boolean;
      message: string;
      traceId: string;
      confirmation?: { defaultAction: string };
    }>;
  }

  it('query_approvals 无权限时拒绝且不调用 business', async () => {
    const { calls, runtime } = businessRuntime(() => false);
    const tools = createAiTools(runtime);
    const result = await call(tools.queryApprovals.execute, { status: 'pending' });
    expect(result.ok).toBe(false);
    expect(result.message).toContain('无权执行');
    expect(calls.queryApprovals).toHaveLength(0);
    expect(runtime.audits).toMatchObject([{ result: 'error', tool: 'query_approvals' }]);
  });

  it('query_approvals 成功时透传白名单参数并写成功审计', async () => {
    const { calls, runtime } = businessRuntime();
    const tools = createAiTools(runtime);
    const result = await call(tools.queryApprovals.execute, {
      keyword: '采购',
      limit: 3,
      status: 'pending',
      injected: 'ignored',
    });
    expect(result.ok).toBe(true);
    expect(calls.queryApprovals).toEqual([
      { keyword: '采购', limit: 3, status: 'pending' },
    ]);
    expect(runtime.audits).toMatchObject([{ result: 'success', tool: 'query_approvals' }]);
  });

  it('business 抛错时统一 ok:false 并写 error 审计', async () => {
    const { runtime } = businessRuntime();
    runtime.business!.queryStats = async () => {
      throw new Error('监控服务不可用');
    };
    const tools = createAiTools(runtime);
    const result = await call(tools.querySystemStats.execute, { metric: 'system' });
    expect(result.ok).toBe(false);
    expect(result.message).toContain('监控服务不可用');
    expect(runtime.audits).toMatchObject([{ result: 'error', tool: 'query_system_stats' }]);
  });

  it('submit_approval_action 只登记待执行动作，不调用 business 写接口', async () => {
    const { calls, pendingActions, runtime } = businessRuntime();
    const tools = createAiTools(runtime);
    const result = (await call(tools.submitApprovalAction.execute, {
      action: 'approve',
      id: 42,
      reason: '同意',
    })) as { confirmation?: { defaultAction: string }; traceId: string };
    expect(result.confirmation?.defaultAction).toBe('cancel');
    expect(calls.submitApprovalAction).toHaveLength(0);
    expect(pendingActions.get(result.traceId)).toMatchObject({
      args: { action: 'approve', id: 42, reason: '同意' },
      tool: 'submit_approval_action',
    });
  });

  it('危险工具无审批权限时连确认卡片都不返回', async () => {
    const { calls, pendingActions, runtime } = businessRuntime(
      (code) => code !== 'approval:mine:action',
    );
    const tools = createAiTools(runtime);
    const result = (await call(tools.submitApprovalAction.execute, {
      action: 'reject',
      id: 7,
    })) as { confirmation?: unknown };
    expect(result.confirmation).toBeUndefined();
    expect(pendingActions.size).toBe(0);
    expect(calls.submitApprovalAction).toHaveLength(0);
  });
});
