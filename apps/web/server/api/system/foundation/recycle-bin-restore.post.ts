import { PermissionCode } from '../../../contracts/permissions';
import { z } from 'zod';

import { restoreRecycleEntries } from '../../../foundation/recycle-bin';
import { success } from '../../../utils/response';
import { validate } from '../../../contracts/validation';
import { defineRoute } from '../../../runtime';

const schema = z.object({
  items: z
    .array(
      z.object({
        id: z.union([z.coerce.number().int(), z.string().trim().min(1)]),
        table: z.string().trim().min(1),
      }),
    )
    .min(1)
    .max(100),
});

/** 批量恢复回收站记录；非法表或已恢复记录计入 failed。 */
export default defineRoute({
  handler({ data }) {
    const input = validate(schema, data, 'body');
    return success(restoreRecycleEntries(input.items), '恢复操作已完成');
  },
  method: 'POST',
  permission: PermissionCode.FOUNDATION_LIST,
  path: '/system/foundation/recycle-bin/restore',
});
