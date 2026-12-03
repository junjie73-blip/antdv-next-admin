/**
 * Copilot 业务动作装配层：把 store 权限、业务 API 与 @antdv/ai-tools 拼起来。
 *
 * 应用层的边界：这里可以 import pinia / vue-router / API；工具层只拿到纯函数与值。
 */
import type {
  AiActor,
  AiBusinessTools,
  AiContextSnapshot,
  AiPendingAction,
  FormHandle,
  NavigateIntent,
  TableHandle,
  ToolAuditEvent,
  ToolOutcome,
  ToolRuntime,
} from '@antdv/ai-tools';
import type { ComputedRef } from 'vue';

import { computed } from 'vue';

import { usePermission } from '@antdv/hooks';
import { useUserStore } from '@antdv/stores';
import { createAiTools, TOOL_PERMISSION_CODES } from '@antdv/ai-tools';
import { saveCpTrace } from '~/api/ai-control-plane';
import type { ApprovalAction } from '~/api/approval';
import { getApprovalMineList, submitApprovalAction } from '~/api/approval';
import { getMonitorSnapshot } from '~/api/monitor';

import { pageForm, pageTable } from './page-registry';

/** HITL 确认卡片回传的决策载荷 */
export interface CopilotDecision {
  traceId?: string;
  toolName?: string;
  args?: Record<string, unknown>;
  confirmed?: boolean;
  cancelled?: boolean;
}

export interface ToolResultPayload {
  toolCallId: string;
  result: unknown;
}

type ResolveToolResult = (
  toolCallId: string,
  result: unknown,
) => void | Promise<void>;

const DANGEROUS_TOOL = 'submit_approval_action';
const PRIVILEGED_ROLES = new Set(['admin', 'super']);

/**
 * 双重过滤：页面 meta.tools 白名单 + 权限码；危险工具再单独核对 actor 身份。
 * 没有白名单时只做权限过滤，避免未声明 aiContext 的页面把工具全关掉。
 */
export function filterCopilotTools<T extends { name: string }>(
  tools: T[],
  allowed: string[] | undefined,
  can: (permission: string) => boolean,
  actor?: () => AiActor,
): T[] {
  return tools.filter((tool) => {
    if (allowed && !allowed.includes(tool.name)) return false;
    const code = TOOL_PERMISSION_CODES[
      tool.name as keyof typeof TOOL_PERMISSION_CODES
    ];
    if (code && can(code) === false) return false;
    if (tool.name !== DANGEROUS_TOOL) return true;

    const current = actor?.();
    if (!current) return false;
    const byPermission = current.permissions.includes('*') ||
      current.permissions.includes(TOOL_PERMISSION_CODES[DANGEROUS_TOOL]);
    const byRole = current.roles.some((role) => PRIVILEGED_ROLES.has(role));
    return byPermission || byRole;
  });
}

export interface CopilotActionDeps {
  actor: () => AiActor;
  business: AiBusinessTools;
  can: (permission: string) => boolean;
  context: () => AiContextSnapshot;
  form?: (target?: string) => FormHandle | undefined;
  navigate: (intent: NavigateIntent) => Promise<ToolOutcome>;
  now?: () => number;
  reportTrace?: (event: ToolAuditEvent) => void;
  table?: (target?: string) => TableHandle | undefined;
}

/**
 * 可注入版本的动作装配器：测试不依赖 pinia / 网络即可验证过滤、HITL 与审计。
 */
export function createCopilotActions(deps: CopilotActionDeps) {
  const pendingActions = new Map<string, AiPendingAction>();
  const settled = new Set<string>();
  let resolveResult: ResolveToolResult = () => {};

  const report = deps.reportTrace ?? (() => {});
  const runtime: ToolRuntime = {
    context: deps.context,
    table: deps.table ?? (() => undefined),
    form: deps.form ?? (() => undefined),
    navigate: deps.navigate,
    actor: deps.actor,
    can: deps.can,
    business: deps.business,
    pendingActions,
    audit: (event) => {
      // 本地调试事件保留；远端失败静默，不能影响对话
      window.dispatchEvent(
        new CustomEvent('copilot:tool-trace', { detail: event }),
      );
      report(event);
    },
  };
  const tools = createAiTools(runtime);
  const chatTools: ComputedRef<Array<(typeof tools.all)[number]>> = computed(() =>
    filterCopilotTools(
      tools.all,
      deps.context().tools,
      deps.can,
      deps.actor,
    ),
  );

  function setResultResolver(resolver: ResolveToolResult) {
    resolveResult = resolver;
  }

  /** traceId + 决策去重：同一张确认卡重复点击或重放都不会再执行一次写操作 */
  async function onToolResult(payload: ToolResultPayload): Promise<void> {
    const decision = payload.result as CopilotDecision | undefined;
    if (!decision || (decision.confirmed !== true && decision.cancelled !== true))
      return;
    const traceId = String(decision.traceId ?? '');
    // 同一 traceId 只允许一次终态决策；旧卡片没有 traceId 时退回 toolCallId
    const key = traceId || `toolCall:${payload.toolCallId}`;
    if (settled.has(key)) return;
    settled.add(key);

    const route = deps.context().route;
    const pending = traceId ? pendingActions.get(traceId) : undefined;
    pendingActions.delete(traceId);
    const args = pending?.args ?? decision.args ?? {};
    const ms = pending
      ? Math.max(0, (deps.now?.() ?? Date.now()) - pending.createdAt)
      : 0;

    if (decision.cancelled === true) {
      await resolveResult(payload.toolCallId, {
        ok: false,
        message: '已取消，未执行任何写操作。',
        traceId,
      });
      runtime.audit({
        args,
        ms,
        result: 'cancelled',
        route,
        tool: DANGEROUS_TOOL,
        traceId,
      });
      return;
    }

    try {
      const data = await deps.business.submitApprovalAction(args);
      await resolveResult(payload.toolCallId, {
        ok: true,
        data,
        message: '已按你的确认提交审批操作。',
        traceId,
      });
      runtime.audit({
        args,
        ms,
        result: 'success',
        route,
        tool: DANGEROUS_TOOL,
        traceId,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await resolveResult(payload.toolCallId, {
        ok: false,
        message: `审批操作失败：${message}`,
        traceId,
      });
      runtime.audit({
        args,
        ms,
        result: 'error',
        route,
        tool: DANGEROUS_TOOL,
        traceId,
      });
    }
  }

  return {
    chatTools,
    onToolResult,
    pendingActions,
    runtime,
    setResultResolver,
    tools,
  };
}

/**
 * 应用内默认装配：身份来自 useUserStore，权限来自 usePermission，
 * 业务能力来自现有 /approval 与 /system/monitor 接口。
 */
export function useCopilotActions(options: {
  context: () => AiContextSnapshot;
  navigate: (intent: NavigateIntent) => Promise<ToolOutcome>;
}) {
  // 单测/SSR 可能没有 active pinia：按「未登录、无权限」处理，绝不因取不到
  // store 就把整个 Copilot 面板打挂。
  let userStore: ReturnType<typeof useUserStore> | undefined;
  let permission: ReturnType<typeof usePermission> | undefined;
  try {
    userStore = useUserStore();
    permission = usePermission();
  } catch {
    userStore = undefined;
  }

  const can = (code: string): boolean => {
    if (!userStore || !permission) return false;
    return (
      permission.hasPermission(code) ||
      permission.isAdmin() ||
      userStore.hasPermission(code)
    );
  };
  const actor = (): AiActor => ({
    username: userStore?.username || 'anonymous',
    roles: userStore ? [...userStore.roles] : [],
    permissions: userStore ? [...userStore.permissions] : [],
  });

  const business: AiBusinessTools = {
    queryApprovals: (args) =>
      getApprovalMineList({
        keyword: args.keyword,
        page: 1,
        pageSize: args.limit,
        status: args.status,
      }),
    queryStats: (args) => getMonitorSnapshot({ metric: args.metric }),
    submitApprovalAction: (args) =>
      submitApprovalAction({
        action: args.action as ApprovalAction,
        id: Number(args.id),
        reason: String(args.reason ?? ''),
      }),
  };

  const reportTrace = (event: ToolAuditEvent) => {
    void saveCpTrace({
      args: event.args,
      ms: event.ms,
      result: event.result,
      route: event.route,
      tool: event.tool,
      traceId: event.traceId,
    }).catch(() => {
      /* 审计上报失败不影响对话 */
    });
  };

  return createCopilotActions({
    actor,
    business,
    can,
    context: options.context,
    form: (target) => pageForm(target ?? options.context().route),
    navigate: options.navigate,
    reportTrace,
    table: (target) => pageTable(target ?? options.context().route),
  });
}
