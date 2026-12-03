/** 四个核心工具的参数与结果契约，由 packages/ai-tools/src/runtime.ts 消费。 */
import type { FilterSpec, JsonSchemaObject, SortSpec } from './types';

export interface SearchTableArgs {
  utterance: string;
  target?: string;
}

export interface SearchTableResult {
  applied: boolean;
  filters: FilterSpec[];
  sorts: SortSpec[];
  summary: string;
}

export interface GenerateFormArgs {
  description: string;
  template?: string;
}

export interface GenerateFormResult {
  formId: string;
  opened: boolean;
  schema: JsonSchemaObject;
}

export interface FillFormFieldsArgs {
  fields?: string[];
  source?: 'context' | 'description' | 'history';
}

export interface FillFormFieldsResult {
  confidence: Record<string, number>;
  filled: string[];
  skipped: string[];
  values: Record<string, unknown>;
}

export interface NavigateToArgs {
  utterance: string;
}

/** 业务工具权限码：与应用层 usePermission / server PermissionCode 保持一致 */
export const TOOL_PERMISSION_CODES = {
  query_approvals: 'approval:mine:list',
  query_system_stats: 'system:monitor:list',
  submit_approval_action: 'approval:mine:action',
} as const;

export interface QueryApprovalsArgs {
  status?: string;
  keyword?: string;
  limit?: number;
}

export interface QueryStatsArgs {
  metric?: string;
}

export interface SubmitApprovalActionArgs {
  id: number | string;
  action: 'approve' | 'reject';
  reason?: string;
}
