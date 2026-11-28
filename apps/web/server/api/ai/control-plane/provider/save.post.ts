import { saveProvider } from '../../../../utils/db/ai-control-plane';
import { bizError, success } from '../../../../utils/response';
import { defineRoute } from '../../../../runtime';

export default defineRoute({
  handler({ data }) {
    try {
      return success(saveProvider(data as never), 'Provider已保存');
    } catch (error) {
      return bizError(400, error instanceof Error ? error.message : '保存失败');
    }
  },
  method: 'POST',
  path: '/ai/control-plane/provider',
});
