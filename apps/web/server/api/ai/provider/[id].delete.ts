import { deleteProvider } from '../../../utils/db/ai';
import { bizError, success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 删除模型供应商 */
export default defineRoute({
  handler({ params }) {
    const id = Number(params.id);
    if (!Number.isFinite(id)) return bizError(400, '无效的供应商ID');
    const result = deleteProvider(id);
    if (!result.ok) return bizError(result.code, result.message);
    return success(result.data, result.message);
  },
  method: 'DELETE',
  path: '/ai/provider/:id',
});
