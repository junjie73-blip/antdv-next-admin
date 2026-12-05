import { PermissionCode } from '../../../contracts/permissions';
import { z } from 'zod';

import { importRows } from '../../../foundation/import-export';
import { success } from '../../../utils/response';
import { validate } from '../../../contracts/validation';
import { defineRoute } from '../../../runtime';

const schema = z.object({
  columns: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(64),
        label: z.string().trim().min(1).max(64),
        required: z.boolean().optional().default(false),
      }),
    )
    .min(1)
    .max(50),
  content: z.string().max(2_000_000),
  maxRows: z.number().int().min(1).max(5000).optional().default(1000),
});

/** 导入预览：只解析与校验，不写库；调用方确认后再执行真正的批量写入。 */
export default defineRoute({
  handler({ data }) {
    const input = validate(schema, data, 'body');
    return success(
      importRows(input.content, {
        columns: input.columns,
        maxRows: input.maxRows,
      }),
      '预览完成',
    );
  },
  method: 'POST',
  permission: PermissionCode.FOUNDATION_LIST,
  path: '/system/foundation/import-preview',
});
