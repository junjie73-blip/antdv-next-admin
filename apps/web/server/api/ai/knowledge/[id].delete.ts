import { deleteKnowledge } from '../../../utils/db/ai';
import { bizError, success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/** 删除知识库 */
export default defineRoute({
  handler({ params }) {
    const id = Number(params.id);
    if (!Number.isFinite(id)) return bizError(400, '无效的知识库ID');
    const result = deleteKnowledge(id);
    if (!result.ok) return bizError(result.code, result.message);
    return success(result.data, result.message);
  },
  method: 'DELETE',
  path: '/ai/knowledge/:id',
});
