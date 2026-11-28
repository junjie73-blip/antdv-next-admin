import { savePrompt } from '../../../../utils/db/ai-control-plane';
import { bizError, success } from '../../../../utils/response';
import { defineRoute } from '../../../../runtime';

export default defineRoute({
  handler({ data }) {
    try {
      return success(savePrompt(data as never), 'Prompt 模板已保存');
    } catch (error) {
      return bizError(400, error instanceof Error ? error.message : '保存失败');
    }
  },
  method: 'POST',
  path: '/ai/control-plane/prompt',
});
