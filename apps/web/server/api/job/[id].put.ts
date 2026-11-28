import { z } from 'zod';

import { ApiCode } from '../../contracts/codes';
import { PermissionCode } from '../../contracts/permissions';
import { requiredString, validate } from '../../contracts/validation';
import { findJobByCode, findJobById } from '../../utils/db/job';
import { parseCron } from '../../utils/scheduler/cron';
import { getJobHandler } from '../../utils/scheduler/registry';
import { bizError, success } from '../../utils/response';
import { defineRoute } from '../../runtime';

const jobUpdateSchema = z.object({
  name: requiredString('任务名称').optional(),
  code: requiredString('任务编码').optional(),
  handler: requiredString('处理器编码').optional(),
  cron: requiredString('Cron 表达式', 128).optional(),
  params: z.record(z.unknown()).optional(),
  enabled: z.enum(['disabled', 'enabled']).optional(),
  overlap: z.enum(['skip', 'queue', 'allow']).optional(),
  timeoutMs: z.coerce
    .number()
    .int('超时时间必须是整数')
    .min(0, '超时时间不能小于 0')
    .max(24 * 60 * 60 * 1000, '超时时间不能超过 24 小时')
    .optional(),
});

/** 编辑任务（PUT /job/:id）：改配置后按最终 cron 与启用状态重算 nextRunAt */
export default defineRoute({
  handler(context) {
    const id = Number(context.params.id);
    const job = Number.isFinite(id) ? findJobById(id) : undefined;
    if (!job) return bizError(ApiCode.NOT_FOUND, '任务不存在');

    const data = validate(jobUpdateSchema, context.data, 'body');

    if (data.code && data.code !== job.code && findJobByCode(data.code)) {
      return bizError(ApiCode.CONFLICT, `任务编码已存在：${data.code}`);
    }
    if (data.handler && !getJobHandler(data.handler)) {
      return bizError(ApiCode.BAD_REQUEST, `处理器未注册：${data.handler}`);
    }

    const finalCron = data.cron ?? job.cron;
    const finalEnabled = data.enabled ?? job.enabled;
    let nextRunAt = job.nextRunAt;
    try {
      const parsed = parseCron(finalCron);
      nextRunAt =
        finalEnabled === 'enabled' ? parsed.next(new Date()).toISOString() : '';
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return bizError(ApiCode.BAD_REQUEST, `Cron 表达式无效：${message}`);
    }

    if (data.name !== undefined) job.name = data.name;
    if (data.code !== undefined) job.code = data.code;
    if (data.handler !== undefined) job.handler = data.handler;
    if (data.cron !== undefined) job.cron = data.cron;
    if (data.params !== undefined) job.params = data.params;
    if (data.enabled !== undefined) job.enabled = data.enabled;
    if (data.overlap !== undefined) job.overlap = data.overlap;
    if (data.timeoutMs !== undefined) job.timeoutMs = data.timeoutMs;
    job.nextRunAt = nextRunAt;
    job.updatedAt = new Date().toISOString();

    return success({ ...job }, '编辑任务成功');
  },
  method: 'PUT',
  path: '/job/:id',
  permission: PermissionCode.JOB_EDIT,
});
