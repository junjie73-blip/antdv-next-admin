import { DICT_TYPE_DB } from '../../../utils/db/dict';
import { bizError, success } from '../../../utils/response';
import { invalidateDictCache } from '../../../foundation/cache';
import { defineRoute } from '../../../runtime';

export default defineRoute({
  handler({ params }) {
    const id = Number(params.id);
    const idx = DICT_TYPE_DB.findIndex((d) => d.id === id);

    if (idx === -1) {
      return bizError(404, '字典类型不存在');
    }

    DICT_TYPE_DB.splice(idx, 1);
    invalidateDictCache();

    return success(null, '删除字典类型成功');
  },
  method: 'DELETE',
  path: '/system/dict/:id',
});
