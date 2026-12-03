import type {
  AiActor,
  AiContextSnapshot,
  ToolAuditEvent,
  ToolOutcome,
} from '@antdv/ai-tools';

import type { ChatRequest, ChatStreamChunk } from 'vue-llm';

import { describe, expect, it, vi } from 'vitest';

import {
  createCopilotActions,
  filterCopilotTools,
} from '~/composables/ai/use-copilot-actions';
import { createCopilotProvider } from '../provider';

const context: AiContextSnapshot = {
  route: 'ApprovalMine',
  title: '我的审批',
  entity: 'approval',
  tools: ['query_approvals', 'query_system_stats', 'submit_approval_action', 'search_table'],
};

const actor: AiActor = {
  username: 'alice',
  roles: ['admin'],
  permissions: [
    'approval:mine:list',
    'approval:mine:action',
    'system:monitor:list',
  ],
};

function setup(options: {
  can?: (code: string) => boolean;
  permissions?: string[];
  reportTrace?: (event: ToolAuditEvent) => void;
} = {}) {
  const can = options.can ?? ((code: string) => actor.permissions.includes(code));
  const business = {
    queryApprovals: vi.fn(async () => ({ list: [{ id: 42 }], total: 1 })),
    queryStats: vi.fn(async () => ({ healthScore: 90 })),
    submitApprovalAction: vi.fn(async () => ({ ok: true })),
  };
  const actions = createCopilotActions({
    actor: () => ({ ...actor, permissions: options.permissions ?? actor.permissions }),
    business,
    can,
    context: () => context,
    navigate: async () => ({ ok: true, message: 'ok', traceId: 'nav' }),
    now: () => 1_000,
    reportTrace: options.reportTrace,
  });
  return { actions, business, can };
}

async function execute(tool: { execute?: (...args: any[]) => unknown }, args: unknown) {
  return (await tool.execute?.(args, {
    signal: new AbortController().signal,
    toolCallId: 'call_1',
  })) as ToolOutcome & { data?: Record<string, unknown> };
}

describe('copilot 工具过滤', () => {
  it('按 meta.tools 白名单 + 权限码双重过滤，危险工具还核对 actor 审批权限', () => {
    const tools = [
      { name: 'query_approvals' },
      { name: 'query_system_stats' },
      { name: 'submit_approval_action' },
      { name: 'search_table' },
      { name: 'navigate_to' },
    ];
    const can = (code: string) => actor.permissions.includes(code);

    const allowed = filterCopilotTools(tools, context.tools, can, () => actor);
    expect(allowed.map((tool) => tool.name)).toEqual([
      'query_approvals',
      'query_system_stats',
      'submit_approval_action',
      'search_table',
    ]);

    // 页面没声明白名单时只做权限过滤；无审批权限则危险工具必须消失
    const noApprove = filterCopilotTools(
      tools,
      undefined,
      (code) => code !== 'approval:mine:action',
      () => ({ ...actor, permissions: ['approval:mine:list'], roles: ['user'] }),
    );
    expect(noApprove.map((tool) => tool.name)).not.toContain('submit_approval_action');
    expect(noApprove.map((tool) => tool.name)).toContain('query_approvals');
  });

  it('computed 工具集随权限过滤结果变化', () => {
    const { actions } = setup();
    expect(actions.chatTools.value.map((tool) => tool.name)).toContain(
      'submit_approval_action',
    );
  });
});

describe('copilot HITL 闭环', () => {
  it('确认后按 traceId 执行一次写操作，重复决策不再执行', async () => {
    const reportTrace = vi.fn();
    const { actions, business } = setup({ reportTrace });
    const resolved = vi.fn();
    actions.setResultResolver(resolved);

    const outcome = await execute(actions.tools.submitApprovalAction, {
      action: 'approve',
      id: 42,
      reason: '同意采购',
    });
    expect(outcome.confirmation?.defaultAction).toBe('cancel');
    expect(business.submitApprovalAction).not.toHaveBeenCalled();

    const decision = {
      confirmed: true,
      traceId: outcome.traceId,
      toolName: 'submit_approval_action',
      args: outcome.data,
    };
    await actions.onToolResult({ toolCallId: 'call_1', result: decision });
    await actions.onToolResult({ toolCallId: 'call_1', result: decision });

    expect(business.submitApprovalAction).toHaveBeenCalledTimes(1);
    expect(business.submitApprovalAction).toHaveBeenCalledWith({
      action: 'approve',
      id: 42,
      reason: '同意采购',
    });
    expect(resolved).toHaveBeenCalledTimes(1);
    expect(resolved.mock.calls[0]?.[1]).toMatchObject({ ok: true, traceId: outcome.traceId });
    expect(reportTrace).toHaveBeenCalledWith(
      expect.objectContaining({ result: 'success', tool: 'submit_approval_action' }),
    );
  });

  it('取消不执行写操作并写 cancelled 审计', async () => {
    const reportTrace = vi.fn();
    const { actions, business } = setup({ reportTrace });
    const resolved = vi.fn();
    actions.setResultResolver(resolved);

    const outcome = await execute(actions.tools.submitApprovalAction, {
      action: 'reject',
      id: 7,
    });
    await actions.onToolResult({
      toolCallId: 'call_1',
      result: { cancelled: true, traceId: outcome.traceId, args: outcome.data },
    });

    expect(business.submitApprovalAction).not.toHaveBeenCalled();
    expect(resolved.mock.calls[0]?.[1]).toMatchObject({ ok: false });
    expect(reportTrace).toHaveBeenCalledWith(
      expect.objectContaining({ result: 'cancelled' }),
    );
  });
});

describe('provider 规则路由', () => {
  const toolDefinitions = [
    'query_approvals',
    'query_system_stats',
    'submit_approval_action',
    'navigate_to',
    'search_table',
  ].map((name) => ({ name, description: '', parameters: {} }));

  async function chunksFor(text: string, trigger?: 'continue') {
    const request: ChatRequest = {
      model: 'copilot-local',
      messages: [
        {
          role: 'system',
          content: '你是 我的审批 页面的 Copilot。当前实体：approval。',
        },
        { role: 'user', content: text },
      ],
      tools: toolDefinitions,
      ...(trigger ? { trigger } : {}),
    };
    const { stream } = await createCopilotProvider().chat(request);
    const reader = stream.getReader();
    const chunks: ChatStreamChunk[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) chunks.push(value);
    }
    return chunks;
  }

  function toolCalls(chunks: ChatStreamChunk[]) {
    return chunks
      .filter((chunk) => chunk.type === 'tool-call-start')
      .map((chunk) => (chunk.type === 'tool-call-start' ? chunk.toolName : ''));
  }

  it('待我审批走查询工具，带单号的驳回走危险工具确认', async () => {
    expect(toolCalls(await chunksFor('有哪些待我审批的单据'))).toEqual([
      'query_approvals',
    ]);
    expect(toolCalls(await chunksFor('驳回 AP-42，理由是不合规'))).toEqual([
      'submit_approval_action',
    ]);
  });

  it('统计走系统指标工具，工具结果续轮不再发工具调用', async () => {
    expect(toolCalls(await chunksFor('统计一下待办数量'))).toEqual([
      'query_system_stats',
    ]);
    expect(toolCalls(await chunksFor('统计一下待办数量', 'continue'))).toEqual([]);
  });
});

describe('审计上报', () => {
  it('查询工具执行后把脱白名单参数与结果送到上报回调', async () => {
    const reportTrace = vi.fn();
    const { actions, business } = setup({ reportTrace });
    const result = await execute(actions.tools.queryApprovals, {
      status: 'pending',
      limit: 3,
      injected: 'ignore',
    });

    expect(result.ok).toBe(true);
    expect(business.queryApprovals).toHaveBeenCalledWith({
      limit: 3,
      status: 'pending',
    });
    expect(reportTrace).toHaveBeenCalledWith(
      expect.objectContaining({
        args: { limit: 3, status: 'pending' },
        result: 'success',
        tool: 'query_approvals',
        traceId: result.traceId,
      }),
    );
  });
});
