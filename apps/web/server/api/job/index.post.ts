import { z } from 'zod';

import { ApiCode } from '../../contracts/codes';
import { PermissionCode } from '../../contracts/permissions';
import { requiredString, validate } from '../../contracts/validation';
import { findJobByCode, JOB_DB, nextJobId, type JobRecord } from '../../utils/db/job';
import { parseCron } from '../../utils/scheduler/cron';
import { getJobHandler } from '../../utils/scheduler/registry';
import { bizError, success } from '../../utils/response';
import { defineRoute } from '../../runtime';

const jobSaveSchema = z.object({
  name: requiredString('任务名称'),
  code: requiredString('任务编码'),
  handler: requiredString('处理器编码'),
  cron: requiredString('Cron 表达式', 128),
  params: z.record(z.unknown()).optional().default({}),
  enabled: z.enum(['disabled', 'enabled']).optional().default('disabled'),
  overlap: z.enum(['skip', 'queue', 'allow']).optional().default('skip'),
  timeoutMs: z.coerce
    .number()
    .int('超时时间必须是整数')
    .min(0, '超时时间不能小于 0')
    .max(24 * 60 * 60 * 1000, '超时时间不能超过 24 小时')
    .optional()
    .default(0),
});

/** 新增任务（POST /job）：校验表达式与处理器，code 唯一 */
export default defineRoute({
  handler(context) {
    const data = validate(jobSaveSchema, context.data, 'body');

    if (findJobByCode(data.code)) {
      return bizError(ApiCode.CONFLICT, `任务编码已存在：${data.code}`);
    }
    if (!getJobHandler(data.handler)) {
      return bizError(ApiCode.BAD_REQUEST, `处理器未注册：${data.handler}`);
    }

    const now = new Date();
    let nextRunAt = '';
    try {
      const parsed = parseCron(data.cron);
      if (data.enabled === 'enabled') nextRunAt = parsed.next(now).toISOString();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return bizError(ApiCode.BAD_REQUEST, `Cron 表达式无效：${message}`);
    }

    const record: JobRecord = {
      id: nextJobId(),
      name: data.name,
      code: data.code,
      handler: data.handler,
      cron: data.cron,
      params: data.params,
      enabled: data.enabled,
      status: 'idle',
      overlap: data.overlap,
      timeoutMs: data.timeoutMs,
      lastRunAt: '',
      nextRunAt,
      runCount: 0,
      failCount: 0,
      updatedAt: now.toISOString(),
    };
    JOB_DB.push(record);

    return success(record, '新增任务成功');
  },
  method: 'POST',
  path: '/job',
  permission: PermissionCode.JOB_ADD,
});
