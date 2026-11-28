import { success } from '../../utils/response';
import { defineRoute } from '../../runtime';

export default defineRoute({
  handler: () => success(null, '退出成功'),
  method: 'POST',
  path: '/auth/logout',
});
