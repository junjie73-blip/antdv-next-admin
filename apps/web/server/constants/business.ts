/**
 * 业务代码常量：枚举标签、展示选项、校验白名单。
 *
 * 这些不是业务数据记录（记录统一由 seed-data.sql → SQLite 提供），
 * 而是编译期固定的代码规则与展示口径，集中在此，避免散落在 utils/db 仓储层。
 */

import type {
  ApprovalGroupStatus,
  ApprovalInstanceStatus,
  ApprovalStatus,
} from '../utils/db/approval';
import type { AiKeyStatus, AiProviderProtocol } from '../utils/db/ai';
import type { TaskPriority, TaskStatus } from '../utils/db/task';
import type { FileType } from '../utils/db/file';

/* ------------------------------ 审批 ------------------------------ */

export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = {
  approved: '已通过',
  pending: '待审批',
  rejected: '已驳回',
  withdrawn: '已撤回',
};

export const APPROVAL_GROUP_STATUS_LABELS: Record<ApprovalGroupStatus, string> =
  {
    disabled: '停用',
    enabled: '启用',
  };

export const APPROVAL_INSTANCE_STATUS_LABELS: Record<
  ApprovalInstanceStatus,
  string
> = {
  done: '已完结',
  error: '异常',
  running: '处理中',
};

export const APPROVAL_TYPES = ['费用报销', '请假', '采购', '权限申请'] as const;

/** 固定业务日：种子与「今日完结」统计的基准，保证零随机、可复现 */
export const TODAY = '2026-11-13';

export const APPROVAL_ACCOUNT_PERSONS: Record<
  string,
  { applicant: string; approver: string }
> = {
  admin: { applicant: '王一', approver: '周珂' },
  custom: { applicant: '林晓', approver: '周珂' },
  staff: { applicant: '李珊', approver: '李珊' },
};

/* ------------------------------ AI ------------------------------ */

export const AI_PROTOCOL_LABELS: Record<AiProviderProtocol, string> = {
  dashscope: 'DashScope',
  http: 'HTTP',
  'openai-compatible': 'OpenAI 兼容',
};

export const AI_KEY_STATUS_LABELS: Record<AiKeyStatus, string> = {
  configured: '已配置',
  missing: '未配置',
  rotate: '待轮换',
};

/* ------------------------------ 任务 ------------------------------ */

export const TASK_STATUS_OPTIONS: Array<{ label: string; value: TaskStatus }> = [
  { label: '待处理', value: 'pending' },
  { label: '进行中', value: 'running' },
  { label: '已完成', value: 'done' },
  { label: '被阻塞', value: 'blocked' },
];

export const TASK_PRIORITY_OPTIONS: Array<{
  label: string;
  value: TaskPriority;
}> = [
  { label: '低', value: 'low' },
  { label: '中', value: 'middle' },
  { label: '高', value: 'high' },
];

/* ------------------------------ 文件 ------------------------------ */

export const EXTENSION_MAP: Record<string, { type: FileType; mimeType: string }> = {
  jpg: { type: 'image', mimeType: 'image/jpeg' },
  jpeg: { type: 'image', mimeType: 'image/jpeg' },
  png: { type: 'image', mimeType: 'image/png' },
  gif: { type: 'image', mimeType: 'image/gif' },
  svg: { type: 'image', mimeType: 'image/svg+xml' },
  webp: { type: 'image', mimeType: 'image/webp' },
  doc: { type: 'document', mimeType: 'application/msword' },
  docx: {
    type: 'document',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  pdf: { type: 'document', mimeType: 'application/pdf' },
  xls: { type: 'document', mimeType: 'application/vnd.ms-excel' },
  xlsx: {
    type: 'document',
    mimeType:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  ppt: { type: 'document', mimeType: 'application/vnd.ms-powerpoint' },
  pptx: {
    type: 'document',
    mimeType:
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  txt: { type: 'document', mimeType: 'text/plain' },
  md: { type: 'document', mimeType: 'text/markdown' },
  mp4: { type: 'video', mimeType: 'video/mp4' },
  avi: { type: 'video', mimeType: 'video/x-msvideo' },
  mov: { type: 'video', mimeType: 'video/quicktime' },
  mkv: { type: 'video', mimeType: 'video/x-matroska' },
  mp3: { type: 'audio', mimeType: 'audio/mpeg' },
  wav: { type: 'audio', mimeType: 'audio/wav' },
  flac: { type: 'audio', mimeType: 'audio/flac' },
  zip: { type: 'archive', mimeType: 'application/zip' },
  rar: { type: 'archive', mimeType: 'application/x-rar-compressed' },
  '7z': { type: 'archive', mimeType: 'application/x-7z-compressed' },
  tar: { type: 'archive', mimeType: 'application/x-tar' },
  gz: { type: 'archive', mimeType: 'application/gzip' },
};
