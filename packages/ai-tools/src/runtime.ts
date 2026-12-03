import type { ChatTool } from 'vue-llm';

import type {
  FillFormFieldsArgs,
  FillFormFieldsResult,
  GenerateFormArgs,
  GenerateFormResult,
  NavigateToArgs,
  QueryApprovalsArgs,
  QueryStatsArgs,
  SearchTableArgs,
  SearchTableResult,
  SubmitApprovalActionArgs,
} from './tool-types';
import { TOOL_PERMISSION_CODES } from './tool-types';
import type {
  ToolAuditEvent,
  ToolConfirmation,
  ToolOutcome,
  ToolRuntime,
} from './types';

/**
 * 工具工厂：把纯推理函数包装成 vue-llm 的 ChatTool。
 * 所有浏览器/框架能力都从 ToolRuntime 注入，这里只做编排与审计。
 */
import { defineTool } from 'vue-llm';

import {
  dedupeFilters,
  inferFormSchema,
  inferFormValues,
  matchNavigation,
  parseTableQuery,
} from './infer';

let traceSeq = 0;
function nextTraceId(prefix: string): string {
  traceSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${traceSeq}`;
}

function outcome<T>(
  ok: boolean,
  message: string,
  data?: T,
  confirmation?: ToolConfirmation,
): ToolOutcome<T> {
  return { ok, message, data, confirmation, traceId: nextTraceId('tool') };
}

/** 参数白名单：只透出声明过的字段，防止模型塞入额外参数 */
function pickArgs<T extends Record<string, unknown>>(
  args: unknown,
  keys: readonly string[],
): T {
  const source = (args && typeof args === 'object' ? args : {}) as Record<
    string,
    unknown
  >;
  const picked: Record<string, unknown> = {};
  for (const key of keys)
    if (source[key] !== undefined) picked[key] = source[key];
  return picked as T;
}

const JSON_OBJECT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
} as const;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function auditTool(
  runtime: ToolRuntime,
  tool: string,
  args: Record<string, unknown>,
  result: ToolAuditEvent['result'],
  started: number,
  route: string,
  traceId: string,
): void {
  runtime.audit({
    tool,
    args,
    result,
    ms: Math.max(0, Math.round(performance.now() - started)),
    route,
    traceId,
  });
}

/** 业务工具统一权限闸门：can 返回 false 时直接拒绝，绝不触达 business */
function deniedByPermission(
  runtime: ToolRuntime,
  tool: keyof typeof TOOL_PERMISSION_CODES,
  args: Record<string, unknown>,
  started: number,
  route: string,
): ToolOutcome | undefined {
  const code = TOOL_PERMISSION_CODES[tool];
  if (runtime.can?.(code) !== false) return undefined;
  const result = outcome(false, `无权执行：缺少权限 ${code}`);
  auditTool(runtime, tool, args, 'error', started, route, result.traceId);
  return result;
}

export interface AiTools {
  searchTable: ReturnType<typeof createSearchTable>;
  generateForm: ReturnType<typeof createGenerateForm>;
  fillFormFields: ReturnType<typeof createFillFormFields>;
  navigateTo: ReturnType<typeof createNavigateTo>;
  confirmAction: ReturnType<typeof createConfirmAction>;
  queryApprovals: ReturnType<typeof createQueryApprovals>;
  querySystemStats: ReturnType<typeof createQuerySystemStats>;
  submitApprovalAction: ReturnType<typeof createSubmitApprovalAction>;
  all: Array<ChatTool<any, any>>;
}

function createSearchTable(runtime: ToolRuntime) {
  return defineTool<SearchTableArgs, ToolOutcome<SearchTableResult>>({
    name: 'search_table',
    description:
      '根据自然语言生成筛选/排序条件并应用到当前表格。仅使用当前页面声明的字段字典。',
    parameters: {
      ...JSON_OBJECT_SCHEMA,
      properties: {
        utterance: { type: 'string', description: '用户的原始描述' },
        target: { type: 'string', description: '可选：目标表格 id' },
      },
      required: ['utterance'],
    },
    async execute(args) {
      const started = performance.now();
      const ctx = runtime.context();
      const query = parseTableQuery(args.utterance, ctx.fields);
      const filters = dedupeFilters(query.filters);
      const table = runtime.table(args.target);

      if (!table) {
        const result = outcome(
          false,
          '当前页面没有可操作的表格，请切换到列表页后重试。',
          {
            applied: false,
            filters,
            sorts: query.sorts,
            summary: '无表格句柄',
          },
        );
        runtime.audit({
          args: { ...args },
          ms: performance.now() - started,
          result: 'error',
          route: ctx.route,
          tool: 'search_table',
          traceId: result.traceId,
        });
        return result;
      }

      await table.applyQuery({ ...query, filters });
      const result = outcome(
        true,
        filters.length > 0 || query.sorts.length > 0
          ? `已应用 ${filters.length} 个筛选、${query.sorts.length} 个排序条件。`
          : '未识别到明确条件，已保留当前筛选。',
        {
          applied: filters.length > 0 || query.sorts.length > 0,
          filters,
          sorts: query.sorts,
          summary: `筛选 ${filters.length} 项 / 排序 ${query.sorts.length} 项`,
        },
      );
      runtime.audit({
        args: { ...args },
        ms: performance.now() - started,
        result: 'success',
        route: ctx.route,
        tool: 'search_table',
        traceId: result.traceId,
      });
      return result;
    },
  });
}

function createGenerateForm(runtime: ToolRuntime) {
  return defineTool<GenerateFormArgs, ToolOutcome<GenerateFormResult>>({
    name: 'generate_form',
    description:
      '根据自然语言描述生成 JSON Schema，并打开新建/编辑弹窗；只打开表单，不提交数据。',
    parameters: {
      ...JSON_OBJECT_SCHEMA,
      properties: {
        description: { type: 'string', description: '用户想要的表单描述' },
        template: { type: 'string', description: '可选：已有模板 id' },
      },
      required: ['description'],
    },
    async execute(args) {
      const started = performance.now();
      const ctx = runtime.context();
      const form = runtime.form();
      const schema = inferFormSchema(
        args.description,
        ctx.fields ?? [],
        ctx.title,
      );
      if (!form) {
        const result = outcome(false, '当前页面没有可打开的表单。', {
          opened: false,
          schema,
          formId: '',
        });
        runtime.audit({
          args: { ...args },
          ms: performance.now() - started,
          result: 'error',
          route: ctx.route,
          tool: 'generate_form',
          traceId: result.traceId,
        });
        return result;
      }

      await form.open(schema);
      const result = outcome(
        true,
        `已生成含 ${Object.keys(schema.properties).length} 个字段的表单，请确认后提交。`,
        {
          opened: true,
          schema,
          formId: form.id,
        },
      );
      runtime.audit({
        args: { ...args },
        ms: performance.now() - started,
        result: 'success',
        route: ctx.route,
        tool: 'generate_form',
        traceId: result.traceId,
      });
      return result;
    },
  });
}

function createFillFormFields(runtime: ToolRuntime) {
  return defineTool<FillFormFieldsArgs, ToolOutcome<FillFormFieldsResult>>({
    name: 'fill_form_fields',
    description:
      'Smart Fill：根据当前选中行、路由参数和用户描述推断字段值并回填表单，低置信度字段留空，人工确认后才提交。',
    parameters: {
      ...JSON_OBJECT_SCHEMA,
      properties: {
        fields: {
          type: 'array',
          items: { type: 'string' },
          description: '要填充的字段 key',
        },
        source: {
          type: 'string',
          description: 'context | history | description',
        },
      },
    },
    async execute(args) {
      const started = performance.now();
      const ctx = runtime.context();
      const form = runtime.form();
      const allFields = (ctx.fields ?? []).filter(
        (field) => !args.fields?.length || args.fields.includes(field.key),
      );
      const inferred = inferFormValues({
        fields: allFields,
        selectedRows: ctx.selectedRows,
        routeParams: {},
        minConfidence: 0.7,
      });

      if (!form) {
        const result = outcome(false, '当前页面没有可回填的表单。', {
          ...inferred,
          filled: Object.keys(inferred.values),
        });
        runtime.audit({
          args: { ...args },
          ms: performance.now() - started,
          result: 'error',
          route: ctx.route,
          tool: 'fill_form_fields',
          traceId: result.traceId,
        });
        return result;
      }

      await form.fill(inferred.values);
      const filled = Object.keys(inferred.values);
      const result = outcome(
        true,
        filled.length > 0
          ? `已预填 ${filled.length} 个字段，${inferred.skipped.length} 个字段需人工补录。请检查后提交。`
          : '没有足够可靠的数据可预填，请手动填写。',
        { ...inferred, filled },
      );
      runtime.audit({
        args: { ...args },
        ms: performance.now() - started,
        result: 'success',
        route: ctx.route,
        tool: 'fill_form_fields',
        traceId: result.traceId,
      });
      return result;
    },
  });
}

function createNavigateTo(runtime: ToolRuntime) {
  return defineTool<NavigateToArgs, ToolOutcome<{ routeName: string }>>({
    name: 'navigate_to',
    description: '根据意图跳转到当前页面声明过的目标路由，禁止自由拼 path。',
    parameters: {
      ...JSON_OBJECT_SCHEMA,
      properties: {
        utterance: { type: 'string', description: '用户的跳转意图' },
      },
      required: ['utterance'],
    },
    async execute(args) {
      const started = performance.now();
      const ctx = runtime.context();
      const intent = matchNavigation(args.utterance, ctx.links ?? []);
      if (!intent) {
        const result = outcome<{ routeName: string }>(
          false,
          '没有找到匹配的页面，请换一种描述或从左侧菜单进入。',
        );
        runtime.audit({
          args: { ...args },
          ms: performance.now() - started,
          result: 'error',
          route: ctx.route,
          tool: 'navigate_to',
          traceId: result.traceId,
        });
        return result;
      }

      const navigation = await runtime.navigate(intent);
      const result = outcome<{ routeName: string }>(
        navigation.ok,
        navigation.message,
        {
          routeName: intent.routeName,
        },
      );
      runtime.audit({
        args: { ...args },
        ms: performance.now() - started,
        result: navigation.ok ? 'success' : 'error',
        route: ctx.route,
        tool: 'navigate_to',
        traceId: result.traceId,
      });
      return result;
    },
  });
}

function createConfirmAction(runtime: ToolRuntime) {
  return defineTool<
    { title: string; impact: string; risks?: string[] },
    ToolOutcome<undefined>
  >({
    name: 'confirm_action',
    description:
      '危险操作的 Human-in-the-loop 网关：只返回确认卡片，不执行写操作；必须人工确认后由调用方提交。',
    parameters: {
      ...JSON_OBJECT_SCHEMA,
      properties: {
        title: { type: 'string', description: '操作标题' },
        impact: { type: 'string', description: '影响范围' },
        risks: {
          type: 'array',
          items: { type: 'string' },
          description: '风险提示',
        },
      },
      required: ['title', 'impact'],
    },
    async execute(args) {
      const ctx = runtime.context();
      const result = outcome(
        false,
        '此操作需要人工确认，尚未执行。',
        undefined,
        {
          defaultAction: 'cancel',
          impact: args.impact,
          risks: args.risks ?? [],
          title: args.title,
        },
      );
      runtime.audit({
        args: pickArgs(args, ['title', 'impact']),
        ms: 0,
        result: 'cancelled',
        route: ctx.route,
        tool: 'confirm_action',
        traceId: result.traceId,
      });
      return result;
    },
  });
}

function createQueryApprovals(runtime: ToolRuntime) {
  return defineTool<QueryApprovalsArgs, ToolOutcome>({
    name: 'query_approvals',
    description:
      '查询当前账号待办/已办的审批单，支持状态、关键词与条数限制；只读取，不修改单据。',
    parameters: {
      ...JSON_OBJECT_SCHEMA,
      properties: {
        status: { type: 'string', description: '审批状态：pending/approved/rejected' },
        keyword: { type: 'string', description: '单号、标题或申请人关键词' },
        limit: { type: 'number', description: '最多返回条数，1-100' },
      },
    },
    async execute(args) {
      const started = performance.now();
      const ctx = runtime.context();
      const picked = pickArgs(args, ['status', 'keyword', 'limit']);
      const denied = deniedByPermission(
        runtime,
        'query_approvals',
        picked,
        started,
        ctx.route,
      );
      if (denied) return denied;
      if (!runtime.business) {
        const result = outcome(false, '当前环境未接入审批查询能力。');
        auditTool(runtime, 'query_approvals', picked, 'error', started, ctx.route, result.traceId);
        return result;
      }
      try {
        const data = await runtime.business.queryApprovals(picked);
        const result = outcome(true, '已查询审批单。', data);
        auditTool(runtime, 'query_approvals', picked, 'success', started, ctx.route, result.traceId);
        return result;
      } catch (error) {
        const result = outcome(false, `查询审批单失败：${errorMessage(error)}`);
        auditTool(runtime, 'query_approvals', picked, 'error', started, ctx.route, result.traceId);
        return result;
      }
    },
  });
}

function createQuerySystemStats(runtime: ToolRuntime) {
  return defineTool<QueryStatsArgs, ToolOutcome>({
    name: 'query_system_stats',
    description:
      '查询系统运行概览或审批统计；只读取监控快照，不访问任何业务写接口。',
    parameters: {
      ...JSON_OBJECT_SCHEMA,
      properties: {
        metric: { type: 'string', description: '指标域：system / approval' },
      },
    },
    async execute(args) {
      const started = performance.now();
      const ctx = runtime.context();
      const picked = pickArgs(args, ['metric']);
      const denied = deniedByPermission(
        runtime,
        'query_system_stats',
        picked,
        started,
        ctx.route,
      );
      if (denied) return denied;
      if (!runtime.business) {
        const result = outcome(false, '当前环境未接入统计查询能力。');
        auditTool(runtime, 'query_system_stats', picked, 'error', started, ctx.route, result.traceId);
        return result;
      }
      try {
        const data = await runtime.business.queryStats(picked);
        const result = outcome(true, '已获取系统概览数据。', data);
        auditTool(runtime, 'query_system_stats', picked, 'success', started, ctx.route, result.traceId);
        return result;
      } catch (error) {
        const result = outcome(false, `查询统计失败：${errorMessage(error)}`);
        auditTool(runtime, 'query_system_stats', picked, 'error', started, ctx.route, result.traceId);
        return result;
      }
    },
  });
}

function createSubmitApprovalAction(runtime: ToolRuntime) {
  return defineTool<SubmitApprovalActionArgs, ToolOutcome>({
    name: 'submit_approval_action',
    description:
      '审批通过/驳回单据。Human-in-the-loop：只返回确认卡片并登记待执行动作，绝不在此执行写操作。',
    parameters: {
      ...JSON_OBJECT_SCHEMA,
      properties: {
        id: { type: ['number', 'string'], description: '审批单 ID' },
        action: { type: 'string', description: 'approve 通过 / reject 驳回' },
        reason: { type: 'string', description: '审批意见' },
      },
      required: ['id', 'action'],
    },
    async execute(args) {
      const started = performance.now();
      const ctx = runtime.context();
      const action = args.action === 'approve' || args.action === 'reject' ? args.action : undefined;
      const hasId = args.id !== undefined && args.id !== null && String(args.id).trim() !== '';
      const picked: Record<string, unknown> = {
        ...(hasId ? { id: args.id } : {}),
        ...(action ? { action } : {}),
        ...(args.reason !== undefined ? { reason: String(args.reason).slice(0, 500) } : {}),
      };
      const denied = deniedByPermission(
        runtime,
        'submit_approval_action',
        picked,
        started,
        ctx.route,
      );
      if (denied) return denied;
      if (!hasId || !action) {
        const result = outcome(false, '缺少审批单 ID 或无效的审批动作（approve/reject）。');
        auditTool(runtime, 'submit_approval_action', picked, 'error', started, ctx.route, result.traceId);
        return result;
      }

      const pendingArgs = {
        id: args.id,
        action,
        reason: String(args.reason ?? '').slice(0, 500),
      };
      const label = action === 'approve' ? '通过' : '驳回';
      const result = outcome(false, `此操作需要人工确认，尚未执行「${label}」。`, pendingArgs, {
        title: `确认${label}审批单 #${args.id}`,
        impact: `审批单 #${args.id} 将变为${action === 'approve' ? '已通过' : '已驳回'}，并通知发起人。`,
        risks: [
          '该操作不可撤销，请核对单号与审批意见。',
          '只有当前节点审批人具备处理权限。',
        ],
        defaultAction: 'cancel',
      });
      runtime.pendingActions?.set(result.traceId, {
        tool: 'submit_approval_action',
        args: pendingArgs,
        actor: runtime.actor?.(),
        createdAt: Date.now(),
      });
      // 此时只是挂起，尚未落库；终态（success/cancelled）由应用层在人工决策后补记。
      auditTool(runtime, 'submit_approval_action', pendingArgs, 'cancelled', started, ctx.route, result.traceId);
      return result;
    },
  });
}

/** 创建工具集。每次调用返回独立实例，避免跨会话状态串线。 */
export function createAiTools(runtime: ToolRuntime): AiTools {
  const searchTable = createSearchTable(runtime);
  const generateForm = createGenerateForm(runtime);
  const fillFormFields = createFillFormFields(runtime);
  const navigateTo = createNavigateTo(runtime);
  const confirmAction = createConfirmAction(runtime);
  const queryApprovals = createQueryApprovals(runtime);
  const querySystemStats = createQuerySystemStats(runtime);
  const submitApprovalAction = createSubmitApprovalAction(runtime);
  return {
    all: [
      searchTable,
      generateForm,
      fillFormFields,
      navigateTo,
      confirmAction,
      queryApprovals,
      querySystemStats,
      submitApprovalAction,
    ],
    confirmAction,
    fillFormFields,
    generateForm,
    navigateTo,
    queryApprovals,
    querySystemStats,
    searchTable,
    submitApprovalAction,
  };
}
